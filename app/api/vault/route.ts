import { NextRequest, NextResponse } from "next/server";
import { readVault } from "@/lib/vault-read";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const account = req.nextUrl.searchParams.get("account")?.trim() ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(account)) {
    return NextResponse.json({ error: "account must be a 20-byte address" }, { status: 400 });
  }
  try {
    const vault = await readVault(account);
    return NextResponse.json(vault);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not read vault" },
      { status: 404 },
    );
  }
}
