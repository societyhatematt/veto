import { NextRequest, NextResponse } from "next/server";
import { createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CHAIN_ID, RPC_URL, factoryAddress } from "@/lib/config";
import { sql } from "@/lib/db";

const SPONSOR_LIMIT = 3;

export async function POST(req: NextRequest) {
  const key = process.env.RELAYER_PRIVATE_KEY?.trim();
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
    return NextResponse.json({
      demo: true,
      submitted: false,
      message: "Relayer key is not configured. No transaction was sent.",
    });
  }
  if (!factoryAddress()) {
    return NextResponse.json({ demo: true, submitted: false, message: "Factory is not deployed. No transaction was sent." });
  }

  let body: {
    account?: string;
    data?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }
  const account = body.account?.trim() ?? "";
  const data = body.data?.trim() ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(account) || !/^0x[0-9a-fA-F]+$/.test(data) || data.length > 20_000) {
    return NextResponse.json({ error: "account and calldata required" }, { status: 400 });
  }
  // Only relay session buys. The vault itself refuses anything outside policy.
  const selector = data.slice(0, 10).toLowerCase();
  if (selector !== "0xd3f392af" && selector !== "0x09c8e661") {
    return NextResponse.json({ error: "Relayer only submits buy calls" }, { status: 400 });
  }
  const code = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [account, "latest"] }),
  }).then((r) => r.json());
  if (!code?.result || code.result === "0x") {
    return NextResponse.json({ error: "Target is not a contract" }, { status: 400 });
  }
  const factory = factoryAddress();
  const isAccountData = "0x25ca4c9c" + account.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const known = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: factory, data: isAccountData }, "latest"] }),
  }).then((r) => r.json());
  if (!known?.result || BigInt(known.result) !== 1n) {
    return NextResponse.json({ error: "Target is not a Veto vault" }, { status: 400 });
  }

  const rows = await sql<{ trades: number }>("select trades from sponsorships where account = $1", [account.toLowerCase()]);
  const trades = rows[0]?.trades ?? 0;
  if (trades >= SPONSOR_LIMIT) {
    return NextResponse.json({ error: "Sponsored trades for this vault are used up", sponsored: false }, { status: 402 });
  }

  const relayer = privateKeyToAccount(key as Hex);
  const client = createWalletClient({
    account: relayer,
    chain: {
      id: CHAIN_ID,
      name: "X Layer",
      nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
      rpcUrls: { default: { http: [RPC_URL] } },
    },
    transport: http(RPC_URL),
  });

  const hash = await client.sendTransaction({
    to: account as Hex,
    data: data as Hex,
    chain: null,
  });

  await sql(
    `insert into sponsorships (account, trades, updated_at) values ($1, 1, now())
     on conflict (account) do update set trades = sponsorships.trades + 1, updated_at = now()`,
    [account.toLowerCase()],
  );

  return NextResponse.json({ submitted: true, hash, sponsored: true });
}
