// Signed unsubscribe links, shared by every function that emails readers.
//
// A link carries the assessment ID and an HMAC-SHA256 signature of it made
// with the UNSUBSCRIBE_SECRET secret, so nobody can unsubscribe someone else
// by guessing or changing an ID. Links never expire: they sit in inboxes.
//
// Two ways in, both ending at the `unsubscribe` function:
// - the footer link opens APP_PUBLIC_URL/unsubscribe?id=…&t=… , a page with
//   a confirm button (so email scanners that open links don't unsubscribe)
// - List-Unsubscribe / List-Unsubscribe-Post headers let Gmail and Apple Mail
//   show their own Unsubscribe button, which POSTs straight to the function
//   (RFC 8058 one-click)

const TOKEN_CONTEXT = "unsubscribe:v1:";

function secret(): string | null {
  const s = Deno.env.get("UNSUBSCRIBE_SECRET");
  return s && s.length >= 32 ? s : null;
}

function base64url(bytes: ArrayBuffer): string {
  let bin = "";
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(key: string, assessmentId: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(TOKEN_CONTEXT + assessmentId.toLowerCase()));
  return base64url(sig);
}

/** The signature for an assessment, or null if UNSUBSCRIBE_SECRET is not set. */
export async function unsubscribeToken(assessmentId: string): Promise<string | null> {
  const key = secret();
  return key ? await sign(key, assessmentId) : null;
}

/** Constant-time check of a token against an assessment ID. */
export async function verifyUnsubscribeToken(assessmentId: string, token: unknown): Promise<boolean> {
  const key = secret();
  if (!key || typeof token !== "string" || token.length === 0 || token.length > 128) return false;
  const expected = await sign(key, assessmentId);
  if (expected.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

export interface UnsubscribeLinks {
  /** The website page with a confirm button (for the email footer). */
  pageUrl: string;
  /** The function URL mail apps POST to (for List-Unsubscribe). */
  oneClickUrl: string;
}

/**
 * Links for one assessment, or null when UNSUBSCRIBE_SECRET or APP_PUBLIC_URL
 * is missing. Callers then send the email without them and log it; a missing
 * setting must never stop a reader's report.
 */
export async function unsubscribeLinks(assessmentId: string): Promise<UnsubscribeLinks | null> {
  const token = await unsubscribeToken(assessmentId);
  const appUrl = (Deno.env.get("APP_PUBLIC_URL") ?? "").replace(/\/$/, "");
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  if (!token || !appUrl.startsWith("https://") || !supabaseUrl) {
    console.error("Unsubscribe links unavailable: set UNSUBSCRIBE_SECRET and APP_PUBLIC_URL");
    return null;
  }
  const q = `id=${encodeURIComponent(assessmentId)}&t=${encodeURIComponent(token)}`;
  return {
    pageUrl: `${appUrl}/unsubscribe?${q}`,
    oneClickUrl: `${supabaseUrl}/functions/v1/unsubscribe?${q}`,
  };
}

/** Headers for Resend's `headers` field. */
export function unsubscribeHeaders(links: UnsubscribeLinks | null): Record<string, string> | undefined {
  if (!links) return undefined;
  return {
    "List-Unsubscribe": `<${links.oneClickUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** " · Unsubscribe" for an email footer line, or "" without links. */
export function unsubscribeFooterHtml(links: UnsubscribeLinks | null, color = "#475569"): string {
  if (!links) return "";
  const href = links.pageUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return ` &middot; <a href="${href}" style="color:${color};text-decoration:underline;">Unsubscribe</a>`;
}
