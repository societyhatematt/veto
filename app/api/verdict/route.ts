import { NextRequest, NextResponse } from "next/server";
import { buildVerdict, VerdictInputError } from "@/lib/verdict";

export const runtime = "nodejs";
export const maxDuration = 60;

const hits = new Map<string, { n: number; t: number }>();

function limited(ip: string): boolean {
  const now = Date.now();
  const row = hits.get(ip);
  if (!row || now - row.t > 60_000) {
    hits.set(ip, { n: 1, t: now });
    return false;
  }
  row.n += 1;
  return row.n > 20;
}

async function run(token: string, account?: string) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(token)) {
    return NextResponse.json({ error: "Token must be a 20-byte address" }, { status: 400 });
  }
  if (account && !/^0x[0-9a-fA-F]{40}$/.test(account)) {
    return NextResponse.json({ error: "Account must be a 20-byte address" }, { status: 400 });
  }
  try {
    const verdict = await buildVerdict(token, account);
    return NextResponse.json(verdict);
  } catch (error) {
    if (error instanceof VerdictInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Verdict failed" },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many checks. Wait a minute." }, { status: 429 });

  let body: { token?: string; account?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }
  return run(body.token?.trim() ?? "", body.account?.trim());
}

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many checks. Wait a minute." }, { status: 429 });
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const account = req.nextUrl.searchParams.get("account") ?? undefined;
  return run(token, account);
}
