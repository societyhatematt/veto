#!/usr/bin/env node
// Live check: a real ML-DSA-65 vector must verify on the X Layer precompile,
// and a one-byte tamper must fail. Read-only. Spends no gas.
import { readFileSync } from "node:fs";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const RPC = process.env.XLAYER_RPC_URL || "https://rpc.xlayer.tech";
const PRECOMPILE = "0x786c617965720000000000000000000000000100";
const vector = JSON.parse(readFileSync(new URL("../contracts/vectors/ml-dsa-65.json", import.meta.url), "utf8"));

function fromHex(hex) {
  return Uint8Array.from(Buffer.from(hex.slice(2), "hex"));
}
function toHex(bytes) {
  return "0x" + Buffer.from(bytes).toString("hex");
}

async function call(data) {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to: PRECOMPILE, data }, "latest"],
    }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "rpc error");
  return json.result;
}

const pk = fromHex(vector.publicKey);
const sig = fromHex(vector.signature);
const msg = fromHex(vector.message);
if (pk.length !== 1952 || sig.length !== 3309) throw new Error("vector length mismatch");
if (!ml_dsa65.verify(sig, msg, pk)) throw new Error("local noble verify failed");

const input = toHex(Buffer.concat([Buffer.from(pk), Buffer.from(sig), Buffer.from(msg)]));
const good = await call(input);
if (!good || BigInt(good) !== 1n) throw new Error(`precompile rejected valid vector: ${good}`);

const badSig = Buffer.from(sig);
badSig[0] ^= 1;
const bad = await call(toHex(Buffer.concat([Buffer.from(pk), badSig, Buffer.from(msg)])));
if (!bad || BigInt(bad) !== 0n) throw new Error(`precompile accepted tampered vector: ${bad}`);

console.log("ML-DSA-65 vector verified on", RPC);
console.log("valid ->", good);
console.log("tampered ->", bad);
