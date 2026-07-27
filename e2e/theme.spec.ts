import { expect, test } from "@playwright/test";

test.describe("system preference", () => {
  test.use({ colorScheme: "dark" });

  test("an OS set to dark loads the app dark", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});

test.describe("manual choice", () => {
  test.use({ colorScheme: "dark" });

  test("switching to light persists across a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    await page.reload();

    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
  });
});
