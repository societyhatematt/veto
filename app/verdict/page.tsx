"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";

export default function VerdictIndex() {
  const router = useRouter();
  const [token, setToken] = useState("0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb");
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
    <div className="wrap" style={{ paddingBottom: 48 }}>
      <header className="header">
        <Link href="/"><Logo /></Link>
        <Link className="btn" href="/vault">Open vault</Link>
      </header>
      <h1 style={{ letterSpacing: "-0.04em" }}>Check a token</h1>
      <p className="lede">One shareable verdict. Sources on every line. A missing or expired verdict cannot authorize a buy.</p>
      <form className="form" onSubmit={go}>
        <input type="text" value={token} onChange={(e) => setToken(e.target.value)} spellCheck={false} aria-label="Token address" />
        {error && <p className="small" style={{ color: "var(--red)" }}>{error}</p>}
        <button className="btn btn-red" type="submit">Get verdict</button>
      </form>
      <p className="small" style={{ marginTop: 16 }}>
        Example is Quantum Cat on X Layer, used here as a live check, not an endorsement.
      </p>
    </div>
  );
}
