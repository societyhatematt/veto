#!/usr/bin/env node
// Posts signed Telegram webhook updates to a local Next server.
// TELEGRAM_CAPTURE=1 records bot replies without calling Telegram.

import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const PORT = process.env.TELEGRAM_TEST_PORT || "3010";
const SECRET = "veto-webhook-test-secret";
const BASE = `http://127.0.0.1:${PORT}`;

function startServer() {
  const child = spawn("npx", ["next", "start", "--port", PORT], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      TELEGRAM_CAPTURE: "1",
      TELEGRAM_BOT_TOKEN: "test-token",
      TELEGRAM_WEBHOOK_SECRET: SECRET,
      PUBLIC_APP_URL: "https://veto-theta.vercel.app",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return child;
}

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // Server is still starting.
    }
    await delay(500);
  }
  throw new Error("local Next server did not become healthy");
}

async function post(body, secret = SECRET) {
  const res = await fetch(`${BASE}/api/telegram`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-bot-api-secret-token": secret,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

function update(text) {
  return {
    update_id: Date.now(),
    message: { message_id: 1, chat: { id: 4242 }, text },
  };
}

const server = startServer();
let failed = false;
try {
  await waitForHealth();

  const unsigned = await post(update("/start"), "wrong-secret");
  if (unsigned.status !== 401) throw new Error(`expected 401 for bad secret, got ${unsigned.status}`);

  const start = await post(update("/start"));
  if (start.status !== 200 || !start.json.ok) throw new Error(`/start webhook failed: ${JSON.stringify(start)}`);
  if (!start.json.replies?.some((text) => String(text).includes("Welcome to Veto"))) {
    throw new Error(`/start did not send the welcome message: ${JSON.stringify(start.json)}`);
  }

  const startCode = await post(update("/start NOCODE99"));
  if (startCode.status !== 200) throw new Error("/start with a code did not return 200");
  if (!startCode.json.replies?.some((text) => /not found|malformed|expired|orphaned/i.test(String(text)))) {
    throw new Error(`/start with a bad code did not explain the failure: ${JSON.stringify(startCode.json)}`);
  }

  const unknown = await post(update("/notacommand"));
  if (unknown.status !== 200) throw new Error("unknown command webhook failed");
  if (!unknown.json.replies?.some((text) => String(text).includes("Unknown command"))) {
    throw new Error(`unknown command was not handled: ${JSON.stringify(unknown.json)}`);
  }

  console.log("telegram webhook: signed /start replied with the welcome message");
  console.log("telegram webhook: /start with a missing code explained the failure");
  console.log("telegram webhook: unknown command was rejected");
  console.log("telegram webhook: bad secret returned 401");
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : error);
} finally {
  server.kill("SIGTERM");
}

if (failed) process.exit(1);
