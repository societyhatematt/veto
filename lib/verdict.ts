import { keccak256, toBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CHAIN_ID, DEAD, ROUTER, V2_FACTORY, WOKB } from "./config";
import { decodeUint, ethCall, padAddress, rpc } from "./rpc";
import { HONEYPOT_SIM_BYTECODE } from "./honeypot-bytecode";
import { sql } from "./db";

export type LineStatus = "pass" | "caution" | "fail" | "unknown";

export type VerdictLine = {
  key: string;
  label: string;
  value: string;
  status: LineStatus;
  source: string;
};

export type SignedVerdict = {
  token: string;
  symbol: string;
  name: string;
  account: string;
  chainId: number;
  status: 0 | 1 | 2;
  statusLabel: "PASS" | "CAUTION" | "NO";
  expiry: number;
  issuedAt: number;
  sourcesHash: Hex;
  lines: VerdictLine[];
  hardFails: string[];
  cautions: string[];
  decimals: number | null;
  riskScore: number;
  quote: {
    amountInOkb: string;
    directOut: string | null;
    routedOut: string | null;
    directOutTokens: string | null;
    routedOutTokens: string | null;
    feeBps: number;
    decimals: number | null;
  } | null;
  signature: Hex | null;
  signer: string | null;
  demoSigner: boolean;
  digest: Hex;
};

const SIM = "0x00000000000000000000000000000000000000aa";
const VERDICT_DOMAIN = keccak256(toBytes("VETO_VERDICT_V1"));

function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value);
}

async function safeCall(to: string, data: string): Promise<string | null> {
  try {
    return await ethCall(to, data);
  } catch {
    return null;
  }
}

async function codeOf(address: string): Promise<string> {
  try {
    return await rpc<string>("eth_getCode", [address, "latest"]);
  } catch {
    return "0x";
  }
}

function hasSelector(code: string, selector: string): boolean {
  return code.toLowerCase().includes(selector.toLowerCase());
}

async function readOwner(token: string): Promise<string | null> {
  const raw = await safeCall(token, "0x8da5cb5b");
  if (!raw || raw === "0x" || raw.length < 66) return null;
  return ("0x" + raw.slice(-40)).toLowerCase();
}

export class VerdictInputError extends Error {
  status = 400;
}

function decodeAbiString(raw: string | null): string | null {
  if (!raw || raw === "0x") return null;
  const clean = raw.startsWith("0x") ? raw.slice(2) : raw;
  try {
    if (clean.length === 64) {
      const text = Buffer.from(clean, "hex").toString("utf8").replace(/\0/g, "").trim();
      return text || null;
    }
    if (clean.length < 128) return null;
    const len = Number(decodeUint(raw, 1));
    if (!Number.isFinite(len) || len <= 0 || len > 128) return null;
    const bytes = clean.slice(128, 128 + len * 2);
    const text = Buffer.from(bytes, "hex").toString("utf8").replace(/\0/g, "").trim();
    return text || null;
  } catch {
    return null;
  }
}

async function readSymbol(token: string): Promise<{ symbol: string; name: string; decimals: number | null }> {
  const symbol = decodeAbiString(await safeCall(token, "0x95d89b41"));
  const name = decodeAbiString(await safeCall(token, "0x06fdde03"));
  const decimalsRaw = await safeCall(token, "0x313ce567");
  const decimals = decimalsRaw && decimalsRaw !== "0x" ? Number(decodeUint(decimalsRaw)) : null;
  return {
    symbol: symbol ?? "symbol unavailable",
    name: name ?? symbol ?? "name unavailable",
    decimals: decimals !== null && decimals >= 0 && decimals <= 36 ? decimals : null,
  };
}

function formatTokenAmount(raw: string | null, decimals: number | null): string | null {
  if (raw == null || decimals == null) return null;
  const value = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac.slice(0, 6)}` : whole.toString();
}

function riskScore(hardFails: string[], cautions: string[], unknownCount: number): number {
  const score = 100 - hardFails.length * 25 - cautions.length * 8 - unknownCount * 3;
  return Math.max(0, Math.min(100, score));
}

async function gecko(token: string): Promise<{
  holders: number | null;
  top10: number | null;
  liquidity: number | null;
  poolAgeHours: number | null;
  pool: string | null;
}> {
  const empty = { holders: null, top10: null, liquidity: null, poolAgeHours: null, pool: null };
  try {
    const infoRes = await fetch(`https://api.geckoterminal.com/api/v2/networks/x-layer/tokens/${token}/info`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    const tokenRes = await fetch(`https://api.geckoterminal.com/api/v2/networks/x-layer/tokens/${token}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!infoRes.ok && !tokenRes.ok) return empty;
    const info = infoRes.ok ? await infoRes.json() : null;
    const tok = tokenRes.ok ? await tokenRes.json() : null;
    const holders = info?.data?.attributes?.holders?.count ?? null;
    const top10Raw = info?.data?.attributes?.holders?.distribution_percentage?.top_10;
    const top10 = top10Raw != null ? Number(top10Raw) : null;
    const poolId: string | undefined = tok?.data?.relationships?.top_pools?.data?.[0]?.id;
    const pool = poolId?.includes("_") ? poolId.split("_").slice(1).join("_") : null;
    let liquidity: number | null = null;
    let poolAgeHours: number | null = null;
    if (pool && /^0x[0-9a-fA-F]+$/.test(pool)) {
      const poolRes = await fetch(`https://api.geckoterminal.com/api/v2/networks/x-layer/pools/${pool}`, {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      if (poolRes.ok) {
        const poolJson = await poolRes.json();
        const attrs = poolJson?.data?.attributes;
        liquidity = attrs?.reserve_in_usd != null ? Number(attrs.reserve_in_usd) : null;
        if (attrs?.pool_created_at) {
          poolAgeHours = (Date.now() - new Date(attrs.pool_created_at).getTime()) / 36e5;
        }
      }
    }
    return { holders, top10, liquidity, poolAgeHours, pool };
  } catch {
    return empty;
  }
}

async function goplus(token: string): Promise<Record<string, string> | null> {
  try {
    const res = await fetch(
      `https://api.gopluslabs.io/api/v1/token_security/196?contract_addresses=${token}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    const json = await res.json();
    return json?.result?.[token.toLowerCase()] ?? json?.result?.[token] ?? null;
  } catch {
    return null;
  }
}

async function lpLock(token: string): Promise<{ pair: string | null; lockedPct: number | null }> {
  const raw = await safeCall(V2_FACTORY, "0xe6a43905" + padAddress(token) + padAddress(WOKB));
  if (!raw || raw === "0x") return { pair: null, lockedPct: null };
  const pair = ("0x" + raw.slice(-40)).toLowerCase();
  if (pair === "0x0000000000000000000000000000000000000000") return { pair: null, lockedPct: null };
  const supplyRaw = await safeCall(pair, "0x18160ddd");
  const deadRaw = await safeCall(pair, "0x70a08231" + padAddress(DEAD));
  const zeroRaw = await safeCall(pair, "0x70a08231" + padAddress("0x0000000000000000000000000000000000000000"));
  if (!supplyRaw) return { pair, lockedPct: null };
  const supply = decodeUint(supplyRaw);
  if (supply === 0n) return { pair, lockedPct: 0 };
  const locked = decodeUint(deadRaw || "0x0") + decodeUint(zeroRaw || "0x0");
  return { pair, lockedPct: Number((locked * 10000n) / supply) / 100 };
}

async function simulate(token: string): Promise<{
  ok: boolean;
  sold: boolean;
  lossPct: number | null;
  detail: string;
}> {
  const amount = 10n ** 16n;
  const data =
    "0xdd8e5ec9" +
    padAddress(ROUTER) +
    padAddress(token) +
    amount.toString(16).padStart(64, "0");
  try {
    const result = await ethCall(
      SIM,
      data,
      { [SIM]: { code: HONEYPOT_SIM_BYTECODE, balance: "0x" + (10n ** 17n).toString(16) } },
    );
    if (!result || result === "0x" || result.length < 194) {
      return { ok: false, sold: false, lossPct: null, detail: "simulation returned no result" };
    }
    const bought = decodeUint(result, 0);
    const back = decodeUint(result, 1);
    const sold = decodeUint(result, 2) === 1n;
    if (bought === 0n) return { ok: false, sold: false, lossPct: null, detail: "buy returned zero tokens" };
    const lossPct = Number(((amount - back) * 10000n) / amount) / 100;
    return { ok: true, sold, lossPct, detail: sold ? `sold, round trip ${lossPct.toFixed(2)}%` : "sell failed" };
  } catch (error) {
    return { ok: false, sold: false, lossPct: null, detail: error instanceof Error ? error.message : "simulation failed" };
  }
}

async function quote(token: string, feeBps: number, decimals: number | null): Promise<SignedVerdict["quote"]> {
  const amount = 10n ** 16n;
  const path = padAddress(WOKB) + padAddress(token);
  const encode = (amt: bigint) =>
    "0xd06ca61f" + amt.toString(16).padStart(64, "0") + (64).toString(16).padStart(64, "0") + (2).toString(16).padStart(64, "0") + path;
  const direct = await safeCall(ROUTER, encode(amount));
  const fee = (amount * BigInt(feeBps)) / 10000n;
  const routed = await safeCall(ROUTER, encode(amount - fee));
  const outOf = (raw: string | null) => {
    if (!raw || raw.length < 194) return null;
    return decodeUint(raw, 3).toString();
  };
  const directOut = outOf(direct);
  const routedOut = outOf(routed);
  return {
    amountInOkb: "0.01",
    directOut,
    routedOut,
    directOutTokens: formatTokenAmount(directOut, decimals),
    routedOutTokens: formatTokenAmount(routedOut, decimals),
    feeBps,
    decimals,
  };
}

function encodeVerdict(v: {
  chainId: number;
  account: string;
  token: string;
  status: number;
  expiry: number;
  sourcesHash: string;
}): Hex {
  // Matches VetoAccount.verdictDigest: keccak256(abi.encode(domain, chainId, account, token, status, expiry, sourcesHash))
  const word = (hex: string) => hex.replace(/^0x/, "").padStart(64, "0");
  const addr = (a: string) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const encoded =
    "0x" +
    word(VERDICT_DOMAIN) +
    word(v.chainId.toString(16)) +
    addr(v.account) +
    addr(v.token) +
    word(v.status.toString(16)) +
    word(v.expiry.toString(16)) +
    word(v.sourcesHash);
  return keccak256(encoded as Hex);
}

async function signerAccount() {
  const key = process.env.VERDICT_SIGNER_PRIVATE_KEY?.trim();
  if (key && /^0x[0-9a-fA-F]{64}$/.test(key)) {
    return { account: privateKeyToAccount(key as Hex), demo: false };
  }
  // Demo signer lives only in this process. It is not registered on a factory until deploy.
  const cached = globalThis as unknown as { demoVerdictKey?: Hex };
  if (!cached.demoVerdictKey) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    cached.demoVerdictKey = ("0x" + Buffer.from(bytes).toString("hex")) as Hex;
  }
  return { account: privateKeyToAccount(cached.demoVerdictKey), demo: true };
}

export async function buildVerdict(tokenInput: string, accountInput?: string): Promise<SignedVerdict> {
  const token = tokenInput.trim();
  if (!isAddress(token)) throw new VerdictInputError("Token must be a 20-byte address");
  const account = accountInput && isAddress(accountInput) ? accountInput : "0x0000000000000000000000000000000000000000";

  const code = await codeOf(token);
  if (code === "0x" || code === "0x0") {
    throw new VerdictInputError("Token address is not a contract on X Layer");
  }
  const lines: VerdictLine[] = [];
  const hardFails: string[] = [];
  const cautions: string[] = [];

  lines.push({ key: "code", label: "contract code", value: "YES", status: "pass", source: "rpc" });

  const { symbol, name, decimals } = await readSymbol(token);
  const owner = await readOwner(token);
  const ownerLive = owner !== null && owner !== "0x0000000000000000000000000000000000000000";
  const mintable = hasSelector(code, "40c10f19") || hasSelector(code, "a0712d68") || hasSelector(code, "4e6ec247");
  if (ownerLive && mintable) {
    hardFails.push("Mint function present and owner is not renounced");
    lines.push({ key: "mint", label: "mint authority", value: "OPEN", status: "fail", source: "onchain" });
  } else if (mintable) {
    cautions.push("Mint selector present, owner renounced or absent");
    lines.push({ key: "mint", label: "mint authority", value: "SELECTOR", status: "caution", source: "onchain" });
  } else {
    lines.push({ key: "mint", label: "mint authority", value: "NONE", status: "pass", source: "onchain" });
  }

  const freezable =
    hasSelector(code, "f9f92be4") || // blacklist(address)
    hasSelector(code, "44337ea1") ||
    hasSelector(code, "8456cb59") || // pause()
    hasSelector(code, "e4997dc5");
  const pausedRaw = await safeCall(token, "0x5c975abb");
  const paused = pausedRaw ? decodeUint(pausedRaw) === 1n : false;
  if (paused || (freezable && ownerLive)) {
    hardFails.push(paused ? "Token is paused" : "Freeze or blacklist function with a live owner");
    lines.push({
      key: "freeze",
      label: "freeze function",
      value: paused ? "PAUSED" : "YES",
      status: "fail",
      source: "onchain",
    });
  } else if (freezable) {
    cautions.push("Freeze selector present");
    lines.push({ key: "freeze", label: "freeze function", value: "SELECTOR", status: "caution", source: "onchain" });
  } else {
    lines.push({ key: "freeze", label: "freeze function", value: "NO", status: "pass", source: "onchain" });
  }

  const lp = await lpLock(token);
  if (lp.pair && lp.lockedPct !== null && lp.lockedPct < 50) {
    hardFails.push(`LP locked or burned share is ${lp.lockedPct.toFixed(1)}%`);
    lines.push({ key: "lp", label: "LP locked", value: "NO", status: "fail", source: "onchain" });
  } else if (lp.pair && lp.lockedPct !== null) {
    lines.push({
      key: "lp",
      label: "LP locked",
      value: `${lp.lockedPct.toFixed(0)}%`,
      status: "pass",
      source: "onchain",
    });
  } else {
    cautions.push("No Uniswap v2 WOKB pair found");
    lines.push({ key: "lp", label: "LP locked", value: "NO PAIR", status: "caution", source: "onchain" });
  }

  const sim = await simulate(token);
  if (!sim.ok || !sim.sold || (sim.lossPct !== null && sim.lossPct > 25)) {
    hardFails.push(sim.sold ? `Sell tax or round-trip loss ${sim.lossPct?.toFixed(1)}%` : "Sell simulation failed");
    lines.push({ key: "sell", label: "sell simulation", value: "FAILS", status: "fail", source: "sim" });
  } else {
    lines.push({
      key: "sell",
      label: "sell simulation",
      value: "OK",
      status: sim.lossPct !== null && sim.lossPct > 8 ? "caution" : "pass",
      source: "sim",
    });
    if (sim.lossPct !== null && sim.lossPct > 8) cautions.push(`Round-trip loss ${sim.lossPct.toFixed(1)}%`);
  }

  const gt = await gecko(token);
  if (gt.top10 !== null && gt.top10 >= 50) {
    cautions.push(`Top 10 holders own ${gt.top10.toFixed(1)}%`);
    lines.push({
      key: "holders",
      label: "top 10 holders",
      value: `${gt.top10.toFixed(0)}%`,
      status: "caution",
      source: "GeckoTerminal",
    });
  } else if (gt.top10 !== null) {
    lines.push({
      key: "holders",
      label: "top 10 holders",
      value: `${gt.top10.toFixed(0)}%`,
      status: "pass",
      source: "GeckoTerminal",
    });
  } else {
    lines.push({ key: "holders", label: "top 10 holders", value: "—", status: "unknown", source: "GeckoTerminal" });
  }

  if (gt.poolAgeHours !== null && gt.poolAgeHours < 24) {
    cautions.push("Pool is younger than 24 hours");
    lines.push({ key: "age", label: "pool age", value: `${gt.poolAgeHours.toFixed(1)}h`, status: "caution", source: "GeckoTerminal" });
  } else if (gt.poolAgeHours !== null) {
    lines.push({
      key: "age",
      label: "pool age",
      value: `${Math.round(gt.poolAgeHours)}h`,
      status: "pass",
      source: "GeckoTerminal",
    });
  }

  if (gt.liquidity !== null && gt.liquidity < 5000) {
    cautions.push("Pool liquidity under $5,000");
    lines.push({ key: "liq", label: "liquidity", value: `$${Math.round(gt.liquidity)}`, status: "caution", source: "GeckoTerminal" });
  } else if (gt.liquidity !== null) {
    lines.push({
      key: "liq",
      label: "liquidity",
      value: `$${Math.round(gt.liquidity).toLocaleString("en-US")}`,
      status: "pass",
      source: "GeckoTerminal",
    });
  }

  const gp = await goplus(token);
  if (gp) {
    const flags = [
      gp.is_honeypot === "1" ? "honeypot" : null,
      gp.is_mintable === "1" ? "mintable" : null,
      gp.transfer_pausable === "1" ? "pausable" : null,
      gp.is_blacklisted === "1" ? "blacklist" : null,
    ].filter(Boolean);
    lines.push({
      key: "goplus",
      label: "GoPlus flags",
      value: flags.length ? flags.join(", ") : "none",
      status: flags.length ? "caution" : "pass",
      source: "GoPlus",
    });
    if (flags.length) cautions.push(`GoPlus reports ${flags.join(", ")} (partial on X Layer)`);
  } else {
    lines.push({ key: "goplus", label: "GoPlus flags", value: "unavailable", status: "unknown", source: "GoPlus" });
  }

  const proxy = code.toLowerCase().includes("363d3d373d3d3d363d73");
  lines.push({
    key: "proxy",
    label: "minimal proxy",
    value: proxy ? "YES" : "NO",
    status: proxy ? "caution" : "pass",
    source: "onchain",
  });
  if (proxy) cautions.push("EIP-1167 minimal proxy");

  const status: 0 | 1 | 2 = hardFails.length ? 2 : cautions.length ? 1 : 0;
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiry = issuedAt + 15 * 60;
  const sourcesHash = keccak256(toBytes(lines.map((l) => `${l.key}:${l.value}:${l.source}`).join("|")));
  const digest = encodeVerdict({ chainId: CHAIN_ID, account, token, status, expiry, sourcesHash });
  const { account: signer, demo } = await signerAccount();
  const signature = await signer.signMessage({ message: { raw: digest } });

  const feeBps = Number(process.env.FEE_BPS || 30);
  const q = await quote(token, feeBps, decimals);
  const unknownCount = lines.filter((line) => line.status === "unknown").length;

  await sql("insert into verdict_log (token, status) values ($1, $2)", [token.toLowerCase(), status === 2 ? "NO" : status === 1 ? "CAUTION" : "PASS"]).catch(() => undefined);

  return {
    token: token.toLowerCase(),
    symbol,
    name,
    decimals,
    riskScore: riskScore(hardFails, cautions, unknownCount),
    account: account.toLowerCase(),
    chainId: CHAIN_ID,
    status,
    statusLabel: status === 2 ? "NO" : status === 1 ? "CAUTION" : "PASS",
    expiry,
    issuedAt,
    sourcesHash,
    lines,
    hardFails,
    cautions,
    quote: q,
    signature,
    signer: signer.address,
    demoSigner: demo,
    digest,
  };
}

export async function buyersProtectedToday(): Promise<number | null> {
  try {
    const rows = await sql<{ n: string }>(
      "select count(*)::text as n from verdict_log where created_at >= date_trunc('day', now()) and status <> 'NO'",
    );
    return Number(rows[0]?.n ?? 0);
  } catch {
    return null;
  }
}
