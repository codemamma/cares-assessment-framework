import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isForeignBrowserRequest, json, preflight } from "../_shared/cors.ts";
import { clientIp, isUuid } from "../_shared/validate.ts";
import { allow, HOUR } from "../_shared/ratelimit.ts";

// Records a click on the results page. Only the action names the website
// actually sends are accepted (src/components/results/*).
const ALLOWED_ACTIONS = new Set(["strategy_session", "toolkit", "org_assessment", "commitment"]);

const IP_LIMIT = { bucket: "track_ip", windowSeconds: HOUR, max: 1000 };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (isForeignBrowserRequest(req)) return json(req, { error: "Origin not allowed" }, 403);
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => null);
    const assessmentId = body?.assessmentId;
    const actionType = body?.actionType;

    if (!isUuid(assessmentId) || typeof actionType !== "string" || !ALLOWED_ACTIONS.has(actionType)) {
      return json(req, { error: "Invalid assessmentId or actionType" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (!(await allow(supabase, IP_LIMIT, clientIp(req)))) {
      return json(req, { error: "Too many requests" }, 429);
    }

    const { data: assessment } = await supabase
      .from("assessments")
      .select("id")
      .eq("id", assessmentId)
      .maybeSingle();
    if (!assessment) {
      return json(req, { error: "Assessment not found" }, 404);
    }

    const { error } = await supabase.from("assessment_actions").insert({
      assessment_id: assessmentId,
      action_type: actionType,
    });
    if (error) {
      console.error("track-action insert failed:", error.message);
      return json(req, { error: "Internal server error" }, 500);
    }

    return json(req, { ok: true });
  } catch (err) {
    console.error("track-action error:", err instanceof Error ? err.message : err);
    return json(req, { error: "Internal server error" }, 500);
  }
});
