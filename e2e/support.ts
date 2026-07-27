import { expect, type Page } from "@playwright/test";
import type { Survey, SurveyResponse } from "@/types/survey";

const NOW = "2026-07-01T10:00:00.000Z";

/**
 * Puts records into localStorage before the app's first script runs.
 */
export async function seed(
  page: Page,
  data: { surveys?: Survey[]; responses?: SurveyResponse[] },
): Promise<void> {
  // addInitScript runs on every navigation, so seed only once — otherwise a
  // reload would wipe whatever the app just saved.
  await page.addInitScript((payload) => {
    if (localStorage.getItem("seeded")) {
      return;
    }
    localStorage.setItem("seeded", "1");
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

/**
 * Presses ⌘K until the palette is up. The shortcut only works once the client has hydrated, which a
 * test can outrun.
 */
export async function openPalette(page: Page): Promise<void> {
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByPlaceholder("Search surveys and actions…")).toBeVisible({
      timeout: 500,
    });
  }).toPass({ timeout: 10_000 });
}
