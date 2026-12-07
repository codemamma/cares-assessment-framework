#!/usr/bin/env node
// End-to-end checks for get-dashboard-data auth. Talks to the real function.
//
//   node --env-file=.env.dashboard scripts/test-dashboard-auth.mjs
//
// Env:
//   SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_ANON_KEY (or VITE_SUPABASE_ANON_KEY)
//   TEST_FN_URL            optional, default <SUPABASE_URL>/functions/v1/get-dashboard-data
//   TEST_PROD_ORIGIN       optional, default https://cares-assessment-framework.vercel.app
//   TEST_PREVIEW_ORIGIN    optional, default the fix/dashboard-auth branch preview origin
//   TEST_EMAIL / TEST_PASSWORD / TEST_TOTP_SECRET            role 'test'       (required)
//   OUTSIDER_EMAIL / OUTSIDER_PASSWORD / OUTSIDER_TOTP_SECRET not allowlisted  (required)
//   AUTHOR_EMAIL / AUTHOR_PASSWORD / AUTHOR_TOTP_SECRET      role 'author'     (optional)
//
// *_TOTP_SECRET is the setup key shown under "Can't scan? Show setup key" when
// the account enrolled its authenticator.

import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const SUPABASE_URL = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const ANON_KEY = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
const FN_URL = env.TEST_FN_URL || `${SUPABASE_URL}/functions/v1/get-dashboard-data`;
const PROD_ORIGIN = env.TEST_PROD_ORIGIN || "https://cares-assessment-framework.vercel.app";
const PREVIEW_ORIGIN =
  env.TEST_PREVIEW_ORIGIN ||
  "https://cares-assessment-framework-git-fix-dashboard-auth-codemammas-projects.vercel.app";
const EVIL_ORIGIN = "https://evil.example.com";

for (const k of ["TEST_EMAIL", "TEST_PASSWORD", "TEST_TOTP_SECRET", "OUTSIDER_EMAIL", "OUTSIDER_PASSWORD", "OUTSIDER_TOTP_SECRET"]) {
  if (!env[k]) {
    console.error(`Missing ${k}`);
    process.exit(2);
  }
}
if (!SUPABASE_URL || !ANON_KEY) {
  console.error("Missing SUPABASE_URL / SUPABASE_ANON_KEY");
  process.exit(2);
}

// ---------- TOTP (RFC 6238, SHA-1, 30 s, 6 digits) ----------
function base32Decode(s) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const c of clean) {
    value = (value << 5) | alphabet.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function totp(secret, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

// ---------- sign-in helpers ----------
async function signIn(email, password) {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed for ${email}: ${error.message}`);
  return { client, aal1Token: data.session.access_token };
}

async function toAal2(client, secret, email) {
  const { data: f, error } = await client.auth.mfa.listFactors();
  if (error) throw new Error(`listFactors failed for ${email}: ${error.message}`);
  const factor = f.totp.find((x) => x.status === "verified");
  if (!factor) throw new Error(`${email} has no verified TOTP factor (enroll it on /login/mfa first)`);
  const { error: vErr } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(secret) });
  if (vErr) throw new Error(`TOTP verify failed for ${email}: ${vErr.message}`);
  const { data: s } = await client.auth.getSession();
  return s.session.access_token;
}

async function call({ token, origin, method = "GET" }) {
  const headers = { Apikey: ANON_KEY };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;
  if (method === "OPTIONS") {
    headers["Access-Control-Request-Method"] = "GET";
    headers["Access-Control-Request-Headers"] = "authorization, apikey";
  }
  const res = await fetch(FN_URL, { method, headers });
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* empty or non-JSON */
  }
  return { status: res.status, acao: res.headers.get("access-control-allow-origin"), body };
}

// ---------- runner ----------
let failed = 0;
async function check(name, fn) {
  try {
    const detail = await fn();
    console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
}
function expectStatus(r, want) {
  if (r.status !== want) throw new Error(`expected ${want}, got ${r.status} ${JSON.stringify(r.body)}`);
}

const MASKED_EMAIL = /^(.?\*\*\*@.?\*\*\*(\.[^.@\s]+)?|\*\*\*)?$/;
const MASKED_NAME = /^\S\.( \S\.)*$/;

console.log(`Function: ${FN_URL}\nProduction origin: ${PROD_ORIGIN}\nPreview origin: ${PREVIEW_ORIGIN}\n`);

const test = await signIn(env.TEST_EMAIL, env.TEST_PASSWORD);
const testAal1 = test.aal1Token;
const testAal2 = await toAal2(test.client, env.TEST_TOTP_SECRET, env.TEST_EMAIL);
const outsider = await signIn(env.OUTSIDER_EMAIL, env.OUTSIDER_PASSWORD);
const outsiderAal2 = await toAal2(outsider.client, env.OUTSIDER_TOTP_SECRET, env.OUTSIDER_EMAIL);

await check("1. no session → 401", async () => {
  expectStatus(await call({ origin: PROD_ORIGIN }), 401);
});

await check("2. anon key only → 401", async () => {
  expectStatus(await call({ token: ANON_KEY, origin: PROD_ORIGIN }), 401);
});

await check("3. password only (aal1) → 403", async () => {
  expectStatus(await call({ token: testAal1, origin: PREVIEW_ORIGIN }), 403);
});

if (env.AUTHOR_EMAIL && env.AUTHOR_PASSWORD && env.AUTHOR_TOTP_SECRET) {
  await check("4. author, aal2, production origin → 200 with full data", async () => {
    const a = await signIn(env.AUTHOR_EMAIL, env.AUTHOR_PASSWORD);
    const tok = await toAal2(a.client, env.AUTHOR_TOTP_SECRET, env.AUTHOR_EMAIL);
    const r = await call({ token: tok, origin: PROD_ORIGIN });
    expectStatus(r, 200);
    if (r.acao !== PROD_ORIGIN) throw new Error(`CORS origin not echoed: ${r.acao}`);
    const masked = r.body.leads.filter((l) => l.email && l.email.includes("***")).length;
    if (masked) throw new Error(`${masked} leads look masked for the author`);
    return `${r.body.leads.length} leads`;
  });
} else {
  console.log("SKIP  4. author → 200 (AUTHOR_* not set)");
}

await check("5. aal2 but not on the allowlist → 403", async () => {
  expectStatus(await call({ token: outsiderAal2, origin: PROD_ORIGIN }), 403);
});

await check("6. test role from the production origin → 403", async () => {
  expectStatus(await call({ token: testAal2, origin: PROD_ORIGIN }), 403);
});

await check("6b. test role with no Origin (curl) → 403", async () => {
  expectStatus(await call({ token: testAal2 }), 403);
});

await check("7. test role from a preview origin → 200, personal fields masked", async () => {
  const r1 = await call({ token: testAal2, origin: PREVIEW_ORIGIN });
  expectStatus(r1, 200);
  if (r1.acao !== PREVIEW_ORIGIN) throw new Error(`CORS origin not echoed: ${r1.acao}`);
  const leads = r1.body.leads;
  for (const l of leads) {
    if (!MASKED_EMAIL.test(l.email ?? "")) throw new Error(`unmasked email: ${l.email}`);
    if (l.name !== null && !MASKED_NAME.test(l.name)) throw new Error(`unmasked name: ${l.name}`);
    if (typeof l.overall_score !== "number") throw new Error("scores should not be masked");
  }
  const r2 = await call({ token: testAal2, origin: PREVIEW_ORIGIN });
  const sameIds = leads.filter((l, i) => r2.body.leads[i] && r2.body.leads[i].id === l.id).length;
  if (leads.length && sameIds) throw new Error(`${sameIds} lead IDs are stable across calls (real IDs leaking?)`);
  return `${leads.length} leads masked; KPIs present: ${"kpis" in r1.body}`;
});

await check("8. CORS preflight from another site → no Allow-Origin", async () => {
  const r = await call({ origin: EVIL_ORIGIN, method: "OPTIONS" });
  if (r.acao) throw new Error(`Access-Control-Allow-Origin was ${r.acao}`);
  return `status ${r.status}`;
});

await check("9. CORS preflight from a preview origin → origin echoed", async () => {
  const r = await call({ origin: PREVIEW_ORIGIN, method: "OPTIONS" });
  if (r.acao !== PREVIEW_ORIGIN) throw new Error(`Access-Control-Allow-Origin was ${r.acao}`);
  return `status ${r.status}`;
});

await check("10. request from another site's Origin with a valid token → 403", async () => {
  expectStatus(await call({ token: outsiderAal2, origin: EVIL_ORIGIN }), 403);
});

await test.client.auth.signOut({ scope: "local" });
await outsider.client.auth.signOut({ scope: "local" });

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
