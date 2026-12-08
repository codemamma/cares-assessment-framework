# Follow-up consent and unsubscribe (Phase 3)

No follow-up emails exist yet. Phase 3 records who agreed to them and lets
anyone unsubscribe, so any follow-up added later has a clean list to use.

## Who may be contacted

| Status (dashboard) | Meaning | Set when |
|---|---|---|
| Follow-ups OK | `follow_up_eligible = true` | The reader's email step showed the consent wording (the page sends `followUpConsent: "2026-12-v1"`) **and** they submitted after `FOLLOW_UPS_START_AT` **and** their address never unsubscribed |
| Report only | neither flag | Everyone before the consent wording (the 40 readers from before Dec 2026), and anyone on an old cached page |
| Unsubscribed | `unsubscribed = true` | The reader used an Unsubscribe link; applies to every assessment with that address, including later retakes |

Nothing is ever backfilled. A future follow-up must only email
`follow_up_eligible AND NOT unsubscribed`.

The consent wording lives in `src/components/results/EmailGate.tsx`. If it
changes materially, bump `FOLLOW_UP_CONSENT_VERSION` in both
`src/lib/api.ts` and `supabase/functions/send-assessment-report/index.ts`.

## Unsubscribe

- Report and commitment emails carry an **Unsubscribe** footer link and
  `List-Unsubscribe` / `List-Unsubscribe-Post` headers (Gmail / Apple Mail
  one-click button).
- Links are signed with HMAC-SHA256 (`UNSUBSCRIBE_SECRET`) and never expire.
- Footer link → `/unsubscribe?id=…&t=…` on the website → confirm button →
  `unsubscribe` function. Mail-app one-click POSTs straight to the function.
- Unsubscribing stops follow-ups only. A reader who asks for their report
  again still gets it (they asked for it), with the link again in the footer.
- Changing `UNSUBSCRIBE_SECRET` breaks every link already sent. Don't.

## Dashboard

- **Contact** column in the leads table.
- **Follow-up reminders**: readers who clicked Book Free Session, saved a
  commitment or asked about a team assessment, newest first, unsubscribed
  left out, with counts of each status. Whether a session was booked is in
  Calendly.

## Secrets

```sh
supabase secrets set APP_PUBLIC_URL=https://cares-assessment-framework.vercel.app
# UNSUBSCRIBE_SECRET: generate once, store in Supabase AND .env.dashboard (tests)
# FOLLOW_UPS_START_AT: ISO time the consent wording went live, e.g. 2026-12-09T18:00:00Z
```

Without `UNSUBSCRIBE_SECRET` / `APP_PUBLIC_URL` emails still send, without
the link (logged as an error). Without `FOLLOW_UPS_START_AT` nobody becomes
eligible.

## Deploy

`unsubscribe` is deployed with `verify_jwt = false` (config.toml): mail apps
send no key. Deploy by name as usual.

## Tests

```sh
node --env-file=.env.dashboard scripts/test-edge-functions.mjs --only=unsubscribe,consent
```

`consent` sends 3 report emails to test addresses. Set
`E2E_EXPECT_ELIGIBLE=1` once `FOLLOW_UPS_START_AT` is set and past.
