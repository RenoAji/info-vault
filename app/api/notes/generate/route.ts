import { NextRequest, NextResponse } from "next/server";
import { generateNote } from "@/lib/services/generate-note";
import { requireVault } from "@/lib/auth";

export const GET = async (req: NextRequest) => {
  console.log("Notes generation request received");
  const { vaultId, denied } = await requireVault(
    req.nextUrl.searchParams.get("vaultId")
  );
  if (denied) return denied;

  // Generate note
  const res = await generateNote(vaultId);

  console.log("Note generation done");
  if (res.success) {
    return NextResponse.json(
      { success: true, notes: res.notes },
      { status: 200 }
    );
  } else {
    return NextResponse.json(
      { success: false, error: res.error },
      { status: 500 }
    );
  }
};
