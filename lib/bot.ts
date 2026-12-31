import { buildVerdict } from "./verdict";
import { sql } from "./db";
import { factoryAddress, isDemoMode } from "./config";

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
      "Veto can buy, and it can explain a refusal.\n/buy <token> <okb>\n/check <token>\n/limits\n/history\n/help\n\nI hold a session key that expires. I never ask for a seed phrase.",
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
    const rows = await sql<{ account: string | null }>("select account from bot_chats where chat_id = $1", [String(chatId)]).catch(() => []);
    const account = rows[0]?.account;
    if (!account) {
      await reply(chatId, "No vault is linked to this chat yet. Open your vault, set max per buy, daily cap, and allowed tokens, then link the vault address here.");
      return;
    }
    await reply(chatId, `Linked vault ${account}. Rules live onchain. Loosening them needs the post-quantum owner key and 24 hours.`);
    return;
  }

  if (cmd === "/history") {
    await reply(
      chatId,
      isDemoMode()
        ? "No mainnet vault is deployed yet, so there is no onchain history. Refusals and protected buys will show here with explorer links after deploy."
        : "Open your vault activity feed for refused and allowed buys, with X Layer explorer links.",
    );
    return;
  }

  if (cmd === "/buy") {
    const tokenAddr = args[0] ?? "";
    const amount = args[1] ?? "";
    if (!/^0x[0-9a-fA-F]{40}$/.test(tokenAddr) || !amount) {
      await reply(chatId, "Usage: /buy <token address> <OKB amount>");
      return;
    }
    await reply(chatId, "Checking policy and the token verdict…");
    try {
      const verdict = await buildVerdict(tokenAddr);
      if (verdict.status === 2) {
        await reply(
          chatId,
          `REFUSED · buy ${verdict.symbol} ${amount} OKB\n${verdict.hardFails[0] ?? "Verdict is NO"}\nNo funds moved. ${isDemoMode() ? "Demo mode: no refusal tx was sent because the factory is not deployed." : "The refusal is submitted onchain when a vault and relayer are configured."}`,
        );
        return;
      }
      if (isDemoMode() || !factoryAddress()) {
        await reply(
          chatId,
          `Verdict for ${verdict.symbol} is ${verdict.statusLabel}. A live buy needs a deployed vault, a session key, and the relayer. Demo mode does not move funds.`,
        );
        return;
      }
      await reply(
        chatId,
        `Verdict ${verdict.statusLabel} for ${verdict.symbol}. Link a vault and a session key before I can submit the buy. I will refuse anything over your limits, and no funds move on a refusal.`,
      );
    } catch (error) {
      await reply(chatId, error instanceof Error ? error.message : "Buy check failed");
    }
    return;
  }

  if (cmd === "/link" && args[0] && /^0x[0-9a-fA-F]{40}$/.test(args[0])) {
    await sql(
      `insert into bot_chats (chat_id, account, updated_at) values ($1, $2, now())
       on conflict (chat_id) do update set account = excluded.account, updated_at = now()`,
      [String(chatId), args[0].toLowerCase()],
    );
    await reply(chatId, `Linked vault ${args[0]}.`);
    return;
  }

  if (text.startsWith("/")) {
    await reply(chatId, "Unknown command. Send /help.");
  }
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
