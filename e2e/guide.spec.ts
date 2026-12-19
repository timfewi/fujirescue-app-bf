import { expect, test, type Locator } from "./lab";

async function checkCards(cards: Locator) {
  await expect(cards.first()).toBeVisible();
  expect(
    await cards.evaluateAll((items) =>
      items
        .filter((item) => item.scrollWidth > item.clientWidth + 1)
        .map((item) => item.textContent),
    ),
  ).toEqual([]);
}

test("Pico guides a new user through a wallet-free receipt check", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/chat/");
  const tour = page.getByRole("region", { name: "Fuji Rescue tour" });
  await page.getByRole("button", { name: /Take a tour/ }).click();
  await expect(tour.getByRole("img")).toBeVisible();
  const next = tour.getByRole("button", { name: "Next" });
  await next.click();
  await expect(tour).toHaveAttribute("data-target", "chat");
  await tour.getByRole("button", { name: "Back" }).click();
  await expect(tour).toHaveAttribute("data-target", "tasks");
  await tour.getByRole("button", { name: "Skip tour" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Replay tour" }).click();
  await next.click();
  await next.click();
  await expect(tour).toHaveAttribute("data-target", "wallet");
  await next.click();
  await expect(tour).toHaveAttribute("data-target", "demo");
  await tour.getByRole("button", { name: "Try demo" }).click();
  await expect(page.locator(".intent-card")).toContainText("Entry verified");
  await checkCards(page.locator(".intent-card"));
  await page.getByRole("button", { name: "View report" }).click();
  await expect(page.getByRole("dialog")).toContainText("ALP-42");
});

test("task and example cards fit, with guestbook setup under Examples", async ({ page }) => {
  await page.goto("/chat/");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1364, 820, 560, 375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    const tasks = page.locator(".task-grid button");
    await expect(tasks).toHaveCount(6);
    await checkCards(tasks);
    await expect(page.locator(".task-grid")).toHaveJSProperty(
      "scrollWidth",
      await page.locator(".task-grid").evaluate((el) => el.clientWidth),
    );
  }
  await page.getByLabel("Toggle sidebar").click();
  const sidebar = page.locator(".sidebar:visible");
  await expect(sidebar.getByRole("button", { name: /Create a guestbook/ })).toHaveCount(0);
  await sidebar.getByRole("button", { name: "Guestbook", exact: true }).click();
  await expect(page.getByRole("button", { name: "Post a message" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Find an entry" })).toBeVisible();
  await page.getByLabel("Toggle sidebar").click();
  await sidebar.getByRole("button", { name: "Examples" }).click();
  await checkCards(page.locator(".examples > button"));
  await page.getByRole("button", { name: /Create a guestbook/ }).click();
  await expect(page.getByRole("button", { name: "Show setup steps" })).toBeVisible();
});

test("the built-in receipt and mismatch demos work offline with OpenRouter selected", async ({
  page,
  context,
}) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: true, model: "GLM 5.3 Free", guestbook: null } }),
  );
  await page.goto("/chat/");
  await page.getByLabel("Choose model, Local").click();
  await page.getByRole("button", { name: "GLM 5.3 Free", exact: true }).click();
  await expect(page.getByLabel("Choose model, GLM 5.3 Free")).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Try a demo without a wallet" }).click();
  await expect(page.locator(".reply")).toContainText("Entry verified");
  await page.getByRole("button", { name: "View report" }).click();
  await expect(page.getByRole("dialog")).toContainText("ALP-42");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Try a wrong message" }).click();
  await expect(page.locator(".reply").last()).toContainText("Hello Vienna");
  expect(requests).toEqual([]);
});
