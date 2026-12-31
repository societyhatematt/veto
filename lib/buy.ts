import {
  encodeFunctionData,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ACCOUNT_ABI } from "./abi";
import { buyDigest, hashVerdict } from "./pq";
import { quoteSwap } from "./quote";
import { refusalReason } from "./reasons";
import { relayBuy } from "./relay";
import { rpc } from "./rpc";
import { buildVerdict, type SignedVerdict } from "./verdict";
import { readSession } from "./vault-read";
import { decodeEventLog } from "viem";

export type BuyOutcome = {
  allowed: boolean;
  refused: boolean;
  reason: string | null;
  reasonCode: number | null;
  hash: string | null;
  sponsored: boolean;
  verdict: SignedVerdict;
  quote: Awaited<ReturnType<typeof quoteSwap>>;
  amountOut: string | null;
  feeWei: string | null;
};

type ReceiptLog = { address: string; topics: string[]; data: string; transactionHash?: string };
type Receipt = { status: string; logs: ReceiptLog[] };

async function waitReceipt(hash: string, timeoutMs = 60_000): Promise<Receipt> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const receipt = await rpc<Receipt | null>("eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error("Timed out waiting for the X Layer receipt");
}

function topic0(log: ReceiptLog): string {
  return (log.topics?.[0] ?? "").toLowerCase();
}

export async function submitProtectedBuy(input: {
  account: string;
  sessionPrivateKey: Hex;
  token: string;
  amountIn: bigint;
  slippageBps?: number;
}): Promise<BuyOutcome> {
  const account = input.account.toLowerCase() as Address;
  const token = input.token.toLowerCase() as Address;
  const session = privateKeyToAccount(input.sessionPrivateKey);
  const verdict = await buildVerdict(token, account);
  if (!verdict.signature) throw new Error("Verdict signer did not return a signature");

  const quote = await quoteSwap(token, input.amountIn);
  const routed = quote.routedOut ? BigInt(quote.routedOut) : 0n;
  const slip = BigInt(input.slippageBps ?? 500);
  const minOut = verdict.status === 2 || routed === 0n ? 0n : (routed * (10000n - slip)) / 10000n;

  const sessionState = await readSession(account, session.address);
  const nonce = BigInt(sessionState.nonce);
  const expiry = BigInt(Math.floor(Date.now() / 1000) + 5 * 60);
  const verdictTuple = {
    chainId: BigInt(verdict.chainId),
    account,
    token,
    status: verdict.status,
    expiry: BigInt(verdict.expiry),
    sourcesHash: verdict.sourcesHash,
  };
  const digest = buyDigest(
    account,
    session.address,
    token,
    input.amountIn,
    minOut,
    nonce,
    expiry,
    hashVerdict({
      chainId: verdict.chainId,
      account,
      token,
      status: verdict.status,
      expiry: verdict.expiry,
      sourcesHash: verdict.sourcesHash,
    }),
  );
  const sessionSig = await session.signMessage({ message: { raw: digest } });

  const data = encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "buyWithSig",
    args: [
      session.address,
      token,
      input.amountIn,
      minOut,
      expiry,
      nonce,
      verdictTuple,
      verdict.signature,
      sessionSig,
    ],
  });

  const relayed = await relayBuy(account, data);
  if (!relayed.ok) {
    return {
      allowed: false,
      refused: false,
      reason: relayed.error,
      reasonCode: null,
      hash: null,
      sponsored: false,
      verdict,
      quote,
      amountOut: null,
      feeWei: null,
    };
  }

  const receipt = await waitReceipt(relayed.hash);
  if (receipt.status !== "0x1") {
    return {
      allowed: false,
      refused: false,
      reason: "Transaction reverted",
      reasonCode: null,
      hash: relayed.hash,
      sponsored: true,
      verdict,
      quote,
      amountOut: null,
      feeWei: null,
    };
  }

  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== account) continue;
    try {
      const decoded = decodeEventLog({
        abi: ACCOUNT_ABI,
        data: log.data as Hex,
        topics: log.topics as [Hex, ...Hex[]],
      });
      if (decoded.eventName === "Refused") {
        const args = decoded.args as { reason: number };
        return {
          allowed: false,
          refused: true,
          reason: refusalReason(Number(args.reason)),
          reasonCode: Number(args.reason),
          hash: relayed.hash,
          sponsored: true,
          verdict,
          quote,
          amountOut: null,
          feeWei: null,
        };
      }
      if (decoded.eventName === "ProtectedBuy") {
        const args = decoded.args as { amountOut: bigint; fee: bigint };
        return {
          allowed: true,
          refused: false,
          reason: null,
          reasonCode: null,
          hash: relayed.hash,
          sponsored: true,
          verdict,
          quote,
          amountOut: args.amountOut.toString(),
          feeWei: args.fee.toString(),
        };
      }
    } catch {
      // Ignore unrelated logs in the same receipt.
    }
  }

  return {
    allowed: false,
    refused: false,
    reason: "Transaction landed without a Refused or ProtectedBuy event",
    reasonCode: null,
    hash: relayed.hash,
    sponsored: true,
    verdict,
    quote,
    amountOut: null,
    feeWei: null,
  };
}
