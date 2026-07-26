import { expect, test } from "@playwright/test";
import { responseCount, seed } from "./support";
import type { Survey } from "@/types/survey";

const NOW = "2026-07-01T10:00:00.000Z";

const content: Survey["draft"] = {
  title: "Stepper survey",
  description: "One question at a time.",
  displayMode: "one-per-page",
  questions: [
    { id: "q1", type: "text", text: "What went well?", required: true },
    {
      id: "q2",
      type: "radio",
      text: "Would you recommend us?",
      required: false,
      options: [
        { id: "y", text: "Yes" },
        { id: "n", text: "No" },
      ],
    },
  ],
};

const stepperSurvey: Survey = {
  id: "step-1",
  createdAt: NOW,
  updatedAt: NOW,
  status: "published",
  draft: content,
  published: content,
  publishedAt: NOW,
};

test("stepper mode gates on required answers and keeps them across Back", async ({ page }) => {
  await seed(page, { surveys: [stepperSurvey] });
  await page.goto("/survey/step-1");

  await expect(page.getByText("Question 1 of 2")).toBeVisible();
  await expect(page.getByText("Would you recommend us?")).toHaveCount(0);

  await page.getByRole("button", { name: /Next question/ }).click();
  await expect(page.getByText("This question is required.")).toBeVisible();
  await expect(page.getByText("Answer this question to continue")).toBeVisible();

  await page.getByRole("textbox").fill("The launch");
  await page.getByRole("button", { name: /Next question/ }).click();
  await expect(page.getByText("Question 2 of 2")).toBeVisible();

  await page.getByRole("button", { name: /Back/ }).click();
  await expect(page.getByRole("textbox")).toHaveValue("The launch");

  await page.getByRole("button", { name: /Next question/ }).click();
  await page.getByText("Yes").click();
  await page.getByRole("button", { name: "Submit response" }).click();

  await expect(page.getByRole("heading", { name: "Thanks — that's in." })).toBeVisible();
  expect(await responseCount(page)).toBe(1);
});

test("a respondent sees no author chrome; the author's peek does", async ({ page }) => {
  await seed(page, { surveys: [stepperSurvey] });

  await page.goto("/survey/step-1");
  await expect(page.getByText(/viewing the live respondent link/)).toHaveCount(0);
  await expect(page.getByText("Powered by Quorum")).toBeVisible();

  await page.goto("/survey/step-1?peek=1");
  await expect(page.getByText(/viewing the live respondent link/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Exit respondent view" })).toBeVisible();
});

test("Results exports the responses as CSV", async ({ page }) => {
  await seed(page, {
    surveys: [stepperSurvey],
    responses: [
      {
        id: "r1",
        surveyId: "step-1",
        submittedAt: "2026-07-02T09:00:00.000Z",
        answers: [
          { questionId: "q1", value: 'The "launch", mostly' },
          { questionId: "q2", value: "y" },
        ],
      },
    ],
  });
  await page.goto("/survey/step-1/responses");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await download;

  expect(file.suggestedFilename()).toBe("stepper-survey-responses.csv");
  await expect(page.getByText("1 response exported")).toBeVisible();
});
