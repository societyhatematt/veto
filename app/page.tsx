"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { TxLink } from "@/components/TxLink";
import { okxAddress, oklinkAddress } from "@/lib/explorer";

type DayOne = {
  label: string;
  summary: string;
  hash: string;
  url: string;
  fallbackUrl: string;
};

type Proof = {
  live: boolean;
  vaults: number | null;
  users: number | null;
  pqOwnerTx: number | null;
  refusals: number | null;
  protectedSwaps: number | null;
  feesWei: string | null;
  note: string;
  factoryNote: string;
  dayOne: DayOne[];
  demoVault: {
    address: string;
    label: string;
    owner: string;
    balanceWei: string | null;
    url: string;
    fallbackUrl: string;
  } | null;
};

function dash(value: number | string | null | undefined) {
  if (value === null || value === undefined) return "—";
  return String(value);
}

export default function HomePage() {
  const [proof, setProof] = useState<Proof | null>(null);
  const [slam, setSlam] = useState(false);

  useEffect(() => {
    fetch("/api/proof")
      .then((r) => r.json())
      .then(setProof)
      .catch(() => setProof(null));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) setSlam(true);
    else {
      const id = window.setTimeout(() => setSlam(true), 280);
      return () => window.clearTimeout(id);
    }
  }, []);

  const fees =
    proof?.feesWei == null
      ? "—"
      : `${(Number(proof.feesWei) / 1e18).toFixed(7).replace(/0+$/, "").replace(/\.$/, "")} OKB`;

  return (
    <div className="wrap">
      <header className="header">
        <Logo />
        <nav className="nav">
          <a href="#how">How it works</a>
          <Link href="/verdict">Verdict</Link>
          <Link href="/docs">Docs</Link>
        </nav>
        <Link className="btn btn-ghost" href="/vault">Open vault</Link>
      </header>

      <section className="hero">
        <div>
          <h1 className="headline">
            A trading wallet your <span>FOMO</span> can&apos;t override.
          </h1>
          <p className="lede">
            Set the rules once. Your hot key and your bot can only buy inside them.
            Loosening them takes a post-quantum key and 24 hours.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-red" href="/vault/new">Open a vault →</Link>
            <Link className="btn" href="/verdict">Check a token</Link>
          </div>
        </div>

        <div className={`sample-card ${slam ? "shake" : ""}`}>
          <div className="sample-top">
            <span aria-hidden="true">🐸</span>
            <strong>$PEPE2</strong>
            <span className="sample-pill">SAMPLE</span>
          </div>
          <p className="sample-sub">Swap 0.05 OKB for $PEPE2</p>
          <p className="refuse-reason">Refused: would exceed daily spend cap</p>
          <div className="stamp-slot">
            <div className={`stamp ${slam ? "in" : ""}`}>REFUSED</div>
          </div>
          <p className="card-foot">Labelled sample · no funds swapped · X Layer</p>
        </div>
      </section>

      <section className="proof-block" aria-label="Live factory proof">
        <div className="proof-heading">
          <div className="k">Live factory counts</div>
          <p className="small">{proof?.factoryNote ?? "Reading VetoFactory vault events…"}</p>
        </div>
        <div className="proof">
          <div>
            <div className="k">Users</div>
            <div className="v">{dash(proof?.users)}</div>
            <div className="small">Factory vaults except the labeled team demo vault.</div>
          </div>
          <div>
            <div className="k">Vaults</div>
            <div className="v">{dash(proof?.vaults)}</div>
          </div>
          <div>
            <div className="k">PQ owner tx</div>
            <div className="v">{dash(proof?.pqOwnerTx)}</div>
          </div>
          <div>
            <div className="k">Refusals</div>
            <div className="v">{dash(proof?.refusals)}</div>
          </div>
          <div>
            <div className="k">Protected swaps</div>
            <div className="v">{dash(proof?.protectedSwaps)}</div>
          </div>
          <div>
            <div className="k">Fees collected</div>
            <div className="v" style={{ fontSize: 18 }}>{fees}</div>
          </div>
        </div>
        {proof?.demoVault && (
          <div className="demo-vault">
            <div className="k">{proof.demoVault.label}</div>
            <p className="small">Owner: {proof.demoVault.owner}. Team demo vault, not counted as a user.</p>
            <p className="small">
              <a href={`/vault?address=${proof.demoVault.address}`}>{proof.demoVault.address}</a>
            </p>
            {proof.demoVault.balanceWei != null && (
              <p className="small">Balance {(Number(proof.demoVault.balanceWei) / 1e18).toFixed(4)} OKB</p>
            )}
            <p className="small">
              <a href={proof.demoVault.url} target="_blank" rel="noreferrer">OKLink ↗</a>
              {" · "}
              <a href={proof.demoVault.fallbackUrl} target="_blank" rel="noreferrer">OKX explorer fallback ↗</a>
            </p>
          </div>
        )}
      </section>

      <section className="day-one" aria-label="Day 1 precompile checks">
        <div className="k">Day 1 precompile checks (standalone verifier, not the vault factory)</div>
        <p className="small">
          These transactions ran before the factory existed. They do not change the live factory counts above.
        </p>
        {(proof?.dayOne ?? []).map((item) => (
          <div className="feed-item" key={item.hash}>
            <div className="k">{item.label}</div>
            <TxLink hash={item.hash} summary={item.summary} />
          </div>
        ))}
        {!proof && <p className="small">Loading Day 1 links…</p>}
      </section>

      <section className="trust">
        <div>
          <div className="k">Session keys only</div>
          <div className="small">Never your seed phrase. The bot key expires.</div>
        </div>
        <div>
          <div className="k">Post-quantum backup</div>
          <div className="small">ML-DSA-65 owner key, plus a delayed backup key for recovery.</div>
        </div>
        <div>
          <div className="k">Tighten or freeze instantly</div>
          <div className="small">Looser limits wait 24 hours. The owner key can cancel.</div>
        </div>
      </section>

      <section className="features" id="how">
        <div>
          <div className="k">Daily spend cap</div>
          <p className="small">Limit exposure, even when you are emotional. There is no loss oracle.</p>
        </div>
        <div>
          <div className="k">24h timelock</div>
          <p className="small">Loosen rules? Wait 24 hours. The post-quantum owner can cancel.</p>
        </div>
        <div>
          <div className="k">Post-quantum owner key</div>
          <p className="small">The only way to break your own rules. Verified on X Layer.</p>
        </div>
      </section>

      <p className="small" style={{ padding: "18px 0 24px" }}>
        X Layer mainnet · chain 196 · Uniswap v2 route through WOKB. Insurance and a full wallet scanner are out of scope.
        {" "}
        <a href={oklinkAddress("0x0988B64281B7fbB8B25500989420f99Bb2534a40")}>Factory on OKLink</a>
        {" · "}
        <a href={okxAddress("0x0988B64281B7fbB8B25500989420f99Bb2534a40")}>OKX explorer fallback</a>
      </p>

      <div className="sticky-cta">
        <Link className="btn btn-red" href="/vault/new">Open a vault</Link>
        <Link className="btn" href="/verdict">Check a token</Link>
      </div>
    </div>
  );
}
