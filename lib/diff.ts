import { stripBlankOptions } from "@/lib/survey";
import type { Question, Survey, SurveyContent } from "@/types/survey";

/**
 * "Unsaved changes" is a content diff, not a flag: manually reverting an edit clears the dirty
 * state by construction, and so does ⌘Z.
 *
 * The draft is compared through the same projection publish applies, so blank option rows — which
 * never reach the snapshot — are not changes.
 */

/**
 * A question's text quoted for a change message, or a fallback when it's empty.
 */
function getQuestionName(question: Question): string {
  return `“${question.text.trim() || "Untitled question"}”`;
}

/**
 * Whether two questions are identical in every field. Serializing is a cheap deep-equality check
 * here because question shapes are small and JSON-safe.
 */
function sameQuestion(a: Question, b: Question): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The ids present in both `a` and `b`, listed in `a`'s order and joined into a string so two runs
 * can be compared with `===`.
 *
 * Additions and deletions are reported separately, so to detect a pure reorder we look only at the
 * questions that survive in both versions. If their relative order differs between the draft and
 * the published survey, `sharedQuestionOrder(a, b)` and `sharedQuestionOrder(b, a)` produce
 * different strings — that mismatch is the reorder.
 */
function sharedQuestionOrder(a: SurveyContent, b: SurveyContent): string {
  return a.questions
    .filter((q) => b.questions.some((other) => other.id === q.id))
    .map((q) => q.id)
    .join(",");
}

/**
 * What publishing this draft would change about the live version.
 */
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
      changes.push(`Added question ${getQuestionName(question)}`);
    } else if (!sameQuestion(before, question)) {
      changes.push(`Edited question ${getQuestionName(question)}`);
    }
  }

  for (const question of published.questions) {
    if (!draft.questions.some((q) => q.id === question.id)) {
      changes.push(`Removed question ${getQuestionName(question)}`);
    }
  }

  if (sharedQuestionOrder(published, draft) !== sharedQuestionOrder(draft, published)) {
    changes.push("Questions reordered");
  }

  return changes;
}

/**
 * Whether the draft has diverged from what's live. Only ever true once a survey has been published
 * — before that there's nothing to diff against.
 */
export function isDirty(survey: Survey | null | undefined): boolean {
  return Boolean(survey?.published) && changeList(survey as Survey).length > 0;
}

/**
 * Pluralized summary label, e.g. "1 unpublished edit" or "3 unpublished edits".
 */
export function unpublishedEditsLabel(count: number): string {
  return `${count} unpublished edit${count === 1 ? "" : "s"}`;
}
