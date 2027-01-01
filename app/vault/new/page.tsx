"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { encodeFunctionData, keccak256, parseEther, toBytes, type Address } from "viem";
import { Logo } from "@/components/Logo";
import { FACTORY_ABI } from "@/lib/abi";
import { waitForReceipt } from "@/lib/client-rpc";
import { factoryAddress } from "@/lib/config";
import { saveOwnerSeeds, saveVault } from "@/lib/local-vault";
import { generateOwnerKeys, hashPublicKey, type OwnerKeys } from "@/lib/pq";
import { connectWallet, sendTransaction, type Eip1193 } from "@/lib/wallet";

const QUANTUM_CAT = "0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb";
const ACCOUNT_CREATED = keccak256(toBytes("AccountCreated(address,address,bytes32,bytes32)"));

function downloadBackup(keys: OwnerKeys) {
  const backupFile = {
    warning: "This file is your Veto owner authority. Anyone with it can loosen rules after 24 hours. Veto never receives it.",
    scheme: "ML-DSA-65",
    ownerSeed: keys.ownerSeed,
    ownerPublicKey: keys.ownerPublicKey,
    backupSeed: keys.backupSeed,
    backupPublicKey: keys.backupPublicKey,
    createdAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(backupFile, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "veto-owner-backup.json";
  a.click();
  URL.revokeObjectURL(url);
}

export default function NewVaultPage() {
  const router = useRouter();
  const [provider, setProvider] = useState<Eip1193 | null>(null);
  const [wallet, setWallet] = useState("");
  const [keys, setKeys] = useState<OwnerKeys | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [maxBuy, setMaxBuy] = useState("0.01");
  const [dailyCap, setDailyCap] = useState("0.05");
  const [smallCap, setSmallCap] = useState("0.02");
  const [tokens, setTokens] = useState(QUANTUM_CAT);
  const [sessionDays, setSessionDays] = useState("30");
  const [deposit, setDeposit] = useState("0.02");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [storedBackup, setStoredBackup] = useState(false);

  const factory = factoryAddress();
  const tokenList = useMemo(
    () =>
      tokens
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter((item) => /^0x[0-9a-fA-F]{40}$/.test(item)),
    [tokens],
  );

  async function onConnect() {
    setError("");
    try {
      const connected = await connectWallet();
      setProvider(connected.provider);
      setWallet(connected.address);
      setStatus(`Connected ${connected.address} on X Layer`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection failed");
    }
  }

  function generate() {
    setError("");
    try {
      const next = generateOwnerKeys();
      setKeys(next);
      downloadBackup(next);
      saveOwnerSeeds(next.ownerSeed, next.backupSeed);
      setDownloaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Key generation failed");
    }
  }

  async function create() {
    setError("");
    if (!provider || !wallet) {
      setError("Connect OKX Wallet or another injected wallet first.");
      return;
    }
    if (!keys) {
      setError("Generate the owner key and download the backup first.");
      return;
    }
    if (!storedBackup) {
      setError("Confirm that you stored the backup file offline.");
      return;
    }
    if (!factory) {
      setError("Factory address is not configured.");
      return;
    }
    if (!tokenList.length) {
      setError("Add at least one token address to the allowlist.");
      return;
    }
    setBusy(true);
    try {
      const maxBuyWei = parseEther(maxBuy);
      const dailyWei = parseEther(dailyCap);
      const smallWei = parseEther(smallCap);
      if (maxBuyWei === 0n || dailyWei < maxBuyWei || smallWei === 0n) {
        throw new Error("Daily cap must be at least the max buy, and every limit must be above zero.");
      }
      const days = Math.max(1, Number(sessionDays) || 30);
      const sessionExpiry = BigInt(Math.floor(Date.now() / 1000) + days * 86400);
      const data = encodeFunctionData({
        abi: FACTORY_ABI,
        functionName: "createAccount",
        args: [
          hashPublicKey(keys.ownerPublicKey),
          hashPublicKey(keys.backupPublicKey),
          maxBuyWei,
          dailyWei,
          smallWei,
          tokenList as Address[],
          wallet as Address,
          sessionExpiry,
          true,
        ],
      });
      setStatus("Confirm vault creation in your wallet…");
      const hash = await sendTransaction(provider, { from: wallet, to: factory, data });
      setStatus(`Waiting for ${hash}…`);
      const receipt = await waitForReceipt(hash);
      if (receipt.status !== "0x1") throw new Error("Vault creation reverted");
      const created = receipt.logs.find((log) => log.topics[0]?.toLowerCase() === ACCOUNT_CREATED.toLowerCase());
      const account = created?.topics[1] ? (`0x${created.topics[1].slice(-40)}` as Address) : null;
      if (!account) throw new Error("Vault was created, but the account address was not in the receipt");

      saveVault({
        address: account.toLowerCase(),
        createdBlock: Number.parseInt(receipt.blockNumber, 16),
        creator: wallet.toLowerCase(),
        ownerPublicKey: keys.ownerPublicKey,
        backupPublicKey: keys.backupPublicKey,
        ownerKeyHash: hashPublicKey(keys.ownerPublicKey),
        backupKeyHash: hashPublicKey(keys.backupPublicKey),
      });

      const depositWei = deposit.trim() ? parseEther(deposit) : 0n;
      if (depositWei > 0n) {
        setStatus(`Vault ${account} created. Confirm the OKB deposit…`);
        const depositHash = await sendTransaction(provider, {
          from: wallet,
          to: account,
          value: "0x" + depositWei.toString(16),
        });
        const depositReceipt = await waitForReceipt(depositHash);
        if (depositReceipt.status !== "0x1") throw new Error("Deposit reverted");
      }
      router.push("/vault");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vault creation failed");
    } finally {
      setBusy(false);
    }
  }

  const canCreate = Boolean(wallet && keys && storedBackup && !busy);

  return (
    <div className="wrap page">
      <header className="header">
        <Link href="/"><Logo /></Link>
        <Link className="btn" href="/vault">Back to vault</Link>
      </header>
      <h1 className="page-title">Open a vault</h1>
      <p className="lede">
        Connect a wallet on X Layer, generate the owner key in this browser, set the rules, and create the vault onchain.
        The owner seed is written only to the backup file. It is never sent to the server.
      </p>
      <div className="steps" style={{ maxWidth: 640 }}>
        <section className="step">
          <div className="step-num">Step 1</div>
          <h2>Connect a wallet</h2>
          <p className="small">Use OKX Wallet or another injected wallet on X Layer chain 196. The wallet pays gas and becomes the first session.</p>
          <button className={`btn ${wallet ? "" : "btn-red"}`} type="button" onClick={onConnect}>
            {wallet ? `Wallet ${wallet.slice(0, 6)}…${wallet.slice(-4)}` : "Connect OKX Wallet"}
          </button>
        </section>

        <section className="step">
          <div className="step-num">Step 2</div>
          <h2>Generate the owner key</h2>
          <p className="small">This creates an ML-DSA-65 owner key and a backup key. Anyone with the backup file can loosen rules after 24 hours.</p>
          <button className={`btn ${wallet && !keys ? "btn-red" : ""}`} type="button" onClick={generate}>
            Generate owner key and download backup
          </button>
          {keys && (
            <div className="stack" style={{ marginTop: 12 }}>
              <div>
                <div className="k">Owner public key</div>
                <p className="small addr">{keys.ownerPublicKey.slice(0, 42)}… ({(keys.ownerPublicKey.length - 2) / 2} bytes)</p>
              </div>
              <div>
                <div className="k">Backup public key</div>
                <p className="small addr">{keys.backupPublicKey.slice(0, 42)}…</p>
              </div>
              <p className="small">{downloaded ? "Backup downloaded. Store it offline." : "Download the backup before leaving this page."}</p>
              <label className="check">
                <input type="checkbox" checked={storedBackup} onChange={(e) => setStoredBackup(e.target.checked)} />
                <span>I stored the backup file offline.</span>
              </label>
            </div>
          )}
        </section>

        <section className="step">
          <div className="step-num">Step 3</div>
          <h2>Set the rules and create</h2>
          <div className="form">
            <div className="field">
              <label htmlFor="max-buy">Max per buy (OKB)</label>
              <input id="max-buy" value={maxBuy} onChange={(e) => setMaxBuy(e.target.value)} inputMode="decimal" />
            </div>
            <div className="field">
              <label htmlFor="daily-cap">Daily spend cap (OKB)</label>
              <input id="daily-cap" value={dailyCap} onChange={(e) => setDailyCap(e.target.value)} inputMode="decimal" />
            </div>
            <div className="field">
              <label htmlFor="small-cap">Small withdraw cap (OKB)</label>
              <input id="small-cap" value={smallCap} onChange={(e) => setSmallCap(e.target.value)} inputMode="decimal" />
            </div>
            <div className="field">
              <label htmlFor="allowlist">Token allowlist</label>
              <input id="allowlist" value={tokens} onChange={(e) => setTokens(e.target.value)} spellCheck={false} />
            </div>
            <p className="small">Default is Quantum Cat, used here as a live X Layer token, not an endorsement. Add more addresses separated by commas.</p>
            <div className="field">
              <label htmlFor="session-days">Wallet session length (days)</label>
              <input id="session-days" value={sessionDays} onChange={(e) => setSessionDays(e.target.value)} inputMode="numeric" />
            </div>
            <p className="small">The connected wallet is the first session and guardian, so it can buy, tighten, and freeze. It cannot withdraw or loosen rules.</p>
            <div className="field">
              <label htmlFor="deposit-after">Deposit after creation (OKB)</label>
              <input id="deposit-after" value={deposit} onChange={(e) => setDeposit(e.target.value)} inputMode="decimal" />
            </div>
            <button className="btn btn-red" type="button" onClick={create} disabled={!canCreate}>
              {busy ? "Working…" : "Create vault on X Layer"}
            </button>
          </div>
        </section>
        {status && <p className="small" role="status">{status}</p>}
        {error && <p className="small" style={{ color: "var(--red)" }} role="alert">{error}</p>}
        {wallet && <p className="small">Connected wallet pays gas. Factory {factory ?? "not set"}.</p>}
      </div>
    </div>
  );
}
