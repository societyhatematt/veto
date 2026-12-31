"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type Line = { key: string; label: string; value: string; status: string; source: string };
type Verdict = {
  token: string;
  symbol: string;
  statusLabel: string;
  expiry: number;
  lines: Line[];
  hardFails: string[];
  cautions: string[];
  signer: string | null;
  demoSigner: boolean;
  quote: { directOut: string | null; routedOut: string | null; feeBps: number } | null;
  error?: string;
};

function mark(status: string) {
  if (status === "fail") return "✕";
  if (status === "caution") return "!";
  if (status === "pass") return "✓";
  return "·";
}

export default function VerdictReceipt() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(token)) {
      setError("Invalid token address");
      return;
    }
    fetch(`/api/verdict?token=${token}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Verdict failed");
        setVerdict(json);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Verdict failed"));
  }, [token]);

  const share = () => {
    const text = verdict
      ? `Veto verdict for $${verdict.symbol}: ${verdict.statusLabel}. ${window.location.href}`
      : window.location.href;
    window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const stamp = verdict?.statusLabel === "NO" ? "VERDICT: NO" : verdict?.statusLabel === "CAUTION" ? "VERDICT: CAUTION" : "VERDICT: PASS";

  return (
    <div className="receipt-page">
      <div>
        <article className="receipt">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <h1>veto · verdict</h1>
            <span>{new Date().toISOString().slice(11, 16)} UTC</span>
          </div>
          <hr className="dash" />
          <p style={{ margin: 0, fontSize: 13 }}>
            ${verdict?.symbol ?? "…"} · X Layer · {token.slice(0, 6)}…{token.slice(-4)}
          </p>
          <hr className="dash" />
          {error && <p className="fail">{error}</p>}
          {!verdict && !error && <p>Reading chain, liquidity, and sell simulation…</p>}
          {verdict?.lines.map((line) => (
            <div key={line.key}>
              <div className="rline">
                <span>{line.label}</span>
                <span className="dots" />
                <span className={line.status === "fail" ? "fail" : line.status === "caution" ? "warn" : line.status === "pass" ? "ok" : ""}>
                  {line.value} {mark(line.status)}
                </span>
              </div>
              <p className="src">src: {line.source}</p>
            </div>
          ))}
          {verdict && (
            <>
              <hr className="dash" />
              <div className="verdict-stamp">{stamp}</div>
              <hr className="dash" />
              <p className="src">
                signed by {verdict.signer ? `${verdict.signer.slice(0, 8)}…` : "—"}
                {verdict.demoSigner ? " · demo signer, not yet on the factory" : ""}
                {" · "}expires {new Date(verdict.expiry * 1000).toISOString().slice(11, 16)} UTC
              </p>
              {verdict.quote && (
                <p className="src">
                  0.01 OKB quote · direct {verdict.quote.directOut ?? "—"} · after {verdict.quote.feeBps} bps fee {verdict.quote.routedOut ?? "—"}
                </p>
              )}
            </>
          )}
        </article>
        <div className="receipt-actions" style={{ width: "min(420px, 100%)" }}>
          <button className="btn" type="button" onClick={share}>Share on X</button>
          <Link className="btn btn-red" href="/vault/new">Protect my wallet</Link>
        </div>
      </div>
    </div>
  );
}
