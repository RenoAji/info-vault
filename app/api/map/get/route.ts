import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireVault } from "@/lib/auth";

export const GET = async (req: NextRequest) => {
  console.log("Route request /api/map/get received");

  const { vaultId, denied } = await requireVault(
    req.nextUrl.searchParams.get("vaultId")
  );
  if (denied) return denied;

  // Fetch map from database
  const map = await prisma.map.findFirst({
    where: { vaultId },
    select: {
      content: true,
    },
  });

  if (!map) {
    return NextResponse.json(
      { success: false, error: "Map not found" },
      { status: 404 }
    );
  }
  console.log("Map fetched successfully for vaultId:", vaultId);
  return NextResponse.json(
    { success: true, mindMap: map.content },
    { status: 200 }
  );
};
