import { CategoryScore, CareCategoryKey } from "@/types/assessment";

interface SubmitAssessmentParams {
  email: string;
  role: string;
  name: string | null;
  overall_score: number;
  raw_score: number;
  score_band: string;
  lowest_dimension: string;
  strongest_dimension: string;
  roadmap_steps: string[];
  recommended_chapters: { title: string; isPrimary: boolean }[];
  categoryScores: CategoryScore[];
}

/**
 * Tells the server this page's email step showed the follow-up consent
 * wording (src/components/results/EmailGate.tsx). Must match
 * FOLLOW_UP_CONSENT_VERSION in send-assessment-report; change both if that
 * wording changes materially.
 */
export const FOLLOW_UP_CONSENT_VERSION = "2026-12-v1";

export interface SubmitAssessmentResult {
  assessmentId: string | null;
  /** null = sent; otherwise why the report email was not sent. */
  failure: null | "rate_limited" | "failed";
}

export async function submitAssessment(params: SubmitAssessmentParams): Promise<SubmitAssessmentResult> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  const body = {
    email: params.email,
    role: params.role,
    name: params.name,
    overall_score: params.overall_score,
    raw_score: params.raw_score,
    score_band: params.score_band,
    lowest_dimension: params.lowest_dimension,
    strongest_dimension: params.strongest_dimension,
    roadmap_steps: params.roadmap_steps,
    recommended_chapters: params.recommended_chapters,
    categoryScores: params.categoryScores.map((c) => ({
      category_key: c.key,
      label: c.label,
      raw: c.raw,
      max: c.max,
      percentage: c.percentage,
    })),
    followUpConsent: FOLLOW_UP_CONSENT_VERSION,
  };

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/send-assessment-report`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseAnonKey}`,
        "Apikey": supabaseAnonKey,
      },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const data = await res.json();
      return { assessmentId: data.assessmentId ?? null, failure: null };
    }
    return { assessmentId: null, failure: res.status === 429 ? "rate_limited" : "failed" };
  } catch (err) {
    console.error("Failed to submit assessment:", err);
    return { assessmentId: null, failure: "failed" };
  }
}

export interface FetchedAssessment {
  id: string;
  overall_score: number;
  raw_score: number;
  score_band: string;
  lowest_dimension: string;
  strongest_dimension: string;
  completed_at: string | null;
  created_at: string;
  /** True when the reader gave an email, i.e. the report is unlocked. */
  has_email?: boolean;
  /** Only sent by the pre-Phase-2 fetch-assessment; kept so either version works. */
  email?: string;
}

export interface FetchedCategoryScore {
  category_key: CareCategoryKey;
  label: string;
  raw: number;
  max: number;
  percentage: number;
}

export interface FetchAssessmentResult {
  assessment: FetchedAssessment;
  categoryScores: FetchedCategoryScore[];
}

export async function fetchAssessment(assessmentId: string): Promise<FetchAssessmentResult | null> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/fetch-assessment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseAnonKey}`,
        "Apikey": supabaseAnonKey,
      },
      body: JSON.stringify({ assessmentId }),
    });

    if (res.ok) {
      return await res.json();
    }
    return null;
  } catch (err) {
    console.error("Failed to fetch assessment:", err);
    return null;
  }
}

export async function trackAction(assessmentId: string, actionType: string): Promise<void> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  try {
    await fetch(`${supabaseUrl}/functions/v1/track-action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseAnonKey}`,
        "Apikey": supabaseAnonKey,
      },
      body: JSON.stringify({ assessmentId, actionType }),
    });
  } catch (err) {
    console.error("Failed to track action:", err);
  }
}

interface SaveCommitmentParams {
  assessmentId: string;
  focus_area: string;
  practice: string;
  measure: string;
  support: string;
}

export async function saveCommitment(params: SaveCommitmentParams): Promise<boolean> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/save-commitment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseAnonKey}`,
        "Apikey": supabaseAnonKey,
      },
      body: JSON.stringify(params),
    });
    return res.ok;
  } catch (err) {
    console.error("Failed to save commitment:", err);
    return false;
  }
}
