// Rate limiting backed by the rate_limit_hits table (see the
// 20261208120000_create_rate_limits migration).
//
// Keys (IPs, emails, assessment IDs) are hashed with a secret salt before they
// are stored, so the table never holds raw personal data.
//   RATE_LIMIT_SALT   secret, any long random string

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const SALT = Deno.env.get("RATE_LIMIT_SALT") ?? "";
if (!SALT) console.error("RATE_LIMIT_SALT is not set; rate-limit keys are hashed without a salt");

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface Limit {
  bucket: string;
  windowSeconds: number;
  max: number;
}

export const HOUR = 3600;
export const DAY = 86400;

/**
 * Records a hit and returns true if `key` is still under the limit.
 * Fails OPEN (returns true) if the database call errors, so a limiter fault
 * never stops readers getting their report; the error is logged.
 */
export async function allow(supabase: SupabaseClient, limit: Limit, key: string): Promise<boolean> {
  const keyHash = await sha256Hex(`${SALT}:${limit.bucket}:${key.toLowerCase()}`);
  const { data, error } = await supabase.rpc("rate_limit_hit", {
    p_bucket: limit.bucket,
    p_key_hash: keyHash,
    p_window_seconds: limit.windowSeconds,
    p_max: limit.max,
  });
  if (error) {
    console.error(`rate limit check failed (${limit.bucket}): ${error.message}`);
    return true;
  }
  return data === true;
}
