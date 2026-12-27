import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getUserId } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const vaults = await prisma.vault.findMany({
    where: {
      ownerId: {
        equals: userId,
      },
    },
  });
  return NextResponse.json(vaults, { status: 200 });
}

export async function POST(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { name, description } = await req.json();

  const vault = await prisma.vault.create({
    data: {
      ownerId: userId,
      name: name,
      description: description,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
  return NextResponse.json(vault, { status: 201 });
}


