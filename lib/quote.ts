import { ROUTER, WOKB, feeBps } from "./config";
import { decodeUint, ethCall, padAddress } from "./rpc";

export type SwapQuote = {
  amountIn: string;
  feeBps: number;
  feeWei: string;
  swapIn: string;
  directOut: string | null;
  routedOut: string | null;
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
  return {
    amountIn: amountIn.toString(),
    feeBps: bps,
    feeWei: fee.toString(),
    swapIn: swapIn.toString(),
    directOut: outOf(direct),
    routedOut: outOf(routed),
  };
}
