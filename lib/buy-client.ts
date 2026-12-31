import { encodeFunctionData, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ACCOUNT_ABI } from "./abi";
import { buyDigest, hashVerdict } from "./pq";
import { signDigest, type Eip1193 } from "./wallet";

export type ClientVerdict = {
  chainId: number;
  account: string;
  token: string;
  status: number;
  expiry: number;
  sourcesHash: Hex;
  signature: Hex | null;
};

export async function encodeSignedBuy(input: {
  account: Address;
  sessionAddress: Address;
  sessionPrivateKey?: Hex;
  provider?: Eip1193;
  token: Address;
  amountIn: bigint;
  minOut: bigint;
  nonce: bigint;
  expiry: bigint;
  verdict: ClientVerdict;
}): Promise<Hex> {
  if (!input.verdict.signature) throw new Error("Verdict is missing a signature");
  const digest = buyDigest(
    input.account,
    input.sessionAddress,
    input.token,
    input.amountIn,
    input.minOut,
    input.nonce,
    input.expiry,
    hashVerdict(input.verdict),
  );
  let sessionSig: Hex;
  if (input.sessionPrivateKey) {
    sessionSig = await privateKeyToAccount(input.sessionPrivateKey).signMessage({ message: { raw: digest } });
  } else if (input.provider) {
    sessionSig = (await signDigest(input.provider, input.sessionAddress, digest)) as Hex;
  } else {
    throw new Error("No session key is available to sign this buy");
  }

  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "buyWithSig",
    args: [
      input.sessionAddress,
      input.token,
      input.amountIn,
      input.minOut,
      input.expiry,
      input.nonce,
      {
        chainId: BigInt(input.verdict.chainId),
        account: input.account,
        token: input.token,
        status: input.verdict.status,
        expiry: BigInt(input.verdict.expiry),
        sourcesHash: input.verdict.sourcesHash,
      },
      input.verdict.signature,
      sessionSig,
    ],
  });
}

export function encodeDirectBuy(input: {
  account: Address;
  token: Address;
  amountIn: bigint;
  minOut: bigint;
  expiry: bigint;
  verdict: ClientVerdict;
}): Hex {
  if (!input.verdict.signature) throw new Error("Verdict is missing a signature");
  return encodeFunctionData({
    abi: ACCOUNT_ABI,
    functionName: "buy",
    args: [
      input.token,
      input.amountIn,
      input.minOut,
      input.expiry,
      {
        chainId: BigInt(input.verdict.chainId),
        account: input.account,
        token: input.token,
        status: input.verdict.status,
        expiry: BigInt(input.verdict.expiry),
        sourcesHash: input.verdict.sourcesHash,
      },
      input.verdict.signature,
    ],
  });
}
