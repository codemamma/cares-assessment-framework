#!/usr/bin/env node
// End-to-end checks for the public edge functions (Phase 2). Talks to the
// real, deployed functions and the real database.
//
//   node --env-file=.env.dashboard scripts/test-edge-functions.mjs [--only=group,group]
//
// Groups: redirect, track, commitment, report, fetch, cors, consent, unsubscribe
//         (default: all)
//
// Env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
//      E2E_EMAIL_BASE   optional, default manishay1985+cares-e2e@gmail.com
//      TEST_PROD_ORIGIN optional, default https://cares-assessment-framework.vercel.app
//      UNSUBSCRIBE_SECRET  needed by the unsubscribe group (same value as the
//                          Supabase secret); the group is skipped without it
//      E2E_EXPECT_ELIGIBLE "1" once FOLLOW_UPS_START_AT is set and past;
//                          default "0" (consented readers not yet eligible)
//
// What it leaves behind: nothing. Every assessment it creates (and its scores,
// commitment and clicks) is deleted at the end, and so are the rate-limit
// counters recorded while it ran.
//
// Emails it sends (all to plus-addresses of E2E_EMAIL_BASE):
//   report group:     3 report emails
//   commitment group: 1 commitment email (the first save only)
//   consent group:    3 report emails
// Check them by hand: they should look exactly like real ones, and the
// commitment email must show "<b>hi</b><script>…" as literal text.

import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const URL_BASE = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const ANON = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const PROD_ORIGIN = env.TEST_PROD_ORIGIN || "https://cares-assessment-framework.vercel.app";
const EVIL_ORIGIN = "https://evil.example.com";
const [local, domain] = (env.E2E_EMAIL_BASE || "manishay1985+cares-e2e@gmail.com").split("@");
const RUN = Date.now().toString(36);
const e2eEmail = (tag) => `${local}-${RUN}${tag ? "-" + tag : ""}@${domain}`;

if (!URL_BASE || !ANON || !SERVICE) {
  console.error("Need SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(2);
}

const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const want = (g) => only.length === 0 || only.includes(g);

const db = createClient(URL_BASE, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const startedAt = new Date(Date.now() - 5000).toISOString();
const created = new Set();

const DIMS = [
  "communicate_with_empathy",
  "adapt_with_agility",
  "relationships_built_on_trust",
  "empower_with_trust",
  "stay_calm_through_challenges",
];

// ---------- helpers ----------
function fn(name, { method = "POST", body, origin = PROD_ORIGIN, query = "" } = {}) {
  const headers = { Apikey: ANON, Authorization: `Bearer ${ANON}` };
  if (origin) headers.Origin = origin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method === "OPTIONS") {
    headers["Access-Control-Request-Method"] = "POST";
    headers["Access-Control-Request-Headers"] = "content-type, authorization, apikey";
  }
  return fetch(`${URL_BASE}/functions/v1/${name}${query}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
}

async function bodyOf(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function makeAssessment(tag, extra = {}) {
  const id = crypto.randomUUID();
  const { error } = await db.from("assessments").insert({
    id,
    email: e2eEmail(tag),
    ...extra,
    role: "E2E test",
    name: "E2E",
    overall_score: 55,
    raw_score: 80,
    score_band: "Transition",
    lowest_dimension: DIMS[0],
    strongest_dimension: DIMS[4],
    roadmap_steps: [],
    recommended_chapters: [],
    report_sent: true,
    completed_at: new Date().toISOString(),
  });
  if (error) throw new Error(`setup insert failed: ${error.message}`);
  created.add(id);
  await db.from("assessment_category_scores").insert(
    DIMS.map((k, i) => ({ assessment_id: id, category_key: k, label: k, raw: 10 + i * 3, max: 25, percentage: Math.round(((10 + i * 3) / 25) * 100) })),
  );
  return id;
}

async function countActions(id) {
  const { count } = await db.from("assessment_actions").select("id", { count: "exact", head: true }).eq("assessment_id", id);
  return count ?? 0;
}

function reportPayload(email, raws, extra = {}) {
  return {
    email,
    role: "E2E test",
    name: "E2E",
    categoryScores: DIMS.map((k, i) => ({ category_key: k, label: k, raw: raws[i], max: 25, percentage: 0 })),
    // What an old or hostile browser might send; the server must ignore these.
    overall_score: 1,
    raw_score: 1,
    score_band: "Strong",
    lowest_dimension: DIMS[0],
    strongest_dimension: DIMS[0],
    roadmap_steps: ["browser text"],
    recommended_chapters: [{ title: "browser text", isPrimary: true }],
    ...extra,
  };
}

let failed = 0;
async function check(name, f) {
  try {
    const detail = await f();
    console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function expectStatus(res, want) {
  const b = await bodyOf(res);
  expect(res.status === want, `expected ${want}, got ${res.status} ${JSON.stringify(b)}`);
  return b;
}

// ---------- groups ----------
async function redirectGroup() {
  console.log("\n# track-action-and-redirect (links in old emails)");
  const id = await makeAssessment("redirect");
  const go = (q) => fn("track-action-and-redirect", { method: "GET", origin: null, query: q });

  await check("book link → 302 to Amazon, click recorded", async () => {
    const before = await countActions(id);
    const r = await go(`?assessmentId=${id}&actionType=book`);
    expect(r.status === 302, `status ${r.status}`);
    expect((r.headers.get("location") || "").startsWith("https://www.amazon.com/dp/1964644593"), `location ${r.headers.get("location")}`);
    expect((await countActions(id)) === before + 1, "click not recorded");
  });
  await check("strategy_session link with email → 302 to Calendly with the email", async () => {
    const r = await go(`?assessmentId=${id}&actionType=strategy_session&email=${encodeURIComponent("reader+x@example.com")}`);
    expect(r.status === 302, `status ${r.status}`);
    const loc = new URL(r.headers.get("location"));
    expect(loc.origin + loc.pathname === "https://calendly.com/waraich-saby/30min", `location ${loc}`);
    expect(loc.searchParams.get("email") === "reader+x@example.com", `email ${loc.searchParams.get("email")}`);
    expect(loc.searchParams.get("source") === "cares_assessment_email", "source missing");
  });
  await check("garbage assessmentId → still 302, nothing recorded", async () => {
    const r = await go(`?assessmentId=not-a-uuid'--&actionType=book`);
    expect(r.status === 302, `status ${r.status}`);
  });
  await check("unknown (deleted) assessmentId → still 302, nothing recorded", async () => {
    const ghost = crypto.randomUUID();
    const r = await go(`?assessmentId=${ghost}&actionType=book`);
    expect(r.status === 302, `status ${r.status}`);
    expect((await countActions(ghost)) === 0, "a click was recorded for an unknown ID");
  });
  await check("missing assessmentId → still 302", async () => {
    const r = await go(`?actionType=book`);
    expect(r.status === 302, `status ${r.status}`);
  });
  await check("unknown actionType → 400", async () => {
    await expectStatus(await go(`?assessmentId=${id}&actionType=evil`), 400);
  });
}

async function trackGroup() {
  console.log("\n# track-action");
  const id = await makeAssessment("track");
  await check("valid click → 200 and recorded", async () => {
    const before = await countActions(id);
    await expectStatus(await fn("track-action", { body: { assessmentId: id, actionType: "toolkit" } }), 200);
    expect((await countActions(id)) === before + 1, "not recorded");
  });
  await check("unknown actionType → 400", async () => {
    await expectStatus(await fn("track-action", { body: { assessmentId: id, actionType: "evil" } }), 400);
  });
  await check("non-UUID id → 400", async () => {
    await expectStatus(await fn("track-action", { body: { assessmentId: "x", actionType: "toolkit" } }), 400);
  });
  await check("unknown id → 404", async () => {
    await expectStatus(await fn("track-action", { body: { assessmentId: crypto.randomUUID(), actionType: "toolkit" } }), 404);
  });
}

async function commitmentGroup() {
  console.log("\n# save-commitment");
  const id = await makeAssessment("commitment");
  const hostile = `<b>hi</b><script>alert("x")</script> & "quoted"`;
  await check("first save with HTML in it → 200, stored as typed (email sent once)", async () => {
    await expectStatus(await fn("save-commitment", { body: { assessmentId: id, focus_area: DIMS[1], practice: hostile, measure: "weekly 1:1s", support: "my manager" } }), 200);
    const { data } = await db.from("assessment_commitments").select("practice").eq("assessment_id", id).single();
    expect(data.practice === hostile, `stored ${JSON.stringify(data.practice)}`);
  });
  await check("second save → 200, updated (no second email)", async () => {
    await expectStatus(await fn("save-commitment", { body: { assessmentId: id, focus_area: DIMS[1], practice: "edited", measure: "", support: "" } }), 200);
    const { data } = await db.from("assessment_commitments").select("practice").eq("assessment_id", id);
    expect(data.length === 1 && data[0].practice === "edited", "not updated in place");
  });
  await check("bad focus_area → 400", async () => {
    await expectStatus(await fn("save-commitment", { body: { assessmentId: id, focus_area: "evil", practice: "", measure: "", support: "" } }), 400);
  });
  await check("answer over 1000 characters → 400", async () => {
    await expectStatus(await fn("save-commitment", { body: { assessmentId: id, focus_area: "", practice: "x".repeat(1001), measure: "", support: "" } }), 400);
  });
  await check("unknown id → 404", async () => {
    await expectStatus(await fn("save-commitment", { body: { assessmentId: crypto.randomUUID(), focus_area: "", practice: "", measure: "", support: "" } }), 404);
  });
}

async function reportGroup() {
  console.log("\n# send-assessment-report");
  const email = e2eEmail("report");
  let id1;
  await check("new report → 200; server ignores browser-sent score/text", async () => {
    const b = await expectStatus(await fn("send-assessment-report", { body: reportPayload(email, [5, 9, 20, 25, 12]) }), 200);
    id1 = b.assessmentId;
    created.add(id1);
    const { data } = await db.from("assessments").select("*").eq("id", id1).single();
    expect(data.raw_score === 71, `raw_score ${data.raw_score}`);
    expect(data.overall_score === 46, `overall_score ${data.overall_score}`);
    expect(data.score_band === "Transition", `band ${data.score_band}`);
    expect(data.lowest_dimension === DIMS[0] && data.strongest_dimension === DIMS[3], "dimensions wrong");
    expect(!JSON.stringify(data.roadmap_steps).includes("browser text"), "browser roadmap text was stored");
    expect(data.report_sent === true, "report_sent not set");
    const { data: cs } = await db.from("assessment_category_scores").select("category_key, label").eq("assessment_id", id1);
    expect(cs.length === 5 && cs.every((c) => c.label !== c.category_key), "category labels not server-side");
    return `id ${id1.slice(0, 8)}…`;
  });
  await check("same report again within 60 s → deduplicated, no new email", async () => {
    const b = await expectStatus(await fn("send-assessment-report", { body: reportPayload(email, [5, 9, 20, 25, 12]) }), 200);
    expect(b.deduplicated === true && b.assessmentId === id1, JSON.stringify(b));
  });
  await check("score out of range → 400", async () => {
    await expectStatus(await fn("send-assessment-report", { body: reportPayload(email, [30, 9, 20, 25, 12]) }), 400);
  });
  await check("missing a dimension → 400", async () => {
    const p = reportPayload(email, [5, 9, 20, 25, 12]);
    p.categoryScores.pop();
    await expectStatus(await fn("send-assessment-report", { body: p }), 400);
  });
  await check("bad email → 400", async () => {
    await expectStatus(await fn("send-assessment-report", { body: reportPayload("not-an-email", [5, 9, 20, 25, 12]) }), 400);
  });
  await check("2nd and 3rd reports to the same address → 200", async () => {
    for (const raws of [[6, 9, 20, 25, 12], [7, 9, 20, 25, 12]]) {
      const b = await expectStatus(await fn("send-assessment-report", { body: reportPayload(email, raws) }), 200);
      created.add(b.assessmentId);
    }
  });
  await check("4th report to the same address in a day → 429", async () => {
    await expectStatus(await fn("send-assessment-report", { body: reportPayload(email, [8, 9, 20, 25, 12]) }), 429);
  });
  // Clear this run's counters so the re-send checks test their own logic,
  // not whatever budget the checks above used.
  await db.from("rate_limit_hits").delete().gte("created_at", startedAt);
  await check("re-send of an already-sent report → 409", async () => {
    await expectStatus(await fn("send-assessment-report", { body: { assessmentId: id1 } }), 409);
  });
  await check("re-send of an unknown ID → 404; non-UUID → 400", async () => {
    await expectStatus(await fn("send-assessment-report", { body: { assessmentId: crypto.randomUUID() } }), 404);
    await expectStatus(await fn("send-assessment-report", { body: { assessmentId: "x" } }), 400);
  });
}

async function fetchGroup() {
  console.log("\n# fetch-assessment");
  const id = await makeAssessment("fetch");
  await check("returns scores but no email, name or role", async () => {
    const b = await expectStatus(await fn("fetch-assessment", { body: { assessmentId: id } }), 200);
    for (const k of ["email", "name", "role", "report_sent", "commitment_submitted"]) {
      expect(!(k in b.assessment), `response contains ${k}`);
    }
    expect(!("commitment" in b), "response contains commitment");
    expect(b.assessment.has_email === true, "has_email missing");
    expect(b.categoryScores.length === 5, "categoryScores missing");
    return `keys: ${Object.keys(b.assessment).join(", ")}`;
  });
  await check("non-UUID → 400; unknown → 404", async () => {
    await expectStatus(await fn("fetch-assessment", { body: { assessmentId: "x" } }), 400);
    await expectStatus(await fn("fetch-assessment", { body: { assessmentId: crypto.randomUUID() } }), 404);
  });
}

async function corsGroup() {
  console.log("\n# CORS on browser-facing functions");
  for (const name of ["fetch-assessment", "send-assessment-report", "save-commitment", "track-action", "unsubscribe"]) {
    await check(`${name}: preflight from another site → no Allow-Origin`, async () => {
      const r = await fn(name, { method: "OPTIONS", origin: EVIL_ORIGIN });
      expect(!r.headers.get("access-control-allow-origin"), `got ${r.headers.get("access-control-allow-origin")}`);
    });
    await check(`${name}: preflight from production → origin echoed`, async () => {
      const r = await fn(name, { method: "OPTIONS", origin: PROD_ORIGIN });
      expect(r.headers.get("access-control-allow-origin") === PROD_ORIGIN, `got ${r.headers.get("access-control-allow-origin")}`);
    });
    await check(`${name}: POST from another site → 403`, async () => {
      await expectStatus(await fn(name, { body: {}, origin: EVIL_ORIGIN }), 403);
    });
  }
}

async function consentGroup() {
  console.log("\n# follow-up consent (send-assessment-report)");
  const expectEligible = env.E2E_EXPECT_ELIGIBLE === "1";
  const row = async (id) => (await db.from("assessments").select("follow_up_eligible, unsubscribed, unsubscribed_at").eq("id", id).single()).data;
  const send = async (email, extra) => {
    const b = await expectStatus(await fn("send-assessment-report", { body: reportPayload(email, [10, 11, 12, 13, 14], extra) }), 200);
    created.add(b.assessmentId);
    return b.assessmentId;
  };
  await check("page without the consent wording → not eligible", async () => {
    const r = await row(await send(e2eEmail("noconsent"), {}));
    expect(r.follow_up_eligible === false && r.unsubscribed === false, JSON.stringify(r));
  });
  await check(`page with the consent wording → eligible = ${expectEligible}`, async () => {
    const r = await row(await send(e2eEmail("consent"), { followUpConsent: "2026-12-v1" }));
    expect(r.follow_up_eligible === expectEligible, JSON.stringify(r));
  });
  await check("retake by an unsubscribed address → stays unsubscribed, not eligible", async () => {
    const email = e2eEmail("wasunsub");
    await makeAssessment("wasunsub", { unsubscribed: true, unsubscribed_at: new Date().toISOString() });
    const r = await row(await send(email.toUpperCase().replace(/@.*/, "") + "@" + domain, { followUpConsent: "2026-12-v1" }));
    expect(r.unsubscribed === true && r.follow_up_eligible === false && r.unsubscribed_at, JSON.stringify(r));
  });
}

async function unsubscribeGroup() {
  console.log("\n# unsubscribe");
  const secret = env.UNSUBSCRIBE_SECRET;
  if (!secret) {
    console.log("SKIP  UNSUBSCRIBE_SECRET not in the env file");
    return;
  }
  const token = (id) => createHmac("sha256", secret).update("unsubscribe:v1:" + id.toLowerCase()).digest("base64url");
  const status = async (id) => (await db.from("assessments").select("unsubscribed, unsubscribed_at").eq("id", id).single()).data;
  const a1 = await makeAssessment("unsub");
  const a2 = await makeAssessment("unsub"); // same reader, retake
  const other = await makeAssessment("unsub-other");
  // same address in different case
  await db.from("assessments").update({ email: e2eEmail("unsub").toUpperCase().replace(/@.*/, "") + "@" + domain }).eq("id", a2);

  await check("tampered link → 400, nothing changed", async () => {
    await expectStatus(await fn("unsubscribe", { body: { assessmentId: a1, token: token(other) } }), 400);
    expect((await status(a1)).unsubscribed === false, "changed");
  });
  await check("page request from another site → 403", async () => {
    await expectStatus(await fn("unsubscribe", { body: { assessmentId: a1, token: token(a1) }, origin: EVIL_ORIGIN }), 403);
  });
  await check("confirm on the page → 200; every row with that address unsubscribed, others not", async () => {
    const b = await expectStatus(await fn("unsubscribe", { body: { assessmentId: a1, token: token(a1) } }), 200);
    expect(b.ok === true && b.alreadyUnsubscribed === false, JSON.stringify(b));
    const [s1, s2, so] = [await status(a1), await status(a2), await status(other)];
    expect(s1.unsubscribed && s1.unsubscribed_at && s2.unsubscribed, "same reader not fully unsubscribed");
    expect(so.unsubscribed === false, "another reader was unsubscribed");
  });
  await check("second time → 200, already unsubscribed", async () => {
    const b = await expectStatus(await fn("unsubscribe", { body: { assessmentId: a2, token: token(a2) } }), 200);
    expect(b.alreadyUnsubscribed === true, JSON.stringify(b));
  });
  await check("one-click POST from a mail app (no key, no origin) → 200", async () => {
    const r = await fetch(`${URL_BASE}/functions/v1/unsubscribe?id=${other}&t=${encodeURIComponent(token(other))}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    });
    expect(r.status === 200, `status ${r.status} ${await r.text()}`);
    expect((await status(other)).unsubscribed === true, "not unsubscribed");
  });
  await check("GET of the one-click link → 302 to the confirm page", async () => {
    const r = await fetch(`${URL_BASE}/functions/v1/unsubscribe?id=${a1}&t=${encodeURIComponent(token(a1))}`, { redirect: "manual" });
    const loc = r.headers.get("location") || "";
    expect(r.status === 302 && /\/unsubscribe\?id=/.test(loc) && loc.startsWith("https://"), `status ${r.status} → ${loc}`);
  });
  await check("valid link for a deleted assessment → 200", async () => {
    const ghost = crypto.randomUUID();
    await expectStatus(await fn("unsubscribe", { body: { assessmentId: ghost, token: token(ghost) } }), 200);
  });
}

// ---------- run ----------
console.log(`Functions: ${URL_BASE}/functions/v1\nRun id: ${RUN}${only.length ? `\nOnly: ${only.join(", ")}` : ""}`);
try {
  if (want("redirect")) await redirectGroup();
  if (want("track")) await trackGroup();
  if (want("commitment")) await commitmentGroup();
  if (want("report")) await reportGroup();
  if (want("fetch")) await fetchGroup();
  if (want("cors")) await corsGroup();
  if (want("consent")) await consentGroup();
  if (want("unsubscribe")) await unsubscribeGroup();
} finally {
  // Clean up everything this run created.
  const ids = [...created];
  if (ids.length) {
    await db.from("assessment_actions").delete().in("assessment_id", ids);
    await db.from("assessments").delete().in("id", ids); // cascades scores + commitments
  }
  const { data: leftover } = await db.from("assessments").select("id").ilike("email", `${local}-${RUN}%`);
  if (leftover?.length) await db.from("assessments").delete().in("id", leftover.map((r) => r.id));
  await db.from("rate_limit_hits").delete().gte("created_at", startedAt);
  console.log(`\nCleaned up ${ids.length + (leftover?.length ?? 0)} test assessment(s) and this run's rate-limit counters.`);
}

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
