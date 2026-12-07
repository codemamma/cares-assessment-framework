import { DashboardData } from "@/types/dashboard";
import { supabase } from "@/lib/supabase";

/** 401 = session missing/invalid, 403 = signed in but not allowed. */
export class DashboardApiError extends Error {
  constructor(public status: number) {
    super(`Dashboard request failed (${status})`);
    this.name = "DashboardApiError";
  }
}

export async function fetchDashboardData(): Promise<DashboardData> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) {
    throw new DashboardApiError(401);
  }

  const res = await fetch(`${supabaseUrl}/functions/v1/get-dashboard-data`, {
    headers: {
      // The user's own token: the server checks it, its aal and the allowlist.
      Authorization: `Bearer ${accessToken}`,
      // Apikey identifies the project to the Supabase gateway; it grants nothing.
      Apikey: supabaseAnonKey,
    },
  });

  if (!res.ok) {
    throw new DashboardApiError(res.status);
  }

  return res.json();
}

const DIMENSION_LABELS: Record<string, string> = {
  communicate_with_empathy: "Communicate with Empathy",
  adapt_with_agility: "Adapt with Agility",
  relationships_built_on_trust: "Relationships Built on Trust",
  empower_with_trust: "Empower with Trust",
  stay_calm_through_challenges: "Stay Calm through Challenges",
};

export function dimensionLabel(key: string): string {
  return DIMENSION_LABELS[key] ?? key.replace(/_/g, " ");
}

export function actionLabel(type: string | null): string {
  if (!type) return "No Action Yet";
  const map: Record<string, string> = {
    strategy_session_clicked: "Strategy Session",
    strategy_session: "Strategy Session",
    toolkit_clicked: "Toolkit",
    toolkit: "Toolkit",
    toolkit_interest: "Toolkit",
    workshop_clicked: "Workshop",
    workshop: "Workshop",
    book: "Book",
    commitment: "Commitment Submitted",
    org_assessment: "Org Assessment",
    org_assessment_interest: "Org Assessment",
  };
  return map[type] ?? type.replace(/_/g, " ");
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
