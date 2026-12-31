# Security

Veto holds trading funds in a per-user contract. Treat every key as sensitive.

## What each key can do

| Key | Where it lives | What it can do |
|---|---|---|
| ML-DSA-65 owner key | User device. Generated in the browser. Never uploaded. | Loosen rules after 24h, large withdrawals after 24h, cancel a pending change, small withdrawals, add session keys. |
| ML-DSA-65 backup key | User backup, offline. | Start recovery of a new owner key, after a 24h delay. |
| Session key | Phone or Telegram bot. Scoped and expiring. | Buy only, inside the onchain rules. Cannot withdraw or loosen limits. |
| Verdict signer | Server secret `VERDICT_SIGNER_PRIVATE_KEY`. | Sign a token verdict. Cannot move vault funds. A bad verdict can allow a buy the rules otherwise permit, so rotate it through the factory admin. |
| Relayer | Server secret `RELAYER_PRIVATE_KEY`. | Pay gas for sponsored buys. Cannot bypass vault policy. |
| Deployer | Deploy machine only, `DEPLOYER_PRIVATE_KEY`. | Deploy the factory. Not used by the web app. |

## Rules

- Do not commit private keys, bot tokens, or owner seeds.
- The browser key flow downloads a backup and does not POST the seed.
- A refused buy emits `Refused` and returns. It does not swap.
- Missing, expired, or badly signed verdicts are refusals.
- There is no daily loss limit. Veto does not trust a PnL oracle.
- Verdicts expire. Sources are listed on every line. GoPlus is partial on X Layer and is not the sole hard-fail source.
- The honeypot check is an `eth_call` simulation. It spends no gas and does not deploy the simulator.

## Reporting

Report a vulnerability privately to the repository owner. Do not open a public issue with a working exploit against a funded vault.
