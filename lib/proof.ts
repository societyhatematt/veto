import { deployBlock, factoryAddress } from "./config";
import { rpc } from "./rpc";

export type ProofStats = {
  live: boolean;
  pqOwnerTx: number | null;
  refusals: number | null;
  protectedSwaps: number | null;
  feesWei: string | null;
  note: string;
};

async function topic(sig: string): Promise<string> {
  const { keccak256, toBytes } = await import("viem");
  return keccak256(toBytes(sig));
}

export async function readProof(): Promise<ProofStats> {
  const factory = factoryAddress();
  const fromBlock = deployBlock();
  if (!factory || fromBlock === null) {
    return {
      live: false,
      pqOwnerTx: null,
      refusals: null,
      protectedSwaps: null,
      feesWei: null,
      note: "Contracts are not deployed yet. Counts stay blank until live logs exist.",
    };
  }

  try {
    const refusedTopic = await topic("Refused(address,address,address,uint256,uint8)");
    const buyTopic = await topic("ProtectedBuy(address,address,address,uint256,uint256,uint256,uint8)");
    const ownerTopic = await topic("PendingProposed(uint8,uint64)");
    const latest = Number(await rpc<string>("eth_blockNumber", []));
    const chunk = 4_000;
    let refusals = 0;
    let swaps = 0;
    let ownerActions = 0;
    let fees = 0n;
    // Cap the scan so a public page cannot walk unbounded history in one request.
    const startAt = Math.max(fromBlock, latest - 200_000);
    for (let start = startAt; start <= latest; start += chunk) {
      const end = Math.min(latest, start + chunk - 1);
      const range = { fromBlock: "0x" + start.toString(16), toBlock: "0x" + end.toString(16) };
      const [refusedLogs, buyLogs, ownerLogs] = await Promise.all([
        rpc<Array<{ data: string }>>("eth_getLogs", [{ ...range, topics: [refusedTopic] }]),
        rpc<Array<{ data: string }>>("eth_getLogs", [{ ...range, topics: [buyTopic] }]),
        rpc<Array<{ data: string }>>("eth_getLogs", [{ ...range, topics: [ownerTopic] }]),
      ]);
      refusals += refusedLogs.length;
      swaps += buyLogs.length;
      ownerActions += ownerLogs.length;
      for (const log of buyLogs) {
        const feeWord = log.data.slice(2 + 64, 2 + 128);
        if (feeWord) fees += BigInt("0x" + feeWord);
      }
    }
    return {
      live: true,
      pqOwnerTx: ownerActions,
      refusals,
      protectedSwaps: swaps,
      feesWei: fees.toString(),
      note: "Read live from X Layer logs.",
    };
  } catch (error) {
    return {
      live: false,
      pqOwnerTx: null,
      refusals: null,
      protectedSwaps: null,
      feesWei: null,
      note: error instanceof Error ? error.message : "Could not read chain logs",
    };
  }
}
