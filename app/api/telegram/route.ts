import { NextRequest, NextResponse } from "next/server";
import { handleUpdate } from "@/lib/bot";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) {
    return NextResponse.json({ ok: false, error: "Bot token is not configured" }, { status: 503 });
  }
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ ok: false, error: "Webhook secret is not configured" }, { status: 503 });
  }
  const header = req.headers.get("x-telegram-bot-api-secret-token");
  if (header !== secret) return NextResponse.json({ ok: false }, { status: 401 });

  const update = await req.json();
  await handleUpdate(update);
  return NextResponse.json({ ok: true });
}
