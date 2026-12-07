import { assessmentCategories } from "@/data/caresQuestions";
import { getScoreBand } from "../../supabase/functions/_shared/cares-content.ts";
import {
  AssessmentResponses,
  AssessmentResults,
  CategoryScore,
  CareCategoryKey,
} from "@/types/assessment";

export { getScoreBand };

export function calculateResults(
  responses: AssessmentResponses
): AssessmentResults {
  const categoryScores: CategoryScore[] = assessmentCategories.map(
    (category) => {
      const raw = category.questions.reduce((sum, q) => {
        return sum + (responses[q.id] ?? 0);
      }, 0);
      const max = category.questions.length * 5;
      const percentage = Math.round((raw / max) * 100);

      return {
        key: category.key,
        label: category.label,
        shortLabel: category.shortLabel,
        raw,
        max,
        percentage,
      };
    }
  );

  const rawScore = categoryScores.reduce((sum, c) => sum + c.raw, 0);
  const normalizedScore = Math.round(((rawScore - 25) / (125 - 25)) * 100);

  const sorted = [...categoryScores].sort((a, b) => b.raw - a.raw);
  const highestCategory = sorted[0];
  const lowestCategory = sorted[sorted.length - 1];

  return {
    responses,
    categoryScores,
    rawScore,
    normalizedScore,
    highestCategory,
    lowestCategory,
    scoreBand: getScoreBand(normalizedScore),
  };
}

export function isCategoryComplete(
  categoryKey: CareCategoryKey,
  responses: AssessmentResponses
): boolean {
  const category = assessmentCategories.find((c) => c.key === categoryKey);
  if (!category) return false;
  return category.questions.every((q) => responses[q.id] !== undefined);
}

export function generateMockResponses(): AssessmentResponses {
  const responses: AssessmentResponses = {};
  assessmentCategories.forEach((category) => {
    category.questions.forEach((q) => {
      responses[q.id] = Math.floor(Math.random() * 3) + 3;
    });
  });
  return responses;
}
