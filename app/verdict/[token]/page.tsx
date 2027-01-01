"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";

type Line = { key: string; label: string; value: string; status: string; source: string };
type Verdict = {
  token: string;
  symbol: string;
  name: string;
  decimals: number | null;
  riskScore: number;
  statusLabel: string;
  expiry: number;
  lines: Line[];
  hardFails: string[];
  cautions: string[];
  signer: string | null;
  demoSigner: boolean;
  quote: {
    amountInOkb: string;
    directOutTokens: string | null;
    routedOutTokens: string | null;
    feeBps: number;
  } | null;
  error?: string;
};

function mark(status: string) {
  if (status === "fail") return "✕";
  if (status === "caution") return "!";
  if (status === "pass") return "✓";
  return "·";
}

function tokenTitle(verdict: Verdict) {
  if (!verdict.symbol || verdict.symbol === verdict.name) return verdict.name;
  return `${verdict.name} · ${verdict.symbol}`;
}

export default function VerdictReceipt() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(token)) {
      setError("Token must be a 20-byte address");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    fetch(`/api/verdict?token=${token}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Verdict failed");
        setVerdict(json);
      })
      .catch((err) => {
        setVerdict(null);
        setError(err instanceof Error ? err.message : "Verdict failed");
      })
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const share = () => {
    const text = verdict
      ? `Veto verdict for ${verdict.name} (${verdict.symbol}): ${verdict.statusLabel}, risk ${verdict.riskScore}/100. ${window.location.href}`
      : window.location.href;
    window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const stamp = verdict?.statusLabel === "NO" ? "VERDICT: NO" : verdict?.statusLabel === "CAUTION" ? "VERDICT: CAUTION" : "VERDICT: PASS";

  return (
    <div className="receipt-page">
      <div className="receipt-shell">
        <div className="receipt-nav">
          <Link href="/"><Logo /></Link>
          <Link className="btn" href="/verdict">Check another token</Link>
        </div>
        <article className="receipt">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <h1>veto · verdict</h1>
            <span>Checked {new Date().toISOString().slice(11, 16)} UTC</span>
          </div>
          <hr className="dash" />
          <p style={{ margin: 0, fontSize: 13 }}>
            {verdict ? tokenTitle(verdict) : "Reading token"} · X Layer · {token.slice(0, 6)}…{token.slice(-4)}
          </p>
          <hr className="dash" />
          {error && (
            <div>
              <p className="fail" role="alert">{error}</p>
              <button className="btn" type="button" onClick={load} style={{ marginTop: 8, color: "#1a1916", borderColor: "#b9b3a8" }}>
                Try again
              </button>
            </div>
          )}
          {loading && !error && (
            <div aria-live="polite">
              <p>Reading chain, liquidity, and sell simulation…</p>
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton short" />
            </div>
          )}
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
              <p className="src">Risk score {verdict.riskScore}/100. 100 is a clean check. Each hard fail subtracts 25, each caution 8, each unknown 3.</p>
              <hr className="dash" />
              <p className="src">
                Veto verdict signer {verdict.signer ?? "—"}
                {verdict.demoSigner ? " · demo signer, not registered on the factory" : ""}
              </p>
              <p className="src">Expires {new Date(verdict.expiry * 1000).toISOString()}</p>
              {verdict.quote && (
                <p className="src">
                  {verdict.quote.amountInOkb} OKB quote · direct {verdict.quote.directOutTokens ?? "unavailable"} {verdict.symbol}
                  {" · "}after {verdict.quote.feeBps} bps fee {verdict.quote.routedOutTokens ?? "unavailable"} {verdict.symbol}
                </p>
              )}
            </>
          )}
        </article>
        <div className="receipt-actions">
          <button className="btn" type="button" onClick={share}>Share on X</button>
          <Link className="btn btn-red" href="/vault/new">Protect my wallet</Link>
        </div>
      </div>
    </div>
  );
}
