import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isForeignBrowserRequest, json, preflight } from "../_shared/cors.ts";
import { clientIp, isUuid } from "../_shared/validate.ts";
import { allow, HOUR } from "../_shared/ratelimit.ts";

// Loads a saved result for the results page (/results?id=<uuid>).
// Returns only what that page shows: scores and dimensions. No email, name,
// role or commitment text. `has_email` tells the page the report is unlocked.

const IP_LIMIT = { bucket: "fetch_ip", windowSeconds: HOUR, max: 1000 };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (isForeignBrowserRequest(req)) return json(req, { error: "Origin not allowed" }, 403);
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => null);
    const assessmentId = body?.assessmentId;
    if (!isUuid(assessmentId)) {
      return json(req, { error: "assessmentId is required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (!(await allow(supabase, IP_LIMIT, clientIp(req)))) {
      return json(req, { error: "Too many requests" }, 429);
    }

    const { data: assessment, error: assessmentErr } = await supabase
      .from("assessments")
      .select("id, email, overall_score, raw_score, score_band, lowest_dimension, strongest_dimension, completed_at, created_at")
      .eq("id", assessmentId)
      .maybeSingle();

    if (assessmentErr || !assessment) {
      return json(req, { error: "Assessment not found" }, 404);
    }

    const { data: categoryScores } = await supabase
      .from("assessment_category_scores")
      .select("category_key, label, raw, max, percentage")
      .eq("assessment_id", assessmentId);

    const { email, ...publicFields } = assessment;

    return json(req, {
      assessment: { ...publicFields, has_email: typeof email === "string" && email.length > 0 },
      categoryScores: categoryScores ?? [],
    });
  } catch (err) {
    console.error("fetch-assessment error:", err instanceof Error ? err.message : err);
    return json(req, { error: "Internal server error" }, 500);
  }
});
