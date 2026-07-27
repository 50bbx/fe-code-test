import { expect, test, type Page } from "@playwright/test";
import { draftSurvey, openPalette, seed } from "./support";
import type { Question, Survey } from "@/types/survey";

const question = (id: string, text: string): Question => ({
  id,
  type: "text",
  text,
  required: false,
});

function surveyWith(questions: Question[]): Survey {
  const base = draftSurvey();
  return { ...base, draft: { ...base.draft, title: "Ordered survey", questions } };
}

/**
 * Reads the persisted draft, after nudging autosave to flush.
 */
async function storedQuestions(page: Page): Promise<string[]> {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  return page.evaluate(() => {
    const [survey] = JSON.parse(localStorage.getItem("surveys") ?? "[]") as {
      draft: { questions: { text: string }[] };
    }[];
    return survey?.draft.questions.map((q) => q.text) ?? [];
  });
}

test("drag and drop reorder survives a reload", async ({ page }) => {
  await seed(page, {
    surveys: [
      surveyWith([question("a", "First"), question("b", "Second"), question("c", "Third")]),
    ],
  });
  await page.goto("/edit/draft-1");

  // mouse.move takes viewport coordinates, so both handles must be on screen.
  const source = (await page.getByRole("button", { name: "Reorder question 2" }).boundingBox())!;
  const target = (await page.getByRole("button", { name: "Reorder question 1" }).boundingBox())!;

  await page.mouse.move(source.x + 5, source.y + 5);
  await page.mouse.down();
  // dnd-kit needs intermediate moves to register the drag, not one jump.
  await page.mouse.move(source.x + 5, source.y - 20, { steps: 5 });
  await page.mouse.move(target.x + 5, target.y + 5, { steps: 15 });
  await page.waitForTimeout(100);
  await page.mouse.up();

  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Second",
  );

  // Let the autosave heartbeat land before reloading.
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Second",
  );
  await expect(page.getByRole("textbox", { name: "Question 2", exact: true })).toHaveValue("First");
});

test("reorder works from the keyboard alone", async ({ page }) => {
  await seed(page, {
    surveys: [surveyWith([question("a", "First"), question("b", "Second")])],
  });
  await page.goto("/edit/draft-1");

  await page.getByRole("button", { name: "Reorder question 1" }).focus();
  // Lift, move, drop — each step needs a frame to land.
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");

  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Second",
  );
  expect(await storedQuestions(page)).toEqual(["Second", "First"]);
});

test("delete a question, undo from the toast, redo with the keyboard", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "Keep me")])] });
  await page.goto("/edit/draft-1");

  await page.getByRole("button", { name: "Delete question" }).click();
  await expect(page.getByText("Question removed")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Keep me",
  );

  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveCount(0);
  expect(await storedQuestions(page)).toEqual([]);
});

test("typing then undoing reverts the whole word, not one letter", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([])] });
  await page.goto("/edit/draft-1");

  await page.getByLabel("Survey title").fill("");
  await page.getByLabel("Survey title").pressSequentially("Quarterly", { delay: 20 });
  await page.keyboard.press("ControlOrMeta+z");

  await expect(page.getByLabel("Survey title")).toHaveValue("Ordered survey");
});

test("the command palette opens with the keyboard and navigates", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([])] });
  await page.goto("/");

  await openPalette(page);
  await page.getByPlaceholder("Search surveys and actions…").fill("Ordered");
  await page.keyboard.press("Enter");

  await page.waitForURL(/\/edit\/draft-1/);
  await expect(page.getByLabel("Survey title")).toHaveValue("Ordered survey");
});

test("builder-only palette actions are absent on the dashboard", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([])] });

  await page.goto("/");
  await openPalette(page);
  await expect(page.getByText("Dashboard")).toBeVisible();
  await expect(page.getByText("Toggle Edit / Preview")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto("/edit/draft-1");
  await openPalette(page);
  await expect(page.getByText("Toggle Edit / Preview")).toBeVisible();
});

test("the invariant: edits stay in the draft until Update", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "Original question")])] });
  await page.goto("/edit/draft-1");

  await page.getByRole("button", { name: "Publish" }).first().click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();

  await page.getByRole("textbox", { name: "Question 1", exact: true }).fill("Reworded question");
  await expect(page.getByText("Live · 1 unpublished edit")).toBeVisible();

  // The respondent still sees the published snapshot.
  await page.goto("/survey/draft-1");
  await expect(page.getByText("Original question")).toBeVisible();
  await expect(page.getByText("Reworded question")).toHaveCount(0);

  await page.goto("/edit/draft-1");
  await page.getByRole("button", { name: "Update" }).first().click();
  await expect(page.getByText("Publish these changes?")).toBeVisible();
  await expect(page.getByText("Edited question “Reworded question”")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Update" }).click();
  await expect(page.getByText("Live version updated")).toBeVisible();

  await page.goto("/survey/draft-1");
  await expect(page.getByText("Reworded question")).toBeVisible();
});

test("discard puts the draft back, and undo brings the edit back", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "Original question")])] });
  await page.goto("/edit/draft-1");
  await page.getByRole("button", { name: "Publish" }).first().click();
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("textbox", { name: "Question 1", exact: true }).fill("Scribbles");
  await page.getByRole("button", { name: "Discard changes" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes" }).click();

  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Original question",
  );
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Scribbles",
  );
});

test("a draft offers no share dialog from the dashboard", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "First")])] });

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Share link" })).toHaveCount(0);

  await page.goto("/edit/draft-1");
  await page.getByRole("button", { name: "Publish" }).first().click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.waitForTimeout(2500);

  await page.goto("/");
  await page.getByRole("button", { name: "Share link" }).click();
  await expect(page.getByText("Share this survey")).toBeVisible();
  await expect(page.getByLabel("Share link")).toHaveValue(/\/survey\/draft-1$/);
});

test("the discard dialog reads as a sentence", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "First")])] });
  await page.goto("/edit/draft-1");
  await page.getByRole("button", { name: "Publish" }).first().click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByLabel("Survey title").fill("Renamed");

  await page.getByRole("button", { name: "Discard changes" }).click();

  await expect(page.getByRole("dialog")).toContainText("1 unpublished edit will be lost.");
});

test("preview mode lives in the URL and survives a reload", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "First")])] });
  await page.goto("/edit/draft-1");

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page).toHaveURL(/\/edit\/draft-1\?mode=preview$/);

  await page.reload();
  await expect(page.getByRole("button", { name: "Submit (disabled in preview)" })).toBeVisible();

  await page.getByRole("tab", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/edit\/draft-1$/);
});

test("undo is unavailable while previewing", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "Original")])] });
  await page.goto("/edit/draft-1");
  await page.getByRole("textbox", { name: "Question 1", exact: true }).fill("Edited");
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByText("Edited")).toBeVisible();

  await page.getByRole("tab", { name: "Edit" }).click();
  // Wait for the editor to actually be back before pressing: switching mode
  // goes through the router, so the shortcut would otherwise outrun it.
  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("textbox", { name: "Question 1", exact: true })).toHaveValue(
    "Original",
  );
});

test("a long title truncates instead of pushing the actions off the row", async ({ page }) => {
  const long =
    "Annual employee engagement and workplace satisfaction survey for the whole organisation";
  const base = surveyWith([question("a", "First")]);
  await seed(page, { surveys: [{ ...base, draft: { ...base.draft, title: long } }] });
  await page.goto("/edit/draft-1");

  const crumb = page.getByText(long, { exact: true });
  const publish = page.getByRole("button", { name: "Publish" }).first();

  // The route-level fallback renders its own header, which the builder's replaces. Wait for the
  // real one before measuring, or the logo is measured on a node that is about to be discarded.
  await expect(publish).toBeVisible();

  // Every header control stays on the first row alongside the logo.
  const logoBox = (await page.getByRole("link", { name: "Quorum" }).boundingBox())!;
  const publishBox = (await publish.boundingBox())!;
  expect(Math.abs(publishBox.y - logoBox.y)).toBeLessThan(20);

  // The crumb itself is clipped, and hovering reveals the whole thing.
  expect(await crumb.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await crumb.hover();
  await expect(page.getByRole("tooltip")).toContainText(long);
});

test("a title that fits offers no tooltip", async ({ page }) => {
  await seed(page, { surveys: [surveyWith([question("a", "First")])] });
  await page.goto("/edit/draft-1");

  await page.getByText("Ordered survey", { exact: true }).hover();
  await page.waitForTimeout(600);

  await expect(page.getByRole("tooltip")).toHaveCount(0);
});

test("the bottom toolbar keeps every action on screen on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await seed(page, { surveys: [surveyWith([question("a", "First")])] });
  await page.goto("/edit/draft-1");
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // Published, edited and invalid: the toolbar carries Discard, the mode
  // toggle, the primary action and the error message all at once — the state
  // that used to wrap the controls onto three rows on a phone.
  await page.getByRole("textbox", { name: "Question 1", exact: true }).fill("");
  const preview = page.getByRole("button", { name: "Preview" });
  const update = page.getByRole("button", { name: "Update" });
  await update.click();
  await expect(page.getByText("1 thing to fix before publishing").first()).toBeVisible();

  // Every control shares one row, and that row stays inside the viewport.
  const boxes = await Promise.all(
    [page.getByRole("button", { name: "Discard changes" }), preview, update].map(
      async (button) => (await button.boundingBox())!,
    ),
  );
  const [first] = boxes;
  for (const box of boxes) {
    expect(Math.abs(box.y - first!.y)).toBeLessThan(4);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test("publishing clears an empty option row out of the editor", async ({ page }) => {
  const base = surveyWith([]);
  await seed(page, { surveys: [{ ...base, draft: { ...base.draft, questions: [] } }] });
  await page.goto("/edit/draft-1");

  await page.getByRole("button", { name: "+ Single choice" }).click();
  await page.getByRole("textbox", { name: "Question 1", exact: true }).fill("Pick one");
  await page.getByRole("textbox", { name: "Option 1" }).fill("Yes");
  await page.getByRole("textbox", { name: "Option 2" }).fill("No");
  await page.getByRole("button", { name: "+ Add option" }).click();
  await expect(page.getByRole("textbox", { name: "Option 3" })).toBeVisible();

  await page.getByRole("button", { name: "Publish" }).first().click();
  await page.getByRole("button", { name: "Done" }).click();

  // The row was never going to reach respondents; now it does not linger here.
  await expect(page.getByRole("textbox", { name: "Option 3" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Option 2" })).toHaveValue("No");
});
