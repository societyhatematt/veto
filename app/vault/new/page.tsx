"use client";

import Link from "next/link";
import { useState } from "react";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { Logo } from "@/components/Logo";

function toHex(bytes: Uint8Array) {
  return "0x" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default function NewVaultPage() {
  const [pub, setPub] = useState("");
  const [backupPub, setBackupPub] = useState("");
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState("");

  function generate() {
    setError("");
    try {
      const ownerSeed = crypto.getRandomValues(new Uint8Array(32));
      const backupSeed = crypto.getRandomValues(new Uint8Array(32));
      const owner = ml_dsa65.keygen(ownerSeed);
      const backup = ml_dsa65.keygen(backupSeed);
      const ownerPub = toHex(owner.publicKey);
      const backupPublic = toHex(backup.publicKey);
      setPub(ownerPub);
      setBackupPub(backupPublic);

      const backupFile = {
        warning: "This file is your Veto owner authority. Anyone with it can loosen rules after 24 hours. Veto never receives it.",
        scheme: "ML-DSA-65",
        ownerSeed: toHex(ownerSeed),
        ownerPublicKey: ownerPub,
        backupSeed: toHex(backupSeed),
        backupPublicKey: backupPublic,
        createdAt: new Date().toISOString(),
      };
      const blob = new Blob([JSON.stringify(backupFile, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "veto-owner-backup.json";
      a.click();
      URL.revokeObjectURL(url);
      setDownloaded(true);

      localStorage.setItem(
        "veto.demoVault",
        JSON.stringify({
          ownerPub,
          backupPub: backupPublic,
          maxBuy: "0.05",
          dailyCap: "0.20",
          createdAt: Date.now(),
        }),
      );
      owner.secretKey.fill(0);
      backup.secretKey.fill(0);
      ownerSeed.fill(0);
      backupSeed.fill(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Key generation failed");
    }
  }

  return (
    <div className="wrap" style={{ paddingBottom: 60 }}>
      <header className="header">
        <Link href="/"><Logo /></Link>
        <Link className="btn" href="/vault">Back to vault</Link>
      </header>
      <h1 style={{ letterSpacing: "-0.04em", fontSize: 40 }}>Owner key</h1>
      <p className="lede">
        Veto generates an ML-DSA-65 keypair in this browser. The private seed is written only to the backup file you download.
        It is never sent to the server.
      </p>
      <div className="panel form">
        <button className="btn btn-red" type="button" onClick={generate}>Generate key and download backup</button>
        {error && <p className="small" style={{ color: "var(--red)" }}>{error}</p>}
        {pub && (
          <>
            <div>
              <div className="k">Owner public key</div>
              <p className="small" style={{ wordBreak: "break-all" }}>{pub.slice(0, 42)}… ({(pub.length - 2) / 2} bytes)</p>
            </div>
            <div>
              <div className="k">Backup public key</div>
              <p className="small" style={{ wordBreak: "break-all" }}>{backupPub.slice(0, 42)}…</p>
            </div>
            <p className="small">
              {downloaded ? "Backup downloaded. Store it offline." : "Download the backup before leaving this page."}
              {" "}Deploying the vault on X Layer happens after the factory address is set. Until then this key is ready, and the dashboard stays in demo mode.
            </p>
            <Link className="btn" href="/vault">Open vault dashboard</Link>
          </>
        )}
      </div>
    </div>
  );
}
