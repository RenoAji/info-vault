import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { requireVault } from "@/lib/auth";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { TextLoader } from "langchain/document_loaders/fs/text";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

import { getOrCreateCollection } from "@/lib/chroma";

const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "text/plain": ".txt",
};

export const GET = async (req: NextRequest) => {
  const { vaultId, denied } = await requireVault(
    req.nextUrl.searchParams.get("vaultId")
  );
  if (denied) return denied;

  // Fetch uploaded files from the database
  const sources = await prisma.source.findMany({
    where: {
      vaultId,
    },
  });

  return NextResponse.json(sources);
};

export const POST = async (req: NextRequest) => {
  const BATCH_SIZE = 100;
  const { vaultId, denied } = await requireVault(
    req.nextUrl.searchParams.get("vaultId")
  );
  if (denied) return denied;
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 50,
  });

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  // If user upload text
  if (req.headers.get("content-type") === "application/json") {
    const body = await req.json();
    const { text } = body;

    if (!text) {
      return NextResponse.json(
        {
          success: false,
          error: "Text are required",
        },
        { status: 500 }
      );
    }

    // Save text as a file
    const fileName = `text_${Date.now()}_${randomUUID()}.txt`;
    const filePath = path.resolve(UPLOAD_DIR, fileName);
    fs.writeFileSync(filePath, text);

    // Chunking, batching, and store to chroma
    const collection = await getOrCreateCollection("source-embeddings");
    const splitted = await splitter.createDocuments([text]);

    for (let i = 0; i < splitted.length; i += BATCH_SIZE) {
      const batch = splitted.slice(i, i + BATCH_SIZE);
      const docs = [];
      const ids = [];
      const metadatas = [];

      for (let j = 0; j < batch.length; j++) {
        const doc = batch[j];
        if (doc.pageContent.length < 10) {
          continue; // Skip empty chunks
        }
        docs.push(doc.pageContent);
        ids.push(`text-${Date.now()}-${i + j}`);
        metadatas.push({
          source: filePath,
          vaultId,
        });
      }

      if (docs.length > 0) {
        try {
          await collection.add({
            ids,
            documents: docs,
            metadatas,
          });
        } catch (error) {
          console.error(
            "Error storing text documents in vector database:",
            error
          );
          return NextResponse.json(
            {
              success: false,
              error: "Failed to store documents in the vector database",
            },
            { status: 500 }
          );
        }
      }
    }

    // Save file metadata to regular database
    const created = await prisma.source.create({
      data: {
        name: fileName,
        url: filePath,
        vaultId,
      },
    });

    return NextResponse.json({
      success: true,
      name: fileName,
      id: created.id,
      url: `/uploads/${fileName}`,
    });
  }
  // If user upload file
  else {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "File is required" },
        { status: 400 }
      );
    }

    const extension = EXTENSIONS[file.type];
    if (!extension) {
      return NextResponse.json(
        { success: false, error: "Unsupported file type" },
        { status: 415 }
      );
    }

    // The client's filename is only a display label. Never use it in a path:
    // it can contain "../" and escape the upload directory.
    const originalFileName = file.name;
    const newFileName = `${Date.now()}_${randomUUID()}${extension}`;
    const filePath = path.join(UPLOAD_DIR, newFileName);
    fs.writeFileSync(filePath, Buffer.from(await file.arrayBuffer()));

    // Save file metadata to the database
    const created = await prisma.source.create({
      data: {
        name: originalFileName,
        url: filePath,
        vaultId,
      },
    });

    // Load the file and store it in the vector database
    const loader =
      extension === ".pdf" ? new PDFLoader(filePath) : new TextLoader(filePath);
    const docs = await loader.load();
    if (docs.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Failed to load documents from the file",
        },
        { status: 500 }
      );
    }

    // Chunking, batching, and store to chroma
    const collection = await getOrCreateCollection("source-embeddings");
    const splitted = await splitter.splitDocuments(docs);
    for (let i = 0; i < splitted.length; i += BATCH_SIZE) {
      const batch = splitted.slice(i, i + BATCH_SIZE);
      const inputs = [];
      const ids = [];
      const metadatas = [];
      for (let j = 0; j < batch.length; j++) {
        const input = batch[j];
        if (input.pageContent.length < 10) {
          continue; // Skip empty chunks
        }
        inputs.push(input.pageContent);
        ids.push(`file-${Date.now()}-${i + j}`);
        metadatas.push({
          source: filePath,
          vaultId,
          page: input.metadata.loc.pageNumber || 0,
          linesFrom: input.metadata.loc.lines.from || 0,
          linesTo: input.metadata.loc.lines.to || 0,
        });
      }

      try {
        await collection.add({
          ids,
          documents: inputs,
          metadatas,
        });
      } catch (error) {
        console.error("Error storing documents in vector database:", error);
        return NextResponse.json(
          {
            success: false,
            error: "Failed to store documents in the vector database",
          },
          { status: 500 }
        );
      }
    }

    // Store it in the vector database

    return NextResponse.json({
      success: true,
      name: originalFileName,
      id: created.id,
      url: `/uploads/${newFileName}`,
    });
  }
};
