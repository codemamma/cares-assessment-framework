// Content lives in supabase/functions/_shared/cares-content.ts so the report
// email (built on the server) and the website use the same text.
export {
  chapterMap,
  supportingChapters,
  recommendationsByCategory,
  getReadingList,
} from "../../supabase/functions/_shared/cares-content.ts";
export type {
  ChapterEntry,
  Chapter,
  CategoryRecommendation,
} from "../../supabase/functions/_shared/cares-content.ts";
