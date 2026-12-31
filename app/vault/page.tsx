"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  encodeFunctionData,
  formatEther,
  parseEther,
  type Address,
  type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { Logo } from "@/components/Logo";
import { ACCOUNT_ABI } from "@/lib/abi";
import { encodeDirectBuy, encodeSignedBuy } from "@/lib/buy-client";
import { waitForReceipt } from "@/lib/client-rpc";
import {
  loadOwnerSeed,
  loadPhoneSession,
  loadVault,
  saveOwnerSeeds,
  savePhoneSession,
  saveVault,
  type LocalVault,
  type PhoneSession,
} from "@/lib/local-vault";
import {
  encodeAddSession,
  encodeCancel,
  encodeLargeWithdraw,
  encodeLoosen,
  encodeSmallWithdraw,
  encodeUnfreeze,
} from "@/lib/owner-tx";
import { hashPublicKey, publicKeyFromSeed } from "@/lib/pq";
import { PENDING_KINDS } from "@/lib/reasons";
import { connectWallet, sendTransaction, type Eip1193 } from "@/lib/wallet";
import { TxLink } from "@/components/TxLink";
import { Disclaimer } from "@/components/Disclaimer";

type VaultState = {
  account: string;
  balanceWei: string;
  ownerNonce: number;
  frozen: boolean;
  maxBuy: string;
  dailySpendCap: string;
  smallWithdrawCap: string;
  spentToday: string;
  withdrawnToday: string;
  pendingKind: number;
  pendingExecuteAfter: number;
  tokens: string[];
  sessions: Array<{ address: string; expiry: number; nonce: number; canBuy: boolean; canGuard: boolean; active: boolean }>;
};

type ActivityItem = {
  kind: string;
  title: string;
  detail: string;
  txHash: string;
  url: string;
  fallbackUrl: string;
  summary: string;
};

type Quote = {
  feeBps: number;
  feeWei: string;
  amountInOkb?: string;
  routedOut: string | null;
  directOutTokens: string | null;
  routedOutTokens: string | null;
};

function okb(wei: string | bigint | undefined) {
  if (wei === undefined) return "—";
  return formatEther(typeof wei === "bigint" ? wei : BigInt(wei));
}

function short(value: string) {
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export default function VaultPage() {
  const [provider, setProvider] = useState<Eip1193 | null>(null);
  const [wallet, setWallet] = useState("");
  const [local, setLocal] = useState<LocalVault | null>(null);
  const [vault, setVault] = useState<VaultState | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [phone, setPhone] = useState<PhoneSession | null>(null);
  const [ownerReady, setOwnerReady] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [deposit, setDeposit] = useState("0.02");
  const [buyToken, setBuyToken] = useState("0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb");
  const [buyAmount, setBuyAmount] = useState("0.005");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [tightenMax, setTightenMax] = useState("");
  const [tightenDaily, setTightenDaily] = useState("");
  const [tightenSmall, setTightenSmall] = useState("");
  const [loosenMax, setLoosenMax] = useState("");
  const [loosenDaily, setLoosenDaily] = useState("");
  const [loosenSmall, setLoosenSmall] = useState("");
  const [addToken, setAddToken] = useState("");
  const [withdrawTo, setWithdrawTo] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("0.01");
  const [linkInfo, setLinkInfo] = useState<{ code: string; sessionAddress: string; sessionExpiry: number; command: string } | null>(null);
  const [lookup, setLookup] = useState("");
  const [readOnly, setReadOnly] = useState(false);

  const refresh = useCallback(async (address: string, fromBlock?: number) => {
    const vaultRes = await fetch(`/api/vault?account=${address}`);
    const vaultJson = await vaultRes.json();
    if (!vaultRes.ok) throw new Error(vaultJson.error || "Could not read vault");
    setVault(vaultJson);
    const activityRes = await fetch(`/api/activity?account=${address}${fromBlock ? `&fromBlock=${fromBlock}` : ""}`);
    const activityJson = await activityRes.json();
    if (activityRes.ok) setActivity(activityJson.items ?? []);
  }, []);

  useEffect(() => {
    const stored = loadVault();
    setPhone(loadPhoneSession());
    setOwnerReady(Boolean(loadOwnerSeed()));
    const query = new URLSearchParams(window.location.search).get("address")?.trim() ?? "";
    if (/^0x[0-9a-fA-F]{40}$/.test(query)) {
      const next = {
        address: query.toLowerCase(),
        createdBlock: 0,
        creator: "",
        ownerPublicKey: "",
        backupPublicKey: "",
        ownerKeyHash: "",
        backupKeyHash: "",
      };
      setLocal(next);
      setReadOnly(true);
      refresh(next.address).catch((err) => setError(err instanceof Error ? err.message : "Could not load vault"));
    } else {
      setLocal(stored);
      if (stored?.creator) setWithdrawTo(stored.creator);
      if (stored?.address) {
        refresh(stored.address, stored.createdBlock).catch((err) => setError(err instanceof Error ? err.message : "Could not load vault"));
      }
    }
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(buyToken) || !buyAmount) {
      setQuote(null);
      return;
    }
    let amount: bigint;
    try {
      amount = parseEther(buyAmount);
    } catch {
      setQuote(null);
      return;
    }
    const id = window.setTimeout(() => {
      fetch(`/api/quote?token=${buyToken}&amount=${amount.toString()}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.directOut !== undefined) setQuote(json);
        })
        .catch(() => setQuote(null));
    }, 250);
    return () => window.clearTimeout(id);
  }, [buyToken, buyAmount]);

  const pendingLeft = Math.max(0, (vault?.pendingExecuteAfter ?? 0) * 1000 - now);
  const hh = String(Math.floor(pendingLeft / 3600000)).padStart(2, "0");
  const mm = String(Math.floor((pendingLeft % 3600000) / 60000)).padStart(2, "0");
  const ss = String(Math.floor((pendingLeft % 60000) / 1000)).padStart(2, "0");
  const pct = vault?.pendingKind
    ? Math.min(100, ((24 * 3600000 - pendingLeft) / (24 * 3600000)) * 100)
    : 0;

  const spentPct = useMemo(() => {
    if (!vault) return 0;
    const cap = BigInt(vault.dailySpendCap);
    if (cap === 0n) return 0;
    return Number((BigInt(vault.spentToday) * 100n) / cap);
  }, [vault]);

  async function run(label: string, fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    setStatus(label);
    try {
      await fn();
      if (local?.address) await refresh(local.address, local.createdBlock);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  async function onConnect() {
    await run("Connecting wallet…", async () => {
      const connected = await connectWallet();
      setProvider(connected.provider);
      setWallet(connected.address);
      if (!withdrawTo) setWithdrawTo(connected.address);
      setStatus(`Connected ${connected.address}`);
    });
  }

  function requireWallet() {
    if (!provider || !wallet) throw new Error("Connect a wallet on X Layer first.");
    return { provider, wallet };
  }

  function requireOwner() {
    const seed = loadOwnerSeed();
    if (!seed) throw new Error("Load the owner backup file before signing an owner action.");
    return seed;
  }

  async function sendVaultTx(data: Hex, value?: bigint) {
    if (!local) throw new Error("No vault is loaded.");
    const { provider: p, wallet: from } = requireWallet();
    const hash = await sendTransaction(p, {
      from,
      to: local.address,
      data,
      value: value !== undefined ? "0x" + value.toString(16) : "0x0",
    });
    setStatus(`Waiting for ${hash}…`);
    const receipt = await waitForReceipt(hash);
    if (receipt.status !== "0x1") throw new Error(`Transaction reverted: ${hash}`);
    setStatus(`Confirmed ${hash}`);
    return hash;
  }

  async function onLoadBackup(file: File) {
    const json = JSON.parse(await file.text()) as { ownerSeed?: string; backupSeed?: string; ownerPublicKey?: string };
    if (!json.ownerSeed || !json.backupSeed) throw new Error("Backup file is missing seeds");
    const pub = publicKeyFromSeed(json.ownerSeed);
    if (local && hashPublicKey(pub) !== local.ownerKeyHash) {
      throw new Error("This backup does not match the loaded vault owner key");
    }
    saveOwnerSeeds(json.ownerSeed, json.backupSeed);
    setOwnerReady(true);
    setStatus("Owner key loaded in this tab. It is not uploaded.");
  }

  async function onLookup() {
    await run("Loading vault…", async () => {
      const address = lookup.trim().toLowerCase();
      if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error("Enter a vault address");
      const res = await fetch(`/api/vault?account=${address}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Vault not found");
      const next: LocalVault = {
        address,
        createdBlock: 0,
        creator: wallet,
        ownerPublicKey: local?.ownerPublicKey ?? "",
        backupPublicKey: local?.backupPublicKey ?? "",
        ownerKeyHash: json.ownerKeyHash,
        backupKeyHash: json.backupKeyHash,
      };
      saveVault(next);
      setLocal(next);
      await refresh(address);
      setStatus(`Loaded vault ${address}`);
    });
  }

  async function onDeposit() {
    await run("Depositing OKB…", async () => {
      if (!local) throw new Error("Create or load a vault first.");
      const { provider: p, wallet: from } = requireWallet();
      const value = parseEther(deposit);
      const hash = await sendTransaction(p, { from, to: local.address, value: "0x" + value.toString(16) });
      const receipt = await waitForReceipt(hash);
      if (receipt.status !== "0x1") throw new Error("Deposit reverted");
      setStatus(`Deposited ${deposit} OKB`);
    });
  }

  async function onBuy() {
    await run("Fetching verdict and submitting buy…", async () => {
      if (!local || !vault) throw new Error("Create or load a vault first.");
      const token = buyToken.trim() as Address;
      const amountIn = parseEther(buyAmount);
      const verdictRes = await fetch(`/api/verdict?token=${token}&account=${local.address}`);
      const verdict = await verdictRes.json();
      if (!verdictRes.ok) throw new Error(verdict.error || "Verdict failed");
      const quoteRes = await fetch(`/api/quote?token=${token}&amount=${amountIn.toString()}`);
      const liveQuote = (await quoteRes.json()) as Quote;
      const routed = liveQuote.routedOut ? BigInt(liveQuote.routedOut) : 0n;
      const minOut = verdict.status === 2 || routed === 0n ? 0n : (routed * 9500n) / 10000n;
      const expiry = BigInt(Math.floor(Date.now() / 1000) + 300);

      const phoneSession = phone && vault.sessions.find((s) => s.address === phone.address.toLowerCase() && s.active && s.canBuy);
      const walletSession = wallet
        ? vault.sessions.find((s) => s.address === wallet.toLowerCase() && s.active && s.canBuy)
        : undefined;

      let data: Hex;
      if (phoneSession && phone) {
        data = await encodeSignedBuy({
          account: local.address as Address,
          sessionAddress: phone.address as Address,
          sessionPrivateKey: phone.privateKey,
          token,
          amountIn,
          minOut,
          nonce: BigInt(phoneSession.nonce),
          expiry,
          verdict,
        });
      } else if (walletSession && provider) {
        data = await encodeSignedBuy({
          account: local.address as Address,
          sessionAddress: wallet as Address,
          provider,
          token,
          amountIn,
          minOut,
          nonce: BigInt(walletSession.nonce),
          expiry,
          verdict,
        });
      } else {
        throw new Error("No active buy session. Use the connected wallet session or issue a phone session.");
      }

      const relay = await fetch("/api/relay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: local.address, data }),
      });
      const relayJson = await relay.json();
      if (relay.ok && relayJson.hash) {
        const receipt = await waitForReceipt(relayJson.hash);
        setStatus(`Sponsored buy submitted ${relayJson.hash} · status ${receipt.status === "0x1" ? "landed" : "reverted"}`);
        return;
      }

      if (walletSession && provider && wallet) {
        const direct = encodeDirectBuy({
          account: local.address as Address,
          token,
          amountIn,
          minOut,
          expiry,
          verdict,
        });
        await sendVaultTx(direct);
        return;
      }
      await sendVaultTx(data);
    });
  }

  async function onTighten() {
    await run("Tightening rules…", async () => {
      if (!vault) throw new Error("Vault is not loaded");
      const data = encodeFunctionData({
        abi: ACCOUNT_ABI,
        functionName: "tighten",
        args: [
          parseEther(tightenMax || okb(vault.maxBuy)),
          parseEther(tightenDaily || okb(vault.dailySpendCap)),
          parseEther(tightenSmall || okb(vault.smallWithdrawCap)),
        ],
      });
      await sendVaultTx(data);
    });
  }

  async function onFreeze() {
    await run("Freezing vault…", async () => {
      await sendVaultTx(encodeFunctionData({ abi: ACCOUNT_ABI, functionName: "freeze" }));
    });
  }

  async function onRemoveToken(token: string) {
    await run("Removing token…", async () => {
      await sendVaultTx(encodeFunctionData({ abi: ACCOUNT_ABI, functionName: "removeToken", args: [token as Address] }));
    });
  }

  async function onPhoneSession() {
    await run("Issuing phone session…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      const privateKey = generatePrivateKey();
      const account = privateKeyToAccount(privateKey);
      const expiry = BigInt(Math.floor(Date.now() / 1000) + 7 * 86400);
      const data = encodeAddSession(seed, local.address as Address, BigInt(vault.ownerNonce), account.address, expiry, true, false);
      await sendVaultTx(data);
      const next = { privateKey, address: account.address, expiry: Number(expiry) };
      savePhoneSession(next);
      setPhone(next);
    });
  }

  async function onTelegramLink() {
    await run("Creating Telegram link…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      const res = await fetch("/api/link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: local.address, days: 7 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create link code");
      const data = encodeAddSession(
        seed,
        local.address as Address,
        BigInt(vault.ownerNonce),
        json.sessionAddress as Address,
        BigInt(json.sessionExpiry),
        true,
        false,
      );
      await sendVaultTx(data);
      setLinkInfo(json);
      setStatus(`Telegram session added. Send ${json.command} to @VetoVaultBot`);
    });
  }

  async function onLoosen() {
    await run("Queueing loosen with owner key…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      const tokens = addToken.trim() && /^0x[0-9a-fA-F]{40}$/.test(addToken.trim()) ? [addToken.trim() as Address] : [];
      const data = encodeLoosen(
        seed,
        local.address as Address,
        BigInt(vault.ownerNonce),
        parseEther(loosenMax || okb(vault.maxBuy)),
        parseEther(loosenDaily || okb(vault.dailySpendCap)),
        parseEther(loosenSmall || okb(vault.smallWithdrawCap)),
        tokens,
        [],
      );
      await sendVaultTx(data);
    });
  }

  async function onSmallWithdraw() {
    await run("Small withdraw…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      const to = (withdrawTo || wallet) as Address;
      const data = encodeSmallWithdraw(seed, local.address as Address, BigInt(vault.ownerNonce), to, parseEther(withdrawAmount));
      await sendVaultTx(data);
    });
  }

  async function onLargeWithdraw() {
    await run("Queueing large withdraw…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      const to = (withdrawTo || wallet) as Address;
      const data = encodeLargeWithdraw(seed, local.address as Address, BigInt(vault.ownerNonce), to, parseEther(withdrawAmount));
      await sendVaultTx(data);
    });
  }

  async function onCancel() {
    await run("Cancelling pending change…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      await sendVaultTx(encodeCancel(seed, local.address as Address, BigInt(vault.ownerNonce), vault.pendingKind));
    });
  }

  async function onExecute() {
    await run("Executing pending change…", async () => {
      await sendVaultTx(encodeFunctionData({ abi: ACCOUNT_ABI, functionName: "executePending" }));
    });
  }

  async function onUnfreeze() {
    await run("Queueing unfreeze…", async () => {
      if (!local || !vault) throw new Error("Vault is not loaded");
      const seed = requireOwner();
      await sendVaultTx(encodeUnfreeze(seed, local.address as Address, BigInt(vault.ownerNonce)));
    });
  }

  return (
    <div className="shell">
      <aside className="side">
        <Logo />
        <p className="small">Protected vault on X Layer</p>
        <Link className="active" href="/vault">Vault</Link>
        <a href="#activity">Activity</a>
        <a href="#rules">Rules</a>
        <a href="#keys">Keys</a>
        <Link href="/verdict">Verdicts</Link>
        <Link href="/docs">Docs</Link>
        <p className="small" style={{ marginTop: 40 }}>© 2026 Veto Systems</p>
      </aside>
      <main className="main">
        {readOnly && (
          <div className="banner">
            Read-only view of vault {local?.address}. This page does not load an owner key. A session key cannot withdraw. Withdrawals need the owner ML-DSA-65 signature, and a bad signature reverts.
          </div>
        )}
        <nav className="vault-mobile-nav">
          <a href="#rules">Rules</a>
          <a href="#activity">Activity</a>
          <a href="#keys">Keys</a>
          <Link href="/docs">Docs</Link>
        </nav>
        <div className="wallet-bar">
          <button className="btn" type="button" onClick={onConnect}>
            {wallet ? `Wallet ${short(wallet)}` : "Connect OKX Wallet"}
          </button>
          <label className="btn">
            Load owner backup
            <input
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onLoadBackup(file).catch((err) => setError(err instanceof Error ? err.message : "Could not load backup"));
              }}
            />
          </label>
          <span className="small">{ownerReady ? "Owner key loaded in this tab" : "Owner key not loaded"}</span>
        </div>

        {!local && (
          <div className="panel" style={{ marginBottom: 14 }}>
            <div className="k">No vault loaded</div>
            <p className="small">Create a vault on X Layer, or paste an existing vault address.</p>
            <div className="form">
              <input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="0x vault address" spellCheck={false} />
              <div style={{ display: "flex", gap: 8 }}>
                <Link className="btn btn-red" href="/vault/new">Create vault</Link>
                <button className="btn" type="button" onClick={onLookup}>Load vault</button>
              </div>
            </div>
          </div>
        )}

        {local && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div>
                <div className="k">Your vault</div>
                <h1 style={{ margin: "6px 0", fontSize: 40, letterSpacing: "-0.04em" }}>{okb(vault?.balanceWei)} OKB</h1>
                <p className="small">
                  <a href={`https://www.oklink.com/xlayer/address/${local.address}`} target="_blank" rel="noreferrer">{local.address}</a>
                  {vault?.frozen ? " · frozen" : " · live"}
                  {vault?.pendingKind ? ` · pending ${PENDING_KINDS[vault.pendingKind]}` : " · no pending change"}
                </p>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" type="button" onClick={onSmallWithdraw} disabled={busy}>Small withdraw</button>
                <button className="btn" type="button" style={{ color: "var(--red)", borderColor: "#5a3032" }} onClick={onFreeze} disabled={busy}>Freeze</button>
              </div>
            </div>

            <div className="grid-2" style={{ marginTop: 18 }} id="rules">
              <div className="panel">
                <div className="k">Rules</div>
                <div className="row"><span>Max per buy</span><span>{okb(vault?.maxBuy)} OKB</span></div>
                <div className="row" style={{ display: "block" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Daily spend cap</span>
                    <span>{okb(vault?.spentToday)} / {okb(vault?.dailySpendCap)} OKB</span>
                  </div>
                  <div className="bar"><span style={{ width: `${Math.min(100, spentPct)}%` }} /></div>
                </div>
                <div className="row"><span>Small withdraw cap</span><span>{okb(vault?.withdrawnToday)} / {okb(vault?.smallWithdrawCap)} OKB</span></div>
                <div className="row" style={{ display: "block" }}>
                  <span>Allowlist</span>
                  {(vault?.tokens ?? []).map((token) => (
                    <div key={token} className="row">
                      <span className="small">{token}</span>
                      <button className="btn" type="button" onClick={() => onRemoveToken(token)} disabled={busy}>Remove</button>
                    </div>
                  ))}
                </div>
                <div className="form" style={{ marginTop: 12 }}>
                  <input value={tightenMax} onChange={(e) => setTightenMax(e.target.value)} placeholder={`Tighten max buy (${okb(vault?.maxBuy)})`} />
                  <input value={tightenDaily} onChange={(e) => setTightenDaily(e.target.value)} placeholder={`Tighten daily cap (${okb(vault?.dailySpendCap)})`} />
                  <input value={tightenSmall} onChange={(e) => setTightenSmall(e.target.value)} placeholder={`Tighten small withdraw (${okb(vault?.smallWithdrawCap)})`} />
                  <button className="btn" type="button" onClick={onTighten} disabled={busy}>Tighten instantly</button>
                </div>
              </div>
              <div className="panel" id="activity">
                <div className="k">Activity</div>
                {activity.length === 0 && <p className="small">No vault events yet. Refusals and protected buys appear here from X Layer logs.</p>}
                {activity.map((item) => (
                  <div className="feed-item" key={item.txHash + item.title}>
                    <div className={item.kind === "refused" ? "tag-no" : item.kind === "allowed" ? "tag-ok" : "k"}>{item.title}</div>
                    <TxLink hash={item.txHash} summary={item.summary || `${item.title}: ${item.detail}`} />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid-2" style={{ marginTop: 14 }}>
              <div className="panel">
                <div className="k">Deposit and buy</div>
                <div className="form">
                  <input value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="Deposit OKB" />
                  <button className="btn" type="button" onClick={onDeposit} disabled={busy}>Deposit OKB</button>
                  <input value={buyToken} onChange={(e) => setBuyToken(e.target.value)} spellCheck={false} />
                  <input value={buyAmount} onChange={(e) => setBuyAmount(e.target.value)} placeholder="Buy amount in OKB" />
                  {quote && (
                    <p className="small">
                      Routed quote vs direct · {quote.amountInOkb ?? buyAmount} OKB · fee {quote.feeBps} bps ({okb(quote.feeWei)} OKB) · direct {quote.directOutTokens ?? "unavailable"} tokens · after fee {quote.routedOutTokens ?? "unavailable"} tokens
                    </p>
                  )}
                  <button className="btn btn-red" type="button" onClick={onBuy} disabled={busy}>Protected buy</button>
                  <p className="small">A refused buy still lands as a Refused transaction. No funds move. The first trades can use sponsored gas.</p>
                </div>
              </div>
              <div className="panel">
                <div className="k">Pending change</div>
                {vault?.pendingKind ? (
                  <>
                    <p>{PENDING_KINDS[vault.pendingKind]}</p>
                    <div className="ring" style={{ background: `conic-gradient(var(--red) 0 ${pct}%, #2a2a2d 0)` }}>
                      <span>{pendingLeft === 0 ? "ready" : `${hh}:${mm}:${ss}`}</span>
                    </div>
                    <p className="small">24h timelock. Cancel needs the ML-DSA owner key.</p>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn" type="button" onClick={onCancel} disabled={busy}>Cancel with PQ key</button>
                      <button className="btn" type="button" onClick={onExecute} disabled={busy || pendingLeft > 0}>Execute</button>
                    </div>
                  </>
                ) : (
                  <p className="small">No pending change. Loosening rules or a large withdrawal starts a 24 hour wait.</p>
                )}
                {vault?.frozen && (
                  <button className="btn" type="button" onClick={onUnfreeze} disabled={busy} style={{ marginTop: 10 }}>Queue unfreeze with PQ key</button>
                )}
              </div>
            </div>

            <div className="grid-2" style={{ marginTop: 14 }}>
              <div className="panel">
                <div className="k">Loosen or withdraw</div>
                <div className="form">
                  <input value={loosenMax} onChange={(e) => setLoosenMax(e.target.value)} placeholder="New max buy OKB" />
                  <input value={loosenDaily} onChange={(e) => setLoosenDaily(e.target.value)} placeholder="New daily cap OKB" />
                  <input value={loosenSmall} onChange={(e) => setLoosenSmall(e.target.value)} placeholder="New small withdraw cap OKB" />
                  <input value={addToken} onChange={(e) => setAddToken(e.target.value)} placeholder="Token to add after 24h" spellCheck={false} />
                  <button className="btn" type="button" onClick={onLoosen} disabled={busy}>Queue loosen with PQ key</button>
                  <input value={withdrawTo} onChange={(e) => setWithdrawTo(e.target.value)} placeholder="Withdraw to" spellCheck={false} />
                  <input value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder="Withdraw amount OKB" />
                  <button className="btn" type="button" onClick={onSmallWithdraw} disabled={busy}>Instant small withdraw</button>
                  <button className="btn" type="button" onClick={onLargeWithdraw} disabled={busy}>Queue large withdraw</button>
                </div>
              </div>
              <div className="panel" id="keys">
                <div className="k">Keys</div>
                <div className="row"><span>Owner key · ML-DSA-65</span><span>{local.ownerPublicKey ? short(local.ownerPublicKey) : short(local.ownerKeyHash)}</span></div>
                <div className="row"><span>Wallet session</span><span className="muted">{wallet ? short(wallet) : "connect wallet"}</span></div>
                <div className="row"><span>Phone session</span><span className="muted">{phone ? short(phone.address) : "not issued"}</span></div>
                <div className="form" style={{ marginTop: 12 }}>
                  <button className="btn" type="button" onClick={onPhoneSession} disabled={busy}>Issue phone session</button>
                  <button className="btn" type="button" onClick={onTelegramLink} disabled={busy}>Issue Telegram session and code</button>
                  {linkInfo && (
                    <p className="small">
                      Send <b>{linkInfo.command}</b> to @VetoVaultBot. Session {linkInfo.sessionAddress}. Code expires in 30 minutes.
                    </p>
                  )}
                </div>
                <p className="small">The private owner key stays in this browser tab after you load the backup. It is never uploaded.</p>
              </div>
            </div>
          </>
        )}

        {(status || error) && (
          <p className="small" style={{ marginTop: 16, color: error ? "var(--red)" : "var(--muted)" }}>{error || status}</p>
        )}
        <Disclaimer />
      </main>
    </div>
  );
}
