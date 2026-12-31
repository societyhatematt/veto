import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  encodeAbiParameters,
  keccak256,
  type Address,
  type Hex,
} from "viem";
import { toBytes } from "viem";
import { CHAIN_ID } from "./config";
import { OWNER_ACTIONS } from "./abi";

export const OWNER_DOMAIN = keccak256(toBytes("VETO_OWNER_V1"));
export const BUY_DOMAIN = keccak256(toBytes("VETO_BUY_V1"));

export type OwnerKeys = {
  ownerSeed: Hex;
  ownerPublicKey: Hex;
  backupSeed: Hex;
  backupPublicKey: Hex;
};

function toHex(bytes: Uint8Array): Hex {
  return ("0x" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("")) as Hex;
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function hashPublicKey(publicKeyHex: string): Hex {
  return keccak256(publicKeyHex as Hex);
}

export function generateOwnerKeys(): OwnerKeys {
  const ownerSeed = crypto.getRandomValues(new Uint8Array(32));
  const backupSeed = crypto.getRandomValues(new Uint8Array(32));
  const owner = ml_dsa65.keygen(ownerSeed);
  const backup = ml_dsa65.keygen(backupSeed);
  const keys = {
    ownerSeed: toHex(ownerSeed),
    ownerPublicKey: toHex(owner.publicKey),
    backupSeed: toHex(backupSeed),
    backupPublicKey: toHex(backup.publicKey),
  };
  owner.secretKey.fill(0);
  backup.secretKey.fill(0);
  ownerSeed.fill(0);
  backupSeed.fill(0);
  return keys;
}

export function publicKeyFromSeed(seedHex: string): Hex {
  const keys = ml_dsa65.keygen(fromHex(seedHex));
  const pub = toHex(keys.publicKey);
  keys.secretKey.fill(0);
  return pub;
}

export function ownerDigest(
  account: Address,
  action: number,
  paramsHash: Hex,
  nonce: bigint,
  expiry: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "uint8" },
        { type: "bytes32" },
        { type: "uint256" },
        { type: "uint64" },
      ],
      [OWNER_DOMAIN, BigInt(CHAIN_ID), account, action, paramsHash, nonce, expiry],
    ),
  );
}

export function hashVerdict(verdict: {
  chainId: number;
  account: string;
  token: string;
  status: number;
  expiry: number;
  sourcesHash: string;
}): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "uint256" },
        { type: "address" },
        { type: "address" },
        { type: "uint8" },
        { type: "uint64" },
        { type: "bytes32" },
      ],
      [
        BigInt(verdict.chainId),
        verdict.account as Address,
        verdict.token as Address,
        verdict.status,
        BigInt(verdict.expiry),
        verdict.sourcesHash as Hex,
      ],
    ),
  );
}

export function buyDigest(
  account: Address,
  sessionKey: Address,
  token: Address,
  amountIn: bigint,
  minOut: bigint,
  nonce: bigint,
  expiry: bigint,
  verdictHash: Hex,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "address" },
        { type: "address" },
        { type: "uint256" },
        { type: "uint256" },
        { type: "uint256" },
        { type: "uint64" },
        { type: "bytes32" },
      ],
      [BUY_DOMAIN, BigInt(CHAIN_ID), account, sessionKey, token, amountIn, minOut, nonce, expiry, verdictHash],
    ),
  );
}

export function loosenParamsHash(
  newMaxBuy: bigint,
  newDailyCap: bigint,
  newSmallWithdrawCap: bigint,
  tokensToAdd: Address[],
  routersToAdd: Address[],
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "uint256" },
        { type: "uint256" },
        { type: "uint256" },
        { type: "address[]" },
        { type: "address[]" },
      ],
      [newMaxBuy, newDailyCap, newSmallWithdrawCap, tokensToAdd, routersToAdd],
    ),
  );
}

export function addSessionParamsHash(
  key: Address,
  sessionExpiry: bigint,
  canBuy: boolean,
  canGuard: boolean,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "uint64" }, { type: "bool" }, { type: "bool" }],
      [key, sessionExpiry, canBuy, canGuard],
    ),
  );
}

export function withdrawParamsHash(to: Address, amount: bigint): Hex {
  return keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [to, amount]));
}

export function cancelParamsHash(kind: number): Hex {
  return encodeAbiParameters([{ type: "uint256" }], [BigInt(kind)]);
}

export function signOwnerAction(seedHex: string, digest: Hex): { publicKey: Hex; signature: Hex } {
  const keys = ml_dsa65.keygen(fromHex(seedHex));
  const signature = ml_dsa65.sign(fromHex(digest), keys.secretKey);
  const publicKey = toHex(keys.publicKey);
  const sig = toHex(signature);
  keys.secretKey.fill(0);
  return { publicKey, signature: sig };
}

export { OWNER_ACTIONS };
