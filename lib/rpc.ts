import { RPC_URL } from "./config";

type RpcResult = { result?: string; error?: { message?: string } };

export async function rpc<T = string>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`RPC ${method} HTTP ${res.status}`);
  const json = (await res.json()) as RpcResult & { result?: T };
  if (json.error) throw new Error(json.error.message || `RPC ${method} failed`);
  return json.result as T;
}

export async function ethCall(to: string, data: string, overrides?: Record<string, { code?: string; balance?: string }>): Promise<string> {
  const tx = { to, data };
  const params = overrides ? [tx, "latest", overrides] : [tx, "latest"];
  return rpc<string>("eth_call", params);
}

export function padAddress(address: string): string {
  return address.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

export function decodeUint(hex: string, word = 0): bigint {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const slice = clean.slice(word * 64, word * 64 + 64);
  if (!slice) return 0n;
  return BigInt("0x" + slice);
}

export function decodeBool(hex: string): boolean {
  return decodeUint(hex) !== 0n;
}
