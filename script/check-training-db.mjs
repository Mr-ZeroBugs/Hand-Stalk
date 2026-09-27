import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local" });
config();

if (!process.env.DATABASE_URL) {
  process.stderr.write("DATABASE_URL is required (store it locally in .env.local).\n");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 5000 });
try {
  const { rows } = await pool.query(`
    SELECT c.relrowsecurity AS rls_enabled,
           array_agg(a.attname ORDER BY a.attname) FILTER (WHERE a.attname IS NOT NULL) AS columns
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relname = 'training_samples'
    GROUP BY c.relrowsecurity
  `);
  const table = rows[0];
  const expected = ["id", "contributor_id", "class_name", "landmarks", "source_frames", "capture_protocol", "capture_duration_ms", "status"];
  const missing = expected.filter(name => !table?.columns?.includes(name));
  if (!table || !table.rls_enabled || missing.length) {
    throw new Error(`training_samples schema incomplete or RLS disabled${missing.length ? `; missing: ${missing.join(", ")}` : ""}`);
  }
  process.stdout.write("PostgreSQL connection, training_samples columns, and RLS: OK\n");
} catch (error) {
  process.stderr.write(`Database check failed: ${error.message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
