import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isForeignBrowserRequest, json, preflight } from "../_shared/cors.ts";
import { clientIp, isUuid } from "../_shared/validate.ts";
import { allow, HOUR } from "../_shared/ratelimit.ts";
import { verifyUnsubscribeToken } from "../_shared/unsubscribe.ts";

// Unsubscribes a reader from follow-up emails. Applies to their email
// address: every assessment with it is marked, including later retakes.
// Report and commitment emails the reader asks for are still sent.
//
// Three ways in (deployed with verify_jwt = false: mail apps send no key):
//   POST JSON {assessmentId, token}  - the /unsubscribe page's confirm button
//   POST ?id=…&t=…                   - one-click from Gmail / Apple Mail
//                                      (RFC 8058, List-Unsubscribe-Post)
//   GET  ?id=…&t=…                   - older mail apps; redirected to the
//                                      page so a person confirms
// The signature in the link is the protection, so the one-click path accepts
// any caller; the JSON path only answers our own website.

const IP_LIMIT = { bucket: "unsub_ip", windowSeconds: HOUR, max: 300 };

function plain(text: string, status: number): Response {
  return new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const qId = url.searchParams.get("id");
  const qToken = url.searchParams.get("t");

  if (req.method === "OPTIONS") return preflight(req);

  if (req.method === "GET") {
    const appUrl = (Deno.env.get("APP_PUBLIC_URL") ?? "").replace(/\/$/, "");
    if (!appUrl || !isUuid(qId) || !qToken) return plain("This unsubscribe link is not valid.", 400);
    const page = `${appUrl}/unsubscribe?id=${encodeURIComponent(qId)}&t=${encodeURIComponent(qToken)}`;
    return new Response(null, { status: 302, headers: { Location: page, "Cache-Control": "no-store" } });
  }

  if (req.method !== "POST") return plain("Method not allowed", 405);

  const oneClick = qId !== null || qToken !== null;
  if (!oneClick && isForeignBrowserRequest(req)) return json(req, { error: "Origin not allowed" }, 403);

  const reply = (data: Record<string, unknown>, status = 200) =>
    oneClick ? plain(status === 200 ? "You have been unsubscribed." : String(data.error ?? "Error"), status) : json(req, data, status);

  try {
    let assessmentId: unknown = qId;
    let token: unknown = qToken;
    if (!oneClick) {
      const body = await req.json().catch(() => null);
      assessmentId = body?.assessmentId;
      token = body?.token;
    }

    if (!isUuid(assessmentId) || !(await verifyUnsubscribeToken(assessmentId, token))) {
      return reply({ error: "This unsubscribe link is not valid." }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (!(await allow(supabase, IP_LIMIT, clientIp(req)))) {
      return reply({ error: "Too many requests. Please try again in a few minutes." }, 429);
    }

    const { data: changed, error } = await supabase.rpc("unsubscribe_email", { p_assessment_id: assessmentId });
    if (error) {
      console.error("unsubscribe_email failed:", error.message);
      return reply({ error: "Something went wrong. Please try again." }, 500);
    }

    // An unknown (deleted) assessment with a valid signature also lands here:
    // there is nothing left to email, so it is reported as done.
    return reply({ ok: true, alreadyUnsubscribed: changed === 0 });
  } catch (err) {
    console.error("unsubscribe error:", err instanceof Error ? err.message : err);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
});
