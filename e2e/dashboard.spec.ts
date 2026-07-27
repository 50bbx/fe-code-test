import { expect, test } from "@playwright/test";
import { seed } from "./support";
import type { Survey, SurveyResponse } from "@/types/survey";

function survey(id: string, title: string, status: Survey["status"], updatedAt: string): Survey {
  const draft = {
    title,
    description: `${title} description`,
    displayMode: "single-page" as const,
    questions: [{ id: `${id}-q`, type: "text" as const, text: "Why?", required: false }],
  };
  return {
    id,
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt,
    status,
    draft,
    ...(status === "published" && {
      published: structuredClone(draft),
      publishedAt: "2026-07-01T10:00:00.000Z",
    }),
  };
}

const response = (id: string, surveyId: string): SurveyResponse => ({
  id,
  surveyId,
  answers: [],
  submittedAt: "2026-07-02T10:00:00.000Z",
});

const SURVEYS = [
  survey("a", "Team pulse", "published", "2026-07-03T10:00:00.000Z"),
  survey("b", "Team retro", "draft", "2026-07-02T10:00:00.000Z"),
  survey("c", "Onboarding", "published", "2026-07-01T10:00:00.000Z"),
];

/**
 * Auto-retrying: the list re-renders after each interaction.
 */
const expectTitles = (page: import("@playwright/test").Page, expected: string[]) =>
  expect(page.getByRole("heading", { level: 3 })).toHaveText(expected);

test("search, filter and sort compose", async ({ page }) => {
  await seed(page, { surveys: SURVEYS, responses: [response("r1", "c"), response("r2", "c")] });
  await page.goto("/");

  await expectTitles(page, ["Team pulse", "Team retro", "Onboarding"]);

  await page.getByRole("tab", { name: "Drafts" }).click();
  await expectTitles(page, ["Team retro"]);

  await page.getByRole("tab", { name: "All" }).click();
  await page.getByLabel("Search surveys").fill("team");
  await expectTitles(page, ["Team pulse", "Team retro"]);

  await page.getByRole("tab", { name: "Live" }).click();
  await expectTitles(page, ["Team pulse"]);

  await page.getByLabel("Search surveys").fill("");
  await page.getByLabel("Sort surveys").click();
  await page.getByRole("option", { name: "Most responses" }).click();
  await expectTitles(page, ["Onboarding", "Team pulse"]);
});

test("a fruitless search offers a way back", async ({ page }) => {
  await seed(page, { surveys: SURVEYS });
  await page.goto("/");

  await page.getByLabel("Search surveys").fill("nothing like this");
  await expect(page.getByText("Nothing matches that")).toBeVisible();
  await expect(page.getByText("No surveys yet")).toHaveCount(0);

  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(3);
});

test("deleting a survey cascades to its responses", async ({ page }) => {
  await seed(page, { surveys: SURVEYS, responses: [response("r1", "c"), response("r2", "c")] });
  await page.goto("/");

  await page.getByRole("button", { name: "Delete Onboarding" }).click();
  await expect(page.getByText(/“Onboarding” and 2 responses will be removed/)).toBeVisible();
  await page.getByRole("button", { name: "Delete survey" }).click();

  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(2);
  expect(
    await page.evaluate(
      () => (JSON.parse(localStorage.getItem("survey_responses") ?? "[]") as unknown[]).length,
    ),
  ).toBe(0);
});

test("an empty dashboard leads into the builder", async ({ page }) => {
  await seed(page, { surveys: [] });
  await page.goto("/");

  await expect(page.getByText("No surveys yet")).toBeVisible();
  await page.getByRole("button", { name: "Create your first survey" }).click();

  await page.waitForURL(/\/edit\/.+/);
  await expect(page.getByLabel("Survey title")).toHaveValue("");
});

test("the ghost card creates a survey too", async ({ page }) => {
  await seed(page, { surveys: [SURVEYS[0]!] });
  await page.goto("/");

  await page.getByRole("button", { name: /New survey Starts as a private draft/ }).click();

  await page.waitForURL(/\/edit\/.+/);
});
