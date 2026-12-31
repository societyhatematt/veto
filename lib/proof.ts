import { AsyncLocalStorage } from "node:async_hooks";
import { unstable_cache } from "next/cache";
import { keccak256, toBytes } from "viem";
import { RPC_URL, deployBlock, factoryAddress } from "./config";

export const DAY_ONE_PROOF = [
  {
    label: "Day 1 PQ signature check",
    hash: "0x84d321d070390e9508241280b70959f6c2582394ae8e6e211235befa23f9151e",
    url: "https://www.oklink.com/xlayer/tx/0x84d321d070390e9508241280b70959f6c2582394ae8e6e211235befa23f9151e",
  },
  {
    label: "Day 1 protected swap",
    hash: "0x42bba6653c328ad9c166e4f249e557ecd1a14ab7ac214f4b146d2df900ef1fd3",
    url: "https://www.oklink.com/xlayer/tx/0x42bba6653c328ad9c166e4f249e557ecd1a14ab7ac214f4b146d2df900ef1fd3",
  },
];

export type ProofStats = {
  live: boolean;
  pqOwnerTx: number | null;
  refusals: number | null;
  protectedSwaps: number | null;
  feesWei: string | null;
  note: string;
  fromBlock?: number;
  scannedBlock?: number;
  latestBlock?: number;
  updatedAt?: string;
  dayOne: typeof DAY_ONE_PROOF;
};

type Counts = { refusals: number; swaps: number; ownerActions: number; fees: string };
type Log = { data: string; topics?: string[]; removed?: boolean };
type State = {
  counts: Counts;
  last: number;
  response: ProofStats | null;
  cachedAt: number;
  inflight: Promise<ProofStats> | null;
};

const REFUSED = keccak256(toBytes("Refused(address,address,address,uint256,uint8)")).toLowerCase();
const BUY = keccak256(toBytes("ProtectedBuy(address,address,address,uint256,uint256,uint256,uint8)")).toLowerCase();
const OWNER = keccak256(toBytes("PendingProposed(uint8,uint64)")).toLowerCase();

// X Layer's public RPC rejects eth_getLogs ranges larger than 100 blocks.
const CHUNK = 100;
const SEGMENT = 500;
const CONCURRENCY = 4;
const TTL_MS = 60_000;
const TIME_BUDGET_MS = 20_000;

const globalState = globalThis as unknown as { vetoProof?: Map<string, State> };
const states = (globalState.vetoProof ??= new Map<string, State>());
const deadlines = new AsyncLocalStorage<number>();

const zero = (): Counts => ({ refusals: 0, swaps: 0, ownerActions: 0, fees: "0" });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function merge(a: Counts, b: Counts): Counts {
  return {
    refusals: a.refusals + b.refusals,
    swaps: a.swaps + b.swaps,
    ownerActions: a.ownerActions + b.ownerActions,
    fees: (BigInt(a.fees) + BigInt(b.fees)).toString(),
  };
}

let active = 0;
const waiting: Array<() => void> = [];

async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= CONCURRENCY) await new Promise<void>((resolve) => waiting.push(resolve));
  else active++;
  try {
    return await fn();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

class Retryable extends Error {}

async function call<T>(method: string, params: unknown[]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await limited(async () => {
        let res: Response;
        try {
          res = await fetch(RPC_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
          });
        } catch (error) {
          throw new Retryable(error instanceof Error ? error.message : `RPC ${method} failed`);
        }
        if (!res.ok) {
          const message = `RPC ${method} HTTP ${res.status}`;
          if (res.status === 429 || res.status >= 500) throw new Retryable(message);
          throw new Error(message);
        }
        const json = (await res.json()) as { result?: T; error?: { message?: string } };
        if (json.error) {
          const message = json.error.message || `RPC ${method} failed`;
          if (/rate limit|too many|timeout|busy/i.test(message)) throw new Retryable(message);
          throw new Error(message);
        }
        if (json.result === undefined || json.result === null) throw new Error(`RPC ${method} returned no result`);
        return json.result;
      });
    } catch (error) {
      if (!(error instanceof Retryable) || attempt >= 3) throw error;
      await sleep(250 * 2 ** attempt + Math.floor(Math.random() * 150));
    }
  }
}

async function scanChunk(start: number, end: number): Promise<Counts> {
  const logs = await call<Log[]>("eth_getLogs", [
    { fromBlock: "0x" + start.toString(16), toBlock: "0x" + end.toString(16), topics: [[REFUSED, BUY, OWNER]] },
  ]);
  if (!Array.isArray(logs)) throw new Error("RPC eth_getLogs returned an invalid result");
  let refusals = 0;
  let swaps = 0;
  let ownerActions = 0;
  let fees = 0n;
  for (const log of logs) {
    if (log.removed) continue;
    const topic = log.topics?.[0]?.toLowerCase();
    if (topic === REFUSED) refusals++;
    else if (topic === OWNER) ownerActions++;
    else if (topic === BUY) {
      swaps++;
      const feeWord = log.data.slice(2 + 64, 2 + 128);
      if (feeWord) fees += BigInt("0x" + feeWord);
    }
  }
  return { refusals, swaps, ownerActions, fees: fees.toString() };
}

type ScanResult = { counts: Counts; last: number; error?: unknown };

function deadlineReached() {
  return Date.now() >= (deadlines.getStore() ?? Number.POSITIVE_INFINITY);
}

/** Scan inclusive blocks and return only the contiguous prefix that succeeded. */
async function scan(start: number, end: number): Promise<ScanResult> {
  let counts = zero();
  let last = start - 1;
  const width = CONCURRENCY * 2;
  for (let batch = start; batch <= end; batch += CHUNK * width) {
    if (deadlineReached()) return { counts, last, error: new Error("Proof scan is still catching up") };
    const requests: Array<{ start: number; end: number }> = [];
    for (let s = batch; s <= end && requests.length < width; s += CHUNK) {
      requests.push({ start: s, end: Math.min(end, s + CHUNK - 1) });
    }
    const results = await Promise.allSettled(requests.map((r) => scanChunk(r.start, r.end)));
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.status === "rejected") return { counts, last, error: result.reason };
      counts = merge(counts, result.value);
      last = requests[i].end;
    }
  }
  return { counts, last };
}

/**
 * Completed ranges are persisted in Next's data cache as a binary tree.
 * A cold instance reads a logarithmic number of ranges instead of rescanning
 * the entire history.
 */
async function loadCompleted(key: string, from: number, index: number, level: number): Promise<Counts> {
  if (level === 0) {
    const start = from + index * SEGMENT;
    const result = await scan(start, start + SEGMENT - 1);
    if (result.error) {
      partial.set(key, { index, result });
      throw result.error;
    }
    return result.counts;
  }
  const left = await sharedCompleted(key, from, index * 2, level - 1);
  const right = await sharedCompleted(key, from, index * 2 + 1, level - 1);
  return merge(left, right);
}

const partial = new Map<string, { index: number; result: ScanResult }>();
const sharedCompleted = unstable_cache(loadCompleted, ["veto-proof-ranges-v1"], { revalidate: false });

async function warmFromCache(key: string, from: number, latest: number, state: State): Promise<unknown> {
  const segments = Math.floor((latest - from + 1) / SEGMENT);
  let index = 0;
  while (index < segments) {
    let level = 0;
    while (index % 2 ** (level + 1) === 0 && index + 2 ** (level + 1) <= segments) level++;
    try {
      partial.delete(key);
      const counts = await sharedCompleted(key, from, index / 2 ** level, level);
      state.counts = merge(state.counts, counts);
      index += 2 ** level;
      state.last = from + index * SEGMENT - 1;
    } catch (error) {
      const rest = partial.get(key);
      if (rest && from + rest.index * SEGMENT === state.last + 1 && rest.result.last > state.last) {
        state.counts = merge(state.counts, rest.result.counts);
        state.last = rest.result.last;
      }
      return error;
    }
  }
  return undefined;
}

function empty(note: string): ProofStats {
  return {
    live: false,
    pqOwnerTx: null,
    refusals: null,
    protectedSwaps: null,
    feesWei: null,
    note,
    dayOne: DAY_ONE_PROOF,
  };
}

async function refresh(key: string, from: number, state: State): Promise<ProofStats> {
  const deadline = Date.now() + TIME_BUDGET_MS;
  return deadlines.run(deadline, async () => {
    try {
      const latest = Number(await call<string>("eth_blockNumber", []));
      let error: unknown;
      if (state.last === from - 1 && latest - from + 1 >= SEGMENT) {
        error = await warmFromCache(key, from, latest, state);
      }
      if (!error && state.last < latest) {
        const result = await scan(state.last + 1, latest);
        state.counts = merge(state.counts, result.counts);
        state.last = result.last;
        error = result.error;
      }
      if (error) throw error;
      const response: ProofStats = {
        live: true,
        pqOwnerTx: state.counts.ownerActions,
        refusals: state.counts.refusals,
        protectedSwaps: state.counts.swaps,
        feesWei: state.counts.fees,
        note: "Read live from X Layer logs.",
        fromBlock: from,
        scannedBlock: state.last,
        latestBlock: latest,
        updatedAt: new Date().toISOString(),
        dayOne: DAY_ONE_PROOF,
      };
      state.response = response;
      state.cachedAt = Date.now();
      return response;
    } catch (error) {
      if (state.response) {
        return {
          ...state.response,
          live: false,
          note: "X Layer did not return fresh logs. Showing the last complete count.",
        };
      }
      return {
        ...empty(error instanceof Error ? error.message : "Could not read chain logs"),
        fromBlock: from,
        scannedBlock: state.last >= from ? state.last : undefined,
      };
    }
  });
}

export async function readProof(): Promise<ProofStats> {
  const factory = factoryAddress();
  const from = deployBlock();
  if (!factory || from === null) {
    return empty("Contracts are not deployed yet. Counts stay blank until live logs exist.");
  }
  const key = `${factory.toLowerCase()}:${from}`;
  let state = states.get(key);
  if (!state) {
    state = { counts: zero(), last: from - 1, response: null, cachedAt: 0, inflight: null };
    states.set(key, state);
  }
  if (state.response && Date.now() - state.cachedAt < TTL_MS) return state.response;
  if (state.inflight) return state.inflight;
  const current = state;
  current.inflight = refresh(key, from, current).finally(() => {
    current.inflight = null;
  });
  return current.inflight;
}
