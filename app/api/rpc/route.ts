import { NextRequest, NextResponse } from "next/server";
import { RPC_URL } from "@/lib/config";

export const runtime = "nodejs";

const ALLOWED = new Set([
  "eth_blockNumber",
  "eth_call",
  "eth_chainId",
  "eth_gasPrice",
  "eth_getBalance",
  "eth_getCode",
  "eth_getLogs",
  "eth_getTransactionReceipt",
  "eth_getTransactionByHash",
]);

export async function POST(req: NextRequest) {
  let body: { method?: string; params?: unknown[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }
  const method = body.method ?? "";
  if (!ALLOWED.has(method)) {
    return NextResponse.json({ error: "RPC method is not allowed" }, { status: 400 });
  }
  const params = Array.isArray(body.params) ? body.params : [];
  if (method === "eth_getLogs") {
    const filter = params[0] as { fromBlock?: string; toBlock?: string } | undefined;
    const from = Number.parseInt(filter?.fromBlock ?? "0x0", 16);
    const to = Number.parseInt(filter?.toBlock ?? "0x0", 16);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from + 1 > 100) {
      return NextResponse.json({ error: "eth_getLogs is limited to 100 blocks" }, { status: 400 });
    }
  }

  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok) return NextResponse.json({ error: `RPC HTTP ${res.status}` }, { status: 502 });
  return NextResponse.json(json);
}
