# Dashboard access (/dashboard)

The author dashboard shows every reader's email, name and scores, so it is
locked behind **Supabase Auth: email + password + an authenticator app (TOTP)**.

| Layer | What it does |
|---|---|
| `get-dashboard-data` edge function | **The real protection.** Verifies the caller's token with Supabase Auth, requires `aal2` (password + TOTP), and requires a row in `dashboard_users`. Otherwise 401/403. |
| `dashboard_users` table | The allowlist. Service-role only; the browser never reads it. |
| `/login`, `/login/mfa`, `/auth/set-password` + route guard | The UI. The guard only decides which screen to show; it protects nothing by itself. |

## Roles

| Role | Who | Where it works | Data |
|---|---|---|---|
| `author` | Saby Waraich | Production and previews | Full |
| `test` | Developer test account | **Vercel preview origins only** | Emails → `j***@g***.com`, names → initials, assessment IDs → random. Scores, bands, dimensions, counts, dates and actions are unmasked. |

There is no developer role on production. To look at real production data,
use the Supabase dashboard (Table Editor) or ask the author.

### Why the test role is masked

Preview and production deployments share **one Supabase project**. The server
can't truly tell a preview request from a production one: the `Origin` header
is set by browsers but can be faked with curl. So the "preview only" rule is
defence in depth; **masking is what protects readers' data** if the test
account is ever misused.

> **Recommendation at handover:** create a second Supabase project for
> previews (seeded with fake data) and point Vercel's Preview environment
> variables at it. Then the test account never touches real reader data and
> the masking becomes a backstop rather than the main control.

## One-time Supabase settings

In the Supabase dashboard for project `lcarnbrsoiojqvfopuwt`:

1. **Authentication → Sign In / Providers → Email**: keep Email enabled.
   Turn **off** "Allow new users to sign up". (Invites still work.)
2. **Authentication → Multi-Factor**: make sure **TOTP (App Authenticator)**
   is enabled.
3. **Authentication → URL Configuration**
   - Site URL: `https://cares-assessment-framework.vercel.app`
   - Redirect URLs (add all):
     - `https://cares-assessment-framework.vercel.app/auth/set-password`
     - `https://cares-assessment-framework-*-codemammas-projects.vercel.app/auth/set-password`
     - optional, local dev: `http://localhost:5173/auth/set-password`
4. **Edge Functions → Secrets** (or the CLI):

   ```sh
   supabase secrets set \
     DASHBOARD_ALLOWED_ORIGINS="https://cares-assessment-framework.vercel.app" \
     DASHBOARD_PREVIEW_ORIGIN_REGEX='^https://cares-assessment-framework-[a-z0-9-]+-codemammas-projects\.vercel\.app$'
   ```

   If either secret is missing, browsers from that origin are refused
   (fails closed).

Vercel needs no new variables: `VERCEL_ENV` is mapped to
`import.meta.env.VITE_VERCEL_ENV` in `vite.config.ts` and drives the
"Preview environment" badge.

> Supabase's built-in email sender is rate limited (a few emails per hour).
> That's fine for a handful of invites; if an invite or reset email doesn't
> arrive, wait and retry, or configure custom SMTP under
> Authentication → Emails.

## Local env file for the scripts

The scripts need the **service-role key**. Keep it in `.env.dashboard`
(ignored by git via `.env.*`) and never paste it anywhere else:

```sh
# .env.dashboard
SUPABASE_URL=https://lcarnbrsoiojqvfopuwt.supabase.co
SUPABASE_ANON_KEY=...            # same as VITE_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=...    # Project Settings → API Keys → service_role

DASHBOARD_USERS="saby@example.com:author,you+test@example.com:test"

# For scripts/test-dashboard-auth.mjs
TEST_EMAIL=you+test@example.com
TEST_PASSWORD=...
TEST_TOTP_SECRET=...             # setup key shown at enrollment
OUTSIDER_EMAIL=you+outsider@example.com
OUTSIDER_PASSWORD=...
OUTSIDER_TOTP_SECRET=...
# Optional (Saby's account; usually left unset)
# AUTHOR_EMAIL= AUTHOR_PASSWORD= AUTHOR_TOTP_SECRET=
```

All commands below are run as `node --env-file=.env.dashboard scripts/<script> ...`.
Shorthand in this doc: `du` = `node --env-file=.env.dashboard scripts/dashboard-users.mjs`.

## Inviting a user

Either:

- **Script (preferred; sets the role too):**

  ```sh
  du invite saby@example.com author --redirect-to https://cares-assessment-framework.vercel.app/auth/set-password
  ```

  Before the auth pages are on production, use the preview URL instead, e.g.
  `--redirect-to https://cares-assessment-framework-git-fix-d-3adba5-codemammas-projects.vercel.app/auth/set-password`.

- **Supabase dashboard:** Authentication → Users → **Invite user** → enter the
  email. The link goes to the Site URL, so this only works once the auth pages
  are on production. Then add the role:

  ```sh
  du sync      # reads DASHBOARD_USERS
  ```

Invite links are single-use and expire (24 h by default). If one expires,
invite again or use "Forgot password?" on `/login`.

## First login (what the invited person does)

1. Open the invite email and click the link → **Set your password** (12+ characters).
2. **Set up two-factor sign in**: scan the QR code with an authenticator app
   (Google Authenticator, 1Password, Authy, Microsoft Authenticator…).
   Can't scan? Tap "Show setup key" and type it in. Save the setup key
   somewhere safe (a password manager) — it's also what the test script needs.
3. Enter the 6-digit code → the dashboard opens.

Later logins: `/login` → email + password → 6-digit code → dashboard.

Do steps 1–3 promptly after the invite: until an authenticator is enrolled,
anyone with the password could enroll their own. Once one is enrolled,
adding another requires a code from the first.

## Adding or removing a user

```sh
du list                                   # who has access, and whether TOTP is set up
du invite new@example.com author          # new person (sends invite + adds role)
du sync                                   # apply DASHBOARD_USERS (adds/updates only, never deletes)
du remove old@example.com                 # revoke dashboard access (next request → 403)
du remove old@example.com --delete-auth   # ...and delete their Supabase account
```

Removing the `dashboard_users` row takes effect on the very next dashboard
request. Their sign-in session may still exist but gets 403 everywhere.

## Lost phone / reset someone's authenticator

1. Confirm the request really comes from that person (call or message them
   on a known channel). Resetting MFA lets whoever has the password enroll a
   new phone.
2. Reset:

   ```sh
   du reset-mfa saby@example.com
   ```

   Or in the Supabase dashboard: Authentication → Users → open the user →
   delete their MFA factor.
3. They sign in at `/login` with their password and scan a new QR code.

Forgot password: "Forgot password?" on `/login` emails a reset link to
`/auth/set-password`. Users with an authenticator are asked for a code before
the new password is saved.

## Preview / test-account setup

1. Invite the test account with a preview redirect:

   ```sh
   du invite you+test@example.com test --redirect-to https://<preview-host>/auth/set-password
   ```

2. Open the link, set the password, enroll TOTP (save the setup key as
   `TEST_TOTP_SECRET`).
3. Sign in on any `*-codemammas-projects.vercel.app` preview: you see the
   dashboard with masked emails and names, and a "Preview environment" badge.
4. On production the same account gets **Not authorized**.

For the test script, also invite a non-allowlisted account (role `none`) and
enroll it the same way:

```sh
du invite you+outsider@example.com none --redirect-to https://<preview-host>/auth/set-password
```

## Running the auth tests

```sh
node --env-file=.env.dashboard scripts/test-dashboard-auth.mjs
```

Checks: no session → 401; anon key → 401; aal1 → 403; author → 200 (only if
`AUTHOR_*` is set); aal2 but not allowlisted → 403; test role from production
or with no Origin → 403; test role from a preview origin → 200 with masked
fields and non-stable IDs; CORS preflight from another site gets no
`Access-Control-Allow-Origin`; preview preflight is echoed.

## Deploying changes to this function

```sh
supabase functions deploy get-dashboard-data --no-verify-jwt
```

`--no-verify-jwt` is intentional: this project uses the new API keys
(`sb_publishable_…`), which the gateway's legacy JWT check doesn't
understand. The function does its own, stricter check (`auth.getUser` +
`aal2` + `dashboard_users`). Run the test script after every deploy.
