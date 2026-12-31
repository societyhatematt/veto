import { NextRequest, NextResponse } from "next/server";
import { quoteSwap } from "@/lib/quote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() ?? "";
  const amount = req.nextUrl.searchParams.get("amount")?.trim() ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(token)) {
    return NextResponse.json({ error: "token must be a 20-byte address" }, { status: 400 });
  }
  if (!/^\d+$/.test(amount) || amount === "0") {
    return NextResponse.json({ error: "amount must be a wei integer" }, { status: 400 });
  }
  try {
    const quote = await quoteSwap(token, BigInt(amount));
    return NextResponse.json(quote);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Quote failed" },
      { status: 502 },
    );
  }
}
