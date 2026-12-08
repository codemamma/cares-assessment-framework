import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { clientIp, isEmail, isUuid } from "../_shared/validate.ts";
import { allow, HOUR } from "../_shared/ratelimit.ts";

// Target of the tracked links inside report and commitment emails that readers
// already have, e.g.
//   ?assessmentId=<uuid>&actionType=book
//   ?assessmentId=<uuid>&actionType=strategy_session&email=<address>
//
// RULE: every link that redirected before still redirects. Recording the click
// is best-effort and never blocks or changes the redirect. Links are opened
// from email clients, not fetched by a web page, so no CORS headers.

const AMAZON_BOOK_URL =
  "https://www.amazon.com/dp/1964644593?ref=cm_sw_r_ffobk_cp_ud_dp_JPQ78VTAXV96F7JPM3PA&ref_=cm_sw_r_ffobk_cp_ud_dp_JPQ78VTAXV96F7JPM3PA&social_share=cm_sw_r_ffobk_cp_ud_dp_JPQ78VTAXV96F7JPM3PA&bestFormat=true";

const CALENDLY_BASE_URL = "https://calendly.com/waraich-saby/30min";

const REDIRECT_MAP: Record<string, string> = {
  book: AMAZON_BOOK_URL,
  strategy_session: CALENDLY_BASE_URL,
};

const CLICK_LIMIT = { bucket: "redirect_ip", windowSeconds: HOUR, max: 300 };

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: location, "Cache-Control": "no-store" },
  });
}

async function recordClick(req: Request, assessmentId: string | null, actionType: string) {
  if (!isUuid(assessmentId)) return;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  if (!(await allow(supabase, CLICK_LIMIT, clientIp(req)))) return;

  const { data: assessment } = await supabase
    .from("assessments")
    .select("id")
    .eq("id", assessmentId)
    .maybeSingle();
  if (!assessment) return;

  const { error } = await supabase.from("assessment_actions").insert({
    assessment_id: assessmentId,
    action_type: actionType,
  });
  if (error) console.error("track-action-and-redirect insert failed:", error.message);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const url = new URL(req.url);
  const actionType = url.searchParams.get("actionType") ?? "";
  const assessmentId = url.searchParams.get("assessmentId");

  // Unknown action: there is nowhere sensible to send them (same as before).
  if (!Object.hasOwn(REDIRECT_MAP, actionType)) {
    return new Response(JSON.stringify({ error: "Invalid actionType" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let location = REDIRECT_MAP[actionType];
  if (actionType === "strategy_session") {
    // Old links carry the reader's email for Calendly's prefill. Pass it on
    // only when it is a plausible address.
    const email = url.searchParams.get("email") ?? "";
    const target = new URL(CALENDLY_BASE_URL);
    target.searchParams.set("source", "cares_assessment_email");
    if (isEmail(email)) target.searchParams.set("email", email);
    location = target.toString();
  }

  try {
    await recordClick(req, assessmentId, actionType);
  } catch (err) {
    console.error("track-action-and-redirect record error:", err instanceof Error ? err.message : err);
  }

  return redirect(location);
});
