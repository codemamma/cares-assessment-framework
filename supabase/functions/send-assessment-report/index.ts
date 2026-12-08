import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { isForeignBrowserRequest, json, preflight } from "../_shared/cors.ts";
import { cleanText, clientIp, escapeHtml, isEmail, isUuid } from "../_shared/validate.ts";
import { allow, DAY, HOUR } from "../_shared/ratelimit.ts";
import {
  unsubscribeFooterHtml,
  unsubscribeHeaders,
  unsubscribeLinks,
  type UnsubscribeLinks,
} from "../_shared/unsubscribe.ts";
import {
  type CareCategoryKey,
  deriveReport,
  isCareCategoryKey,
  MAX_DIMENSION_RAW,
  MIN_DIMENSION_RAW,
  CARES_DIMENSIONS,
} from "../_shared/cares-content.ts";

// Sends a reader their CARES report.
//
// Normal flow (no assessmentId): the website sends the reader's email, name,
// role and five dimension totals. The server validates them, computes
// EVERYTHING else itself (score, band, roadmap, chapters) from
// _shared/cares-content.ts, stores the assessment and emails the report.
// Text sent by the browser never reaches the email.
//
// Re-send (assessmentId): only for an assessment whose report was never sent
// (a retry after a failed send). The website does not use this today.

// Per-IP limits are set for a full room on one venue Wi-Fi (everyone shares
// one address), so they only stop floods. The per-recipient limit is the
// real guard against emailing strangers.
const REPORT_IP_LIMIT = { bucket: "report_ip", windowSeconds: HOUR, max: 300 };
const REPORT_EMAIL_LIMIT = { bucket: "report_email", windowSeconds: DAY, max: 3 };
const RESEND_ID_LIMIT = { bucket: "report_resend_id", windowSeconds: DAY, max: 3 };

// The website sends this when its email step showed the follow-up consent
// wording. Change it if that wording changes materially.
const FOLLOW_UP_CONSENT_VERSION = "2026-12-v1";

const MAX_NAME = 80;
const MAX_ROLE = 100;

const RETAKE_URL = "https://cares-assessment-framework.vercel.app/assessment";

const DIMENSION_LABELS: Record<string, string> = {
  communicate_with_empathy: "Communicate with Empathy",
  adapt_with_agility: "Adapt with Agility",
  relationships_built_on_trust: "Relationships Built on Trust",
  empower_with_trust: "Empower with Trust",
  stay_calm_through_challenges: "Stay Calm Through Challenges",
};

function scoreBarHtml(percentage: number): string {
  const filled = Math.round(percentage / 10);
  const blocks = Array.from({ length: 10 }, (_, i) =>
    `<span style="display:inline-block;width:18px;height:8px;border-radius:3px;background:${i < filled ? "#eab308" : "#334155"};margin-right:2px;"></span>`
  ).join("");
  return blocks;
}

function buildEmailHtml(params: {
  email: string;
  overall_score: number;
  score_band: string;
  categoryScores: { category_key: string; label: string; raw: number; max: number; percentage: number }[];
  lowest_dimension: string;
  strongest_dimension: string;
  roadmap_steps: string[];
  recommended_chapters: { title: string; isPrimary: boolean }[];
  commitment: { focus_area: string; practice: string; measure: string; support: string } | null;
  assessmentId: string;
  supabaseUrl: string;
  unsubscribe: UnsubscribeLinks | null;
}): string {
  const {
    overall_score,
    score_band,
    categoryScores,
    lowest_dimension,
    strongest_dimension,
    roadmap_steps,
    recommended_chapters,
    commitment,
    assessmentId,
    supabaseUrl,
  } = params;

  // Stored rows may predate server-side validation: escape everything textual.
  const lowestLabel = escapeHtml(DIMENSION_LABELS[lowest_dimension] ?? lowest_dimension);
  const strongestLabel = escapeHtml(DIMENSION_LABELS[strongest_dimension] ?? strongest_dimension);
  const bandLabel = escapeHtml(score_band);
  const overallScore = Number(overall_score) || 0;

  const categoryRows = categoryScores
    .map(
      (c) => `
      <tr>
        <td style="padding:8px 0;color:#cbd5e1;font-size:13px;width:200px;">${escapeHtml(c.label)}</td>
        <td style="padding:8px 0;">${scoreBarHtml(c.percentage)}</td>
        <td style="padding:8px 0;color:#94a3b8;font-size:12px;text-align:right;padding-left:12px;">${Number(c.percentage) || 0}%</td>
      </tr>`
    )
    .join("");

  const roadmapRows = roadmap_steps
    .map(
      (step, i) => `
      <tr>
        <td style="padding:10px 0;vertical-align:top;width:28px;">
          <span style="display:inline-block;width:26px;height:26px;border-radius:50%;background:#3b1d8a;color:#c4b5fd;font-size:12px;font-weight:700;text-align:center;line-height:26px;">${i + 1}</span>
        </td>
        <td style="padding:10px 0 10px 10px;color:#cbd5e1;font-size:13px;line-height:1.6;">${escapeHtml(step)}</td>
      </tr>`
    )
    .join("");

  const chapterTags = ["Start Here", "Apply &amp; Strengthen", "Apply at Scale"];
  const chapterSubtexts = [
    "Start with this chapter to strengthen your key development area.",
    "This chapter is for practical application to strengthen your overall CARES leadership.",
    "Extend principles from this chapter across your team or organization.",
  ];
  const chapterRows = recommended_chapters
    .map(
      (ch, i) => {
        const isFirst = i === 0;
        const tag = chapterTags[i] ?? chapterTags[chapterTags.length - 1];
        const subtext = chapterSubtexts[i] ?? chapterSubtexts[chapterSubtexts.length - 1];
        return `
      <div style="background:${isFirst ? "#0c1e35" : "#1e293b"};border:1px solid ${isFirst ? "#1d4ed844" : "#334155"};border-radius:10px;padding:14px 16px;margin-bottom:10px;">
        <table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="vertical-align:top;padding-right:16px;width:1%;white-space:nowrap;">
              <span style="display:inline-block;background:${isFirst ? "#0ea5e920" : "#334155"};border:1px solid ${isFirst ? "#0ea5e940" : "#475569"};color:${isFirst ? "#7dd3fc" : "#94a3b8"};font-size:11px;font-weight:700;padding:3px 10px;border-radius:6px;">${tag}</span>
            </td>
            <td style="vertical-align:top;">
              <p style="margin:0 0 4px;color:#f1f5f9;font-size:13px;font-weight:600;">${escapeHtml(ch.title)}</p>
              <p style="margin:0;color:#94a3b8;font-size:12px;line-height:1.5;">${subtext}</p>
            </td>
          </tr>
        </table>
      </div>`;
      }
    )
    .join("");

  const commitmentHtml = commitment
    ? `
    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:24px;margin-bottom:32px;">
      <h2 style="margin:0 0 16px;color:#f1f5f9;font-size:16px;font-weight:700;">Your Commitment to Growth</h2>
      ${commitment.focus_area ? `<p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Focus Area</p><p style="margin:0 0 16px;color:#cbd5e1;font-size:13px;">${escapeHtml(DIMENSION_LABELS[commitment.focus_area] ?? commitment.focus_area)}</p>` : ""}
      ${commitment.practice ? `<p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">What you'll practice</p><p style="margin:0 0 16px;color:#cbd5e1;font-size:13px;line-height:1.6;">${escapeHtml(commitment.practice)}</p>` : ""}
      ${commitment.measure ? `<p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">How you'll measure progress</p><p style="margin:0 0 16px;color:#cbd5e1;font-size:13px;line-height:1.6;">${escapeHtml(commitment.measure)}</p>` : ""}
      ${commitment.support ? `<p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Who will support you</p><p style="margin:0;color:#cbd5e1;font-size:13px;line-height:1.6;">${escapeHtml(commitment.support)}</p>` : ""}
    </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your CARES Leadership Report</title>
</head>
<body style="margin:0;padding:0;background:#07111f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#07111f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

          <!-- Header -->
          <tr>
            <td style="padding-bottom:32px;">
              <p style="margin:0 0 4px;color:#a78bfa;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.1em;">Assessment Complete</p>
              <h1 style="margin:0;color:#f1f5f9;font-size:24px;font-weight:800;">Your CARES Leadership Profile</h1>
            </td>
          </tr>

          <!-- Score Summary -->
          <tr>
            <td style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:24px;margin-bottom:24px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:20px;width:100px;">
                    <div style="background:#1c2a1c;border:1px solid #16a34a44;border-radius:12px;padding:12px 16px;display:inline-block;">
                      <span style="color:#4ade80;font-size:36px;font-weight:900;line-height:1;">${overallScore}</span>
                      <p style="margin:2px 0 0;color:#64748b;font-size:11px;">out of 100</p>
                      <p style="margin:2px 0 0;color:#4ade80;font-size:12px;font-weight:600;">${bandLabel}</p>
                    </div>
                  </td>
                  <td style="vertical-align:middle;">
                    <table cellpadding="0" cellspacing="0" width="100%">
                      ${categoryRows}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr><td style="height:24px;"></td></tr>

          <!-- Key Insights -->
          <tr>
            <td style="padding-bottom:24px;">
              <p style="margin:0 0 4px;color:#64748b;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">Key Insights</p>
              <h2 style="margin:0 0 16px;color:#f1f5f9;font-size:16px;font-weight:700;">What your results reveal</h2>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width:48%;background:#052e16;border:1px solid #14532d;border-radius:12px;padding:16px;vertical-align:top;">
                    <p style="margin:0 0 6px;color:#4ade80;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;">Strongest Capability</p>
                    <p style="margin:0;color:#f1f5f9;font-size:14px;font-weight:700;">${strongestLabel}</p>
                  </td>
                  <td style="width:4%;"></td>
                  <td style="width:48%;background:#431407;border:1px solid #78350f;border-radius:12px;padding:16px;vertical-align:top;">
                    <p style="margin:0 0 6px;color:#fbbf24;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;">Biggest Opportunity</p>
                    <p style="margin:0;color:#f1f5f9;font-size:14px;font-weight:700;">${lowestLabel}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Focus Insight -->
          <tr>
            <td style="background:#1c1a10;border:1px solid #44380044;border-radius:12px;padding:20px;margin-bottom:24px;">
              <p style="margin:0 0 8px;color:#fbbf24;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">Focus Insight</p>
              <p style="margin:0;color:#f1f5f9;font-size:14px;line-height:1.6;">
                Your biggest growth lever is <strong style="color:#fde68a;">${lowestLabel}</strong>. This is the capability that will unlock your leadership effectiveness.
              </p>
            </td>
          </tr>

          <tr><td style="height:24px;"></td></tr>

          <!-- Development Roadmap -->
          <tr>
            <td style="padding-bottom:24px;">
              <p style="margin:0 0 4px;color:#64748b;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">Development Roadmap</p>
              <h2 style="margin:0 0 16px;color:#f1f5f9;font-size:16px;font-weight:700;">Your next three moves</h2>
              <div style="background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:16px 20px;">
                <table width="100%" cellpadding="0" cellspacing="0">
                  ${roadmapRows}
                </table>
              </div>
            </td>
          </tr>

          <!-- Recommended Reading -->
          <tr>
            <td style="padding-bottom:24px;">
              <h2 style="margin:0 0 4px;color:#f1f5f9;font-size:16px;font-weight:700;">Recommended Reading from the CARES Framework</h2>
              <p style="margin:0 0 16px;color:#94a3b8;font-size:13px;">Based on your assessment, here's where to start.</p>
              ${chapterRows}
            </td>
          </tr>

          <!-- Commitment (optional) -->
          ${commitmentHtml}

          <!-- CTA -->
          <tr>
            <td style="background:linear-gradient(135deg,#1e0a3c,#2d1155);border:1px solid #7c3aed44;border-radius:16px;padding:28px;text-align:center;margin-bottom:32px;">
              <h2 style="margin:0 0 8px;color:#f1f5f9;font-size:18px;font-weight:800;">1:1 Session with Saby Waraich</h2>
              <p style="margin:0 0 20px;color:#94a3b8;font-size:13px;">Book a free 15-minute session with Saby Waraich.</p>
              <a href="${supabaseUrl}/functions/v1/track-action-and-redirect?assessmentId=${assessmentId}&actionType=strategy_session&email=${encodeURIComponent(params.email)}" style="display:inline-block;background:#7c3aed;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:10px;">
                Book Free Session
              </a>
            </td>
          </tr>

          <tr><td style="height:16px;"></td></tr>

          <!-- Book CTA -->
          <tr>
            <td style="background:linear-gradient(135deg,#0c1e35,#1e293b);border:1px solid #1d4ed844;border-radius:16px;padding:28px;text-align:center;margin-bottom:32px;">
              <p style="margin:0 0 20px;color:#94a3b8;font-size:13px;">Explore the full CARES framework and build lasting leadership habits</p>
              <a href="${supabaseUrl}/functions/v1/track-action-and-redirect?assessmentId=${assessmentId}&actionType=book" style="display:inline-block;background:#2563eb;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:10px;">
                Get the Book on Amazon
              </a>
            </td>
          </tr>

          <tr><td style="height:16px;"></td></tr>

          <!-- Retake Assessment -->
          <tr>
            <td style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:28px;text-align:center;">
              <p style="margin:0 0 4px;color:#64748b;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;">Track Your Growth</p>
              <h2 style="margin:0 0 8px;color:#f1f5f9;font-size:18px;font-weight:800;">Measure Your Progress</h2>
              <p style="margin:0 0 20px;color:#94a3b8;font-size:13px;">Retake this assessment after 30 days to see how your leadership has grown.</p>
              <a href="${RETAKE_URL}" style="display:inline-block;background:#0ea5e9;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:10px;">
                Retake Assessment
              </a>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top:24px;text-align:center;border-top:1px solid #1e293b;">
              <p style="margin:0;color:#475569;font-size:12px;line-height:1.6;">
                This report was generated from your CARES Leadership Assessment.<br />
                You're receiving this because you requested your results.${unsubscribeFooterHtml(params.unsubscribe)}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

type EmailData = Parameters<typeof buildEmailHtml>[0];

async function sendReportEmail(to: string, html: string, links: UnsubscribeLinks | null): Promise<boolean> {
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  if (!resendApiKey) {
    console.error("RESEND_API_KEY not configured");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "CARES Leadership Report <reports@mail.scaretocares.com>",
      to: [to],
      reply_to: "saby@scaretocares.com",
      subject: "Your CARES Leadership Report",
      html,
      headers: unsubscribeHeaders(links),
    }),
  });
  if (!res.ok) console.error("Report email send failed, status", res.status);
  return res.ok;
}

/** The five dimension totals, or null if anything is missing or out of range. */
function parseDimensionTotals(input: unknown): Record<CareCategoryKey, number> | null {
  if (!Array.isArray(input) || input.length !== CARES_DIMENSIONS.length) return null;
  const totals: Partial<Record<CareCategoryKey, number>> = {};
  for (const row of input) {
    const key = row?.category_key;
    const raw = row?.raw;
    if (!isCareCategoryKey(key) || key in totals) return null;
    if (!Number.isInteger(raw) || raw < MIN_DIMENSION_RAW || raw > MAX_DIMENSION_RAW) return null;
    totals[key] = raw;
  }
  return totals as Record<CareCategoryKey, number>;
}

async function resendExisting(req: Request, supabase: SupabaseClient, assessmentId: unknown): Promise<Response> {
  if (!isUuid(assessmentId)) return json(req, { error: "Invalid assessmentId" }, 400);

  if (
    !(await allow(supabase, RESEND_ID_LIMIT, assessmentId)) ||
    !(await allow(supabase, REPORT_IP_LIMIT, clientIp(req)))
  ) {
    return json(req, { error: "Too many requests" }, 429);
  }

  // Claim the send atomically: only a report that was never sent goes out.
  const { data: assessment } = await supabase
    .from("assessments")
    .update({ report_sent: true })
    .eq("id", assessmentId)
    .eq("report_sent", false)
    .select("*")
    .maybeSingle();

  if (!assessment) {
    const { data: exists } = await supabase
      .from("assessments")
      .select("id")
      .eq("id", assessmentId)
      .maybeSingle();
    return exists
      ? json(req, { error: "Report already sent" }, 409)
      : json(req, { error: "Assessment not found" }, 404);
  }

  if (!isEmail(assessment.email)) {
    await supabase.from("assessments").update({ report_sent: false }).eq("id", assessmentId);
    return json(req, { error: "No email address on assessment" }, 400);
  }

  const { data: categoryScores } = await supabase
    .from("assessment_category_scores")
    .select("category_key, label, raw, max, percentage")
    .eq("assessment_id", assessmentId);

  const { data: commitment } = await supabase
    .from("assessment_commitments")
    .select("focus_area, practice, measure, support")
    .eq("assessment_id", assessmentId)
    .maybeSingle();

  const data: EmailData = {
    email: assessment.email,
    overall_score: assessment.overall_score,
    score_band: assessment.score_band,
    categoryScores: categoryScores ?? [],
    lowest_dimension: assessment.lowest_dimension,
    strongest_dimension: assessment.strongest_dimension,
    roadmap_steps: Array.isArray(assessment.roadmap_steps) ? assessment.roadmap_steps : [],
    recommended_chapters: Array.isArray(assessment.recommended_chapters) ? assessment.recommended_chapters : [],
    commitment: commitment ?? null,
    assessmentId,
    supabaseUrl: Deno.env.get("SUPABASE_URL")!,
    unsubscribe: await unsubscribeLinks(assessmentId),
  };

  if (!(await sendReportEmail(assessment.email, buildEmailHtml(data), data.unsubscribe))) {
    await supabase.from("assessments").update({ report_sent: false }).eq("id", assessmentId);
    return json(req, { error: "Failed to send email" }, 500);
  }
  return json(req, { success: true, assessmentId });
}

async function createAndSend(req: Request, supabase: SupabaseClient, body: Record<string, unknown>): Promise<Response> {
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!isEmail(email)) return json(req, { error: "Valid email is required" }, 400);

  const name = cleanText(body.name, MAX_NAME);
  const role = cleanText(body.role, MAX_ROLE);
  if (name === null || role === null) {
    return json(req, { error: `Name must be at most ${MAX_NAME} and role at most ${MAX_ROLE} characters` }, 400);
  }

  const totals = parseDimensionTotals(body.categoryScores);
  if (!totals) return json(req, { error: "Invalid category scores" }, 400);

  const report = deriveReport(totals);
  if (
    body.raw_score !== report.raw_score ||
    body.overall_score !== report.overall_score ||
    body.lowest_dimension !== report.lowest_dimension
  ) {
    console.warn("send-assessment-report: browser-sent totals differ from the server's; using the server's");
  }

  // A double submit within a minute returns the first assessment, no new email.
  const cutoff = new Date(Date.now() - 60 * 1000).toISOString();
  const { data: recent } = await supabase
    .from("assessments")
    .select("id")
    .eq("email", email)
    .eq("raw_score", report.raw_score)
    .gte("created_at", cutoff)
    .limit(1)
    .maybeSingle();
  if (recent) {
    return json(req, { success: true, assessmentId: recent.id, deduplicated: true });
  }

  if (
    !(await allow(supabase, REPORT_IP_LIMIT, clientIp(req))) ||
    !(await allow(supabase, REPORT_EMAIL_LIMIT, email))
  ) {
    return json(req, { error: "Too many requests" }, 429);
  }

  // Follow-up consent: only readers whose page showed the consent wording,
  // after FOLLOW_UPS_START_AT (unset = nobody). An address that unsubscribed
  // before stays unsubscribed on a retake.
  const { data: wasUnsubscribed } = await supabase.rpc("email_is_unsubscribed", { p_email: email });
  const unsubscribed = wasUnsubscribed === true;
  const startAt = Date.parse(Deno.env.get("FOLLOW_UPS_START_AT") ?? "");
  const followUpEligible = body.followUpConsent === FOLLOW_UP_CONSENT_VERSION &&
    Number.isFinite(startAt) && Date.now() >= startAt && !unsubscribed;

  const { data: inserted, error: insertError } = await supabase
    .from("assessments")
    .insert({
      id: crypto.randomUUID(),
      email,
      role,
      name: name || null,
      overall_score: report.overall_score,
      raw_score: report.raw_score,
      score_band: report.score_band,
      lowest_dimension: report.lowest_dimension,
      strongest_dimension: report.strongest_dimension,
      roadmap_steps: report.roadmap_steps,
      recommended_chapters: report.recommended_chapters,
      report_sent: false,
      completed_at: new Date().toISOString(),
      follow_up_eligible: followUpEligible,
      unsubscribed,
      unsubscribed_at: unsubscribed ? new Date().toISOString() : null,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    console.error("Insert assessment failed:", insertError?.message);
    return json(req, { error: "Failed to save assessment" }, 500);
  }
  const assessmentId: string = inserted.id;

  const { error: scoresError } = await supabase.from("assessment_category_scores").insert(
    report.categoryScores.map((c) => ({ assessment_id: assessmentId, ...c })),
  );
  if (scoresError) console.error("Insert category scores failed:", scoresError.message);

  const links = await unsubscribeLinks(assessmentId);
  const html = buildEmailHtml({
    email,
    overall_score: report.overall_score,
    score_band: report.score_band,
    categoryScores: report.categoryScores,
    lowest_dimension: report.lowest_dimension,
    strongest_dimension: report.strongest_dimension,
    roadmap_steps: report.roadmap_steps,
    recommended_chapters: report.recommended_chapters,
    commitment: null,
    assessmentId,
    supabaseUrl: Deno.env.get("SUPABASE_URL")!,
    unsubscribe: links,
  });

  if (!(await sendReportEmail(email, html, links))) {
    return json(req, { error: "Failed to send email" }, 500);
  }

  await supabase.from("assessments").update({ report_sent: true }).eq("id", assessmentId);
  return json(req, { success: true, assessmentId });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (isForeignBrowserRequest(req)) return json(req, { error: "Origin not allowed" }, 403);
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json(req, { error: "Invalid request body" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (body.assessmentId !== undefined && body.assessmentId !== null) {
      return await resendExisting(req, supabase, body.assessmentId);
    }
    return await createAndSend(req, supabase, body);
  } catch (err) {
    console.error("send-assessment-report error:", err instanceof Error ? err.message : err);
    return json(req, { error: "Internal server error" }, 500);
  }
});
