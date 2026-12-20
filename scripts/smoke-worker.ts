import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = new URL(Bun.argv[2]);
const local = base.hostname === "127.0.0.1";
const origins = local ? [base.origin] : ["https://fujirescue.app", "https://chat.fujirescue.app"];

async function check(url: string, status = 200, method = "GET") {
  const response = await fetch(url, {
    method,
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  assert.equal(response.status, status, url);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("set-cookie"), null);
  return response.text();
}

for (const origin of origins) {
  for (const path of ["/", "/chat/"]) {
    const html = await check(origin + path);
    assert.match(html, /Receipt simulator/);
    assert.ok(html.includes('href="https://github.com/timfewi/fujirescue-app-bf"'));
    assert.match(html, /PolyForm Noncommercial/);
    assert.doesNotMatch(html, /<form|openrouter|use_workers_ai|id="root"/i);
  }
  const notice = await check(origin + "/privacy/");
  assert.match(notice, /Tim Witter and Tomislav Dolic/);
  assert.match(notice, /Vienna, Austria/);
  assert.match(notice, /Fastmail/);
  assert.match(notice, /mailto:feedback@fujirescue.app/);
  assert.equal(await check(origin + "/legal/"), notice);
  for (const path of ["/llms.txt", "/agents/"]) {
    assert.match(await check(origin + path), /public API is offline/);
  }
  for (const path of ["/api/config", "/api/openapi.json", "/api/tokens", "/_astro/chat.js"]) {
    assert.match(await check(origin + path, 503), /public API is offline/);
  }
  if (local) {
    for (const path of [
      "investigate",
      "refine",
      "verify-post",
      "balances",
      "transfer",
      "discover",
      "workshop/create",
      "workshop/join",
      "workshop/update",
      "workshop/diagnose",
    ]) {
      await check(origin + "/api/" + path, 503, "POST");
    }
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const url of [
    "https://fujirescue.app/",
    "https://fujirescue.app/chat/",
    "https://chat.fujirescue.app/",
  ]) {
    const context = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    const unexpected: string[] = [];
    await context.route("**/*", async (route) => {
      const request = route.request();
      const target = new URL(request.url());
      if (
        request.method() !== "GET" ||
        target.origin !== new URL(url).origin ||
        target.search ||
        ![
          "/",
          "/chat/",
          "/demo.js",
          "/geist.woff2",
          "/fuji-guide.webp",
          "/privacy/",
          "/clear-data.js",
        ].includes(target.pathname)
      ) {
        unexpected.push(target.pathname);
        return route.abort();
      }
      if (local)
        return route.fulfill({
          response: await route.fetch({ url: base.origin + target.pathname }),
        });
      return route.continue();
    });
    page.on("pageerror", (e) => unexpected.push(e.message));
    await page.goto(url);
    const storage = () =>
      page.evaluate(async () => [
        Object.keys(localStorage),
        Object.keys(sessionStorage),
        (await indexedDB.databases()).map((x) => x.name),
      ]);
    assert.deepEqual(await storage(), [[], [], []]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    assert.ok(await page.locator("html.light").count());
    await page.getByRole("button", { name: "Pause block animation" }).click();
    assert.ok(await page.getByRole("button", { name: "Play block animation" }).isVisible());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#pause").waitFor({ state: "hidden" });
    assert.ok(
      await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
        const ctx = canvas.getContext("2d")!;
        return ctx
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((value) => value !== 0);
      }),
    );
    await page.locator("#question").fill("Why did my transaction fail?");
    await page.locator("#find").click();
    assert.ok(await page.locator('[data-result="reverted"]').isVisible());
    assert.equal(await page.locator("#question").inputValue(), "");
    const choices = page.locator("[data-example]");
    assert.equal(await choices.count(), 6);
    for (const choice of await choices.all()) {
      await choice.click();
      assert.equal(
        await page.locator("[data-result]:visible").getAttribute("data-result"),
        await choice.getAttribute("data-example"),
      );
    }
    await page.locator("#reset").click();
    assert.ok(await page.locator(".intro").isVisible());
    await page.context().setOffline(false);
    await page.reload();
    assert.deepEqual(await storage(), [[], [], []]);
    assert.deepEqual(await context.cookies(), []);
    if (local) {
      await context.addCookies([
        {
          name: "fuji_choices_v1",
          value: "1111",
          domain: ".fujirescue.app",
          path: "/",
          secure: true,
        },
      ]);
      await page.evaluate(async () => {
        for (const key of ["theme", "tour-seen", "remember-wallet", "recipients.sample"])
          localStorage.setItem("fuji-rescue." + key, "sample");
        for (const key of ["sign", "deploy", "active-chat", "transfer"])
          sessionStorage.setItem("fuji-rescue." + key, "sample");
        localStorage.setItem("unrelated", "keep");
        await new Promise<void>((resolve, reject) => {
          const db = indexedDB.open("fuji-rescue.chats");
          db.onsuccess = () => {
            db.result.close();
            resolve();
          };
          db.onerror = () => reject(db.error);
        });
      });
      await page.goto(new URL("/privacy/", url).href);
      assert.deepEqual((await storage())[2], ["fuji-rescue.chats"]);
      page.once("dialog", (dialog) => dialog.accept());
      await page.locator("[data-clear]").click();
      await page.getByText("Cleared saved Fuji Rescue data", { exact: false }).waitFor();
      assert.deepEqual(await storage(), [["unrelated"], [], []]);
      assert.deepEqual(await context.cookies(), []);
    }
    assert.deepEqual(unexpected, []);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log("Browser demo and public boundaries verified", origins);
