import { NextRequest, NextResponse } from "next/server";
import { readActivity } from "@/lib/activity";
import { isVetoAccount } from "@/lib/vault-read";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const account = req.nextUrl.searchParams.get("account")?.trim() ?? "";
  const fromRaw = req.nextUrl.searchParams.get("fromBlock");
  if (!/^0x[0-9a-fA-F]{40}$/.test(account)) {
    return NextResponse.json({ error: "account must be a 20-byte address" }, { status: 400 });
  }
  if (!(await isVetoAccount(account))) {
    return NextResponse.json({ error: "Address is not a Veto vault" }, { status: 404 });
  }
  const fromBlock = fromRaw && /^\d+$/.test(fromRaw) ? Number(fromRaw) : undefined;
  try {
    const activity = await readActivity(account, fromBlock);
    return NextResponse.json(activity);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not read vault events" },
      { status: 502 },
    );
  }
}
