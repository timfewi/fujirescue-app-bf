import { expect, test } from "./lab";

test("the active chat, earlier reports and deletion survive reloads", async ({ page, context }) => {
  await page.goto("/chat/");
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await page.getByRole("button", { name: "Try a demo without a wallet" }).click();
  await expect(page.locator(".reply")).toContainText("Entry verified");
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("button", { name: "Check my balance" }).click();
  await expect(page.locator(".reply")).toContainText("public address");
  await page.reload();
  await expect(page.locator(".reply")).toHaveCount(1);
  await expect(page.locator(".replying")).toContainText("Public wallet address");
  await expect(field).toHaveValue("");
  await page.getByLabel("Toggle sidebar").click();
  const recent = page.getByRole("navigation", { name: "Recent chats" });
  await recent.getByRole("button", { name: /^Demo ·/ }).click();
  await expect(page.locator(".reply")).toContainText("Entry verified");
  await page.reload();
  await page.getByRole("button", { name: "View report" }).click();
  await expect(page.getByRole("dialog")).toContainText("ALP-42");
  await page.keyboard.press("Escape");
  await page.getByLabel("Toggle sidebar").click();
  await recent.getByRole("button", { name: /^Delete chat Demo/ }).click();
  await expect(page.locator(".reply")).toHaveCount(0);
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto("/chat/");
  await reopened.getByLabel("Toggle sidebar").click();
  const chats = reopened.getByRole("navigation", { name: "Recent chats" });
  await expect(chats.locator(".history-item")).toHaveCount(1);
  await expect(chats).toContainText("Check my balance");
  await expect(chats).not.toContainText("ALP-42");
});

test("unavailable local storage does not prevent chatting", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      get() {
        throw new Error("Unavailable");
      },
    });
  });
  await page.goto("/chat/");
  await expect(page.getByText(/Chat storage unavailable/)).toBeVisible();
  await page.getByRole("button", { name: "Try a demo without a wallet" }).click();
  await expect(page.locator(".reply")).toContainText("Entry verified");
});

test("renaming preserves the conversation and survives reload", async ({ page }) => {
  await page.goto("/chat/");
  await page.getByRole("button", { name: "Try a demo without a wallet" }).click();
  await expect(page.locator(".reply")).toContainText("Entry verified");
  await page.getByLabel("Toggle sidebar").click();
  const rename = page.getByRole("button", { name: /^Rename chat Demo/ });
  const title = page.getByRole("textbox", { name: "Chat title" });
  await rename.click();
  await title.fill("Discard me");
  await title.press("Escape");
  await rename.click();
  await title.fill("  My receipt  ");
  await title.press("Enter");
  await expect(page.locator(".thread-title")).toHaveText("My receipt");
  await page.reload();
  await expect(page.locator(".thread-title")).toHaveText("My receipt");
  await expect(page.locator(".reply")).toContainText("Entry verified");
  await page.getByLabel("Toggle sidebar").click();
  await expect(page.getByRole("button", { name: "My receipt", exact: true })).toBeVisible();
});
