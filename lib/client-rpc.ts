type RpcResponse<T> = { result?: T; error?: { message?: string } };

export async function clientRpc<T = string>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch("/api/rpc", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ method, params }),
  });
  const json = (await res.json()) as RpcResponse<T> & { error?: string | { message?: string } };
  if (!res.ok) {
    const message = typeof json.error === "string" ? json.error : json.error?.message;
    throw new Error(message || `RPC ${method} failed`);
  }
  if (json.result === undefined) throw new Error(`RPC ${method} returned no result`);
  return json.result;
}

export async function waitForReceipt(hash: string, timeoutMs = 90_000): Promise<{
  status: string;
  blockNumber: string;
  logs: Array<{ address: string; topics: string[]; data: string }>;
}> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const receipt = await clientRpc<{
      status: string;
      blockNumber: string;
      logs: Array<{ address: string; topics: string[]; data: string }>;
    } | null>("eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error("Timed out waiting for the X Layer receipt");
}
