import {
  createPublicClient,
  decodeFunctionResult,
  encodeFunctionData,
  http,
  type Address,
  type Hex,
} from "viem";
import { ACCOUNT_ABI, FACTORY_ABI } from "./abi";
import { CHAIN_ID, RPC_URL, factoryAddress } from "./config";

const client = createPublicClient({
  chain: {
    id: CHAIN_ID,
    name: "X Layer",
    nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
    rpcUrls: { default: { http: [RPC_URL] } },
  },
  transport: http(RPC_URL),
});

export type SessionView = {
  address: string;
  expiry: number;
  nonce: number;
  canBuy: boolean;
  canGuard: boolean;
  active: boolean;
};

export type VaultState = {
  account: string;
  balanceWei: string;
  ownerKeyHash: string;
  backupKeyHash: string;
  ownerNonce: number;
  frozen: boolean;
  maxBuy: string;
  dailySpendCap: string;
  smallWithdrawCap: string;
  spentToday: string;
  withdrawnToday: string;
  router: string;
  pendingKind: number;
  pendingExecuteAfter: number;
  tokens: string[];
  sessions: SessionView[];
};

async function callAccount<T>(account: Address, functionName: string, args: unknown[] = []): Promise<T> {
  const data = encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: functionName as never,
    args: args as never,
  });
  const raw = await client.call({ to: account, data });
  if (!raw.data) throw new Error(`Empty result for ${functionName}`);
  return decodeFunctionResult({
    abi: ACCOUNT_ABI,
    functionName: functionName as never,
    data: raw.data,
  }) as T;
}

export async function isVetoAccount(account: string): Promise<boolean> {
  const factory = factoryAddress();
  if (!factory || !/^0x[0-9a-fA-F]{40}$/.test(account)) return false;
  const data = encodeFunctionData({
    abi: FACTORY_ABI,
    functionName: "isAccount",
    args: [account as Address],
  });
  const raw = await client.call({ to: factory as Address, data });
  if (!raw.data) return false;
  return Boolean(
    decodeFunctionResult({ abi: FACTORY_ABI, functionName: "isAccount", data: raw.data }),
  );
}

export async function readVault(accountInput: string): Promise<VaultState> {
  const account = accountInput.toLowerCase() as Address;
  if (!(await isVetoAccount(account))) throw new Error("Address is not a Veto vault");

  const [
    balance,
    ownerKeyHash,
    backupKeyHash,
    ownerNonce,
    frozen,
    maxBuy,
    dailySpendCap,
    smallWithdrawCap,
    spentToday,
    spendDay,
    withdrawnToday,
    withdrawDay,
    router,
    pendingRaw,
    tokenCount,
    sessionCount,
  ] = await Promise.all([
    client.getBalance({ address: account }),
    callAccount<Hex>(account, "ownerKeyHash"),
    callAccount<Hex>(account, "backupKeyHash"),
    callAccount<bigint>(account, "ownerNonce"),
    callAccount<boolean>(account, "frozen"),
    callAccount<bigint>(account, "maxBuy"),
    callAccount<bigint>(account, "dailySpendCap"),
    callAccount<bigint>(account, "smallWithdrawCap"),
    callAccount<bigint>(account, "spentToday"),
    callAccount<bigint>(account, "spendDay"),
    callAccount<bigint>(account, "withdrawnToday"),
    callAccount<bigint>(account, "withdrawDay"),
    callAccount<Address>(account, "router"),
    callAccount<{ kind: number; executeAfter: bigint; data: Hex } | readonly [number, bigint, Hex]>(account, "pending"),
    callAccount<bigint>(account, "tokenCount"),
    callAccount<bigint>(account, "sessionCount"),
  ]);

  const pending = isPendingTuple(pendingRaw)
    ? { kind: pendingRaw[0], executeAfter: pendingRaw[1] }
    : { kind: pendingRaw.kind, executeAfter: pendingRaw.executeAfter };

  const today = BigInt(Math.floor(Date.now() / 1000 / 86400));
  const tokens: string[] = [];
  for (let i = 0; i < Number(tokenCount); i++) {
    const token = await callAccount<Address>(account, "tokenList", [BigInt(i)]);
    const allowed = await callAccount<boolean>(account, "tokenAllowed", [token]);
    if (allowed) tokens.push(token.toLowerCase());
  }

  const sessions: SessionView[] = [];
  for (let i = 0; i < Number(sessionCount); i++) {
    const key = await callAccount<Address>(account, "sessionList", [BigInt(i)]);
    const session = await callAccount<
      | readonly [bigint, bigint, boolean, boolean, boolean]
      | { expiry: bigint; nonce: bigint; canBuy: boolean; canGuard: boolean; active: boolean }
    >(account, "sessions", [key]);
    const view = normalizeSession(session);
    sessions.push({
      address: key.toLowerCase(),
      expiry: Number(view.expiry),
      nonce: Number(view.nonce),
      canBuy: view.canBuy,
      canGuard: view.canGuard,
      active: view.active,
    });
  }

  return {
    account,
    balanceWei: balance.toString(),
    ownerKeyHash,
    backupKeyHash,
    ownerNonce: Number(ownerNonce),
    frozen,
    maxBuy: maxBuy.toString(),
    dailySpendCap: dailySpendCap.toString(),
    smallWithdrawCap: smallWithdrawCap.toString(),
    spentToday: (BigInt(spendDay) === today ? spentToday : 0n).toString(),
    withdrawnToday: (BigInt(withdrawDay) === today ? withdrawnToday : 0n).toString(),
    router: router.toLowerCase(),
    pendingKind: Number(pending.kind),
    pendingExecuteAfter: Number(pending.executeAfter),
    tokens,
    sessions,
  };
}

export async function readSession(account: string, key: string) {
  const session = await callAccount<
    | readonly [bigint, bigint, boolean, boolean, boolean]
    | { expiry: bigint; nonce: bigint; canBuy: boolean; canGuard: boolean; active: boolean }
  >(account.toLowerCase() as Address, "sessions", [key as Address]);
  const view = normalizeSession(session);
  return {
    expiry: Number(view.expiry),
    nonce: Number(view.nonce),
    canBuy: view.canBuy,
    canGuard: view.canGuard,
    active: view.active,
  };
}

function isPendingTuple(
  value: { kind: number; executeAfter: bigint; data: Hex } | readonly [number, bigint, Hex],
): value is readonly [number, bigint, Hex] {
  return Array.isArray(value);
}

function normalizeSession(
  session:
    | readonly [bigint, bigint, boolean, boolean, boolean]
    | { expiry: bigint; nonce: bigint; canBuy: boolean; canGuard: boolean; active: boolean },
): { expiry: bigint; nonce: bigint; canBuy: boolean; canGuard: boolean; active: boolean } {
  if (Array.isArray(session)) {
    const tuple = session as readonly [bigint, bigint, boolean, boolean, boolean];
    return { expiry: tuple[0], nonce: tuple[1], canBuy: tuple[2], canGuard: tuple[3], active: tuple[4] };
  }
  return session as { expiry: bigint; nonce: bigint; canBuy: boolean; canGuard: boolean; active: boolean };
}

export { client as publicClient };
