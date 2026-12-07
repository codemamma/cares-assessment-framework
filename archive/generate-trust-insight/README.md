# generate-trust-insight (archived, not deployed)

This is the exact source of the `generate-trust-insight` edge function as it was
deployed to Supabase project `lcarnbrsoiojqvfopuwt` (downloaded 2026-12-07).
It was never in this repository before.

## Why it is archived

- It backed a "Trust-to-Results" quiz (`article_source = 'article-2-psych-safety'`)
  that never launched: its table `trust_results` holds 2 rows, both test entries
  created on 2026-08-12, minutes after deployment. Its book link is still
  `amazon.com/dp/PLACEHOLDER`.
- While deployed it was an open email relay from `reports@mail.scaretocares.com`:
  anyone could make it email any address, with the `name` field inserted into the
  email HTML unescaped, and `action: "fetch"` returned a full row (including email)
  for any ID. CORS allowed every origin.

Phase 2 (branch `fix/edge-function-hardening`) deletes the deployed function.
The `trust_results` table and its rows are left untouched.

## If the quiz launches

Do not redeploy this file as-is. Move it to `supabase/functions/`, then give it the
same protections as the other functions (see `supabase/functions/_shared/`):
HTML-escape user text, rate-limit sends per IP and per recipient, restrict CORS to
the site that calls it, and stop `fetch` returning personal fields.
