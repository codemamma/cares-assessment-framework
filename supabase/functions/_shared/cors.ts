// CORS for the public (reader-facing) edge functions.
//
// Browsers may call these functions only from the production site, a Vercel
// preview of this project, or local development. Configured with secrets:
//   APP_ALLOWED_ORIGINS        comma-separated exact origins
//   APP_PREVIEW_ORIGIN_REGEX   regex for Vercel preview origins
// Missing config fails closed (no browser origin allowed).
//
// CORS only restrains browsers. Scripts (no Origin header) still reach the
// function, so every function also validates input and rate-limits.

const ALLOWED_ORIGINS = (Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const PREVIEW_ORIGIN_REGEX = (() => {
  const raw = Deno.env.get("APP_PREVIEW_ORIGIN_REGEX");
  if (!raw) return null;
  try {
    return new RegExp(raw);
  } catch {
    console.error("APP_PREVIEW_ORIGIN_REGEX is not a valid regex");
    return null;
  }
})();

export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return ALLOWED_ORIGINS.includes(origin) ||
    (!!PREVIEW_ORIGIN_REGEX && PREVIEW_ORIGIN_REGEX.test(origin));
}

export function corsHeaders(origin: string | null, methods = "POST, OPTIONS"): Record<string, string> {
  const headers: Record<string, string> = { Vary: "Origin" };
  if (origin && isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = methods;
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Client-Info, Apikey";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}

/** Answers a CORS preflight. Origins not on the list get 403 without CORS headers. */
export function preflight(req: Request, methods = "POST, OPTIONS"): Response {
  const origin = req.headers.get("Origin");
  if (!isAllowedOrigin(origin)) {
    return new Response(null, { status: 403, headers: { Vary: "Origin" } });
  }
  return new Response(null, { status: 204, headers: corsHeaders(origin, methods) });
}

/** A browser request from a site that isn't ours. Scripts (no Origin) pass. */
export function isForeignBrowserRequest(req: Request): boolean {
  const origin = req.headers.get("Origin");
  return !!origin && !isAllowedOrigin(origin);
}

export function json(req: Request, data: unknown, status = 200, methods = "POST, OPTIONS"): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(req.headers.get("Origin"), methods),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
