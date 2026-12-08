# Public edge functions: protections and operations

The reader-facing functions are called with the public (publishable) key, so
anyone can call them. Each one validates its input, rate-limits, and only
answers browsers from our own sites. `get-dashboard-data` is separate: see
`docs/dashboard-auth.md`.

## What each function accepts

| Function | Called by | Accepts | Limits | Notes |
|---|---|---|---|---|
| `send-assessment-report` | Results page (email step) | email, name ≤ 80, role ≤ 100, five dimension totals (5–25 each) | 300/hour per IP, 3/day per recipient | Score, band, roadmap and chapters are computed on the server (`_shared/cares-content.ts`); browser text never reaches the email. A duplicate within 60 s returns the first result without emailing. |
| `send-assessment-report` with `assessmentId` | Not used by the website | an assessment ID | 3/day per ID, 300/hour per IP | Sends only if that report was never sent (retry after a failure), else 409. |
| `fetch-assessment` | Results page (`/results?id=…`) | an assessment ID | 1,000/hour per IP | Returns scores and dimensions only, plus `has_email`. No email, name, role or commitment. |
| `save-commitment` | Commitment form | ID, focus area (a dimension or empty), 3 answers ≤ 1000 chars | 300/hour per IP | Emails the commitment on the first save only. All text is HTML-escaped. |
| `track-action` | Results page buttons | ID + `strategy_session` \| `toolkit` \| `org_assessment` \| `commitment` | 1,000/hour per IP | Unknown ID → 404. |
| `unsubscribe` | `/unsubscribe` page, mail-app one-click | signed `id` + `t` | 300/hour per IP | Marks every assessment with that email address. See `docs/consent-and-unsubscribe.md`. |
| `track-action-and-redirect` | Links in sent emails | `assessmentId`, `actionType` = `book` \| `strategy_session`, optional `email` | Clicks recorded ≤ 300/hour per IP | **Always redirects** for a known action, whatever the ID. Records the click only for an existing ID. |

Per-IP limits are deliberately high: at a talk, a whole room on the venue
Wi-Fi (or on one mobile network) shares a single IP address, so they are
sized for ~300 people in an hour and only stop floods. The per-recipient
(3/day) and per-report (3 re-sends/day) limits are the real protection.

Rate limits are stored in `rate_limit_hits` as salted SHA-256 hashes (no raw
IPs or emails). If the limiter itself fails, requests are allowed and the
error is logged, so a fault never blocks a reader's report.

## Secrets

```sh
supabase secrets set \
  APP_ALLOWED_ORIGINS="https://cares-assessment-framework.vercel.app,http://localhost:5173" \
  APP_PREVIEW_ORIGIN_REGEX='^https://cares-assessment-framework-[a-z0-9-]+-codemammas-projects\.vercel\.app$' \
  RATE_LIMIT_SALT="$(openssl rand -hex 32)"
```

- Missing `APP_ALLOWED_ORIGINS` / `APP_PREVIEW_ORIGIN_REGEX` → browsers are
  refused (fails closed). Set them before deploying.
- Changing `RATE_LIMIT_SALT` just resets the counters.

## Deploying

`supabase/config.toml` pins each function's gateway JWT check to how it runs
in production, so deploy each function by name:

```sh
supabase functions deploy <name>
```

Never run `supabase functions deploy` without a name (it deploys everything).

`fetch-assessment` must only be deployed once the frontend that reads
`has_email` is live; older frontends unlock the report from the `email` field.

## Testing

```sh
node --env-file=.env.dashboard scripts/test-edge-functions.mjs              # everything
node --env-file=.env.dashboard scripts/test-edge-functions.mjs --only=redirect,track
```

Groups: `redirect`, `track`, `commitment`, `report`, `fetch`, `cors`. The
script creates and deletes its own test assessments and clears the rate-limit
counters it recorded. The `report` group sends 3 emails and the `commitment`
group 1 email to plus-addresses of `E2E_EMAIL_BASE`; check them by hand.

## Retired: generate-trust-insight

Deleted from Supabase in Phase 2. Source and reasons: `archive/generate-trust-insight/`.
Its `trust_results` table was left untouched.
