import { test, expect, type Page } from "@playwright/test";

async function openWalletLab(page: Page) {
    await page.setViewportSize({ width: 375, height: 750 });
    await page.route("**/api/tokens", route => route.fulfill({
      json: [{ address: "0x" + "3".repeat(40), symbol: "USDC", decimals: 6 }],
    }));
    await page.addInitScript(() => {
      Object.assign(window, { ethereum: {
        isMetaMask: true, on() {}, removeListener() {},
        async request({ method, params }: { method: string; params: { data: string }[] }) {
          switch (method) {
            case "eth_requestAccounts":
            case "eth_accounts": return ["0x" + "1".repeat(40)];
            case "eth_chainId": return "0xa869";
            case "eth_getCode": return "0x1234";
            case "eth_estimateGas": return "0x5208";
            case "eth_getBalance": return "0xde0b6b3a7640000";
            case "eth_gasPrice": return "0x3b9aca00";
            case "eth_call": {
              const data = params[0].data;
              if (data === "0x") return "0x";
              if (data.startsWith("0x0f902a40")) throw Error("LFJ unavailable");
              if (data.startsWith("0xd06ca61f") || data.startsWith("0xa2a1623d"))
                return "0x" + [32n, 2n, 10n ** 16n, 200000n].map(n => n.toString(16).padStart(64, "0")).join("");
              if (data === "0xa0d065c3") return "0x" + (9n * 10n ** 15n).toString(16).padStart(64, "0");
              const value = data.startsWith("0x313ce567") ? 6 : data.startsWith("0x70a08231") ? 2000000 : 1;
              return "0x" + value.toString(16).padStart(64, "0");
            }
            case "eth_sendTransaction":
              sessionStorage.setItem("submitted", JSON.stringify(params[0]));
              return "0x" + "c".repeat(64);
            default: throw Error(method);
          }
        },
      }});
    });
    await page.goto("/");
}

for (const asset of ["AVAX", "USDC"]) {
  for (const entry of ["wallet", "chat"]) test(`review and submit ${asset} on Fuji via ${entry}`, async ({ page }) => {
    await openWalletLab(page);
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const recipient = "0x" + "2".repeat(40);
    const chat = entry === "chat";
    if (chat) {
      const field = page.getByRole("textbox", { name: "Message", exact: true });
      await field.fill(`Send 0.1 ${asset} to ${recipient}`);
      await field.press("Enter");
      await click("Connect MetaMask");
      await click("Simulate transaction");
    } else {
      await click("Wallet options");
      await click("Connect MetaMask");
      await click("Send AVAX or tokens");
      await page.getByRole("combobox", { name: "Asset" }).selectOption({ label: asset });
      await page.getByLabel("Recipient address").fill(recipient);
      await page.getByLabel("Amount in " + asset).fill("0.1");
      await click("Preview transfer");
    }
    await expect(page.getByText("Estimated fee", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("submitted"))).toBeNull();
    expect(await page.locator(chat ? ".wallet-action" : "dialog").evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
    await click("Review in MetaMask");
    await expect(page.getByText(chat ? "Submitted on Fuji" : "Submitted · Check confirmation")).toBeVisible();
    const tx = await page.evaluate(() => JSON.parse(sessionStorage.getItem("submitted")!));
    expect(tx).toMatchObject({
      chainId: "0xa869", to: asset === "AVAX" ? recipient : "0x" + "3".repeat(40),
      value: asset === "AVAX" ? "0x16345785d8a0000" : "0x0",
      data: asset === "AVAX" ? "0x" : "0xa9059cbb" + recipient.slice(2).padStart(64, "0") + "186a0".padStart(64, "0"),
    });
    await page.route("**/api/investigate*", route => route.fulfill({ status: 503 }));
    const tracking = page.waitForRequest("**/api/investigate*");
    await click(chat ? "Verify transfer" : "Track transfer");
    expect((await tracking).postDataJSON()).toMatchObject({
      address: "0x" + "2".repeat(40), amount: "0.1", tx_hash: "0x" + "c".repeat(64),
      asset: asset === "AVAX" ? "AVAX" : tx.to,
    });
  });
}

test("discover DEXes, preview a swap, then stake from chat with a separate review", async ({ page }) => {
  await openWalletLab(page);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Swap or stake AVAX");
  await click("Swap AVAX to USDC");
  await page.getByLabel("Amount in AVAX").fill("0.01");
  await click("Connect MetaMask");
  await click("Compare quotes & simulate");
  const card = page.locator(".wallet-action");
  await expect(card).toContainText("0.2 USDC via Pangolin");
  await expect(card).toContainText("0.199 USDC");
  expect(await card.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  await click("Cancel preview");
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill("Stake 0.01 AVAX");
  await field.press("Enter");
  await click("Simulate transaction");
  await expect(card).toContainText("0.009 stAVAX");
  expect(await page.evaluate(() => sessionStorage.getItem("submitted"))).toBeNull();
  await click("Review in MetaMask");
  await expect(card).toContainText("Submitted on Fuji");
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("submitted")!))).toMatchObject({
    chainId: "0xa869", to: "0x3F964A0630b429FFB1797f2CE9fd8e5a45C5AD18",
    value: "0x2386f26fc10000", data: "0xa0d065c3",
  });
  await expect(page.getByRole("button", { name: "Check receipt" })).toBeVisible();
});
