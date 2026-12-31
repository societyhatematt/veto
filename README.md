# Veto

**A trading wallet your FOMO can't override.**

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Chain](https://img.shields.io/badge/X%20Layer-196-E5484D.svg)](https://web3.okx.com/explorer/x-layer)
[![PQ](https://img.shields.io/badge/ML--DSA--65-precompile-E5484D.svg)](https://github.com/okx/xlayer-sdk)

Status: contracts, tests, verdict service, Telegram webhook, relayer, and web app are in this repo. The Next.js app is built for Vercel. VetoFactory is deployed on X Layer mainnet.

Veto is a FOMO-proof vault for traders and agents on X Layer. A session key can buy only inside rules the owner set. Loosening those rules takes a post-quantum owner key and 24 hours.

## Architecture

```mermaid
flowchart LR
  User[Trader or agent] --> Session[Session key]
  Session --> Account[VetoAccount]
  Owner[ML-DSA-65 owner key] --> Account
  Account --> Precompile[X Layer ML-DSA precompile]
  Account --> Router[Uniswap v2 Router02]
  Verdict[Verdict service] --> Account
  Bot[Telegram bot] --> Session
  Relayer[Relayer] --> Account
  App[Web app] --> Verdict
  App --> Account
```

## How post-quantum signing is used

The owner authority is an ML-DSA-65 public key. Owner actions carry a signature over a digest that binds chain id, account, action, params, nonce, and expiry.

The contract checks that signature with `STATICCALL` to `0x786c617965720000000000000000000000000100`.

Input encoding follows the okx/xlayer-sdk ML-DSA README:

`publicKey (1952) || signature (3309) || message`

A valid signature returns a 32-byte word equal to 1. Empty output or 0 is a failure.

PQ is used for authority: who may loosen rules, withdraw large amounts, cancel a timelock, or recover. It is not used for token verdicts. A verdict proves a signer checked the token. It does not prove the token is safe, and a PQ signature would not change that.

`@noble/post-quantum` ML-DSA-65 signatures were checked against the live precompile. A known vector is in `contracts/vectors/ml-dsa-65.json`.

## Policy

Enforced onchain:

- max per buy
- daily spend cap
- token allowlist and router allowlist
- fresh verdict from a known signer, with expiry
- session key expiry, nonce, and replay protection

There is no daily loss limit. That would need a PnL oracle.

A refused buy emits `Refused` and returns. The transaction lands. No funds move.

Tightening, freezing, and small withdrawals are instant. Loosening, allowlist additions, large withdrawals, and backup-key changes wait 24 hours. The owner can cancel a pending change.

## Business model

Each protected swap pays a small fee in basis points to the fee address. The verdict page shows the direct Uniswap v2 quote and the quote after the fee.

Target users: X Layer memecoin traders, and agents or Telegram bots that trade with a hot key they should not fully trust.

## Day 1 mainnet proof

Checked on X Layer mainnet. Explorer links use OKLink.

| Proof | Result | Transaction |
|---|---|---|
| PQ verifier | `0xe7C0AFd5827EFA2CF905DDfA3dAA7c75a491F1E1` | [contract activity is the two txs below](https://www.oklink.com/xlayer/address/0xe7C0AFd5827EFA2CF905DDfA3dAA7c75a491F1E1) |
| Valid ML-DSA signature | Transaction succeeded. Verifier log ends in `1`. | [0x84d321d070390e9508241280b70959f6c2582394ae8e6e211235befa23f9151e](https://www.oklink.com/xlayer/tx/0x84d321d070390e9508241280b70959f6c2582394ae8e6e211235befa23f9151e) |
| Tampered signature | Transaction succeeded and recorded a failed check. Verifier log ends in `0`. | [0xb67ffbbec3f6e17c126a59a6c544227424f3062664fac1aedabb1f8d7251ab96](https://www.oklink.com/xlayer/tx/0xb67ffbbec3f6e17c126a59a6c544227424f3062664fac1aedabb1f8d7251ab96) |
| Swap | 0.0005 OKB through Uniswap v2 Router02 into Quantum Cat. Succeeded. | [0x42bba6653c328ad9c166e4f249e557ecd1a14ab7ac214f4b146d2df900ef1fd3](https://www.oklink.com/xlayer/tx/0x42bba6653c328ad9c166e4f249e557ecd1a14ab7ac214f4b146d2df900ef1fd3) |

The landing-page proof strip still reads live factory logs. Those counts stay blank until `VetoFactory` is deployed and `VETO_DEPLOY_BLOCK` is set. The Day 1 transactions above are the verified mainnet checks.

## Addresses

| Item | Address |
|---|---|
| Chain | X Layer mainnet, 196 |
| RPC | `https://rpc.xlayer.tech` |
| ML-DSA precompile | `0x786c617965720000000000000000000000000100` |
| Uniswap v2 Router02 | `0x182a927119d56008d921126764bf884221b10f59` |
| Uniswap v2 Factory | `0xDf38F24fE153761634Be942F9d859f3DBA857E95` |
| WOKB | `0xe538905cf8410324e03A5A23C1c177a474D59b2b` |
| VetoFactory | `0x0988B64281B7fbB8B25500989420f99Bb2534a40` ([deploy tx](https://www.oklink.com/xlayer/tx/0xa959c897b1676e02a62e8e8d6ff176742f6e2a3cb239d7cf7463100e09c3f61f), block 79964995) |
| PqHarness | `0x496D5de5d059C4B8bdbDC6018698Aec2413709E1` ([deploy tx](https://www.oklink.com/xlayer/tx/0x57701c8bf0c5e571a2fbf22459fe0fcecd756e55345f8ba5f16c2d6efd7099d8)) |
| Verdict signer | `0x5f38420Bd33a585C90FDd38767E2d330C30952C8` |
| Relayer | `0x2Ed0f37517950a6f9C0302412f9186Bc8ae22838` |
| Fee recipient | `0x3750E5aa1F9361234F01a97d0D3B23561191B3fD` |

After deploy, `deployments/xlayer-196.json` and `config/deployments.json` hold the factory address. The app also reads `VETO_FACTORY_ADDRESS` and `VETO_DEPLOY_BLOCK`.

## Deploy

Do not deploy from a machine that does not hold the deployer key. The script reads `DEPLOYER_PRIVATE_KEY` and writes addresses to JSON. It does not print the key.

```bash
export PATH="$HOME/.foundry/bin:$PATH"
export DEPLOYER_PRIVATE_KEY=...
# optional: FEE_RECIPIENT, VERDICT_SIGNER_ADDRESS, FEE_BPS
bash scripts/deploy.sh
```

The deployer wallet needs a small amount of OKB. Owner ML-DSA checks cost about 235k gas, mostly calldata, and only on owner actions.

Then set `VETO_FACTORY_ADDRESS` and `VETO_DEPLOY_BLOCK` on the web app, and register the verdict signer on the factory if it was not passed at deploy.

## Vercel

The app is a Next.js project. Bot updates arrive at `POST /api/telegram`. There is no long-polling process. A daily cron at `/api/cron/telegram` re-registers the webhook.

```bash
npm install
npm run build
```

Set these on the Vercel project:

- `XLAYER_RPC_URL`
- `VETO_FACTORY_ADDRESS`
- `VETO_DEPLOY_BLOCK`
- `FEE_BPS`
- `PUBLIC_APP_URL`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `VERDICT_SIGNER_PRIVATE_KEY`
- `RELAYER_PRIVATE_KEY`
- `DATABASE_URL`
- `DATABASE_URL_UNPOOLED` (optional, migrator only)
- `CRON_SECRET`

`DEPLOYER_PRIVATE_KEY`, `FEE_RECIPIENT`, and `VERDICT_SIGNER_ADDRESS` are for the deploy machine, not Vercel.

After the first deploy, set the webhook once:

```bash
PUBLIC_APP_URL=https://your-app.vercel.app \
TELEGRAM_BOT_TOKEN=... \
TELEGRAM_WEBHOOK_SECRET=... \
node scripts/set-telegram-webhook.mjs
```

`DATABASE_URL` is optional for a demo. Set it if Telegram chat links and relayer sponsorship counts must persist. Vercel Postgres or any Postgres URL works. The build runs `scripts/migrate.mjs` when `DATABASE_URL` is present.

## Run locally

```bash
forge test
node scripts/verify-pq-live.mjs
npm install
npm run dev
```

- App: `http://127.0.0.1:3000`
- Verdict: `/verdict`
- Health: `/api/health`
- Telegram webhook: `POST /api/telegram`

Without `TELEGRAM_BOT_TOKEN`, the webhook returns 503 and the web app still runs. Without a factory address, the app runs in demo mode. Proof counts stay blank until live factory logs exist.

## Tests

`forge test` covers refusal without fund movement, daily cap, missing and expired verdicts, replay of a signed buy, the 24h timelock, owner cancel, and forwarding of a real ML-DSA vector.

`node scripts/verify-pq-live.mjs` checks that vector against the live X Layer precompile. Foundry forks do not implement the X Layer precompile, so the live RPC check is the one that matters.

## License

MIT. Copyright (c) 2026 Nwalo Chiedozie Matthew.
