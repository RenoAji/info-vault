import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireVault } from "@/lib/auth";
import { getOrCreateCollection } from "@/lib/chroma";
import { removeUpload } from "@/lib/uploads";

type Context = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Context) {
  const { id } = await params;
  const { vaultId, denied } = await requireVault(id);
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const description =
    typeof body?.description === "string" ? body.description : "";

  // Limits match the column sizes in schema.prisma
  if (!name || name.length > 255 || description.length > 1024) {
    return NextResponse.json(
      {
        error:
          "Name is required (max 255 characters). Description can be up to 1024 characters.",
      },
      { status: 400 }
    );
  }

  const vault = await prisma.vault.update({
    where: { id: vaultId },
    data: { name, description },
  });
  return NextResponse.json(vault);
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const { id } = await params;
  const { vaultId, denied } = await requireVault(id);
  if (denied) return denied;

  const sources = await prisma.source.findMany({
    where: { vaultId },
    select: { url: true },
  });

  // Embeddings go first: if Chroma is down the vault stays, so the user can
  // retry instead of leaving document text behind.
  try {
    const collection = await getOrCreateCollection("source-embeddings");
    await collection.delete({ where: { vaultId } });
  } catch (error) {
    console.error("Error deleting vault embeddings:", error);
    return NextResponse.json(
      { error: "Failed to delete the vault's documents. Please try again." },
      { status: 500 }
    );
  }

  await prisma.vault.delete({ where: { id: vaultId } });

  const removals = await Promise.allSettled(
    sources.map((source) => removeUpload(source.url))
  );
  for (const removal of removals) {
    if (removal.status === "rejected") {
      console.error("Error deleting uploaded file:", removal.reason);
    }
  }

  return NextResponse.json({ message: "Delete Success" }, { status: 201 });
}
