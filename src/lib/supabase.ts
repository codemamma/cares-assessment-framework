import { createClient } from "@supabase/supabase-js";

// Used only for dashboard auth. The public assessment flow keeps calling the
// edge functions directly (src/lib/api.ts).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Invite and password-reset links land on /auth/set-password with the
      // session in the URL; the client picks it up from there.
      detectSessionInUrl: true,
    },
  },
);

export type AuthLevel = "none" | "aal1" | "aal2";

/** Where the current browser session stands: signed out, password only, or password + TOTP. */
export async function getAuthLevel(): Promise<AuthLevel> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return "none";
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return "aal1";
  return data.currentLevel === "aal2" ? "aal2" : "aal1";
}

export const isPreviewEnv = import.meta.env.VITE_VERCEL_ENV === "preview";
