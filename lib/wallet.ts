import { CHAIN_ID, RPC_URL } from "./config";

export type Eip1193 = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193;
    okxwallet?: Eip1193;
  }
}

const XLAYER_CHAIN = {
  chainId: "0xc4",
  chainName: "X Layer Mainnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: [RPC_URL],
  blockExplorerUrls: ["https://www.oklink.com/xlayer"],
};

export function injectedProvider(): Eip1193 | null {
  if (typeof window === "undefined") return null;
  return window.okxwallet ?? window.ethereum ?? null;
}

export async function connectWallet(): Promise<{ provider: Eip1193; address: `0x${string}` }> {
  const provider = injectedProvider();
  if (!provider) {
    throw new Error("No injected wallet found. Install OKX Wallet and open this page in that browser.");
  }
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts[0];
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error("Wallet did not return an address");
  await ensureXLayer(provider);
  return { provider, address: address as `0x${string}` };
}

export async function ensureXLayer(provider: Eip1193): Promise<void> {
  const current = (await provider.request({ method: "eth_chainId" })) as string;
  if (Number.parseInt(current, 16) === CHAIN_ID) return;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: XLAYER_CHAIN.chainId }] });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? Number((error as { code: number }).code) : 0;
    if (code !== 4902) throw error instanceof Error ? error : new Error("Switch to X Layer chain 196");
    await provider.request({ method: "wallet_addEthereumChain", params: [XLAYER_CHAIN] });
  }
  const after = (await provider.request({ method: "eth_chainId" })) as string;
  if (Number.parseInt(after, 16) !== CHAIN_ID) {
    throw new Error("Wallet is not on X Layer chain 196");
  }
}

export async function sendTransaction(
  provider: Eip1193,
  tx: { from: string; to: string; data?: string; value?: string },
): Promise<string> {
  await ensureXLayer(provider);
  const hash = (await provider.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: tx.from,
        to: tx.to,
        data: tx.data ?? "0x",
        value: tx.value ?? "0x0",
      },
    ],
  })) as string;
  if (!hash || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("Wallet did not return a transaction hash");
  return hash;
}

export async function signDigest(provider: Eip1193, address: string, digest: string): Promise<string> {
  const signature = (await provider.request({
    method: "personal_sign",
    params: [digest, address],
  })) as string;
  if (!signature || !/^0x[0-9a-fA-F]+$/.test(signature)) throw new Error("Wallet did not return a signature");
  return signature;
}
