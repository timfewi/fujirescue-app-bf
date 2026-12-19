import { expect, test } from "@playwright/test";

test("the public page is readable without scripts and links to the API", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your crypto");
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
    "href",
    "https://fujirescue.app/",
  );
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
  expect(data["@type"]).toBe("WebApplication");
  await page.getByRole("navigation").getByText("For agents").click();
  await expect(page.getByText("OpenAPI schema")).toHaveAttribute("href", "/api/openapi.json");
  await context.close();
});

test("essential only keeps the demo usable without opening chat storage", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 375, height: 780 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Essential only" })).toBeVisible();
  expect((await context.cookies()).find((c) => c.name === "fuji_choices_v1")).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole("button", { name: "Essential only" }).click();
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await page.getByRole("link", { name: "Try a demo" }).click();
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
  await dialog.getByText("Save choices").click();
  await page.getByRole("link", { name: "Open app" }).first().click();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  expect(await page.evaluate(() => localStorage.getItem("fuji-rescue.theme"))).toBe("dark");
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await expect(dialog.getByLabel(/Theme/)).toBeChecked();
  await Promise.all([page.waitForEvent("load"), dialog.getByText("Essential only").click()]);
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
});

test("the landscape reaches the viewport edge and respects motion preferences", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "Essential only" }).click();
  const scene = page.locator(".landscape");
  for (const width of [390, 768, 1440, 1920, 2560, 3440]) {
    await page.setViewportSize({ width, height: 1000 });
    const edge = await scene.evaluate((el) => el.getBoundingClientRect().right);
    expect(edge).toBeCloseTo(width, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 1280, height: 840 });
  const pause = page.getByRole("button", { name: "Pause landscape animation" });
  const play = page.getByRole("button", { name: "Play landscape animation" });
  const frame = () =>
    scene.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const sample = document.createElement("canvas");
      sample.width = 180;
      sample.height = 120;
      sample.getContext("2d")!.drawImage(canvas, 0, 0, 180, 120);
      return sample.toDataURL();
    });
  const first = await frame();
  await expect.poll(frame).not.toBe(first);
  await pause.click();
  const still = await frame();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        function wait(start: number) {
          requestAnimationFrame((now) => (now - start > 150 ? resolve() : wait(start)));
        }
        wait(performance.now());
      }),
  );
  expect(await frame()).toBe(still);
  await play.click();
  await expect.poll(frame).not.toBe(still);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(pause).toBeHidden();
  await expect(scene.locator("img")).toBeVisible();
  expect(
    await scene.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext("2d")!;
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value !== 0);
    }),
  ).toBe(false);
});
