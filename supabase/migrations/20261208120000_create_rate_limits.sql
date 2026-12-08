/*
  # Rate limiting for public edge functions

  ## Summary
  Additive only. Adds a table of recent request "hits" and a function that
  checks and records a hit atomically. Used by the public edge functions
  (send-assessment-report, save-commitment, track-action,
  track-action-and-redirect, fetch-assessment).

  ## New Table: rate_limit_hits
  - id (bigint identity, PK)
  - bucket (text)   — what is limited, e.g. 'report_ip', 'report_email'
  - key_hash (text) — SHA-256 of a secret salt + the key (IP or email).
                      Raw IPs and emails are never stored here.
  - created_at (timestamptz)

  ## New Function: rate_limit_hit(bucket, key_hash, window_seconds, max)
  Returns true and records a hit if fewer than `max` hits exist for
  (bucket, key_hash) within the window; otherwise returns false and records
  nothing. A per-key advisory lock makes concurrent calls count correctly.
  Rows older than 2 days are deleted as it runs (the longest window is 1 day).

  ## Security
  - RLS on, service role only (same pattern as the other tables).
  - EXECUTE on the function is revoked from public/anon/authenticated and
    granted to service_role only.
*/

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bucket text NOT NULL,
  key_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_hits_lookup_idx
  ON rate_limit_hits (bucket, key_hash, created_at);
CREATE INDEX IF NOT EXISTS rate_limit_hits_created_at_idx
  ON rate_limit_hits (created_at);

ALTER TABLE rate_limit_hits ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'rate_limit_hits'
      AND policyname = 'Service role can manage rate limit hits'
  ) THEN
    CREATE POLICY "Service role can manage rate limit hits"
      ON rate_limit_hits
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.rate_limit_hit(
  p_bucket text,
  p_key_hash text,
  p_window_seconds integer,
  p_max integer
) RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  recent integer;
BEGIN
  -- Serialise concurrent calls for the same bucket + key.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || p_key_hash, 0));

  DELETE FROM rate_limit_hits WHERE created_at < now() - interval '2 days';

  SELECT count(*) INTO recent
  FROM rate_limit_hits
  WHERE bucket = p_bucket
    AND key_hash = p_key_hash
    AND created_at > now() - make_interval(secs => p_window_seconds);

  IF recent >= p_max THEN
    RETURN false;
  END IF;

  INSERT INTO rate_limit_hits (bucket, key_hash) VALUES (p_bucket, p_key_hash);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.rate_limit_hit(text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rate_limit_hit(text, text, integer, integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, text, integer, integer) TO service_role;
