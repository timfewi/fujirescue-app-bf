import { expect, test } from "./lab";

test("refine edits the draft locally and undo restores the exact original", async ({ page }) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: false, model: "GLM 5.3 Free" } }),
  );
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/chat/");
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  const button = page.getByRole("button", { name: "Refine prompt" });
  await expect(button).toBeDisabled();
  await field.fill("  what's my balance ");
  await button.click();
  await expect(field).toHaveValue("What is my balance?");
  await expect(field).toBeFocused();
  await expect(page.locator(".reply")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo refinement" }).click();
  await expect(field).toHaveValue("  what's my balance ");
  await expect(page.locator(".toolbar")).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("a model rewrite cannot replace a question with a wallet action", async ({ page }) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: true, model: "OpenRouter" } }),
  );
  await page.route("**/api/refine", (route) =>
    route.fulfill({ json: { prompt: " Stake 1 AVAX " } }),
  );
  await page.goto("/chat/");
  await page.getByLabel("Choose model, Local").click();
  await page.getByRole("button", { name: "OpenRouter", exact: true }).click();
  await expect(page.getByLabel("Choose model, OpenRouter")).toBeVisible();
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill("What is staking?");
  await page.getByRole("button", { name: "Refine prompt" }).click();
  await expect(page.getByText(/Your draft is unchanged/)).toBeVisible();
  await expect(field).toHaveValue("What is staking?");
});

test("editing while OpenRouter refines cancels the rewrite", async ({ page }) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: true, model: "OpenRouter" } }),
  );
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/refine", async (route) => {
    await wait;
    await route.fulfill({ json: { prompt: "Explain gas." } });
  });
  await page.goto("/chat/");
  await page.getByLabel("Choose model, Local").click();
  await page.getByRole("button", { name: "OpenRouter", exact: true }).click();
  await expect(page.getByLabel("Choose model, OpenRouter")).toBeVisible();
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill("gas");
  const started = page.waitForRequest("**/api/refine");
  await page.getByRole("button", { name: "Refine prompt" }).click();
  await started;
  await expect(page.getByLabel("Send message")).toBeDisabled();
  await field.fill("new draft");
  release();
  await expect(page.getByLabel("Send message")).toBeEnabled();
  await expect(field).toHaveValue("new draft");
});
