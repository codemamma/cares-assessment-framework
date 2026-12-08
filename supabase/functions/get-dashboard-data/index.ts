import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// ---------------------------------------------------------------------------
// CORS: echo the Origin only when it is the production origin or a Vercel
// preview origin. Never "*". Configured with function secrets:
//   DASHBOARD_ALLOWED_ORIGINS        comma-separated exact origins
//   DASHBOARD_PREVIEW_ORIGIN_REGEX   regex for Vercel preview origins
// Missing config fails closed (no browser origin is allowed).
// ---------------------------------------------------------------------------

const ALLOWED_ORIGINS = (Deno.env.get("DASHBOARD_ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const PREVIEW_ORIGIN_REGEX = (() => {
  const raw = Deno.env.get("DASHBOARD_PREVIEW_ORIGIN_REGEX");
  if (!raw) return null;
  try {
    return new RegExp(raw);
  } catch {
    console.error("DASHBOARD_PREVIEW_ORIGIN_REGEX is not a valid regex");
    return null;
  }
})();

function isPreviewOrigin(origin: string | null): boolean {
  return !!origin && !!PREVIEW_ORIGIN_REGEX && PREVIEW_ORIGIN_REGEX.test(origin);
}

function isAllowedOrigin(origin: string | null): boolean {
  return !!origin && (ALLOWED_ORIGINS.includes(origin) || isPreviewOrigin(origin));
}

function corsHeadersFor(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = { Vary: "Origin" };
  if (origin && isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] =
      "Content-Type, Authorization, X-Client-Info, Apikey";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}

function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeadersFor(origin),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------

type DashboardRole = "author" | "test";

function bearerToken(req: Request): string | null {
  const header = req.headers.get("Authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

// Only called AFTER auth.getUser(token) has verified the token with the Auth
// server, so the claims are authentic.
function jwtClaims(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split(".")[1];
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Masking for the 'test' role. Leads are rebuilt from an explicit list of
// fields, so any personal field added later is dropped unless it is listed
// here on purpose.
// ---------------------------------------------------------------------------

function maskEmail(email: string | null | undefined): string | null {
  if (!email) return email ?? null;
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const parts = domain.split(".");
  const tld = parts.length > 1 ? parts[parts.length - 1] : "";
  const first = (s: string) => (s ? s[0] : "");
  return `${first(local)}***@${first(parts[0])}***${tld ? "." + tld : ""}`;
}

function maskName(name: string | null | undefined): string | null {
  if (!name) return name ?? null;
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0].toUpperCase()}.`);
  return initials.length ? initials.join(" ") : null;
}

// For any free-text field that could identify someone (none are returned
// today; use this if one is added).
function redactFreeText(value: string | null | undefined): string | null {
  return value ? "[redacted]" : value ?? null;
}
void redactFreeText;

type Lead = {
  id: string;
  email: string;
  name: string | null;
  overall_score: number;
  score_band: string | null;
  lowest_dimension: string;
  strongest_dimension: string;
  last_action: string | null;
  created_at: string;
  contact_status: ContactStatus;
};

/**
 * follow_up_ok: the reader agreed to follow-ups on the email step.
 * report_only:  signed up before the consent wording (or without it): they
 *               asked for their report only.
 * unsubscribed: do not contact.
 */
type ContactStatus = "follow_up_ok" | "report_only" | "unsubscribed";

type FollowUpReminder = {
  id: string;
  email: string;
  name: string | null;
  overall_score: number;
  reasons: string[];
  last_signal_at: string;
  contact_status: ContactStatus;
};

function maskReminders(rows: FollowUpReminder[]): FollowUpReminder[] {
  return rows.map((r) => ({
    ...r,
    id: crypto.randomUUID(),
    email: maskEmail(r.email) ?? "",
    name: maskName(r.name),
  }));
}

function maskLeads(leads: Lead[]): Lead[] {
  return leads.map((l) => ({
    id: crypto.randomUUID(), // real IDs unlock per-reader functions
    email: maskEmail(l.email) ?? "",
    name: maskName(l.name),
    overall_score: l.overall_score,
    score_band: l.score_band,
    lowest_dimension: l.lowest_dimension,
    strongest_dimension: l.strongest_dimension,
    last_action: l.last_action,
    created_at: l.created_at,
    contact_status: l.contact_status,
  }));
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) {
      return new Response(null, { status: 403, headers: { Vary: "Origin" } });
    }
    return new Response(null, { status: 204, headers: corsHeadersFor(origin) });
  }

  // Browser requests from any other site are refused outright. Requests with
  // no Origin (curl, scripts) still have to pass every auth check below.
  if (origin && !isAllowedOrigin(origin)) {
    return json({ error: "Origin not allowed" }, 403, origin);
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // 1. A real user session (the anon key has no user → 401).
    const token = bearerToken(req);
    if (!token) {
      return json({ error: "Not authenticated" }, 401, origin);
    }
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) {
      return json({ error: "Not authenticated" }, 401, origin);
    }
    const user = userData.user;

    // 2. Password + TOTP (aal2).
    const claims = jwtClaims(token);
    if (!claims || claims.sub !== user.id || claims.aal !== "aal2") {
      return json({ error: "Two-factor verification required" }, 403, origin);
    }

    // 3. On the allowlist.
    const { data: member, error: memberErr } = await supabase
      .from("dashboard_users")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();
    if (memberErr) {
      console.error("dashboard_users lookup failed:", memberErr.message);
      return json({ error: "Internal server error" }, 500, origin);
    }
    if (!member) {
      return json({ error: "Not authorized" }, 403, origin);
    }
    const role = member.role as DashboardRole;

    // 4. The test role works only from Vercel preview origins, and only sees
    //    masked personal fields. The origin check is defence in depth (curl
    //    can fake Origin); the masking is the real protection.
    if (role !== "author" && role !== "test") {
      return json({ error: "Not authorized" }, 403, origin);
    }
    if (role === "test" && !isPreviewOrigin(origin)) {
      return json({ error: "Not authorized" }, 403, origin);
    }

    const data = await buildDashboardData(supabase);
    if (role === "test") {
      data.leads = maskLeads(data.leads);
      data.followUpReminders = maskReminders(data.followUpReminders);
    }
    return json(data, 200, origin);
  } catch (err) {
    console.error("Unexpected error:", err);
    return json({ error: "Internal server error" }, 500, origin);
  }
});

// ---------------------------------------------------------------------------
// Dashboard data (unchanged logic)
// ---------------------------------------------------------------------------

async function buildDashboardData(supabase: SupabaseClient) {
    const [
      { data: assessments },
      { data: actions },
    ] = await Promise.all([
      supabase
        .from("assessments")
        .select("id, email, name, overall_score, score_band, lowest_dimension, strongest_dimension, completed_at, created_at, follow_up_eligible, unsubscribed")
        .order("created_at", { ascending: false }),
      supabase
        .from("assessment_actions")
        .select("id, assessment_id, action_type, created_at"),
    ]);

    const allAssessments = assessments ?? [];
    const allActions = actions ?? [];

    const totalStarted = allAssessments.length;
    const totalCompleted = allAssessments.filter((a) => a.completed_at !== null).length;
    const totalEmails = allAssessments.filter((a) => a.email && a.email.length > 0).length;
    const strategyClicks = allActions.filter((a) => a.action_type === "strategy_session_clicked" || a.action_type === "strategy_session").length;
    const toolkitClicks = allActions.filter((a) => a.action_type === "toolkit_clicked" || a.action_type === "toolkit" || a.action_type === "toolkit_interest").length;
    const workshopClicks = allActions.filter((a) => a.action_type === "workshop_clicked" || a.action_type === "workshop").length;
    const bookClicks = allActions.filter((a) => a.action_type === "book").length;
    const commitmentClicks = allActions.filter((a) => a.action_type === "commitment").length;
    const orgAssessmentClicks = allActions.filter((a) => a.action_type === "org_assessment" || a.action_type === "org_assessment_interest").length;

    function distinctUsers(types: string[]): number {
      const ids = new Set<string>();
      for (const a of allActions) {
        if (types.includes(a.action_type) && a.assessment_id) {
          ids.add(a.assessment_id);
        }
      }
      return ids.size;
    }

    const totalUsers = allAssessments.length;
    const strategyUsers = distinctUsers(["strategy_session_clicked", "strategy_session"]);
    const toolkitUsers = distinctUsers(["toolkit_clicked", "toolkit", "toolkit_interest"]);
    const workshopUsers = distinctUsers(["workshop_clicked", "workshop"]);
    const bookUsers = distinctUsers(["book"]);
    const commitmentUsers = distinctUsers(["commitment"]);
    const orgAssessmentUsers = distinctUsers(["org_assessment", "org_assessment_interest"]);

    const pctOf = (n: number) => totalUsers > 0 ? Math.round((n / totalUsers) * 1000) / 10 : 0;

    const completionRate = totalStarted > 0 ? Math.round((totalCompleted / totalStarted) * 100) : 0;
    const emailCaptureRate = totalCompleted > 0 ? Math.round((totalEmails / totalCompleted) * 100) : 0;
    const emailConversionFromStarted = totalStarted > 0 ? Math.min(100, Math.round((totalEmails / totalStarted) * 100)) : 0;
    const conversionRate = totalEmails > 0 ? Math.round((strategyClicks / totalEmails) * 100) : 0;
    const toolkitRate = pctOf(toolkitUsers);
    const workshopRate = pctOf(workshopUsers);
    const strategyRate = pctOf(strategyUsers);
    const bookRate = pctOf(bookUsers);
    const commitmentRate = pctOf(commitmentUsers);
    const orgAssessmentRate = pctOf(orgAssessmentUsers);

    const actionRates: { name: string; rate: number }[] = [
      { name: "Toolkit", rate: toolkitRate },
      { name: "Workshop", rate: workshopRate },
      { name: "Strategy Session", rate: strategyRate },
      { name: "Book", rate: bookRate },
      { name: "Org Assessment", rate: orgAssessmentRate },
    ];
    const topActionEntry = actionRates.sort((a, b) => b.rate - a.rate)[0];
    const topAction = topActionEntry && topActionEntry.rate > 0 ? topActionEntry.name : null;
    const topActionRate = topActionEntry ? topActionEntry.rate : 0;

    const completedWithScores = allAssessments.filter((a) => a.completed_at !== null && typeof a.overall_score === "number");
    const avgScore = completedWithScores.length > 0
      ? Math.round(completedWithScores.reduce((sum, a) => sum + a.overall_score, 0) / completedWithScores.length)
      : 0;
    const pctLow = completedWithScores.length > 0
      ? Math.round((completedWithScores.filter((a) => a.overall_score < 50).length / completedWithScores.length) * 100)
      : 0;
    const pctMid = completedWithScores.length > 0
      ? Math.round((completedWithScores.filter((a) => a.overall_score >= 50 && a.overall_score <= 70).length / completedWithScores.length) * 100)
      : 0;
    const pctHigh = completedWithScores.length > 0
      ? Math.round((completedWithScores.filter((a) => a.overall_score > 70).length / completedWithScores.length) * 100)
      : 0;

    const dimensionKeys = [
      "communicate_with_empathy",
      "adapt_with_agility",
      "relationships_built_on_trust",
      "empower_with_trust",
      "stay_calm_through_challenges",
    ];

    const { data: categoryScores } = await supabase
      .from("assessment_category_scores")
      .select("category_key, label, percentage");

    const allScores = categoryScores ?? [];
    const dimensionAverages = dimensionKeys.map((key) => {
      const rows = allScores.filter((s) => s.category_key === key);
      const avg =
        rows.length > 0
          ? Math.round(rows.reduce((sum, r) => sum + r.percentage, 0) / rows.length)
          : 0;
      const label = rows[0]?.label ?? key.replace(/_/g, " ");
      return { key, label, avg };
    });

    const weaknessCounts: Record<string, number> = {};
    for (const a of allAssessments) {
      if (a.lowest_dimension) {
        weaknessCounts[a.lowest_dimension] = (weaknessCounts[a.lowest_dimension] ?? 0) + 1;
      }
    }
    const mostCommonWeak = Object.entries(weaknessCounts).sort((a, b) => b[1] - a[1])[0];

    const ACTION_LABEL_MAP: Record<string, string> = {
      strategy_session_clicked: "strategy_session",
      strategy_session: "strategy_session",
      toolkit_clicked: "toolkit",
      toolkit: "toolkit",
      toolkit_interest: "toolkit",
      workshop_clicked: "workshop",
      workshop: "workshop",
      book: "book",
      commitment: "commitment",
      org_assessment: "org_assessment",
      org_assessment_interest: "org_assessment",
    };

    const actionsByAssessment: Record<string, { type: string; created_at: string }> = {};
    for (const action of allActions) {
      if (!action.assessment_id) continue;
      const existing = actionsByAssessment[action.assessment_id];
      if (!existing || action.created_at > existing.created_at) {
        actionsByAssessment[action.assessment_id] = {
          type: ACTION_LABEL_MAP[action.action_type] ?? action.action_type,
          created_at: action.created_at,
        };
      }
    }

    const contactStatus = (a: { unsubscribed?: boolean | null; follow_up_eligible?: boolean | null }): ContactStatus =>
      a.unsubscribed ? "unsubscribed" : a.follow_up_eligible ? "follow_up_ok" : "report_only";

    const withEmail = allAssessments.filter((a) => a.email && a.email.length > 0);
    const contact = {
      followUpOk: withEmail.filter((a) => contactStatus(a) === "follow_up_ok").length,
      reportOnly: withEmail.filter((a) => contactStatus(a) === "report_only").length,
      unsubscribed: withEmail.filter((a) => contactStatus(a) === "unsubscribed").length,
    };

    // Follow-up reminders: readers who showed interest Saby may want to
    // follow up on personally. Unsubscribed readers are left out.
    const SIGNALS: Record<string, string> = {
      strategy_session: "Clicked Book Free Session",
      strategy_session_clicked: "Clicked Book Free Session",
      commitment: "Saved a commitment",
      org_assessment: "Asked about a team assessment",
      org_assessment_interest: "Asked about a team assessment",
    };
    const signalsByAssessment: Record<string, { reasons: Set<string>; last: string }> = {};
    for (const action of allActions) {
      const reason = SIGNALS[action.action_type];
      if (!reason || !action.assessment_id) continue;
      const entry = signalsByAssessment[action.assessment_id] ??= { reasons: new Set(), last: action.created_at };
      entry.reasons.add(reason);
      if (action.created_at > entry.last) entry.last = action.created_at;
    }
    const followUpReminders: FollowUpReminder[] = allAssessments
      .filter((a) => signalsByAssessment[a.id] && a.email && contactStatus(a) !== "unsubscribed")
      .map((a) => ({
        id: a.id,
        email: a.email,
        name: a.name ?? null,
        overall_score: a.overall_score,
        reasons: [...signalsByAssessment[a.id].reasons],
        last_signal_at: signalsByAssessment[a.id].last,
        contact_status: contactStatus(a),
      }))
      .sort((x, y) => (x.last_signal_at < y.last_signal_at ? 1 : -1))
      .slice(0, 25);

    const leads: Lead[] = allAssessments.slice(0, 50).map((a) => ({
      id: a.id,
      email: a.email,
      name: a.name ?? null,
      overall_score: a.overall_score,
      score_band: a.score_band ?? null,
      lowest_dimension: a.lowest_dimension,
      strongest_dimension: a.strongest_dimension,
      last_action: actionsByAssessment[a.id]?.type ?? null,
      created_at: a.created_at,
      contact_status: contactStatus(a),
    }));

    return {
      kpis: {
        totalStarted,
        totalCompleted,
        totalEmails,
        strategyClicks,
      },
      funnel: {
        completionRate,
        emailCaptureRate,
        conversionRate,
        emailConversionFromStarted,
      },
      summary: {
        avgScore,
        pctLow,
        pctMid,
        pctHigh,
      },
      dimensions: {
        averages: dimensionAverages,
        mostCommonWeak: mostCommonWeak ? { key: mostCommonWeak[0], count: mostCommonWeak[1] } : null,
      },
      actions: {
        toolkitRate,
        workshopRate,
        strategyRate,
        bookRate,
        commitmentRate,
        orgAssessmentRate,
        toolkitClicks,
        workshopClicks,
        strategyClicks,
        bookClicks,
        commitmentClicks,
        orgAssessmentClicks,
        topAction,
        topActionRate,
      },
      leads,
      contact,
      followUpReminders,
    };
}
