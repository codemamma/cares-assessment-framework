/*
  # Create dashboard_users allowlist

  ## Summary
  Allowlist of Supabase Auth users who may read /dashboard data through the
  get-dashboard-data edge function. Additive only: no existing table is touched.

  ## New Table: dashboard_users
  - user_id (uuid, PK, FK → auth.users.id ON DELETE CASCADE)
  - email (text) — informational copy of the auth email, for humans reading the table
  - role (text) — 'author' (full data, production + preview)
                  'test'   (preview origins only, personal fields masked)
  - created_at (timestamptz)

  ## Security
  - RLS enabled, service role only (same pattern as the other tables).
  - The browser never reads this table; only the edge function does.
  - Rows are managed with scripts/dashboard-users.mjs (see docs/dashboard-auth.md).
*/

CREATE TABLE IF NOT EXISTS dashboard_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('author', 'test')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE dashboard_users ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'dashboard_users'
      AND policyname = 'Service role can manage dashboard users'
  ) THEN
    CREATE POLICY "Service role can manage dashboard users"
      ON dashboard_users
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
