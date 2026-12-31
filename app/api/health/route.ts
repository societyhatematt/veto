import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "veto",
    demo: isDemoMode(),
    bot: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
  });
}
