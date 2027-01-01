import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { factoryAddress, feeBps } from "@/lib/config";
import { okxAddress, oklinkAddress } from "@/lib/explorer";

export const metadata: Metadata = {
  title: "Veto docs — how the vault uses the chain",
};

export default function DocsPage() {
  const factory = factoryAddress() ?? "not configured";
  return (
    <div className="wrap page">
      <header className="header">
        <Link href="/"><Logo /></Link>
        <Link className="btn" href="/vault">Vault</Link>
      </header>
      <h1 className="page-title">How Veto uses the chain</h1>
      <div className="panel" style={{ display: "grid", gap: 12 }}>
        <p>
          Factory: <code>{factory}</code>
          {factory.startsWith("0x") && (
            <>
              {" · "}
              <a href={oklinkAddress(factory)}>OKLink</a>
              {" · "}
              <a href={okxAddress(factory)}>OKX explorer fallback</a>
            </>
          )}
        </p>
        <p>Protected swap fee: {feeBps()} bps (0.30% when the fee is 30). The factory admin can change the fee. The contract caps it at 1%.</p>
        <p>Each trader gets a VetoAccount. The owner authority is an ML-DSA-65 public key. X Layer verifies that signature at precompile <code>0x786c617965720000000000000000000000000100</code>.</p>
        <p>A session key can only buy. The contract checks max per buy, daily spend cap, token and router allowlists, and a fresh verdict from a known signer. A failed check emits Refused and returns. Funds do not move.</p>
        <p>Loosening limits, adding to an allowlist, and large withdrawals need the owner signature and a 24 hour delay. Tightening, freezing, and small withdrawals are instant. The owner can cancel a pending change.</p>
        <p>Post-quantum signatures prove who authorized an owner action. They do not prove a token is safe. The verdict signer is a separate, rotatable ECDSA key.</p>
        <p>Swap route for v1: Uniswap v2 Router02, native OKB through WOKB. The verdict page shows the direct quote and the quote after the fee, in token units.</p>
        <h2 style={{ margin: "8px 0 0", fontSize: 20 }}>Verdict schema</h2>
        <p><code>GET /api/verdict?token=0x…</code> returns JSON with <code>token</code>, <code>symbol</code>, <code>name</code>, <code>decimals</code>, <code>status</code> (0 pass, 1 caution, 2 fail), <code>statusLabel</code>, <code>riskScore</code> (0-100), <code>expiry</code>, <code>sourcesHash</code>, <code>lines</code>, <code>hardFails</code>, <code>cautions</code>, <code>quote</code>, <code>signature</code>, and <code>signer</code>.</p>
        <p>An invalid address or an address with no contract code returns HTTP 400 and an <code>error</code> message. A verdict is bound to chain id, vault, token, status, expiry, and sources hash.</p>
        <p>Full setup notes are in the repository README: factory address, Day 1 checks, deploy steps, and limitations.</p>
        <p>
          <a href="https://github.com/societyhatematt/veto/blob/main/README.md">README on GitHub</a>
        </p>
      </div>
    </div>
  );
}
