import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../shared/schema.js";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Each Vercel function instance owns its own pool. Keep it small when using
// Supabase's transaction pooler so bursts do not multiply idle connections.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: process.env.VERCEL ? 2 : 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 10000,
});
export const db = drizzle(pool, { schema });
