-- Additive migration for the contributor collection MVP.
-- Review against the target database before applying; it does not alter users.
CREATE TABLE IF NOT EXISTS training_samples (
  id uuid PRIMARY KEY,
  contributor_id text NOT NULL,
  session_id uuid,
  class_name text NOT NULL,
  capture_protocol text NOT NULL DEFAULT 'legacy-unknown',
  capture_duration_ms integer,
  landmarks jsonb NOT NULL,
  captured_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending',
  consented_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

-- Also upgrades a table created from an earlier draft of this migration.
ALTER TABLE training_samples ADD COLUMN IF NOT EXISTS capture_protocol text NOT NULL DEFAULT 'legacy-unknown';
ALTER TABLE training_samples ADD COLUMN IF NOT EXISTS capture_duration_ms integer;

CREATE INDEX IF NOT EXISTS training_samples_contributor_idx ON training_samples (contributor_id);
CREATE INDEX IF NOT EXISTS training_samples_status_idx ON training_samples (status);

-- Supabase can expose public-schema tables through its Data API. No policy is
-- added: browser anon/authenticated users must use the invite-gated app API.
-- The server's PostgreSQL owner connection continues to access this table.
ALTER TABLE training_samples ENABLE ROW LEVEL SECURITY;

-- Supabase roles are optional on ordinary PostgreSQL. Remove direct Data API
-- privileges when those roles exist; our server connects as the table owner.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.training_samples FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.training_samples FROM authenticated;
  END IF;
END $$;
