import { ROUTER, WOKB, feeBps } from "./config";
import { decodeUint, ethCall, padAddress } from "./rpc";
import { formatEther } from "viem";

function formatTokenAmount(raw: string | null, decimals: number | null): string | null {
  if (raw == null || decimals == null) return null;
  const value = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac.slice(0, 6)}` : whole.toString();
}

async function tokenDecimals(token: string): Promise<number | null> {
  try {
    const raw = await ethCall(token, "0x313ce567");
    const decimals = Number(decodeUint(raw));
    return decimals >= 0 && decimals <= 36 ? decimals : null;
  } catch {
    return null;
  }
}

export type SwapQuote = {
  amountIn: string;
  feeBps: number;
  feeWei: string;
  swapIn: string;
  directOut: string | null;
  routedOut: string | null;
  decimals: number | null;
  directOutTokens: string | null;
  routedOutTokens: string | null;
  amountInOkb: string;
};

function encodeGetAmountsOut(amount: bigint, token: string): string {
  const path = padAddress(WOKB) + padAddress(token);
  return (
    "0xd06ca61f" +
    amount.toString(16).padStart(64, "0") +
    (64).toString(16).padStart(64, "0") +
    (2).toString(16).padStart(64, "0") +
    path
  );
}

function outOf(raw: string | null): string | null {
  if (!raw || raw.length < 194) return null;
  return decodeUint(raw, 3).toString();
}

export async function quoteSwap(token: string, amountIn: bigint): Promise<SwapQuote> {
  const bps = feeBps();
  const fee = (amountIn * BigInt(bps)) / 10000n;
  const swapIn = amountIn - fee;
  let direct: string | null = null;
  let routed: string | null = null;
  try {
    direct = await ethCall(ROUTER, encodeGetAmountsOut(amountIn, token));
  } catch {
    direct = null;
  }
  try {
    routed = swapIn > 0n ? await ethCall(ROUTER, encodeGetAmountsOut(swapIn, token)) : null;
  } catch {
    routed = null;
  }
  const decimals = await tokenDecimals(token);
  const directOut = outOf(direct);
  const routedOut = outOf(routed);
  return {
    amountIn: amountIn.toString(),
    amountInOkb: formatEther(amountIn),
    feeBps: bps,
    feeWei: fee.toString(),
    swapIn: swapIn.toString(),
    directOut,
    routedOut,
    decimals,
    directOutTokens: formatTokenAmount(directOut, decimals),
    routedOutTokens: formatTokenAmount(routedOut, decimals),
  };
}
