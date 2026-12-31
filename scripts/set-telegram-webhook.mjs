#!/usr/bin/env node
// Registers the Telegram webhook for the Vercel deployment.
// Reads TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, and PUBLIC_APP_URL or VERCEL_URL.
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
const explicit = process.env.PUBLIC_APP_URL?.trim();
const vercel = process.env.VERCEL_URL?.trim();
const base = (explicit || (vercel ? `https://${vercel}` : "")).replace(/\/$/, "");

if (!token || !secret || !base.startsWith("https://")) {
  console.error("Need TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, and an https PUBLIC_APP_URL");
  process.exit(1);
}

const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    url: `${base}/api/telegram`,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  }),
});
const json = await res.json();
if (!json.ok) {
  console.error(json.description || "setWebhook failed");
  process.exit(1);
}
console.log("webhook set to", `${base}/api/telegram`);
