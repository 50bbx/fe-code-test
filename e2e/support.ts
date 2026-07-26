import type { Page } from "@playwright/test";
import type { Survey, SurveyResponse } from "@/types/survey";

const NOW = "2026-07-01T10:00:00.000Z";

/** Puts records into localStorage before the app's first script runs. */
export async function seed(
  page: Page,
  data: { surveys?: Survey[]; responses?: SurveyResponse[] },
): Promise<void> {
  await page.addInitScript((payload) => {
    localStorage.setItem("surveys", JSON.stringify(payload.surveys ?? []));
    localStorage.setItem("survey_responses", JSON.stringify(payload.responses ?? []));
  }, data);
}

export function draftSurvey(overrides: Partial<Survey> = {}): Survey {
  return {
    id: "draft-1",
    createdAt: NOW,
    updatedAt: NOW,
    status: "draft",
    draft: {
      title: "Unpublished survey",
      description: "Nobody can answer this yet.",
      displayMode: "single-page",
      questions: [{ id: "q1", type: "text", text: "Secret question", required: false }],
    },
    ...overrides,
  };
}

export async function responseCount(page: Page): Promise<number> {
  return page.evaluate(
    () => (JSON.parse(localStorage.getItem("survey_responses") ?? "[]") as unknown[]).length,
  );
}
