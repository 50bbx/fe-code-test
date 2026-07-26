import { expect, test } from "@playwright/test";

// Proves the harness itself: the app boots, and each test gets its own
// localStorage. Playwright gives every test a fresh browser context, so
// isolation is structural — this spec is the guard that it stays that way.

test("the app boots with an empty store", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("seeded localStorage is readable by the page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("probe", "seeded"));
  await page.goto("/");
  expect(await page.evaluate(() => localStorage.getItem("probe"))).toBe("seeded");
});

test("the previous test's storage did not leak into this one", async ({ page }) => {
  await page.goto("/");
  expect(await page.evaluate(() => localStorage.getItem("probe"))).toBeNull();
});
