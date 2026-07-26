import type { Question, QuestionType, Survey, SurveyContent, SurveyResponse } from "@/types/survey";

/**
 * The only module that touches localStorage. Everything else goes through here.
 *
 * The model's whole point: `draft` is what the author edits, `published` is the
 * snapshot respondents read. Only publishSurvey copies one to the other.
 */

export const STORAGE_KEY = "surveys";
export const RESPONSES_STORAGE_KEY = "survey_responses";

export const QUESTION_TYPES: readonly QuestionType[] = [
  "text",
  "radio",
  "checkbox",
  "singleselect",
  "multiselect",
  "rating",
  "date",
];

const CHOICE_TYPES = new Set<QuestionType>(["radio", "checkbox", "singleselect", "multiselect"]);

export function isChoiceType(type: QuestionType): boolean {
  return CHOICE_TYPES.has(type);
}

export function emptyContent(): SurveyContent {
  return { title: "", description: "", displayMode: "single-page", questions: [] };
}

/** Content is plain JSON, so a round-trip is the whole clone. */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ---------------------------------------------------------------- storage io

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Reads a stored array, tolerating a corrupt or absent blob rather than throwing. */
function readArray(key: string): unknown[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn(`[survey] "${key}" is not an array; ignoring it.`);
      return [];
    }
    return parsed;
  } catch {
    console.warn(`[survey] "${key}" holds unparseable JSON; ignoring it.`);
    return [];
  }
}

function writeArray(key: string, value: unknown[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(value));
}

// --------------------------------------------------------------- normalizing

function normalizeQuestion(raw: unknown): Question | null {
  if (!isRecord(raw) || typeof raw.id !== "string") return null;
  const question: Question = {
    id: raw.id,
    type: QUESTION_TYPES.includes(raw.type as QuestionType) ? (raw.type as QuestionType) : "text",
    text: typeof raw.text === "string" ? raw.text : "",
    required: raw.required === true,
  };
  if (Array.isArray(raw.options)) {
    question.options = raw.options.filter(isRecord).map((option) => ({
      id: typeof option.id === "string" ? option.id : crypto.randomUUID(),
      text: typeof option.text === "string" ? option.text : "",
    }));
  }
  return question;
}

/** Legacy record: flat `{ id, title, description, questions, createdAt }`, no draft/published. */
function migrateLegacySurvey(raw: Record<string, unknown>, id: string): Survey {
  const content: SurveyContent = {
    title: typeof raw.title === "string" ? raw.title : "",
    description: typeof raw.description === "string" ? raw.description : "",
    displayMode: "single-page",
    questions: Array.isArray(raw.questions)
      ? raw.questions.map(normalizeQuestion).filter((q): q is Question => q !== null)
      : [],
  };
  const createdAt = typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString();
  // Legacy surveys were already shareable, so they land as published.
  return {
    id,
    createdAt,
    updatedAt: createdAt,
    status: "published",
    draft: content,
    published: clone(content),
    publishedAt: createdAt,
  };
}

/**
 * Returns the record unchanged (same reference) when it is already in the new
 * shape, a migrated copy when it is legacy, and null when it is unreadable.
 * The reference check is what tells getSurveys whether a write-back is due.
 */
function normalizeSurvey(raw: unknown): Survey | null {
  if (!isRecord(raw) || typeof raw.id !== "string") return null;
  if (isRecord(raw.draft)) return raw as unknown as Survey;
  if (!Array.isArray(raw.questions)) return null;
  return migrateLegacySurvey(raw, raw.id);
}

function normalizeResponse(raw: unknown): SurveyResponse | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || typeof raw.surveyId !== "string") return null;
  if (!Array.isArray(raw.answers)) return null;
  return {
    id: raw.id,
    surveyId: raw.surveyId,
    answers: raw.answers.filter(isRecord).map((answer) => ({
      questionId: String(answer.questionId),
      value: answer.value as SurveyResponse["answers"][number]["value"],
    })),
    submittedAt: typeof raw.submittedAt === "string" ? raw.submittedAt : new Date().toISOString(),
  };
}

// ------------------------------------------------------------------- surveys

export function getSurveys(): Survey[] {
  const raw = readArray(STORAGE_KEY);
  const surveys: Survey[] = [];
  let migrated = false;
  let skipped = false;

  for (const record of raw) {
    const survey = normalizeSurvey(record);
    if (!survey) {
      console.warn("[survey] Skipping an unreadable survey record.", record);
      skipped = true;
      continue;
    }
    if (survey !== record) migrated = true;
    surveys.push(survey);
  }

  // Persist the migration, but never let a write-back silently drop a record
  // we merely failed to read.
  if (migrated && !skipped) writeArray(STORAGE_KEY, surveys);
  return surveys;
}

export function getSurveyById(id: string): Survey | undefined {
  return getSurveys().find((survey) => survey.id === id);
}

export function saveSurvey(survey: Survey): void {
  const surveys = getSurveys();
  const index = surveys.findIndex((s) => s.id === survey.id);
  if (index >= 0) surveys[index] = survey;
  else surveys.push(survey);
  writeArray(STORAGE_KEY, surveys);
}

/** Persists an empty draft and hands it back — the "New survey" entry point. */
export function createDraftSurvey(): Survey {
  const now = new Date().toISOString();
  const survey: Survey = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    status: "draft",
    draft: emptyContent(),
  };
  saveSurvey(survey);
  return survey;
}

/** Autosave's write: draft + updatedAt only, never the published snapshot. */
export function saveDraft(id: string, draft: SurveyContent): Survey | undefined {
  return updateSurvey(id, (survey) => ({
    ...survey,
    draft: clone(draft),
    updatedAt: new Date().toISOString(),
  }));
}

/**
 * Blank option rows are typing debris — they stay in the draft, never in the
 * snapshot. Exported because comparing a draft to its snapshot has to compare
 * like with like, or a stray blank row reads as an unpublished edit forever.
 */
export function stripBlankOptions(content: SurveyContent): SurveyContent {
  return {
    ...content,
    questions: content.questions.map((question) =>
      question.options
        ? { ...question, options: question.options.filter((o) => o.text.trim() !== "") }
        : question,
    ),
  };
}

export function publishSurvey(id: string): Survey | undefined {
  const now = new Date().toISOString();
  return updateSurvey(id, (survey) => ({
    ...survey,
    status: "published",
    published: stripBlankOptions(clone(survey.draft)),
    publishedAt: now,
    updatedAt: now,
  }));
}

/** Throws the draft away and starts again from the live version. */
export function discardDraftChanges(id: string): Survey | undefined {
  return updateSurvey(id, (survey) =>
    survey.published
      ? { ...survey, draft: clone(survey.published), updatedAt: new Date().toISOString() }
      : survey,
  );
}

/** Cascades: a deleted survey takes its responses with it. */
export function deleteSurvey(id: string): void {
  writeArray(
    STORAGE_KEY,
    getSurveys().filter((survey) => survey.id !== id),
  );
  writeArray(
    RESPONSES_STORAGE_KEY,
    getAllResponses().filter((response) => response.surveyId !== id),
  );
}

function updateSurvey(id: string, change: (survey: Survey) => Survey): Survey | undefined {
  const surveys = getSurveys();
  const index = surveys.findIndex((survey) => survey.id === id);
  const existing = surveys[index];
  if (!existing) return undefined;
  const updated = change(existing);
  surveys[index] = updated;
  writeArray(STORAGE_KEY, surveys);
  return updated;
}

export function generateShareableLink(id: string): string {
  return `${window.location.origin}/survey/${id}`;
}

// ----------------------------------------------------------------- responses

export function getAllResponses(): SurveyResponse[] {
  return readArray(RESPONSES_STORAGE_KEY)
    .map(normalizeResponse)
    .filter((response): response is SurveyResponse => response !== null);
}

export function getSurveyResponses(surveyId: string): SurveyResponse[] {
  return getAllResponses().filter((response) => response.surveyId === surveyId);
}

export function saveSurveyResponse(response: SurveyResponse): void {
  writeArray(RESPONSES_STORAGE_KEY, [...getAllResponses(), response]);
}
