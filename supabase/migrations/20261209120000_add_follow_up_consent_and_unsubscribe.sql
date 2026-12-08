/*
  # Follow-up consent and unsubscribe (Phase 3)

  Additive only. Existing rows get follow_up_eligible = false and
  unsubscribed = false: readers who signed up before the new consent wording
  are never contacted beyond what they asked for. Nothing is backfilled.

  - assessments.follow_up_eligible: the reader saw the consent wording on the
    email step (set by send-assessment-report, never by the browser directly)
  - assessments.unsubscribed / unsubscribed_at: set for EVERY assessment with
    the same email address (case-insensitive) when the reader unsubscribes
  - unsubscribe_email(uuid): marks all of that reader's assessments, returns
    how many rows it changed (0 when already unsubscribed or unknown)
  - email_is_unsubscribed(text): used when a reader retakes the assessment

  Both functions are for the service role only.
*/

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS follow_up_eligible boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unsubscribed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unsubscribed_at timestamptz;

CREATE INDEX IF NOT EXISTS assessments_email_lower_idx
  ON public.assessments (lower(email));

CREATE OR REPLACE FUNCTION public.unsubscribe_email(p_assessment_id uuid)
RETURNS integer
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  WITH target AS (
    SELECT lower(email) AS email FROM public.assessments WHERE id = p_assessment_id
  ), changed AS (
    UPDATE public.assessments a
       SET unsubscribed = true,
           unsubscribed_at = coalesce(a.unsubscribed_at, now())
      FROM target
     WHERE lower(a.email) = target.email
       AND a.unsubscribed = false
    RETURNING a.id
  )
  SELECT count(*)::integer FROM changed;
$$;

CREATE OR REPLACE FUNCTION public.email_is_unsubscribed(p_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.assessments
     WHERE lower(email) = lower(p_email) AND unsubscribed
  );
$$;

REVOKE ALL ON FUNCTION public.unsubscribe_email(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_is_unsubscribed(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unsubscribe_email(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.email_is_unsubscribed(text) TO service_role;
