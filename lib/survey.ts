import type { QuestionType, Survey, SurveyContent, SurveyResponse } from "@/types/survey";

/**
 * The only module that touches localStorage. Everything else goes through here.
 *
 * The model's whole point: `draft` is what the author edits, `published` is the snapshot
 * respondents read. Only publishSurvey copies one to the other.
 */

export const STORAGE_KEY = "surveys";
export const RESPONSES_STORAGE_KEY = "survey_responses";

const CHOICE_TYPES = new Set<QuestionType>(["radio", "checkbox", "singleselect", "multiselect"]);

export function isChoiceType(type: QuestionType): boolean {
  return CHOICE_TYPES.has(type);
}

export function emptyContent(): SurveyContent {
  return { title: "", description: "", displayMode: "single-page", questions: [] };
}

/**
 * Content is plain JSON, so a round-trip is the whole clone.
 */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ---------------------------------------------------------------- storage io

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Reads a stored array, tolerating a corrupt or absent blob rather than throwing.
 */
function readArrayFromLocalStorage(key: string): unknown[] {
  if (typeof window === "undefined") {
    return [];
  }
  const raw = localStorage.getItem(key);
  if (!raw) {
    return [];
  }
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

function writeArrayToLocalStorage(key: string, value: unknown[]): void {
  if (typeof window === "undefined") {
    return;
  }
  localStorage.setItem(key, JSON.stringify(value));
}

// --------------------------------------------------------------- normalizing

/**
 * Anything that is not already in the current shape is unreadable — there is no conversion from
 * older records.
 */
function normalizeSurvey(raw: unknown): Survey | null {
  if (!isRecord(raw) || typeof raw.id !== "string") {
    return null;
  }
  if (!isRecord(raw.draft)) {
    return null;
  }
  return raw as unknown as Survey;
}

/**
 * The trust boundary for stored responses: `localStorage` only guarantees an array of `unknown`, so
 * we reject records missing the fields the app relies on (returning `null` to skip, never crash)
 * and coerce the salvageable rest.
 */
function normalizeResponse(raw: unknown): SurveyResponse | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (typeof raw.id !== "string" || typeof raw.surveyId !== "string") {
    return null;
  }
  if (!Array.isArray(raw.answers)) {
    return null;
  }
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

/**
 * Reading never writes: a record we cannot read is skipped, never dropped.
 */
export function getSurveys(): Survey[] {
  return readArrayFromLocalStorage(STORAGE_KEY)
    .map((record) => {
      const survey = normalizeSurvey(record);
      if (!survey) {
        console.warn("[survey] Skipping an unreadable survey record.", record);
      }
      return survey;
    })
    .filter((survey): survey is Survey => survey !== null);
}

export function getSurveyById(id: string): Survey | undefined {
  return getSurveys().find((survey) => survey.id === id);
}

export function saveSurvey(survey: Survey): void {
  const surveys = getSurveys();
  const index = surveys.findIndex((s) => s.id === survey.id);
  if (index >= 0) {
    surveys[index] = survey;
  } else {
    surveys.push(survey);
  }
  writeArrayToLocalStorage(STORAGE_KEY, surveys);
}

/**
 * Persists an empty draft and hands it back — the "New survey" entry point.
 */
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

/**
 * Autosave's write: draft + updatedAt only, never the published snapshot.
 */
export function saveDraft(id: string, draft: SurveyContent): Survey | undefined {
  return updateSurvey(id, (survey) => ({
    ...survey,
    draft: clone(draft),
    updatedAt: new Date().toISOString(),
  }));
}

/**
 * Drops option rows with no text. Applied by `publishSurvey` to both copies, and exported because
 * comparing a draft to its snapshot has to compare like with like — a row typed after publishing
 * would otherwise read as an unpublished edit forever.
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

/**
 * Publishing tidies as it goes: blank option rows are cleared from the draft as well as the
 * snapshot. Leaving them in the draft meant an empty row sat in the editor for good, invisible in
 * the published survey but never going away.
 */
export function publishSurvey(id: string): Survey | undefined {
  const now = new Date().toISOString();
  return updateSurvey(id, (survey) => {
    const content = stripBlankOptions(clone(survey.draft));
    return {
      ...survey,
      status: "published",
      draft: content,
      published: clone(content),
      publishedAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Throws the draft away and starts again from the live version.
 */
export function discardDraftChanges(id: string): Survey | undefined {
  return updateSurvey(id, (survey) =>
    survey.published
      ? { ...survey, draft: clone(survey.published), updatedAt: new Date().toISOString() }
      : survey,
  );
}

/**
 * Cascades: a deleted survey takes its responses with it.
 */
export function deleteSurvey(id: string): void {
  writeArrayToLocalStorage(
    STORAGE_KEY,
    getSurveys().filter((survey) => survey.id !== id),
  );
  writeArrayToLocalStorage(
    RESPONSES_STORAGE_KEY,
    getAllResponses().filter((response) => response.surveyId !== id),
  );
}

function updateSurvey(id: string, change: (survey: Survey) => Survey): Survey | undefined {
  const surveys = getSurveys();
  const index = surveys.findIndex((survey) => survey.id === id);
  const existing = surveys[index];
  if (!existing) {
    return undefined;
  }
  const updated = change(existing);
  surveys[index] = updated;
  writeArrayToLocalStorage(STORAGE_KEY, surveys);
  return updated;
}

export function generateShareableLink(id: string): string {
  return `${window.location.origin}/survey/${id}`;
}

// ----------------------------------------------------------------- responses

export function getAllResponses(): SurveyResponse[] {
  return readArrayFromLocalStorage(RESPONSES_STORAGE_KEY)
    .map(normalizeResponse)
    .filter((response): response is SurveyResponse => response !== null);
}

export function getSurveyResponses(surveyId: string): SurveyResponse[] {
  return getAllResponses().filter((response) => response.surveyId === surveyId);
}

export function saveSurveyResponse(response: SurveyResponse): void {
  writeArrayToLocalStorage(RESPONSES_STORAGE_KEY, [...getAllResponses(), response]);
}
