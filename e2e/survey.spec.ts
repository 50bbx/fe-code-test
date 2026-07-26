import { expect, test } from "@playwright/test";
import { draftSurvey, responseCount, seed } from "./support";

test("build a survey, publish it, answer the link, see it in Results", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New survey", exact: true }).click();
  await page.waitForURL(/\/edit\/.+/);
  const surveyId = page.url().split("/edit/")[1];

  await page.getByLabel("Survey title").fill("Team pulse check");
  await page.getByRole("button", { name: "+ Single choice" }).click();
  await page.getByRole("textbox", { name: "Question 1", exact: true }).fill("How was the quarter?");
  await page.getByRole("textbox", { name: "Option 1" }).fill("Great");
  await page.getByRole("textbox", { name: "Option 2" }).fill("Fine");

  await page.getByRole("button", { name: "Publish" }).first().click();
  await expect(page.getByText("Published — respondents see this version")).toBeVisible();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();

  await page.goto(`/survey/${surveyId}`);
  await expect(page.getByRole("heading", { name: "Team pulse check" })).toBeVisible();
  await page.getByText("Great").click();
  await page.getByRole("button", { name: "Submit response" }).click();
  await expect(page.getByRole("heading", { name: "Thanks — that's in." })).toBeVisible();

  await page.goto(`/survey/${surveyId}/responses`);
  await expect(page.getByText("Responses", { exact: true })).toBeVisible();
  await expect(page.getByText("Great")).toBeVisible();
  await expect(page.getByText("1 · 100%")).toBeVisible();
  expect(await responseCount(page)).toBe(1);
});

test("preview records nothing", async ({ page }) => {
  await seed(page, { surveys: [draftSurvey()] });
  await page.goto("/edit/draft-1");

  await page.getByRole("tab", { name: "Preview" }).click();
  await page.getByRole("textbox").first().fill("An answer typed in preview");
  await page.getByRole("button", { name: "Submit (disabled in preview)" }).click();

  await expect(page.getByText("Preview only — nothing was recorded")).toBeVisible();
  expect(await responseCount(page)).toBe(0);
});

test("a draft link says the survey is not accepting responses", async ({ page }) => {
  await seed(page, { surveys: [draftSurvey()] });

  await page.goto("/survey/draft-1");

  await expect(
    page.getByRole("heading", { name: "This survey isn't accepting responses" }),
  ).toBeVisible();
  await expect(page.getByText("Secret question")).toHaveCount(0);
});

test("an unknown link says the survey does not exist on this device", async ({ page }) => {
  await page.goto("/survey/nope-not-here");

  await expect(
    page.getByRole("heading", { name: "This survey doesn't exist on this device" }),
  ).toBeVisible();
});

test("an unknown id in the builder and in Results shows the same page", async ({ page }) => {
  for (const path of ["/edit/nope", "/survey/nope/responses"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "This survey doesn't exist on this device" }),
    ).toBeVisible();
  }
});
