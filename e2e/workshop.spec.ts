import { expect, test } from "./lab";

const account = "0x" + "1".repeat(40);
const hash = "0x" + "2".repeat(64);

test("only opted-in statuses reach the live instructor board", async ({ page, context }) => {
  const host = await context.newPage();
  await host.goto("/chat/");
  await host.getByLabel("Toggle sidebar").click();
  await host.getByRole("button", { name: "Workshop", exact: true }).click();
  await host.getByText("Start instructor dashboard").click();
  const code = await host.locator("dialog code").innerText();
  await page.addInitScript((address) => {
    Object.assign(window, {
      ethereum: {
        isMetaMask: true,
        on() {},
        removeListener() {},
        request: async ({ method }: { method: string }) =>
          method === "eth_chainId" ? "0xa869" : [address],
      },
    });
  }, account);
  await page.route("**/api/contracts/preflight", (route) =>
    route.fulfill({ json: { setup: "ready", block: 123, fee: "12345" } }),
  );
  await page.goto("/chat/");
  await page.getByLabel("Toggle sidebar").click();
  await page.getByRole("button", { name: "Workshop", exact: true }).click();
  await page.getByText("Connect MetaMask", { exact: true }).click();
  await page.getByText("Check readiness", { exact: true }).click();
  await expect(page.getByText(/Sample fee/)).toBeVisible();
  await expect(host.getByText(/Waiting for participants/)).toBeVisible();
  await page.getByLabel("Workshop code").fill(code);
  const update = page.waitForRequest("**/api/workshop/update");
  await page.getByText("Join & share").click();
  expect((await update).postData()).not.toContain(account);
  await expect(host.getByText("1 of 1 ready")).toBeVisible({ timeout: 10000 });
  await page.getByText("Stop sharing").click();
  await expect(host.getByText("0 of 0 ready")).toBeVisible({ timeout: 10000 });
  host.once("dialog", (dialog) => dialog.accept());
  await host.getByText("End workshop").click();
  await expect(host.getByText("Start instructor dashboard")).toBeVisible();
});

test("a pending chat receipt updates in place with a read-only poll", async ({ page }) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: true, model: "GLM 5.3 Free", guestbook: null } }),
  );
  let reads = 0;
  await page.route("**/api/investigate*", (route) => {
    const input = route.request().postDataJSON();
    expect(input.tx_hash).toBe(hash);
    expect(input.use_openrouter).toBe(reads === 0);
    return route.fulfill({
      json: {
        state: ++reads === 1 ? "pending" : "confirmed",
        trace: [],
        agent: "local",
        requested_hash: hash,
      },
    });
  });
  await page.goto("/chat/");
  await page.getByLabel("Choose model, Local").click();
  await page.getByRole("button", { name: "GLM 5.3 Free", exact: true }).click();
  await expect(page.getByLabel("Choose model, GLM 5.3 Free")).toBeVisible();
  await page.getByLabel("Message", { exact: true }).fill(hash);
  await page.getByLabel("Message", { exact: true }).press("Enter");
  await expect(page.getByText(/Stop monitoring/)).toBeVisible();
  await expect(page.locator(".reply")).toContainText("Transaction confirmed");
  await expect(page.getByText(/Stop monitoring/)).toHaveCount(0);
  expect(reads).toBe(2);
});
