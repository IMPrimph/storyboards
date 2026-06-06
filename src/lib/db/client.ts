import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Reuse a single connection pool across Next.js hot reloads.
const g = globalThis as unknown as {
  __db?: ReturnType<typeof drizzle<typeof schema>>;
};

export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!g.__db) {
    const client = postgres(url, { max: 5 });
    g.__db = drizzle(client, { schema });
  }
  return g.__db;
}
