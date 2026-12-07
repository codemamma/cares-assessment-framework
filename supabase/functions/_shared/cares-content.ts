// CARES content shared by the website (src/) and the edge functions (Deno).
//
// Single source of truth for the score bands, roadmap steps and reading list.
// The report email is built on the server from THIS file, never from text the
// browser sends, so nobody can put their own words into an email we send.
//
// Rules for this file: plain TypeScript only. No imports (it must load in both
// Vite and Deno), no browser or Deno APIs.

export type CareCategoryKey =
  | "communicate_with_empathy"
  | "adapt_with_agility"
  | "relationships_built_on_trust"
  | "empower_with_trust"
  | "stay_calm_through_challenges";

/** The five dimensions, in assessment order. Labels match the stored rows. */
export const CARES_DIMENSIONS: { key: CareCategoryKey; label: string }[] = [
  { key: "communicate_with_empathy", label: "Communicate with Empathy" },
  { key: "adapt_with_agility", label: "Adapt with Agility" },
  { key: "relationships_built_on_trust", label: "Relationships Built on Trust" },
  { key: "empower_with_trust", label: "Empower with Trust" },
  { key: "stay_calm_through_challenges", label: "Stay Calm through Challenges" },
];

/** 5 questions per dimension, each answered 1–5. */
export const QUESTIONS_PER_DIMENSION = 5;
export const MIN_DIMENSION_RAW = QUESTIONS_PER_DIMENSION * 1;
export const MAX_DIMENSION_RAW = QUESTIONS_PER_DIMENSION * 5;

export function isCareCategoryKey(value: unknown): value is CareCategoryKey {
  return typeof value === "string" && CARES_DIMENSIONS.some((d) => d.key === value);
}

// ---------------------------------------------------------------------------
// Score bands (moved from src/lib/scoring.ts)
// ---------------------------------------------------------------------------

export interface ScoreBand {
  label: string;
  title: string;
  summary: string;
  interpretation: string;
  min: number;
  max: number;
}

export const scoreBands: ScoreBand[] = [
  {
    min: 80,
    max: 100,
    label: "Strong",
    title: "Strong CARES Leadership Foundation",
    summary:
      "You consistently demonstrate CARES leadership behaviors across multiple dimensions.",
    interpretation:
      "You consistently demonstrate CARES leadership behaviors across multiple dimensions. Your leadership likely creates environments of trust, innovation, and engagement. Focus on maintaining these strengths while mentoring others.",
  },
  {
    min: 60,
    max: 79,
    label: "Developing",
    title: "Developing CARES Capabilities",
    summary:
      "You show solid CARES leadership in several areas with opportunities to strengthen others.",
    interpretation:
      "You show solid CARES leadership in several areas with opportunities to strengthen others. Identify your strongest element and leverage it while developing complementary capabilities.",
  },
  {
    min: 40,
    max: 59,
    label: "Transition",
    title: "Transition Zone",
    summary:
      "You demonstrate a mix of SCARE and CARES tendencies, likely varying by situation or pressure level.",
    interpretation:
      "You demonstrate a mix of SCARE and CARES tendencies, likely varying by situation or pressure level. Look for patterns in when you shift away from CARES behaviors and build consistency one capability at a time.",
  },
  {
    min: 0,
    max: 39,
    label: "Emerging",
    title: "Significant Development Opportunity",
    summary:
      "Your current leadership approach shows meaningful development opportunities.",
    interpretation:
      "Your current leadership approach shows meaningful development opportunities. Start with small, consistent CARES practices rather than attempting wholesale change. Focus first on self-awareness and one core capability.",
  },
];

export function getScoreBand(normalizedScore: number): ScoreBand {
  return (
    scoreBands.find(
      (band) => normalizedScore >= band.min && normalizedScore <= band.max
    ) ?? scoreBands[scoreBands.length - 1]
  );
}


// ---------------------------------------------------------------------------
// Roadmap steps and chapters (moved from src/data/recommendations.ts)
// ---------------------------------------------------------------------------

export interface ChapterEntry {
  title: string;
  code: string;
}

export const chapterMap: Record<CareCategoryKey, ChapterEntry> = {
  communicate_with_empathy: {
    title: "Communicate with Empathy",
    code: "C",
  },
  adapt_with_agility: {
    title: "Adapt with Agility",
    code: "A",
  },
  relationships_built_on_trust: {
    title: "Build Meaningful Relationships",
    code: "R",
  },
  empower_with_trust: {
    title: "Empower Teams to Excel",
    code: "E",
  },
  stay_calm_through_challenges: {
    title: "Stay Calm under Pressure",
    code: "S",
  },
};

export const supportingChapters = [
  "Applying CARES to Your Organization",
  "Building Resilience & Adaptability in Teams",
  "CARES in Action",
];

export interface Chapter {
  number: number;
  title: string;
  reason: string;
}

export interface CategoryRecommendation {
  recommendations: string[];
  chapters: Chapter[];
}

export const recommendationsByCategory: Record<CareCategoryKey, CategoryRecommendation> = {
  communicate_with_empathy: {
    recommendations: [
      "Practice the 'listen first' principle: in your next three meetings, commit to fully understanding the other person's perspective before sharing your own.",
      "Identify one stakeholder group and intentionally adapt how you communicate with them — simplify language, change the medium, or shift your tone to match their context.",
      "Create a weekly check-in ritual where team members can share concerns openly, signaling that transparency is safe and valued.",
    ],
    chapters: [
      {
        number: 2,
        title: "The Power of Empathic Communication",
        reason:
          "Provides foundational frameworks for listening at a deeper level and adapting your message to different audiences.",
      },
      {
        number: 3,
        title: "Transparent Leadership Conversations",
        reason:
          "Explores how leaders build trust by sharing difficult truths with clarity and care.",
      },
      {
        number: 4,
        title: "Creating Psychologically Safe Dialogue",
        reason:
          "Offers practical tools for creating conditions where honest conversation flourishes.",
      },
    ],
  },
  adapt_with_agility: {
    recommendations: [
      "The next time a plan changes unexpectedly, pause before reacting and ask: 'What opportunity might this create?' Reframe the disruption for your team.",
      "Introduce a short 'experiment review' in your team meetings — celebrate one thing that was tried, regardless of outcome, to normalize a culture of learning.",
      "Identify one rigid process or assumption in your team's work and challenge it openly. Invite others to co-design a more flexible alternative.",
    ],
    chapters: [
      {
        number: 5,
        title: "Agility in Action",
        reason:
          "Breaks down how leaders can build adaptive capacity without losing focus or direction.",
      },
      {
        number: 6,
        title: "Leading Through Disruption",
        reason:
          "Examines real-world cases of leaders who turned setbacks into strategic advantages.",
      },
      {
        number: 7,
        title: "Innovation and Experimentation Culture",
        reason:
          "Provides a model for cultivating teams that embrace change as a competitive strength.",
      },
    ],
  },
  relationships_built_on_trust: {
    recommendations: [
      "Schedule one-on-one conversations this week with team members you haven't connected with recently — ask about their goals, not just their tasks.",
      "Make a specific commitment to someone this week and follow through visibly. Then acknowledge it. Trust is built one kept promise at a time.",
      "Practice vulnerability in a low-risk moment — admit a mistake or limitation openly in a team setting to model psychological safety.",
    ],
    chapters: [
      {
        number: 8,
        title: "Trust as a Leadership Currency",
        reason:
          "Deep dive into how trust is built, broken, and rebuilt across organizational relationships.",
      },
      {
        number: 9,
        title: "The Relational Leader",
        reason:
          "Explores how leaders who prioritize human connection drive higher-performing teams.",
      },
      {
        number: 10,
        title: "Vulnerability and Credibility",
        reason:
          "Challenges the myth that leaders must appear infallible — and shows how admitting limits builds authority.",
      },
    ],
  },
  empower_with_trust: {
    recommendations: [
      "Identify one decision you currently make that could be delegated — not just the task, but the authority to decide. Transfer it intentionally this week.",
      "Ask each team member what one resource or support they need to do their best work. Commit to removing at least one blocker.",
      "After a team member makes a mistake, shift your first response to curiosity: 'What did you learn from this?' rather than correction.",
    ],
    chapters: [
      {
        number: 11,
        title: "The Art of Empowering Others",
        reason:
          "Covers the mindset shift from controlling to enabling, and the leadership behaviors that create genuine ownership.",
      },
      {
        number: 12,
        title: "Coaching Over Commanding",
        reason:
          "Practical frameworks for shifting from directing work to developing people.",
      },
      {
        number: 13,
        title: "Accountability Without Fear",
        reason:
          "Explores how to create high expectations and accountability while preserving psychological safety.",
      },
    ],
  },
  stay_calm_through_challenges: {
    recommendations: [
      "Build a personal 'grounding practice' — a brief daily ritual (5 minutes of reflection, a walk, intentional breathing) that helps you reset before high-stakes interactions.",
      "In your next high-pressure situation, notice your first instinct and pause before acting. Name the emotion to yourself before responding to the situation.",
      "Be deliberate about the emotional tone you set in team meetings during stress. Your composure is the thermostat — it sets the room's temperature.",
    ],
    chapters: [
      {
        number: 14,
        title: "Composure Under Fire",
        reason:
          "Examines how the most effective leaders maintain calm under pressure and what that communicates to their teams.",
      },
      {
        number: 15,
        title: "Resilience as a Leadership Practice",
        reason:
          "Provides a framework for building personal and organizational resilience before crises hit.",
      },
      {
        number: 16,
        title: "Thoughtful Response vs. Reactive Leadership",
        reason:
          "Explores the neuroscience of leadership under stress and how to train yourself to respond rather than react.",
      },
    ],
  },
};

/** Reading list stored with an assessment and shown in the report email. */
export function getReadingList(lowestCategory: CareCategoryKey) {
  const primary = chapterMap[lowestCategory];
  const always = "CARES in Action";
  const other = supportingChapters.filter((c) => c !== always)[0];
  return [
    { title: primary.title, isPrimary: true },
    { title: always, isPrimary: false },
    { title: other, isPrimary: false },
  ];
}

// ---------------------------------------------------------------------------
// Server-side report derivation
// ---------------------------------------------------------------------------

export interface DerivedReport {
  categoryScores: {
    category_key: CareCategoryKey;
    label: string;
    raw: number;
    max: number;
    percentage: number;
  }[];
  raw_score: number;
  overall_score: number;
  score_band: string;
  lowest_dimension: CareCategoryKey;
  strongest_dimension: CareCategoryKey;
  roadmap_steps: string[];
  recommended_chapters: { title: string; isPrimary: boolean }[];
}

/**
 * Everything in a report, computed from the five dimension totals the same way
 * the website computes it (src/lib/scoring.ts, src/pages/ResultsPage.tsx).
 * Caller must pass all five keys with integer totals in [MIN, MAX].
 */
export function deriveReport(rawByKey: Record<CareCategoryKey, number>): DerivedReport {
  const categoryScores = CARES_DIMENSIONS.map((d) => {
    const raw = rawByKey[d.key];
    return {
      category_key: d.key,
      label: d.label,
      raw,
      max: MAX_DIMENSION_RAW,
      percentage: Math.round((raw / MAX_DIMENSION_RAW) * 100),
    };
  });

  const raw_score = categoryScores.reduce((sum, c) => sum + c.raw, 0);
  const minTotal = MIN_DIMENSION_RAW * CARES_DIMENSIONS.length;
  const maxTotal = MAX_DIMENSION_RAW * CARES_DIMENSIONS.length;
  const overall_score = Math.round(((raw_score - minTotal) / (maxTotal - minTotal)) * 100);

  // Same tie-breaking as the website: stable sort by raw, descending, starting
  // from assessment order.
  const sorted = [...categoryScores].sort((a, b) => b.raw - a.raw);
  const strongest = sorted[0];
  const lowest = sorted[sorted.length - 1];

  return {
    categoryScores,
    raw_score,
    overall_score,
    score_band: getScoreBand(overall_score).label,
    lowest_dimension: lowest.category_key,
    strongest_dimension: strongest.category_key,
    roadmap_steps: recommendationsByCategory[lowest.category_key].recommendations.slice(0, 3),
    recommended_chapters: getReadingList(lowest.category_key),
  };
}
