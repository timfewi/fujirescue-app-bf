import { expect, test } from "@playwright/test";

test("the root opens the full chat and respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "Essential only" }).click();
  await expect(page.getByRole("button", { name: "Try a demo without a wallet" })).toBeVisible();
  await expect(page.locator(".welcome-blocks canvas")).toBeVisible();
  await page.getByRole("button", { name: "Pause block animation" }).click();
  await expect(page.getByRole("button", { name: "Play block animation" })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("button", { name: "Play block animation" })).toBeHidden();
});

test("essential only keeps the demo usable without opening chat storage", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 375, height: 780 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Essential only" })).toBeVisible();
  expect((await context.cookies()).find((c) => c.name === "fuji_choices_v2")).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole("button", { name: "Essential only" }).click();
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await page.getByRole("button", { name: "Try a demo without a wallet" }).click();
  await expect(page.locator(".reply")).toContainText("Entry verified");
  expect(posts).toEqual([]);
  await expect(page.locator("#privacy-banner")).toBeHidden();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await indexedDB.databases()).length,
    ]),
  ).toEqual([0, 0, 0]);
  await page.reload();
  await expect(page.getByLabel("Choose model, Local")).toBeVisible();
  await expect(page.locator(".reply")).toHaveCount(0);
});

test("storage is granular, shared with chat and revocable", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Customize" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("input:checked")).toHaveCount(0);
  await dialog.getByLabel(/Theme/).check();
  await Promise.all([page.waitForEvent("load"), dialog.getByText("Save choices").click()]);
  await page.goto("/chat/");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  expect(await page.evaluate(() => localStorage.getItem("fuji-rescue.theme"))).toBe("dark");
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await expect(dialog.getByLabel(/Theme/)).toBeChecked();
  await Promise.all([page.waitForEvent("load"), dialog.getByText("Essential only").click()]);
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
});
