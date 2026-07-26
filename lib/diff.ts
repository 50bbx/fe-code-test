import { stripBlankOptions } from "@/lib/survey";
import type { Question, Survey, SurveyContent } from "@/types/survey";

/**
 * "Unsaved changes" is a content diff, not a flag: manually reverting an edit
 * clears the dirty state by construction, and so does ⌘Z.
 *
 * The draft is compared through the same projection publish applies, so blank
 * option rows — which never reach the snapshot — are not changes.
 */

function name(question: Question): string {
  return `“${question.text.trim() || "Untitled question"}”`;
}

function sameQuestion(a: Question, b: Question): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The ids `a` and `b` have in common, in `a`'s order — comparing the two
 * directions catches a reorder without an add or a remove reading as one.
 */
function survivors(a: SurveyContent, b: SurveyContent): string {
  return a.questions
    .filter((q) => b.questions.some((other) => other.id === q.id))
    .map((q) => q.id)
    .join(",");
}

/** What publishing this draft would change about the live version. */
export function changeList(survey: Survey): string[] {
  const published = survey.published;
  if (!published) {
    return [];
  }

  const draft: SurveyContent = stripBlankOptions(survey.draft);
  const changes: string[] = [];

  if (published.title !== draft.title) {
    changes.push("Title changed");
  }
  if (published.description !== draft.description) {
    changes.push("Description changed");
  }
  if (published.displayMode !== draft.displayMode) {
    changes.push("Respondent flow changed");
  }

  for (const question of draft.questions) {
    const before = published.questions.find((q) => q.id === question.id);
    if (!before) {
      changes.push(`Added question ${name(question)}`);
    } else if (!sameQuestion(before, question)) {
      changes.push(`Edited question ${name(question)}`);
    }
  }

  for (const question of published.questions) {
    if (!draft.questions.some((q) => q.id === question.id)) {
      changes.push(`Removed question ${name(question)}`);
    }
  }

  if (survivors(published, draft) !== survivors(draft, published)) {
    changes.push("Questions reordered");
  }

  return changes;
}

export function isDirty(survey: Survey | null | undefined): boolean {
  return Boolean(survey?.published) && changeList(survey as Survey).length > 0;
}

export function unpublishedEditsLabel(count: number): string {
  return `${count} unpublished edit${count === 1 ? "" : "s"}`;
}
