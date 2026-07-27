export type QuestionType =
  | "checkbox"
  | "radio"
  | "multiselect"
  | "singleselect"
  | "text"
  | "date"
  | "rating";

export interface Option {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  /**
   * Choice types only. Kept (but hidden) when a question switches away from a choice type.
   */
  options?: Option[];
  required: boolean;
}

/**
 * How respondents move through the survey. Versions with the content.
 */
export type DisplayMode = "single-page" | "one-per-page";

/**
 * The versionable body of a survey — draft and published each hold a copy.
 */
export interface SurveyContent {
  title: string;
  description: string;
  displayMode: DisplayMode;
  questions: Question[];
}

export type SurveyStatus = "draft" | "published";

export interface Survey {
  id: string;
  createdAt: string;
  /**
   * ISO, touched by autosave.
   */
  updatedAt: string;
  status: SurveyStatus;
  /**
   * Author-facing, always editable, never seen by respondents.
   */
  draft: SurveyContent;
  /**
   * Respondent-facing snapshot. Present iff status === "published".
   */
  published?: SurveyContent;
  publishedAt?: string;
}

export interface Answer {
  questionId: string;
  value: string | string[] | number;
}

export interface SurveyResponse {
  id: string;
  surveyId: string;
  answers: Answer[];
  submittedAt: string;
}

/**
 * In-flight answers on the respond/preview form, keyed by question id.
 */
export type AnswerMap = Record<string, Answer["value"] | undefined>;
