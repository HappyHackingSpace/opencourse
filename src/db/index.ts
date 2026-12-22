import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "file:./data/app.db";

// Reuse one client across hot reloads in dev.
const g = globalThis as unknown as { __db?: ReturnType<typeof drizzle<typeof schema>> };

function make() {
  // A fresh checkout has no data folder yet, and SQLite will not create it.
  if (url.startsWith("file:")) mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  // WAL lets the public site read while the panel writes; busy_timeout avoids SQLITE_BUSY on short write contention.
  // busy_timeout goes first so the WAL switch waits instead of failing when several processes
  // (build workers, the seed) open a fresh database at once.
  if (url.startsWith("file:")) {
    void client
      .executeMultiple("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
      .catch((e: Error) => console.error("[db] pragma", e.message));
  }
  return drizzle(client, { schema });
}

export const db = g.__db ?? (g.__db = make());
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export { schema };
