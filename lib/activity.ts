import { decodeEventLog, type Hex } from "viem";
import { ACCOUNT_ABI } from "./abi";
import { deployBlock } from "./config";
import { refusalReason, PENDING_KINDS } from "./reasons";
import { rpc } from "./rpc";
import { okxTx, oklinkTx } from "./explorer";

export type ActivityItem = {
  kind: "refused" | "allowed" | "tighten" | "freeze" | "session" | "pending" | "cancel" | "execute" | "withdraw" | "allowlist" | "other";
  title: string;
  detail: string;
  txHash: string;
  blockNumber: number;
  url: string;
  fallbackUrl: string;
  summary: string;
};

type Log = {
  address: string;
  data: Hex;
  topics: Hex[];
  transactionHash: Hex;
  blockNumber: Hex;
  removed?: boolean;
};

const CHUNK = 100;
const CONCURRENCY = 4;
const TIME_BUDGET_MS = 20_000;

function formatOkb(wei: bigint): string {
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac.slice(0, 8).replace(/0+$/, "")}` : whole.toString();
}

function formatToken(amount: bigint): string {
  return formatOkb(amount);
}

async function getLogs(account: string, from: number, to: number): Promise<Log[]> {
  const logs = await rpc<Log[]>("eth_getLogs", [
    {
      address: account,
      fromBlock: "0x" + from.toString(16),
      toBlock: "0x" + to.toString(16),
    },
  ]);
  return Array.isArray(logs) ? logs : [];
}

function decode(log: Log): ActivityItem | null {
  if (log.removed || !log.topics?.length) return null;
  try {
    const decoded = decodeEventLog({
      abi: ACCOUNT_ABI,
      data: log.data,
      topics: log.topics as [Hex, ...Hex[]],
    }) as { eventName: string; args: Record<string, unknown> };
    const txHash = log.transactionHash;
    const blockNumber = Number(log.blockNumber);
    const base = { txHash, blockNumber, url: oklinkTx(txHash), fallbackUrl: okxTx(txHash), summary: "" };
    if (decoded.eventName === "Refused") {
      const args = decoded.args as { token: string; amount: bigint; reason: number };
      return {
        ...base,
        kind: "refused",
        title: "REFUSED",
        detail: `${formatOkb(args.amount)} OKB · ${args.token.slice(0, 8)}… · ${refusalReason(Number(args.reason))}. No funds moved.`,
      };
    }
    if (decoded.eventName === "ProtectedBuy") {
      const args = decoded.args as { token: string; amountIn: bigint; fee: bigint; amountOut: bigint };
      return {
        ...base,
        kind: "allowed",
        title: "ALLOWED",
        detail: `${formatOkb(args.amountIn)} OKB → ${formatToken(args.amountOut)} tokens of ${args.token.slice(0, 8)}… · fee ${formatOkb(args.fee)} OKB`,
      };
    }
    if (decoded.eventName === "Tightened") {
      const args = decoded.args as { maxBuy: bigint; dailySpendCap: bigint };
      return {
        ...base,
        kind: "tighten",
        title: "TIGHTENED",
        detail: `Max buy ${formatOkb(args.maxBuy)} OKB · daily cap ${formatOkb(args.dailySpendCap)} OKB`,
      };
    }
    if (decoded.eventName === "Frozen") {
      return { ...base, kind: "freeze", title: "FROZEN", detail: "Buys are refused until the owner unfreezes after 24 hours." };
    }
    if (decoded.eventName === "SessionSet") {
      const args = decoded.args as { key: string; active: boolean; canBuy: boolean; canGuard: boolean };
      return {
        ...base,
        kind: "session",
        title: args.active ? "SESSION SET" : "SESSION REVOKED",
        detail: `${args.key.slice(0, 8)}… · buy ${args.canBuy ? "yes" : "no"} · guard ${args.canGuard ? "yes" : "no"}`,
      };
    }
    if (decoded.eventName === "PendingProposed") {
      const args = decoded.args as { kind: number; executeAfter: bigint };
      return {
        ...base,
        kind: "pending",
        title: "TIMELOCK STARTED",
        detail: `${PENDING_KINDS[Number(args.kind)] ?? "change"} · executable after ${new Date(Number(args.executeAfter) * 1000).toISOString()}`,
      };
    }
    if (decoded.eventName === "PendingCancelled") {
      const args = decoded.args as { kind: number };
      return {
        ...base,
        kind: "cancel",
        title: "TIMELOCK CANCELLED",
        detail: PENDING_KINDS[Number(args.kind)] ?? "pending change",
      };
    }
    if (decoded.eventName === "PendingExecuted") {
      const args = decoded.args as { kind: number };
      return {
        ...base,
        kind: "execute",
        title: "TIMELOCK EXECUTED",
        detail: PENDING_KINDS[Number(args.kind)] ?? "pending change",
      };
    }
    if (decoded.eventName === "SmallWithdraw" || decoded.eventName === "LargeWithdraw") {
      const args = decoded.args as { to: string; amount: bigint };
      return {
        ...base,
        kind: "withdraw",
        title: decoded.eventName === "SmallWithdraw" ? "SMALL WITHDRAW" : "LARGE WITHDRAW",
        detail: `${formatOkb(args.amount)} OKB to ${args.to.slice(0, 8)}…`,
      };
    }
    if (decoded.eventName === "TokenAllowlistSet") {
      const args = decoded.args as { token: string; allowed: boolean };
      return {
        ...base,
        kind: "allowlist",
        title: args.allowed ? "TOKEN ALLOWED" : "TOKEN REMOVED",
        detail: args.token,
      };
    }
    return { ...base, kind: "other", title: decoded.eventName, detail: "Vault event" };
  } catch {
    return null;
  }
}

export async function readActivity(account: string, fromBlock?: number): Promise<{
  items: ActivityItem[];
  fromBlock: number;
  scannedBlock: number;
  latestBlock: number;
  complete: boolean;
}> {
  const latest = Number(await rpc<string>("eth_blockNumber", []));
  const start = Math.max(fromBlock ?? deployBlock() ?? latest, deployBlock() ?? 0);
  const deadline = Date.now() + TIME_BUDGET_MS;
  const items: ActivityItem[] = [];
  let scanned = start - 1;

  for (let batch = start; batch <= latest; batch += CHUNK * CONCURRENCY) {
    if (Date.now() >= deadline) break;
    const ranges: Array<{ from: number; to: number }> = [];
    for (let from = batch; from <= latest && ranges.length < CONCURRENCY; from += CHUNK) {
      ranges.push({ from, to: Math.min(latest, from + CHUNK - 1) });
    }
    const pages = await Promise.all(ranges.map((range) => getLogs(account, range.from, range.to)));
    for (let i = 0; i < pages.length; i++) {
      for (const log of pages[i]) {
        const item = decode(log);
        if (item) items.push(item);
      }
      scanned = ranges[i].to;
    }
  }

  items.sort((a, b) => b.blockNumber - a.blockNumber);
  for (const item of items) {
    item.summary =
      item.kind === "refused"
        ? `Refused: ${item.detail.replace(/\. No funds moved\.$/, "")}, 0 OKB moved`
        : `${item.title}: ${item.detail}`;
  }
  return {
    items: items.slice(0, 50),
    fromBlock: start,
    scannedBlock: scanned,
    latestBlock: latest,
    complete: scanned >= latest,
  };
}
