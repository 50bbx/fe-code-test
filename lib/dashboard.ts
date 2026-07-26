import { changeList } from "@/lib/diff";
import type { Survey } from "@/types/survey";

/**
 * Search, filter and sort for the dashboard. Pure — the page just renders it.
 */

export type SurveyFilter = "all" | "live" | "draft";
export type SurveySort = "newest" | "oldest" | "title" | "responses";

export const SORT_LABELS: Record<SurveySort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  title: "Title A–Z",
  responses: "Most responses",
};

export function displayTitle(survey: Survey): string {
  return survey.draft.title.trim() || "Untitled survey";
}

export interface DashboardView {
  query: string;
  filter: SurveyFilter;
  sort: SurveySort;
  responseCount: (surveyId: string) => number;
}

function matchesQuery(survey: Survey, query: string): boolean {
  if (!query) {
    return true;
  }
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  const { title, description } = survey.draft;
  return `${title} ${description}`.toLowerCase().includes(needle);
}

function matchesFilter(survey: Survey, filter: SurveyFilter): boolean {
  if (filter === "all") {
    return true;
  }
  return filter === "live" ? survey.status === "published" : survey.status === "draft";
}

const byUpdated = (a: Survey, b: Survey) =>
  new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();

/**
 * Search and filter compose; sorting is applied last.
 */
export function visibleSurveys(surveys: Survey[], view: DashboardView): Survey[] {
  const matching = surveys.filter(
    (survey) => matchesFilter(survey, view.filter) && matchesQuery(survey, view.query),
  );

  switch (view.sort) {
    case "oldest":
      return matching.toSorted((a, b) => byUpdated(b, a));
    case "title":
      return matching.toSorted((a, b) => displayTitle(a).localeCompare(displayTitle(b)));
    case "responses":
      return matching.toSorted(
        (a, b) => view.responseCount(b.id) - view.responseCount(a.id) || byUpdated(a, b),
      );
    default:
      return matching.toSorted(byUpdated);
  }
}

/**
 * How many draft edits are waiting to go live on an already-published survey.
 */
export function unpublishedEditCount(survey: Survey): number {
  return changeList(survey).length;
}
