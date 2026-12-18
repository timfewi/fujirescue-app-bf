import { test, expect } from "@playwright/test";

for (const asset of ["AVAX", "USDC"]) {
  test("review and submit " + asset + " on Fuji", async ({ page }) => {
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
            case "eth_estimateGas": return "0x5208";
            case "eth_getBalance": return "0xde0b6b3a7640000";
            case "eth_gasPrice": return "0x3b9aca00";
            case "eth_call": {
              const data = params[0].data;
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
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await click("Wallet options");
    await click("Connect MetaMask");
    await click("Send AVAX or tokens");
    await page.getByRole("combobox", { name: "Asset" }).selectOption({ label: asset });
    await page.getByLabel("Recipient address").fill("0x" + "2".repeat(40));
    await page.getByLabel("Amount in " + asset).fill("0.1");
    await click("Preview transfer");
    await expect(page.getByText("Estimated fee", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("submitted"))).toBeNull();
    expect(await page.locator("dialog").evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
    await click("Review in MetaMask");
    await expect(page.getByText("Submitted · Check confirmation")).toBeVisible();
    const tx = await page.evaluate(() => JSON.parse(sessionStorage.getItem("submitted")!));
    expect(tx.to).toBe("0x" + (asset === "AVAX" ? "2" : "3").repeat(40));
    await page.route("**/api/investigate*", route => route.fulfill({ status: 503 }));
    const tracking = page.waitForRequest("**/api/investigate*");
    await click("Track transfer");
    expect((await tracking).postDataJSON()).toMatchObject({
      address: "0x" + "2".repeat(40), amount: "0.1", tx_hash: "0x" + "c".repeat(64),
      asset: asset === "AVAX" ? "AVAX" : tx.to,
    });
  });
}
