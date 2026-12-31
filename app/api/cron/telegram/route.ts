import { NextRequest, NextResponse } from "next/server";
import { ensureWebhook } from "@/lib/bot";

export const runtime = "nodejs";

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = req.headers.get("authorization");
  return header === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const result = await ensureWebhook();
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
