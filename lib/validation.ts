import { z } from "zod";
import { isChoiceType } from "@/lib/survey";
import type { Answer, AnswerMap, Question, SurveyContent } from "@/types/survey";

/**
 * Publish-time validation. Autosave never runs this — only Publish/Update do.
 *
 * Blank option rows deliberately do not block: they are typing debris, stripped from the published
 * snapshot by `publishSurvey`. Only the count of _filled_ options matters here.
 */

export const MESSAGES = {
  title: "Give the survey a title before publishing.",
  noQuestions: "Add at least one question.",
  questionText: "Write the question respondents will see.",
  options: "Give respondents at least two options.",
  /**
   * Names the offender — "fix the duplicate" is useless without knowing which.
   */
  duplicateOption: (text: string) => `“${text}” is listed twice — give each option different text.`,
} as const;

const questionSchema = z
  .object({
    id: z.string(),
    type: z.enum(["text", "radio", "checkbox", "singleselect", "multiselect", "date", "rating"]),
    text: z.string(),
    options: z.array(z.object({ id: z.string(), text: z.string() })).optional(),
    required: z.boolean(),
  })
  .superRefine((question, ctx) => {
    if (!question.text.trim()) {
      ctx.addIssue({ code: "custom", message: MESSAGES.questionText, path: ["text"] });
      return;
    }
    if (!isChoiceType(question.type)) {
      return;
    }

    const filled = (question.options ?? []).filter((option) => option.text.trim() !== "");
    if (filled.length < 2) {
      ctx.addIssue({ code: "custom", message: MESSAGES.options, path: ["options"] });
      return;
    }

    // Two options a respondent cannot tell apart are a defect, not debris —
    // so unlike blank rows these block instead of being stripped. Matched
    // case-insensitively: "Yes" and "yes" are the same choice to a respondent.
    const seen = new Set<string>();
    for (const option of filled) {
      const text = option.text.trim();
      const key = text.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: MESSAGES.duplicateOption(text),
          path: ["options"],
        });
        return;
      }
      seen.add(key);
    }
  });

export const publishableContentSchema = z
  .object({
    title: z.string(),
    description: z.string(),
    displayMode: z.enum(["single-page", "one-per-page"]),
    questions: z.array(questionSchema),
  })
  .superRefine((content, ctx) => {
    if (!content.title.trim()) {
      ctx.addIssue({ code: "custom", message: MESSAGES.title, path: ["title"] });
    }
    if (content.questions.length === 0) {
      ctx.addIssue({ code: "custom", message: MESSAGES.noQuestions, path: ["questions"] });
    }
  });

/**
 * What a validation issue is about: the title, the question list, or one question.
 */
export type IssueTarget =
  | { kind: "title" }
  | { kind: "questions" }
  | { kind: "question"; questionId: string };

export interface ValidationIssue {
  target: IssueTarget;
  /**
   * DOM id of the field to scroll to and focus.
   */
  anchorId: string;
  message: string;
}

export const TITLE_ANCHOR = "survey-title";
export const QUESTION_LIST_ANCHOR = "question-list";
export const questionAnchor = (questionId: string) => `question-${questionId}`;

/**
 * Every issue blocking publication, in document order so "scroll to the first error" lands where
 * the author expects.
 */
export function validateSurvey(content: SurveyContent): ValidationIssue[] {
  const result = publishableContentSchema.safeParse(content);
  if (result.success) {
    return [];
  }

  const seen = new Set<string>();
  const ranked: { rank: number; issue: ValidationIssue }[] = [];

  for (const zodIssue of result.error.issues) {
    const [head, index] = zodIssue.path;

    if (head === "title") {
      ranked.push({ rank: 0, issue: titleIssue(zodIssue.message) });
      continue;
    }
    if (head !== "questions") {
      continue;
    }

    if (typeof index !== "number") {
      ranked.push({ rank: 1, issue: questionListIssue(zodIssue.message) });
      continue;
    }
    const question = content.questions[index];
    if (!question || seen.has(question.id)) {
      continue;
    }
    seen.add(question.id);
    ranked.push({ rank: 2 + index, issue: questionIssue(question.id, zodIssue.message) });
  }

  return ranked.toSorted((a, b) => a.rank - b.rank).map((entry) => entry.issue);
}

function titleIssue(message: string): ValidationIssue {
  return { target: { kind: "title" }, anchorId: TITLE_ANCHOR, message };
}

function questionListIssue(message: string): ValidationIssue {
  return { target: { kind: "questions" }, anchorId: QUESTION_LIST_ANCHOR, message };
}

function questionIssue(questionId: string, message: string): ValidationIssue {
  return {
    target: { kind: "question", questionId },
    anchorId: questionAnchor(questionId),
    message,
  };
}

/**
 * A `questionId → message` lookup built from the question-targeted issues, so each question card
 * can render its own error inline. Title/list issues are dropped — they have no question to key
 * on.
 */
export function getErrorsByQuestionId(issues: ValidationIssue[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const issue of issues) {
    if (issue.target.kind === "question") {
      map.set(issue.target.questionId, issue.message);
    }
  }
  return map;
}

// ------------------------------------------------------- respondent-side check

/**
 * Whether the respondent gave an answer: empty string, empty array and undefined don't count.
 */
export function isAnswered(value: Answer["value"] | undefined): boolean {
  if (value === undefined || value === null || value === "") {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return true;
}

/**
 * Required questions the respondent left blank — i.e. what blocks submission.
 */
export function getMissingRequiredQuestions(
  content: SurveyContent,
  answers: AnswerMap,
): Question[] {
  return content.questions.filter((q) => q.required && !isAnswered(answers[q.id]));
}
