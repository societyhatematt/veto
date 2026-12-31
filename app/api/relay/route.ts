import { NextRequest, NextResponse } from "next/server";
import { relayBuy } from "@/lib/relay";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  let body: { account?: string; data?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }
  const result = await relayBuy(body.account ?? "", body.data ?? "");
  if (!result.ok) {
    return NextResponse.json(
      { submitted: false, error: result.error, sponsored: result.sponsored ?? false },
      { status: result.status },
    );
  }
  return NextResponse.json({ submitted: true, hash: result.hash, sponsored: true });
}
