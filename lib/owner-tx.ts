import { encodeFunctionData, type Address, type Hex } from "viem";
import { ACCOUNT_ABI, OWNER_ACTIONS } from "./abi";
import {
  addSessionParamsHash,
  cancelParamsHash,
  loosenParamsHash,
  ownerDigest,
  signOwnerAction,
  withdrawParamsHash,
} from "./pq";

const OWNER_TTL = 60 * 60;

function expiryNow(): bigint {
  return BigInt(Math.floor(Date.now() / 1000) + OWNER_TTL);
}

function sign(
  seed: string,
  account: Address,
  action: number,
  paramsHash: Hex,
  nonce: bigint,
): { publicKey: Hex; signature: Hex; expiry: bigint } {
  const expiry = expiryNow();
  const digest = ownerDigest(account, action, paramsHash, nonce, expiry);
  const signed = signOwnerAction(seed, digest);
  return { ...signed, expiry };
}

export function encodeAddSession(
  seed: string,
  account: Address,
  nonce: bigint,
  key: Address,
  sessionExpiry: bigint,
  canBuy: boolean,
  canGuard: boolean,
): Hex {
  const signed = sign(seed, account, OWNER_ACTIONS.ADD_SESSION, addSessionParamsHash(key, sessionExpiry, canBuy, canGuard), nonce);
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "addSession",
    args: [signed.publicKey, signed.signature, signed.expiry, key, sessionExpiry, canBuy, canGuard],
  });
}

export function encodeLoosen(
  seed: string,
  account: Address,
  nonce: bigint,
  newMaxBuy: bigint,
  newDailyCap: bigint,
  newSmallWithdrawCap: bigint,
  tokensToAdd: Address[],
  routersToAdd: Address[],
): Hex {
  const signed = sign(
    seed,
    account,
    OWNER_ACTIONS.LOOSEN,
    loosenParamsHash(newMaxBuy, newDailyCap, newSmallWithdrawCap, tokensToAdd, routersToAdd),
    nonce,
  );
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "proposeLoosen",
    args: [
      signed.publicKey,
      signed.signature,
      signed.expiry,
      newMaxBuy,
      newDailyCap,
      newSmallWithdrawCap,
      tokensToAdd,
      routersToAdd,
    ],
  });
}

export function encodeSmallWithdraw(seed: string, account: Address, nonce: bigint, to: Address, amount: bigint): Hex {
  const signed = sign(seed, account, OWNER_ACTIONS.SMALL_WITHDRAW, withdrawParamsHash(to, amount), nonce);
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "smallWithdraw",
    args: [signed.publicKey, signed.signature, signed.expiry, to, amount],
  });
}

export function encodeLargeWithdraw(seed: string, account: Address, nonce: bigint, to: Address, amount: bigint): Hex {
  const signed = sign(seed, account, OWNER_ACTIONS.LARGE_WITHDRAW, withdrawParamsHash(to, amount), nonce);
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "proposeLargeWithdraw",
    args: [signed.publicKey, signed.signature, signed.expiry, to, amount],
  });
}

export function encodeCancel(seed: string, account: Address, nonce: bigint, kind: number): Hex {
  const signed = sign(seed, account, OWNER_ACTIONS.CANCEL, cancelParamsHash(kind), nonce);
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "cancelPending",
    args: [signed.publicKey, signed.signature, signed.expiry],
  });
}

export function encodeUnfreeze(seed: string, account: Address, nonce: bigint): Hex {
  const signed = sign(seed, account, OWNER_ACTIONS.UNFREEZE, ("0x" + "00".repeat(32)) as Hex, nonce);
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "proposeUnfreeze",
    args: [signed.publicKey, signed.signature, signed.expiry],
  });
}
