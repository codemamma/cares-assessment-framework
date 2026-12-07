import { isPreviewEnv } from "@/lib/supabase";

// Shown on Vercel preview deployments only. Preview shares the production
// Supabase project; test accounts there see masked personal data.
export function PreviewBadge() {
  if (!isPreviewEnv) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      Preview environment
    </span>
  );
}
