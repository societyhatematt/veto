import pg from "pg";

export type BotChat = {
  account: string | null;
  session_address: string | null;
  session_key: string | null;
};

export type LinkCode = {
  code: string;
  account: string;
  session_address: string;
  session_key: string;
  session_expiry: number;
  expires_at: string;
  used_at: string | null;
};

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  vetoMemory?: {
    botChats: Map<string, BotChat>;
    sponsorships: Map<string, number>;
    verdicts: Array<{ token: string; status: string; at: number }>;
    linkCodes: Map<string, LinkCode>;
  };
};

function memory() {
  cache.vetoMemory ??= {
    botChats: new Map(),
    sponsorships: new Map(),
    verdicts: [],
    linkCodes: new Map(),
  };
  return cache.vetoMemory;
}

/**
 * Postgres when DATABASE_URL is set. Otherwise an in-memory store.
 * Vercel serverless instances do not keep memory between invocations, so
 * bot chat links and sponsorship counts need DATABASE_URL in production.
 */
export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 3 });
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  return memorySql<T>(text, params);
}

function memorySql<T>(text: string, params: unknown[]): T[] {
  const store = memory();
  const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();

  if (normalized.startsWith("insert into verdict_log")) {
    store.verdicts.push({ token: String(params[0]), status: String(params[1]), at: Date.now() });
    return [];
  }
  if (normalized.includes("from verdict_log")) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const n = store.verdicts.filter((row) => row.at >= start.getTime() && row.status !== "NO").length;
    return [{ n: String(n) }] as T[];
  }
  if (normalized.startsWith("select account, session_address, session_key from bot_chats")) {
    const row = store.botChats.get(String(params[0]));
    return (row ? [row] : []) as T[];
  }
  if (normalized.startsWith("select account from bot_chats")) {
    const row = store.botChats.get(String(params[0]));
    return (row?.account ? [{ account: row.account }] : []) as T[];
  }
  if (normalized.startsWith("insert into bot_chats")) {
    store.botChats.set(String(params[0]), {
      account: params[1] ? String(params[1]) : null,
      session_address: params[2] ? String(params[2]) : null,
      session_key: params[3] ? String(params[3]) : null,
    });
    return [];
  }
  if (normalized.startsWith("select trades from sponsorships")) {
    const trades = store.sponsorships.get(String(params[0]));
    return (trades ? [{ trades }] : []) as T[];
  }
  if (normalized.startsWith("insert into sponsorships")) {
    const key = String(params[0]);
    store.sponsorships.set(key, (store.sponsorships.get(key) ?? 0) + 1);
    return [];
  }
  if (normalized.startsWith("insert into link_codes")) {
    const row: LinkCode = {
      code: String(params[0]),
      account: String(params[1]),
      session_address: String(params[2]),
      session_key: String(params[3]),
      session_expiry: Number(params[4]),
      expires_at: String(params[5]),
      used_at: null,
    };
    store.linkCodes.set(row.code, row);
    return [];
  }
  if (normalized.startsWith("select code, account, session_address, session_key, session_expiry, expires_at, used_at from link_codes")) {
    const row = store.linkCodes.get(String(params[0]).toUpperCase());
    return (row ? [row] : []) as T[];
  }
  if (normalized.startsWith("update link_codes set used_at")) {
    const row = store.linkCodes.get(String(params[0]).toUpperCase());
    if (row) row.used_at = new Date().toISOString();
    return [];
  }
  return [];
}

export function storageMode(): "postgres" | "memory" {
  return databaseUrl !== "" ? "postgres" : "memory";
}
