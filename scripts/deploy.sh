#!/usr/bin/env bash
# Deploy Veto to X Layer mainnet (chain 196).
# Reads DEPLOYER_PRIVATE_KEY from the environment. Never commit that key.
# Writes deployed addresses to deployments/xlayer-196.json.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -z "${DEPLOYER_PRIVATE_KEY:-}" ]]; then
  echo "DEPLOYER_PRIVATE_KEY is not set" >&2
  exit 1
fi

RPC_URL="${XLAYER_RPC_URL:-https://rpc.xlayer.tech}"
CHAIN_ID="$(cast chain-id --rpc-url "$RPC_URL")"
if [[ "$CHAIN_ID" != "196" ]]; then
  echo "RPC chain id is $CHAIN_ID, expected 196" >&2
  exit 1
fi

export FEE_BPS="${FEE_BPS:-30}"

forge script contracts/script/Deploy.s.sol:Deploy \
  --rpc-url "$RPC_URL" \
  --private-key "$DEPLOYER_PRIVATE_KEY" \
  --broadcast \
  --slow

python3 - "$ROOT" << 'PY'
import json, os, sys, glob
root = sys.argv[1]
broadcasts = sorted(glob.glob(os.path.join(root, "broadcast/Deploy.s.sol/196/run-*.json")))
if not broadcasts:
    raise SystemExit("no broadcast file found")
with open(broadcasts[-1]) as f:
    data = json.load(f)
factory = None
harness = None
block = None
for tx in data.get("transactions", []):
    name = tx.get("contractName")
    addr = tx.get("contractAddress")
    if name == "VetoFactory":
        factory = addr
    elif name == "PqHarness":
        harness = addr
receipts = data.get("receipts") or []
if receipts:
    block = int(receipts[0].get("blockNumber", "0x0"), 16)
out = {
    "chainId": 196,
    "rpcUrl": os.environ.get("XLAYER_RPC_URL", "https://rpc.xlayer.tech"),
    "explorer": "https://www.okx.com/web3/explorer/xlayer",
    "factory": factory,
    "pqHarness": harness,
    "deployBlock": block,
    "router": "0x182a927119d56008d921126764bf884221b10f59",
    "wokb": "0xe538905cf8410324e03A5A23C1c177a474D59b2b",
    "mlDsaPrecompile": "0x786c617965720000000000000000000000000100",
    "feeBps": int(os.environ.get("FEE_BPS", "30")),
}
path = os.path.join(root, "deployments/xlayer-196.json")
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, "w") as f:
    json.dump(out, f, indent=2)
    f.write("\n")
print("wrote", path)
print(json.dumps(out, indent=2))
PY
