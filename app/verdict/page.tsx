"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";

const QUANTUM_CAT = "0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb";

export default function VerdictIndex() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");

  function go(e: React.FormEvent) {
    e.preventDefault();
    const value = token.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
      setError("Enter a 20-byte token address on X Layer.");
      return;
    }
    router.push(`/verdict/${value}`);
  }

  return (
    <div className="wrap page">
      <header className="header">
        <Link href="/"><Logo /></Link>
        <Link className="btn" href="/vault">Vault</Link>
      </header>
      <h1 className="page-title">Check a token</h1>
      <p className="lede">One shareable verdict. Sources on every line. A missing or expired verdict cannot authorize a buy.</p>
      <form className="form" onSubmit={go}>
        <div className="field">
          <label htmlFor="token-address">Token address</label>
          <input
            id="token-address"
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder="0x…"
          />
        </div>
        {error && <p className="small" style={{ color: "var(--red)" }} role="alert">{error}</p>}
        <button className="btn btn-red" type="submit">Get verdict</button>
      </form>
      <div className="stack" style={{ marginTop: 16, maxWidth: 560 }}>
        <button
          className="btn"
          type="button"
          onClick={() => {
            setToken(QUANTUM_CAT);
            setError("");
          }}
        >
          Use Quantum Cat
        </button>
        <p className="small">Quantum Cat is a live X Layer token used here as a check, not an endorsement.</p>
      </div>
    </div>
  );
}
