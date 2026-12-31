import { formatEther, parseEther } from "viem";
import { buildVerdict } from "./verdict";
import { sql, type BotChat, type LinkCode } from "./db";
import { factoryAddress, isDemoMode } from "./config";
import { openSecret } from "./session-crypto";
import { submitProtectedBuy } from "./buy";
import { readActivity } from "./activity";
import { readSession, readVault } from "./vault-read";
import { quoteSwap } from "./quote";
import { formatTxReply } from "./explorer";

type CapturedReply = { chatId: number; text: string };

function captureStore(): CapturedReply[] {
  const g = globalThis as unknown as { vetoTelegramOutbox?: CapturedReply[] };
  g.vetoTelegramOutbox ??= [];
  return g.vetoTelegramOutbox;
}

export function telegramOutbox(): CapturedReply[] {
  return captureStore();
}

export function clearTelegramOutbox() {
  captureStore().length = 0;
}

const WELCOME = "Welcome to Veto 👋\n\nYour FOMO can't override this wallet.\n\n1. Open your vault and set your rules: max per buy, daily cap, allowed tokens.\n2. Buy through me. Rugs and anything over your limits get refused, and no funds move.\n3. Want looser limits? That takes your post-quantum owner key and 24 hours.\n\nI only hold a session key that expires. I never see your seed phrase.";

type TgUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number };
    text?: string;
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: { chat: { id: number } };
  };
};

function token(): string | null {
  const value = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return value ? value : null;
}

async function tg(method: string, body: Record<string, unknown>) {
  if (process.env.TELEGRAM_CAPTURE === "1" && method === "sendMessage") {
    captureStore().push({ chatId: Number(body.chat_id), text: String(body.text ?? "") });
    return { ok: true };
  }
  if (process.env.TELEGRAM_CAPTURE === "1") return { ok: true };
  const botToken = token();
  if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function reply(chatId: number, text: string, buttons?: Array<Array<{ text: string; url?: string; callback_data?: string }>>) {
  await tg("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: buttons ? { inline_keyboard: buttons } : undefined,
    disable_web_page_preview: true,
  });
}

function appUrl(): string {
  return publicAppUrl();
}

function okb(wei: string | bigint): string {
  return formatEther(typeof wei === "bigint" ? wei : BigInt(wei));
}

async function linkedChat(chatId: number): Promise<BotChat | null> {
  const rows = await sql<BotChat>(
    "select account, session_address, session_key from bot_chats where chat_id = $1",
    [String(chatId)],
  ).catch(() => []);
  return rows[0] ?? null;
}

export async function handleUpdate(update: TgUpdate) {
  const chatId = update.message?.chat.id ?? update.callback_query?.message?.chat.id;
  if (!chatId) return;

  if (update.callback_query) {
    await tg("answerCallbackQuery", { callback_query_id: update.callback_query.id });
    const data = update.callback_query.data;
    if (data === "check") {
      await reply(chatId, "Send /check followed by the token address.\nExample: /check 0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb");
    }
    return;
  }

  const text = update.message?.text?.trim() ?? "";
  const [command, ...args] = text.split(/\s+/);
  const cmd = command.split("@")[0].toLowerCase();

  if (cmd === "/start") {
    const payload = (args[0] ?? "").trim();
    if (payload) {
      await linkChat(chatId, payload.replace(/^link[_-]?/i, ""));
      return;
    }
    const base = appUrl();
    const buttons = base.startsWith("https://")
      ? [[
          { text: "Open my vault", url: `${base}/vault` },
          { text: "Check a token", callback_data: "check" },
        ]]
      : [[{ text: "Check a token", callback_data: "check" }]];
    await reply(chatId, base ? WELCOME : `${WELCOME}\n\nOpen the Veto web app to create your vault.`, buttons);
    return;
  }

  if (cmd === "/help") {
    await reply(
      chatId,
      "Veto can buy, and it can explain a refusal.\n/buy <token> <okb>\n/check <token>\n/link <code>\n/limits\n/history\n/help\n\nI hold a session key that expires. I never ask for a seed phrase.",
    );
    return;
  }

  if (cmd === "/check") {
    const tokenAddr = args[0] ?? "";
    if (!/^0x[0-9a-fA-F]{40}$/.test(tokenAddr)) {
      await reply(chatId, "Send a token address: /check 0x…");
      return;
    }
    await reply(chatId, "Checking the token on X Layer…");
    try {
      const verdict = await buildVerdict(tokenAddr);
      const lines = verdict.lines
        .slice(0, 8)
        .map((line) => `${line.label}: ${line.value} (${line.source})`)
        .join("\n");
      await reply(
        chatId,
        `${verdict.symbol} · VERDICT: ${verdict.statusLabel}\n${lines}\nExpires ${new Date(verdict.expiry * 1000).toISOString()}${verdict.demoSigner ? "\nDemo signer: not registered onchain yet." : ""}`,
      );
    } catch (error) {
      await reply(chatId, error instanceof Error ? error.message : "Check failed");
    }
    return;
  }

  if (cmd === "/limits") {
    const chat = await linkedChat(chatId);
    if (!chat?.account) {
      await reply(chatId, "No vault is linked to this chat yet. In the vault dashboard, create a Telegram link code, add that session onchain, then send /link <code>.");
      return;
    }
    try {
      const vault = await readVault(chat.account);
      await reply(
        chatId,
        [
          `Linked vault ${vault.account}`,
          `Balance ${okb(vault.balanceWei)} OKB`,
          `Max per buy ${okb(vault.maxBuy)} OKB`,
          `Daily cap ${okb(vault.dailySpendCap)} OKB · spent today ${okb(vault.spentToday)} OKB`,
          `Frozen: ${vault.frozen ? "yes" : "no"}`,
          `Allowlist: ${vault.tokens.length ? vault.tokens.join(", ") : "empty"}`,
          "Loosening needs the post-quantum owner key and 24 hours.",
        ].join("\n"),
      );
    } catch (error) {
      await reply(chatId, error instanceof Error ? error.message : "Could not read vault limits");
    }
    return;
  }

  if (cmd === "/history") {
    const chat = await linkedChat(chatId);
    if (!chat?.account) {
      await reply(chatId, "No vault is linked yet. Send /link <code> after you create a code in the vault dashboard.");
      return;
    }
    try {
      const activity = await readActivity(chat.account);
      if (!activity.items.length) {
        await reply(chatId, `No vault events yet for ${chat.account}.`);
        return;
      }
      const lines = activity.items.slice(0, 8).map((item) => formatTxReply(item.summary, item.txHash));
      await reply(chatId, lines.join("\n\n"));
    } catch (error) {
      await reply(chatId, error instanceof Error ? error.message : "Could not read history");
    }
    return;
  }

  if (cmd === "/buy") {
    const tokenAddr = args[0] ?? "";
    const amount = args[1] ?? "";
    if (!/^0x[0-9a-fA-F]{40}$/.test(tokenAddr) || !amount) {
      await reply(chatId, "Usage: /buy <token address> <OKB amount>");
      return;
    }
    if (isDemoMode() || !factoryAddress()) {
      await reply(chatId, "Factory is not configured. No transaction was sent.");
      return;
    }
    const chat = await linkedChat(chatId);
    if (!chat?.account || !chat.session_key || !chat.session_address) {
      await reply(chatId, "Link a vault first. Create a one-time code in the web vault, add the bot session with your owner key, then send /link <code>.");
      return;
    }

    await reply(chatId, "Checking policy and the token verdict…");
    try {
      const session = await readSession(chat.account, chat.session_address);
      if (!session.active || !session.canBuy) {
        await reply(chatId, "The bot session is not active on this vault. Add the session with the owner key, then try again.");
        return;
      }
      let amountWei: bigint;
      try {
        amountWei = parseEther(amount);
      } catch {
        await reply(chatId, "Amount must be a number of OKB, for example /buy 0x… 0.01");
        return;
      }
      const quote = await quoteSwap(tokenAddr, amountWei);
      const outcome = await submitProtectedBuy({
        account: chat.account,
        sessionPrivateKey: openSecret(chat.session_key) as `0x${string}`,
        token: tokenAddr,
        amountIn: amountWei,
      });
      const quoteLine = `Quote for ${amount} OKB · fee ${quote.feeBps} bps`;
      if (!outcome.hash) {
        await reply(chatId, `${outcome.reason ?? "Buy was not submitted."}\n${quoteLine}`);
        return;
      }
      if (outcome.refused) {
        await reply(
          chatId,
          formatTxReply(
            `Refused: ${outcome.reason ?? "policy check failed"}, 0 OKB moved. Buy ${outcome.verdict.symbol} ${amount} OKB.`,
            outcome.hash,
          ),
        );
        return;
      }
      if (outcome.allowed) {
        await reply(
          chatId,
          formatTxReply(
            `Allowed: bought ${outcome.verdict.symbol} with ${amount} OKB. Fee ${quote.feeBps} bps.`,
            outcome.hash,
          ),
        );
        return;
      }
      await reply(chatId, formatTxReply(outcome.reason ?? "Buy did not complete.", outcome.hash));
    } catch (error) {
      await reply(chatId, error instanceof Error ? error.message : "Buy failed");
    }
    return;
  }

  if (cmd === "/link") {
    await linkChat(chatId, args[0] ?? "");
    return;
  }

  if (text.startsWith("/")) {
    await reply(chatId, `Unknown command ${cmd}. Send /help for the list of commands.`);
    return;
  }

  if (text) {
    await reply(chatId, "Send a command. Start with /help.");
  }
}

async function linkChat(chatId: number, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) {
    await reply(chatId, "That link code is missing or malformed. Create a new one-time code in the vault dashboard, then send /link ABCD2345.");
    return;
  }
  const rows = await sql<LinkCode>(
    "select code, account, session_address, session_key, session_expiry, expires_at, used_at from link_codes where code = $1",
    [code],
  );
  const row = rows[0];
  if (!row) {
    await reply(chatId, `Link code ${code} was not found. It may be orphaned, already cleared, or never created. Make a new code in the vault dashboard.`);
    return;
  }
  if (row.used_at) {
    await reply(chatId, `Link code ${code} was already used. Create a new one in the vault dashboard.`);
    return;
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await reply(chatId, `Link code ${code} has expired. Create a new one in the vault dashboard.`);
    return;
  }
  const session = await readSession(row.account, row.session_address);
  if (!session.active || !session.canBuy) {
    await reply(
      chatId,
      `Link code ${code} is orphaned: session ${row.session_address} is not active on vault ${row.account}. Add the session with the owner key, then send /link ${code} again.`,
    );
    return;
  }
  await sql(
    `insert into bot_chats (chat_id, account, session_address, session_key, updated_at) values ($1, $2, $3, $4, now())
     on conflict (chat_id) do update set account = excluded.account, session_address = excluded.session_address, session_key = excluded.session_key, updated_at = now()`,
    [String(chatId), row.account, row.session_address, row.session_key],
  );
  await sql("update link_codes set used_at = now() where code = $1", [code]);
  await reply(chatId, `Linked vault ${row.account}. Session ${row.session_address} expires ${new Date(session.expiry * 1000).toISOString()}.`);
}

export function publicAppUrl(): string {
  const explicit = process.env.PUBLIC_APP_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;
  return "";
}

/** Register the Telegram webhook. Safe to call from a cron route. Does not use long polling. */
export async function ensureWebhook(): Promise<{ ok: boolean; url?: string; detail: string }> {
  if (!token()) return { ok: false, detail: "TELEGRAM_BOT_TOKEN is not set" };
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secret) return { ok: false, detail: "TELEGRAM_WEBHOOK_SECRET is not set" };
  const base = publicAppUrl();
  if (!base.startsWith("https://")) return { ok: false, detail: "PUBLIC_APP_URL or VERCEL_URL is required" };
  const url = `${base}/api/telegram`;
  const result = await tg("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
  });
  if (!result?.ok) return { ok: false, url, detail: result?.description || "setWebhook failed" };
  return { ok: true, url, detail: "webhook set" };
}
