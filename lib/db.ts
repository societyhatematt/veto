import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  vetoMemory?: {
    botChats: Map<string, string>;
    sponsorships: Map<string, number>;
    verdicts: Array<{ token: string; status: string; at: number }>;
  };
};

function memory() {
  cache.vetoMemory ??= {
    botChats: new Map(),
    sponsorships: new Map(),
    verdicts: [],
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
  if (normalized.startsWith("select account from bot_chats")) {
    const account = store.botChats.get(String(params[0]));
    return (account ? [{ account }] : []) as T[];
  }
  if (normalized.startsWith("insert into bot_chats")) {
    store.botChats.set(String(params[0]), String(params[1]));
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
  return [];
}

export function storageMode(): "postgres" | "memory" {
  return databaseUrl !== "" ? "postgres" : "memory";
}
