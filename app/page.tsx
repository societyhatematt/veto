"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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

function dash(value: number | string | null | undefined, live: boolean | undefined) {
  if (!live || value === null || value === undefined) return "—";
  return String(value);
}

export default function HomePage() {
  const [proof, setProof] = useState<Proof | null>(null);
  const [proofError, setProofError] = useState(false);
  const [slam, setSlam] = useState(false);
  const [sticky, setSticky] = useState(false);
  const heroActions = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/proof")
      .then((r) => r.json())
      .then((json: Proof) => {
        setProof(json);
        setProofError(false);
      })
      .catch(() => {
        setProof(null);
        setProofError(true);
      });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) setSlam(true);
    else {
      const id = window.setTimeout(() => setSlam(true), 280);
      return () => window.clearTimeout(id);
    }
  }, []);

  useEffect(() => {
    const node = heroActions.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => setSticky(!entry.isIntersecting),
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.getElementById("site-footer")?.classList.toggle("has-sticky", sticky);
  }, [sticky]);

  const live = Boolean(proof?.live);
  const fees =
    !live || proof?.feesWei == null
      ? "—"
      : `${(Number(proof.feesWei) / 1e18).toFixed(7).replace(/0+$/, "").replace(/\.$/, "")} OKB`;

  const proofStatus = proofError
    ? "Could not read live factory counts."
    : !proof
      ? "Reading live factory counts…"
      : proof.live
        ? proof.factoryNote
        : proof.note || "Proof scan is still catching up.";

  return (
    <div className={`wrap page ${sticky ? "has-sticky" : ""}`}>
      <header className="header">
        <Link href="/"><Logo /></Link>
        <nav className="nav" aria-label="Primary">
          <a href="#how">How it works</a>
          <Link href="/verdict">Verdict</Link>
          <Link href="/docs">Docs</Link>
        </nav>
        <Link className="btn btn-ghost" href="/vault">Vault</Link>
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
          <div className="hero-actions" ref={heroActions}>
            <Link className="btn btn-red" href="/vault/new">Open a vault</Link>
            <Link className="btn" href="/verdict">Check a token</Link>
          </div>
        </div>

        <div className={`sample-card ${slam ? "shake" : ""}`}>
          <div className="sample-top">
            <strong>$PEPE2</strong>
            <span className="sample-pill">SAMPLE</span>
          </div>
          <p className="sample-sub">Swap 0.05 OKB for $PEPE2</p>
          <p className="refuse-reason">Refused: would exceed daily spend cap</p>
          <div className="stamp-slot">
            <div className={`stamp ${slam ? "in" : ""}`}>REFUSED</div>
          </div>
          <p className="card-foot">Labelled sample. No funds swapped. X Layer</p>
        </div>
      </section>

      <section className="proof-block" aria-label="Live factory proof">
        <div className="proof-heading">
          <div className="k">Live factory counts</div>
          <p className="small status-line" role="status">{proofStatus}</p>
        </div>
        <div className="proof">
          <div>
            <div className="k">Users</div>
            <div className="v">{dash(proof?.users, live)}</div>
            <div className="small">Factory vaults except the labeled team demo vault.</div>
          </div>
          <div>
            <div className="k">Vaults</div>
            <div className="v">{dash(proof?.vaults, live)}</div>
          </div>
          <div>
            <div className="k">PQ owner tx</div>
            <div className="v">{dash(proof?.pqOwnerTx, live)}</div>
          </div>
          <div>
            <div className="k">Refusals</div>
            <div className="v">{dash(proof?.refusals, live)}</div>
          </div>
          <div>
            <div className="k">Protected swaps</div>
            <div className="v">{dash(proof?.protectedSwaps, live)}</div>
          </div>
          <div>
            <div className="k">Fees collected</div>
            <div className="v">{fees}</div>
          </div>
        </div>
        {proof?.demoVault && (
          <div className="demo-vault">
            <div className="k">{proof.demoVault.label}</div>
            <p className="small">Owner: {proof.demoVault.owner}. Team demo vault, not counted as a user.</p>
            <p className="small addr">
              <a href={`/vault?address=${proof.demoVault.address}`}>{proof.demoVault.address}</a>
            </p>
            {proof.demoVault.balanceWei != null && (
              <p className="small">Balance {(Number(proof.demoVault.balanceWei) / 1e18).toFixed(4)} OKB</p>
            )}
            <p className="small">
              <a href={proof.demoVault.url} target="_blank" rel="noreferrer">OKLink</a>
              {" · "}
              <a href={proof.demoVault.fallbackUrl} target="_blank" rel="noreferrer">OKX explorer fallback</a>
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
        {!proof && !proofError && <p className="small">Loading Day 1 links…</p>}
      </section>

      <section className="trust" id="how">
        <div>
          <div className="k">Daily spend cap</div>
          <div className="small">Session keys only. Never your seed phrase. The bot key expires. There is no loss oracle.</div>
        </div>
        <div>
          <div className="k">24h timelock</div>
          <div className="small">Loosen rules? Wait 24 hours. The post-quantum owner can cancel. Tighten or freeze instantly.</div>
        </div>
        <div>
          <div className="k">Post-quantum owner key</div>
          <div className="small">ML-DSA-65 owner key, plus a delayed backup key. The only way to break your own rules. Verified on X Layer.</div>
        </div>
      </section>

      <p className="small" style={{ padding: "18px 0 24px" }}>
        X Layer mainnet, chain 196, Uniswap v2 route through WOKB. Insurance and a full wallet scanner are out of scope.
        {" "}
        <a href={oklinkAddress("0x0988B64281B7fbB8B25500989420f99Bb2534a40")}>Factory on OKLink</a>
        {" · "}
        <a href={okxAddress("0x0988B64281B7fbB8B25500989420f99Bb2534a40")}>OKX explorer fallback</a>
      </p>

      <div className={`sticky-cta ${sticky ? "is-visible" : ""}`}>
        <Link className="btn btn-red" href="/vault/new">Open a vault</Link>
        <Link className="btn" href="/verdict">Check a token</Link>
      </div>
    </div>
  );
}
