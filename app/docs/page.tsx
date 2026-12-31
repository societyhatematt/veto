import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function DocsPage() {
  return (
    <div className="wrap" style={{ paddingBottom: 60 }}>
      <header className="header">
        <Link href="/"><Logo /></Link>
        <Link className="btn" href="/vault">Open vault</Link>
      </header>
      <h1 style={{ letterSpacing: "-0.04em" }}>How Veto uses the chain</h1>
      <div className="panel" style={{ display: "grid", gap: 12 }}>
        <p>Each trader gets a VetoAccount. The owner authority is an ML-DSA-65 public key. X Layer verifies that signature at precompile <code>0x786c617965720000000000000000000000000100</code>.</p>
        <p>A session key can only buy. The contract checks max per buy, daily spend cap, token and router allowlists, and a fresh verdict from a known signer. A failed check emits Refused and returns. Funds do not move.</p>
        <p>Loosening limits, adding to an allowlist, and large withdrawals need the owner signature and a 24 hour delay. Tightening, freezing, and small withdrawals are instant. The owner can cancel a pending change.</p>
        <p>Post-quantum signatures prove who authorized an owner action. They do not prove a token is safe. The verdict signer is a separate, rotatable ECDSA key.</p>
        <p>Swap route for v1: Uniswap v2 Router02, native OKB through WOKB. A small fee is taken on each protected swap. The verdict page shows the direct quote and the quote after the fee.</p>
        <p>Create a vault from the web app with OKX Wallet or another injected wallet on X Layer chain 196. Deposit OKB, then buy from the vault page or from Telegram after linking with a one-time <code>/link</code> code. A refused buy still lands onchain and moves no funds.</p>
      </div>
    </div>
  );
}
