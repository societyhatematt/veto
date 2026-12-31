"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/Logo";

type DemoVault = {
  ownerPub: string;
  backupPub: string;
  maxBuy: string;
  dailyCap: string;
  createdAt: number;
};

export default function VaultPage() {
  const [demo, setDemo] = useState(true);
  const [vault, setVault] = useState<DemoVault | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then((c) => setDemo(Boolean(c.demo))).catch(() => undefined);
    const raw = localStorage.getItem("veto.demoVault");
    if (raw) setVault(JSON.parse(raw));
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pendingEnds = (vault?.createdAt ?? Date.now()) + 24 * 60 * 60 * 1000;
  const left = Math.max(0, pendingEnds - now);
  const hh = String(Math.floor(left / 3600000)).padStart(2, "0");
  const mm = String(Math.floor((left % 3600000) / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const pct = Math.min(100, ((24 * 3600000 - left) / (24 * 3600000)) * 100);

  const short = useMemo(() => {
    if (!vault?.ownerPub) return "not created";
    return vault.ownerPub.slice(0, 10) + "…" + vault.ownerPub.slice(-6);
  }, [vault]);

  return (
    <div className="shell">
      <aside className="side">
        <Logo />
        <p className="small">Protected vault on X Layer</p>
        <Link className="active" href="/vault">Vault</Link>
        <Link href="/vault">Activity</Link>
        <Link href="/vault">Rules</Link>
        <Link href="/vault/new">Keys</Link>
        <Link href="/verdict">Verdicts</Link>
        <p className="small" style={{ marginTop: 40 }}>© 2026 Veto Systems</p>
      </aside>
      <main className="main">
        {demo && (
          <div className="banner">
            Demo mode. No factory address is set, so these figures are a local sample and nothing here is an onchain balance.
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
          <div>
            <div className="k">Your vault</div>
            <h1 style={{ margin: "6px 0", fontSize: 40, letterSpacing: "-0.04em" }}>{demo ? "Sample vault" : "—"}</h1>
            <p className="small">{demo ? "Sample · not funded onchain" : "Live vault"} · No pending withdrawals onchain</p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" type="button">Withdraw</button>
            <button className="btn" type="button" style={{ color: "var(--red)", borderColor: "#5a3032" }}>Freeze</button>
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="k">Rules</div>
            <div className="row"><span>Max per buy</span><span>{vault?.maxBuy ?? "0.05"} OKB</span></div>
            <div className="row" style={{ display: "block" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Daily spend cap</span>
                <span>{vault?.dailyCap ?? "0.20"} OKB · sample</span>
              </div>
              <div className="bar"><span style={{ width: "42%" }} /></div>
            </div>
            <div className="row"><span>Allowlist</span><span>Uniswap v2 · tokens you add</span></div>
          </div>
          <div className="panel">
            <div className="k">Activity</div>
            <div className="feed-item">
              <div className="tag-no">REFUSED · sample buy</div>
              <p className="small">Sample only. A live refusal links to the X Layer explorer. No funds move.</p>
            </div>
            <div className="feed-item">
              <div className="tag-ok">ALLOWED · sample</div>
              <p className="small">Protected swaps appear here after the first mainnet buy.</p>
            </div>
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: 14 }}>
          <div className="panel">
            <div className="k">Pending change</div>
            <p>Raise max per buy <span style={{ color: "var(--red)" }}>sample → looser</span></p>
            <div className="ring" style={{ background: `conic-gradient(var(--red) 0 ${pct}%, #2a2a2d 0)` }}>
              <span>{hh}:{mm}:{ss}</span>
            </div>
            <p className="small">24h timelock. Cancel needs the ML-DSA owner key. This countdown is the local sample until a vault is deployed.</p>
            <button className="btn" type="button">Cancel with PQ key</button>
          </div>
          <div className="panel">
            <div className="k">Keys</div>
            <div className="row"><span>Owner key · ML-DSA-65</span><span>{short}</span></div>
            <div className="row"><span>Telegram bot session</span><span className="muted">expires</span></div>
            <div className="row"><span>Phone hot key</span><span className="muted">session only</span></div>
            <p className="small">The private owner key is generated in this browser and is never uploaded.</p>
            <Link className="btn" href="/vault/new">Create owner key</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
