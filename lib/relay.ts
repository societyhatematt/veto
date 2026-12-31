import { createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { BUY_SELECTOR, BUY_WITH_SIG_SELECTOR } from "./abi";
import { CHAIN_ID, RPC_URL, factoryAddress } from "./config";
import { sql } from "./db";
import { isVetoAccount } from "./vault-read";
import { rpc } from "./rpc";

export const SPONSOR_LIMIT = 3;

export type RelayResult =
  | { ok: true; hash: Hex; sponsored: true }
  | { ok: false; status: number; error: string; sponsored?: boolean };

export async function sponsorshipCount(account: string): Promise<number> {
  const rows = await sql<{ trades: number }>("select trades from sponsorships where account = $1", [account.toLowerCase()]);
  return Number(rows[0]?.trades ?? 0);
}

export async function relayBuy(accountInput: string, dataInput: string): Promise<RelayResult> {
  const key = process.env.RELAYER_PRIVATE_KEY?.trim();
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
    return { ok: false, status: 503, error: "Relayer key is not configured. No transaction was sent." };
  }
  if (!factoryAddress()) {
    return { ok: false, status: 503, error: "Factory is not deployed. No transaction was sent." };
  }

  const account = accountInput.trim();
  const data = dataInput.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(account) || !/^0x[0-9a-fA-F]+$/.test(data) || data.length > 20_000) {
    return { ok: false, status: 400, error: "account and calldata required" };
  }
  const selector = data.slice(0, 10).toLowerCase();
  if (selector !== BUY_SELECTOR && selector !== BUY_WITH_SIG_SELECTOR) {
    return { ok: false, status: 400, error: "Relayer only submits buy calls" };
  }

  const code = await rpc<string>("eth_getCode", [account, "latest"]);
  if (!code || code === "0x") return { ok: false, status: 400, error: "Target is not a contract" };
  if (!(await isVetoAccount(account))) return { ok: false, status: 400, error: "Target is not a Veto vault" };

  const trades = await sponsorshipCount(account);
  if (trades >= SPONSOR_LIMIT) {
    return { ok: false, status: 402, error: "Sponsored trades for this vault are used up", sponsored: false };
  }

  const relayer = privateKeyToAccount(key as Hex);
  const wallet = createWalletClient({
    account: relayer,
    chain: {
      id: CHAIN_ID,
      name: "X Layer",
      nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
      rpcUrls: { default: { http: [RPC_URL] } },
    },
    transport: http(RPC_URL),
  });

  const hash = await wallet.sendTransaction({
    to: account as Hex,
    data: data as Hex,
    chain: null,
  });

  await sql(
    `insert into sponsorships (account, trades, updated_at) values ($1, 1, now())
     on conflict (account) do update set trades = sponsorships.trades + 1, updated_at = now()`,
    [account.toLowerCase()],
  );

  return { ok: true, hash, sponsored: true };
}
