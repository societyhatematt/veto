import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { isVetoAccount } from "@/lib/vault-read";
import { sealSecret } from "@/lib/session-crypto";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function POST(req: NextRequest) {
  let body: { account?: string; days?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }
  const account = body.account?.trim().toLowerCase() ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(account)) {
    return NextResponse.json({ error: "account must be a 20-byte address" }, { status: 400 });
  }
  if (!(await isVetoAccount(account))) {
    return NextResponse.json({ error: "Address is not a Veto vault" }, { status: 404 });
  }

  const days = Math.min(30, Math.max(1, Number(body.days) || 7));
  const sessionExpiry = Math.floor(Date.now() / 1000) + days * 24 * 60 * 60;
  const privateKey = generatePrivateKey();
  const session = privateKeyToAccount(privateKey);
  const code = makeCode();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  await sql(
    `insert into link_codes (code, account, session_address, session_key, session_expiry, expires_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [code, account, session.address.toLowerCase(), sealSecret(privateKey), sessionExpiry, expiresAt],
  );

  return NextResponse.json({
    code,
    account,
    sessionAddress: session.address,
    sessionExpiry,
    expiresAt,
    command: `/link ${code}`,
  });
}
