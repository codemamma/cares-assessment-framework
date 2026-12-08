export interface DashboardData {
  kpis: {
    totalStarted: number;
    totalCompleted: number;
    totalEmails: number;
    strategyClicks: number;
  };
  funnel: {
    completionRate: number;
    emailCaptureRate: number;
    conversionRate: number;
    emailConversionFromStarted: number;
  };
  summary: {
    avgScore: number;
    pctLow: number;
    pctMid: number;
    pctHigh: number;
  };
  dimensions: {
    averages: { key: string; label: string; avg: number }[];
    mostCommonWeak: { key: string; count: number } | null;
  };
  actions: {
    toolkitRate: number;
    workshopRate: number;
    strategyRate: number;
    bookRate: number;
    commitmentRate: number;
    orgAssessmentRate: number;
    toolkitClicks: number;
    workshopClicks: number;
    strategyClicks: number;
    bookClicks: number;
    commitmentClicks: number;
    orgAssessmentClicks: number;
    topAction: string | null;
    topActionRate: number;
  };
  leads: {
    id: string;
    email: string;
    name: string | null;
    overall_score: number;
    score_band: string | null;
    lowest_dimension: string;
    strongest_dimension: string;
    last_action: string | null;
    created_at: string;
    /** Absent from servers older than Phase 3. */
    contact_status?: ContactStatus;
  }[];
  /** Readers with an email, by whether they may be contacted. Phase 3+. */
  contact?: { followUpOk: number; reportOnly: number; unsubscribed: number };
  /** Readers who showed interest, newest first, unsubscribed left out. Phase 3+. */
  followUpReminders?: FollowUpReminder[];
}

/**
 * follow_up_ok: agreed to follow-ups on the email step.
 * report_only:  asked for the report only (signed up before the consent wording).
 * unsubscribed: do not contact.
 */
export type ContactStatus = "follow_up_ok" | "report_only" | "unsubscribed";

export interface FollowUpReminder {
  id: string;
  email: string;
  name: string | null;
  overall_score: number;
  reasons: string[];
  last_signal_at: string;
  contact_status: ContactStatus;
}
