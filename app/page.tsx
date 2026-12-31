"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";

type Proof = {
  pqOwnerTx: number | null;
  refusals: number | null;
  protectedSwaps: number | null;
  feesWei: string | null;
  note: string;
};

const DAY_ONE = [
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
    proof?.feesWei == null ? "—" : `${(Number(proof.feesWei) / 1e18).toFixed(4)} OKB`;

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
          <p className="refuse-reason">Refused: would exceed daily spend cap ($200)</p>
          <div className="stamp-slot">
            <div className={`stamp ${slam ? "in" : ""}`}>REFUSED</div>
          </div>
          <p className="card-foot">No funds swapped · <b>logged onchain</b> · X Layer</p>
        </div>
      </section>

      <section className="proof" aria-label="Live proof">
        <div>
          <div className="k">Proof</div>
          <div className="small">{proof?.note ?? "Reading X Layer…"}</div>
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
        <div className="proof-links">
          {DAY_ONE.map((item) => (
            <a key={item.hash} href={item.url} target="_blank" rel="noreferrer">
              {item.label} <span className="muted">{item.hash.slice(0, 8)}…{item.hash.slice(-4)} ↗</span>
            </a>
          ))}
        </div>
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

      <p className="small" style={{ padding: "18px 0 80px" }}>
        X Layer mainnet · chain 196 · Uniswap v2 route through WOKB. Insurance and a full wallet scanner are out of scope.
      </p>

      <div className="sticky-cta">
        <Link className="btn btn-red" href="/vault/new">Open a vault</Link>
        <Link className="btn" href="/verdict">Check a token</Link>
      </div>
    </div>
  );
}
