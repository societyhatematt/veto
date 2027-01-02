# Veto

[![CI](https://github.com/societyhatematt/veto/actions/workflows/ci.yml/badge.svg)](https://github.com/societyhatematt/veto/actions/workflows/ci.yml)

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Chain](https://img.shields.io/badge/X%20Layer-196-E5484D.svg)](https://web3.okx.com/explorer/x-layer)
[![PQ](https://img.shields.io/badge/ML--DSA--65-precompile-E5484D.svg)](https://github.com/okx/xlayer-sdk)


**A trading wallet your FOMO can't override.**

Live: https://veto-theta.vercel.app

Telegram bot: https://t.me/VetoVaultBot

Docs: https://veto-theta.vercel.app/docs


## Look

<img src="assets/veto-logo.jpg" alt="Veto logo: five bars forming a raised hand, one red" width="160" />

A post-quantum trading vault for traders and agents on X Layer mainnet.
The owner sets the rules once: max per buy, daily spend cap, allowed
tokens and allowed routers. A session key can buy only inside those
rules, and every buy needs a fresh signed verdict on the token. If a
buy breaks a rule, the vault refuses it and no funds move.

Loosening the rules takes the owner's ML-DSA-65 key and a 24 hour wait.
Tightening, freezing and small withdrawals are instant.

The contracts are live on X Layer mainnet. They have not been audited.
Start with small amounts.

The look is near black with warm white text and a red refusal stamp.
The logo is a raised hand made of five bars, with one bar in red. The
landing card is a labelled sample refusal; the stamp lands once, and
motion is skipped for people who prefer reduced motion. Token verdicts
are printed as a receipt with the source of every check underneath it.

## Try it as a judge

1. Open https://veto-theta.vercel.app
2. Scroll to the proof strip. Live factory counts are separate from the
   Day 1 precompile checks, which used a standalone verifier and are not
   vault factory events. User and vault counts are the factory
   `accountCount`. If that number is 0, the strip shows 0.
3. Open the [Quantum Cat verdict](https://veto-theta.vercel.app/verdict/0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb).
   Each line shows a check and where the data came from: contract code,
   mint authority, freeze function, locked liquidity, a sell simulation,
   top holders, pool age, liquidity, GoPlus flags and proxy detection.
4. Paste another X Layer token address at
   https://veto-theta.vercel.app/verdict to get a signed verdict.
5. Open https://t.me/VetoVaultBot and send `/start`, then
   `/check 0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb`.
6. Open https://veto-theta.vercel.app/vault/new, connect OKX Wallet on
   X Layer chain 196, generate an owner key, set the rules, and create
   the vault. The browser creates an ML-DSA-65 owner key and a backup
   key and downloads them as a backup file. Neither seed is sent to the
   server.
7. Deposit a small amount of OKB, then use Protected buy on the vault
   page. A refused buy still lands as a `Refused` transaction and moves
   no funds.

The landing card is a labelled sample. The vault dashboard reads the
live vault balance, rules, pending timelock and events.

## Screenshots

![Veto landing page with the live proof strip](docs/screenshots/landing.png)

![Signed Quantum Cat verdict with the source of each check](docs/screenshots/verdict.png)

<img src="docs/screenshots/mobile-landing.png" alt="Veto landing page on mobile" width="360" />

## Live on X Layer mainnet

Deployed on 31 December 2026 on X Layer mainnet, chain ID 196, starting
at block 79964995, from deployer
`0x3750E5aa1F9361234F01a97d0D3B23561191B3fD`.
RPC: `https://rpc.xlayer.tech`.

| What | Address |
| --- | --- |
| VetoFactory ([deploy tx](https://www.oklink.com/xlayer/tx/0xa959c897b1676e02a62e8e8d6ff176742f6e2a3cb239d7cf7463100e09c3f61f)) | [`0x0988B64281B7fbB8B25500989420f99Bb2534a40`](https://www.oklink.com/xlayer/address/0x0988B64281B7fbB8B25500989420f99Bb2534a40) |
| PqHarness ([deploy tx](https://www.oklink.com/xlayer/tx/0x57701c8bf0c5e571a2fbf22459fe0fcecd756e55345f8ba5f16c2d6efd7099d8)) | [`0x496D5de5d059C4B8bdbDC6018698Aec2413709E1`](https://www.oklink.com/xlayer/address/0x496D5de5d059C4B8bdbDC6018698Aec2413709E1) |
| Day 1 PQ verifier ([deploy tx](https://www.oklink.com/xlayer/tx/0xfb0ea323a6f03e4f1029a2f1ade5312dbec5fc6df60f7d53ee922b14c4f769bf)) | [`0xe7C0AFd5827EFA2CF905DDfA3dAA7c75a491F1E1`](https://www.oklink.com/xlayer/address/0xe7C0AFd5827EFA2CF905DDfA3dAA7c75a491F1E1) |
| ML-DSA-65 precompile | `0x786c617965720000000000000000000000000100` |
| Uniswap v2 Router02 | [`0x182a927119d56008d921126764bf884221b10f59`](https://www.oklink.com/xlayer/address/0x182a927119d56008d921126764bf884221b10f59) |
| Uniswap v2 Factory | [`0xDf38F24fE153761634Be942F9d859f3DBA857E95`](https://www.oklink.com/xlayer/address/0xDf38F24fE153761634Be942F9d859f3DBA857E95) |
| WOKB | [`0xe538905cf8410324e03A5A23C1c177a474D59b2b`](https://www.oklink.com/xlayer/address/0xe538905cf8410324e03A5A23C1c177a474D59b2b) |
| Verdict signer | [`0x5f38420Bd33a585C90FDd38767E2d330C30952C8`](https://www.oklink.com/xlayer/address/0x5f38420Bd33a585C90FDd38767E2d330C30952C8) |
| Relayer | [`0x2Ed0f37517950a6f9C0302412f9186Bc8ae22838`](https://www.oklink.com/xlayer/address/0x2Ed0f37517950a6f9C0302412f9186Bc8ae22838) |
| Fee recipient and factory admin | [`0x3750E5aa1F9361234F01a97d0D3B23561191B3fD`](https://www.oklink.com/xlayer/address/0x3750E5aa1F9361234F01a97d0D3B23561191B3fD) |

The same addresses are in `deployments/xlayer-196.json` and
`config/deployments.json`. The app also reads `VETO_FACTORY_ADDRESS` and
`VETO_DEPLOY_BLOCK`. The Day 1 test account
[`0x625e198d520dd9BD423167eeC8581980F910344c`](https://www.oklink.com/xlayer/address/0x625e198d520dd9BD423167eeC8581980F910344c)
has no withdraw function. Do not send funds to it.

## Live demo transactions

### Seeded demo vault

Team demo vault, owner = team:
[`0x2cFDe0D0598CB7777eD00969548B060BF3ca44e4`](https://www.oklink.com/xlayer/address/0x2cFDe0D0598CB7777eD00969548B060BF3ca44e4)
([OKX explorer fallback](https://www.okx.com/web3/explorer/xlayer/address/0x2cFDe0D0598CB7777eD00969548B060BF3ca44e4)).
Read-only dashboard:
https://veto-theta.vercel.app/vault?address=0x2cFDe0D0598CB7777eD00969548B060BF3ca44e4

These are factory vault transactions. A session key cannot withdraw.
Withdrawals need the owner ML-DSA-65 signature. A bad owner signature reverts.

| Step | Result | Transaction |
| --- | --- | --- |
| Create vault | Factory created the team demo vault. | [OKLink](https://www.oklink.com/xlayer/tx/0x0a85a7ad9be247f6766059b66dcd81f2b77d2a985e85063f28ec35f4f6de5b49) · [fallback](https://www.okx.com/web3/explorer/xlayer/tx/0x0a85a7ad9be247f6766059b66dcd81f2b77d2a985e85063f28ec35f4f6de5b49) |
| Deposit | 0.002 OKB deposited. | [OKLink](https://www.oklink.com/xlayer/tx/0x682f09aaa5f99da1ff1112f2f196bcf753265266653fb26799a84dcde9c8d251) · [fallback](https://www.okx.com/web3/explorer/xlayer/tx/0x682f09aaa5f99da1ff1112f2f196bcf753265266653fb26799a84dcde9c8d251) |
| Allowed buy | 0.0003 OKB bought 6.2812 Quantum Cat. | [OKLink](https://www.oklink.com/xlayer/tx/0x3ba3efc2edf86527b506080cd668eb9931d1cb9260f41e802dd9d105026648a2) · [fallback](https://www.okx.com/web3/explorer/xlayer/tx/0x3ba3efc2edf86527b506080cd668eb9931d1cb9260f41e802dd9d105026648a2) |
| Refused over max buy | Reason MAX_BUY. 0 OKB moved. | [OKLink](https://www.oklink.com/xlayer/tx/0x2454cd037a467952e47e7d90ec7d56c15d11049cac831bcbc43ca42afd541338) · [fallback](https://www.okx.com/web3/explorer/xlayer/tx/0x2454cd037a467952e47e7d90ec7d56c15d11049cac831bcbc43ca42afd541338) |
| Refused non-allowlisted token | Session key buy refused with reason TOKEN. 0 OKB moved. | [OKLink](https://www.oklink.com/xlayer/tx/0xa79b9bf8a615233eec04b8c53a33ab3ec240b06834b678a925d224e936af691c) · [fallback](https://www.okx.com/web3/explorer/xlayer/tx/0xa79b9bf8a615233eec04b8c53a33ab3ec240b06834b678a925d224e936af691c) |
| PQ loosen queued | Owner ML-DSA-65 signature queued a loosen. The 24 hour wait started. | [OKLink](https://www.oklink.com/xlayer/tx/0xb019cf2c662efd6a083f1cbe6a51604ad16528c0987c086143bd90cf5a41201a) · [fallback](https://www.okx.com/web3/explorer/xlayer/tx/0xb019cf2c662efd6a083f1cbe6a51604ad16528c0987c086143bd90cf5a41201a) |

Live factory counts from these events, read on 31 December 2026:
PQ owner tx 1, refusals 2, protected swaps 1. The team demo vault is
not counted as a user.

### Day 1 precompile checks

The Day 1 checks ran on X Layer mainnet on 31 December 2026, before the
factory was deployed. They used a standalone verifier, not the vault
factory. Every transaction below succeeded.

| Step | Result | Transaction |
| --- | --- | --- |
| Valid ML-DSA-65 signature | The Day 1 verifier called the X Layer precompile and accepted the signature. | [`0x84d321d070390e9508241280b70959f6c2582394ae8e6e211235befa23f9151e`](https://www.oklink.com/xlayer/tx/0x84d321d070390e9508241280b70959f6c2582394ae8e6e211235befa23f9151e) |
| Tampered ML-DSA-65 signature | The verifier recorded a failed check. The transaction did not revert. | [`0xb67ffbbec3f6e17c126a59a6c544227424f3062664fac1aedabb1f8d7251ab96`](https://www.oklink.com/xlayer/tx/0xb67ffbbec3f6e17c126a59a6c544227424f3062664fac1aedabb1f8d7251ab96) |
| Test account deployed | Deployment-only check. Test contract, do not fund. | [`0xcca62764f99a3a6735975706cf19758ca0364f0e7a3a0cd0aaa57061fde44354`](https://www.oklink.com/xlayer/tx/0xcca62764f99a3a6735975706cf19758ca0364f0e7a3a0cd0aaa57061fde44354) |
| Protected swap | Honeypot simulation first, then 0.0005 OKB bought 9.53 Quantum Cat on Uniswap v2. | [`0x42bba6653c328ad9c166e4f249e557ecd1a14ab7ac214f4b146d2df900ef1fd3`](https://www.oklink.com/xlayer/tx/0x42bba6653c328ad9c166e4f249e557ecd1a14ab7ac214f4b146d2df900ef1fd3) |

The landing-page proof strip counts only events from vaults created by
the factory. Day 1 precompile checks are listed separately and are not
included in those counts. X Layer limits `eth_getLogs` to 100 blocks per
request, so the server reads 100-block ranges with limited concurrency,
remembers the last block it scanned and caches the result for 60 seconds.

## Quickstart

Foundry and Node.js are required.

```bash
npm install
export PATH="$HOME/.foundry/bin:$PATH"
forge test
```

That builds and tests the contracts with solc 0.8.28. It does not spend
anything.

For the website:

```bash
npm run dev
```

Open http://127.0.0.1:3000. Without a factory address the app runs in
demo mode. With the committed `config/deployments.json` it points at the
live factory. Health check: `/api/health`.

## What a judge runs

From a checkout:

1. `npm install && forge test`. Confirm the contract tests pass,
   including refusals that move no funds, the daily cap, missing and
   expired verdicts, replayed buys, the 24 hour timelock and owner
   cancellation. No spend.

2. `node scripts/verify-pq-live.mjs`. Checks the `contracts/vectors/ml-dsa-65.json`
   vector against the live X Layer precompile. Read-only, no spend.

3. Open VetoFactory on
   [OKLink](https://www.oklink.com/xlayer/address/0x0988B64281B7fbB8B25500989420f99Bb2534a40)
   and each Day 1 transaction above. Read-only, no spend.

4. Call the verdict API:
   `curl "https://veto-theta.vercel.app/api/verdict?token=0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb"`.
   Confirm the signer is the verdict signer address in the table.

5. Call `https://veto-theta.vercel.app/api/proof` and
   `https://veto-theta.vercel.app/api/health`.

## The problem

Memecoin trades happen in seconds, usually from a group chat and often
through a Telegram bot holding a hot key. The trader sets a budget in
their head, then breaks it. A new token can block selling, mint more
supply or pull its liquidity. A stolen hot key can take everything in
the wallet. A warning in the app helps only if the trader still listens,
and FOMO makes that unlikely.

Veto puts the rules in the contract that holds the funds. The bot and
the hot key cannot argue with them.

## What Veto does

`contracts/src/VetoFactory.sol` creates one `VetoAccount` per vault.
The initial limits, token allowlist, session key and owner key hashes
are set at creation, before funds arrive.

Enforced onchain:

- max per buy
- daily spend cap
- token allowlist and router allowlist
- fresh verdict from a known signer, with expiry
- session key expiry, nonce, and replay protection

A refused buy emits `Refused` and returns. The transaction lands. No
funds move. Missing, expired or badly signed verdicts are refusals.

Tightening, freezing and small withdrawals are instant. Loosening,
allowlist additions, large withdrawals and backup-key changes wait
24 hours. The owner can cancel a pending change. A backup ML-DSA-65 key
can start recovery of a new owner key after a 24 hour delay.

There is no daily loss limit. That would need a PnL oracle.

### How post-quantum signing is used

The owner authority is an ML-DSA-65 public key. The vault stores only
hashes of the owner key and the backup key. Owner actions carry a
signature over a digest that binds chain id, account, action, params,
nonce and expiry.

`contracts/src/libraries/MlDsa.sol` checks that signature with
`STATICCALL` to `0x786c617965720000000000000000000000000100`.

Input encoding follows the okx/xlayer-sdk ML-DSA README:

`publicKey (1952) || signature (3309) || message`

A valid signature returns a 32-byte word equal to 1. Empty output or 0
is a failure.

PQ is used for authority: who may loosen rules, withdraw large amounts,
cancel a timelock or recover. Session keys, the relayer and token
verdicts still use ECDSA. A verdict proves a signer checked the token.
It does not prove the token is safe, and a PQ signature would not change
that.

## Architecture

```mermaid
flowchart TB
    User["Trader or agent"] --> Session["Session key<br/>scoped and expiring"]
    Bot["Telegram bot<br/>@VetoVaultBot"] --> Session
    Owner["Owner<br/>ML-DSA-65 key in browser"] --> Account
    Session --> Account["VetoAccount<br/>X Layer mainnet, chain 196"]
    Account -->|STATICCALL| Precompile["X Layer ML-DSA-65 precompile"]
    Account -->|allowed buy| Router["Uniswap v2 Router02"]
    Account -->|refused| Refused["Refused event<br/>no funds move"]
    Verdict["Verdict service<br/>Vercel"] -->|signed verdict| Account
    Relayer["Relayer"] -->|sponsored gas| Account
    App["Web app"] --> Verdict
    Factory["VetoFactory"] -->|creates| Account
```

| Piece | What it does | Where |
| --- | --- | --- |
| VetoFactory | Creates vaults, registers verdict signers, sets the fee | `contracts/src/VetoFactory.sol` |
| VetoAccount | Holds funds and enforces limits, verdicts, sessions and timelocks | `contracts/src/VetoAccount.sol` |
| ML-DSA-65 library | Calls the X Layer precompile | `contracts/src/libraries/MlDsa.sol` |
| Verdict service | Reads chain data, simulates a sell, checks GeckoTerminal and GoPlus, signs the result | `lib/verdict.ts` |
| Telegram bot | Webhook handler for @VetoVaultBot | `lib/bot.ts` |
| Relayer | Pays gas for a vault's first three sponsored buys | `app/api/relay/route.ts` |
| Proof strip | Counts vault events since deployment | `lib/proof.ts` |
| Web app | Wallet connect, vault creation, deposits, rules, session keys, buys, verdict pages | `app/` |

## Use cases

- **X Layer memecoin traders.** Set a max per buy and a daily cap before
  the next launch. A late-night buy that breaks either one is refused.
- **Telegram trading bots.** Give the bot a session key that expires.
  It can only buy allowed tokens and cannot withdraw or loosen limits.
- **Trading agents.** An automated agent trades inside limits its owner
  controls with a post-quantum key.

## Business model

Each protected swap pays a fee of 30 basis points (0.30%) to the fee
address. The factory admin can change the fee, and the contract caps it
at 1%. A refused buy moves no funds and pays no swap fee. The verdict
page shows the direct Uniswap v2 quote and the quote after the fee.

Target users are X Layer memecoin traders, and agents or Telegram bots
that trade with a hot key they should not fully trust.

## Security boundary

| Key | Where it lives | What it can do |
| --- | --- | --- |
| ML-DSA-65 owner key | User device, generated in the browser | Loosen rules after 24h, large withdrawals after 24h, cancel a pending change, small withdrawals, add session keys |
| ML-DSA-65 backup key | User backup, offline | Start recovery of a new owner key, after 24h |
| Session key | Phone or Telegram bot, scoped and expiring | Buy only, inside the onchain rules |
| Verdict signer | Server secret `VERDICT_SIGNER_PRIVATE_KEY` | Sign token verdicts. Cannot move vault funds |
| Relayer | Server secret `RELAYER_PRIVATE_KEY` | Pay gas for sponsored buys. Cannot bypass vault policy |

A bad verdict can allow a buy that the rules otherwise permit, so the
factory admin can rotate the verdict signer. The factory admin manages verdict signers and fees.

Veto is not private. Vaults, swaps and refusals are public onchain.
This code is unaudited. See [SECURITY.md](SECURITY.md) for reporting.

## Running it yourself

```bash
forge test
node scripts/verify-pq-live.mjs
npm install
npm run dev
npm run build
```

Foundry forks do not implement the X Layer precompile, so the live RPC
check is the one that matters.

## Deploy

Run this only on the machine that holds the deployer key. The script
checks that the RPC is chain 196 and writes the addresses to
`deployments/xlayer-196.json`. Never commit the key.

```bash
export PATH="$HOME/.foundry/bin:$PATH"
export DEPLOYER_PRIVATE_KEY=...
export FEE_RECIPIENT=0x...
export VERDICT_SIGNER_ADDRESS=0x...
export FEE_BPS=30
bash scripts/deploy.sh
```

`FEE_RECIPIENT`, `VERDICT_SIGNER_ADDRESS` and `FEE_BPS` are optional.
The fee recipient defaults to the deployer and the fee to 30 basis
points. The deployer needs a small amount of OKB for gas. Copy
`deployments/xlayer-196.json` to `config/deployments.json` after
deploying. If no verdict signer was passed at deploy, register one on
the factory with `setVerdictSigner`.

Fund a separate relayer address with a small amount of OKB.

## Vercel

The app is a Next.js project. Bot updates arrive at `POST /api/telegram`.
There is no long-polling process. A daily cron at `/api/cron/telegram`
re-registers the webhook.

| Variable | Purpose |
| --- | --- |
| `XLAYER_RPC_URL` | X Layer mainnet RPC, `https://rpc.xlayer.tech` |
| `VETO_FACTORY_ADDRESS` | Deployed VetoFactory |
| `VETO_DEPLOY_BLOCK` | Block where the factory was deployed |
| `FEE_BPS` | Swap fee shown by the app, 30 in production |
| `DEMO_VAULT_ADDRESS` | Optional seeded demo vault. Shown on the proof strip as a team vault, not as a user |
| `PUBLIC_APP_URL` | Public URL with no trailing slash |
| `TELEGRAM_BOT_TOKEN` | Token for the Telegram bot |
| `TELEGRAM_WEBHOOK_SECRET` | Secret Telegram sends with each webhook request |
| `VERDICT_SIGNER_PRIVATE_KEY` | ECDSA key that signs token verdicts |
| `RELAYER_PRIVATE_KEY` | Key that pays for sponsored buys |
| `DATABASE_URL` | Postgres for Telegram chat links and sponsorship counts |
| `DATABASE_URL_UNPOOLED` | Optional direct Postgres URL, used only by the migrator |
| `CRON_SECRET` | Protects `GET /api/cron/telegram` |
| `DEPLOYER_PRIVATE_KEY`, `FEE_RECIPIENT`, `VERDICT_SIGNER_ADDRESS` | Deploy machine only. Not set on Vercel |

After the first deploy, set the webhook once:

```bash
PUBLIC_APP_URL=https://your-app.vercel.app \
TELEGRAM_BOT_TOKEN=... \
TELEGRAM_WEBHOOK_SECRET=... \
node scripts/set-telegram-webhook.mjs
```

Without `DATABASE_URL` the app keeps chat links, one-time Telegram codes
and sponsorship counts in memory, which does not survive across
serverless instances. When it is set, `npm run build` runs
`scripts/migrate.mjs`. Without `TELEGRAM_BOT_TOKEN` the webhook returns
503 and the web app still runs.

## Project layout

```
contracts/src/VetoFactory.sol     Vault factory, verdict signers, fees
contracts/src/VetoAccount.sol     Per-user vault and policy enforcement
contracts/src/libraries/MlDsa.sol ML-DSA-65 precompile call
contracts/src/HoneypotSim.sol     Sell simulation bytecode
contracts/src/PqHarness.sol       Thin ML-DSA-65 verification caller
contracts/test/                   Foundry tests
contracts/vectors/                ML-DSA-65 test vector
scripts/deploy.sh                 Deploy to X Layer mainnet
scripts/migrate.mjs               Postgres migrations
scripts/set-telegram-webhook.mjs  Register the Telegram webhook
app/                              Next.js pages and API routes
lib/                              Verdicts, bot, proof, storage
migrations/                       Database schema
config/deployments.json           Deployment read by the app
deployments/xlayer-196.json       Deployment written by the deploy script
LICENSE                           MIT
```

## Demo

Use small amounts. The contracts are unaudited.

1. **Stolen hot key refused.** Create a vault, deposit OKB, and buy from
   the connected wallet session or a phone session. Then try a buy over
   the max per buy, or a token that is not on the allowlist. The vault
   emits `Refused` and the balance does not change. The session key
   cannot withdraw or loosen rules.
2. **FOMO rug buy refused.** Allowlist a token whose verdict is NO, or
   paste a token that fails the sell simulation. `/buy` and the web buy
   still submit the signed verdict. The transaction lands, the bot
   replies with the reason and an OKLink link, and no funds move.
3. **Clean buy allowed.** Allowlist Quantum Cat
   `0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb` and buy a small amount
   under the max. The vault takes the 30 bps fee and swaps through
   Uniswap v2 Router02. The buy form shows the direct quote and the
   quote after the fee.
4. **Loosening needs the PQ key and 24 hours.** Load the owner backup,
   queue a higher max buy, and watch the countdown. The new limits do
   not apply until 24 hours pass. Cancel with the same owner key if you
   do not want the change. Tightening and freezing stay instant.

## Status

The web app creates vaults on X Layer, deposits OKB, sets rules, issues
session keys, and submits protected buys. The Telegram bot links with a
one-time `/link <code>` and submits signed buys through the vault. The
activity feed and proof strip read live events.

The deployed factory at
`0x0988B64281B7fbB8B25500989420f99Bb2534a40` already supports these
flows. This change does not redeploy contracts.

## Disclaimer

Veto is beta software. The contracts are unaudited and live on X Layer
mainnet. Use small amounts only.

Vercel Analytics records page views. When Postgres is connected, Neon
stores Telegram chat links, one-time link codes, and sponsorship counts.
Veto does not store owner keys, backup seeds, or wallet seed phrases.

## Known Limitations & Roadmap

- **No database connected in production yet.** Until Postgres is
  connected, Telegram chat links, one-time codes and sponsorship counts
  are in memory and do not survive across serverless instances.
- **No daily loss limit.** Veto does not trust a PnL oracle.
- **Verdicts are checks, not guarantees.** GoPlus coverage on X Layer is
  partial and is not the only hard-fail source. The sell check is an
  `eth_call` simulation, which spends no gas.
- **Public RPC limits.** X Layer returns at most 100 blocks per log
  request. Caching keeps the proof strip fast, but a long history would
  be better served by an indexer.
- **Unaudited.** Only owner authority is post-quantum; session,
  relayer and verdict keys are ECDSA.
- **Session keys cannot withdraw.** A buy session can only buy inside
  the rules. Withdrawals need the owner ML-DSA-65 signature. A bad
  owner signature reverts and moves no funds.
- **Relayer balance.** Sponsored buys need OKB on the relayer address.
  After the first three sponsored trades, the web app can submit the
  same buy with the user's wallet paying gas.

## License

MIT. Copyright (c) 2026 Nwalo Chiedozie Matthew.
