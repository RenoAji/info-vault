import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireVault } from "@/lib/auth";

export const GET = async (req: NextRequest) => {
  const { vaultId, denied } = await requireVault(
    req.nextUrl.searchParams.get("vaultId")
  );
  if (denied) return denied;
  console.log("Fetching notes for vaultId:", vaultId);

  // Fetch notes from the database
  const note = await prisma.note.findUnique({
    where: {
      vaultId,
    },
  });

  return NextResponse.json(
    {
      success: true,
      content: note?.content || "",
    },
    { status: 200 }
  );
};
