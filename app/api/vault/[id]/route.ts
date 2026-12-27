import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireVault } from "@/lib/auth";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { vaultId, denied } = await requireVault(id);
  if (denied) return denied;

  await prisma.vault.delete({ where: { id: vaultId } });
  return NextResponse.json({ message: "Delete Success" }, { status: 201 });
}
