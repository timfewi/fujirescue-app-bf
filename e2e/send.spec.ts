import { test, expect, type Page } from "./lab";

const account = "0x" + "1".repeat(40);
const recipient = "0x" + "2".repeat(40);
const token = { address: "0x" + "3".repeat(40), symbol: "USDC", decimals: 6 };
const hash = "0x" + "c".repeat(64);

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function command(page: Page, text: string) {
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill(text);
  await field.press("Enter");
}

const submitted = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem("submitted") ?? "[]"));

async function setup(
  page: Page,
  options: {
    network?: string;
    outcome?: "declined" | "uncertain";
    tokens?: (typeof token)[];
  } = {},
) {
  await page.route("**/api/tokens", (route) => route.fulfill({ json: options.tokens ?? [token] }));
  await page.route("**/api/transfer", (route) =>
    route.fulfill({
      json: {
        kind: "transfer",
        chain_id: 43113,
        state: "pending",
        tx_hash: hash,
      },
    }),
  );
  await page.addInitScript(
    ({ account, network, outcome, hash }) => {
      let chain = network;
      const events = new Map<string, (data: unknown) => void>();
      window.addEventListener("mockChain", (event) => {
        chain = (event as CustomEvent).detail;
        events.get("chainChanged")?.(chain);
      });
      Object.assign(window, {
        ethereum: {
          isMetaMask: true,
          on(name: string, handler: (data: unknown) => void) {
            events.set(name, handler);
          },
          removeListener(name: string) {
            events.delete(name);
          },
          async request({
            method,
            params,
          }: {
            method: string;
            params: { data: string; chainId: string }[];
          }) {
            switch (method) {
              case "eth_requestAccounts":
              case "eth_accounts":
                return [account];
              case "eth_chainId":
                return chain;
              case "wallet_switchEthereumChain":
                chain = params[0].chainId;
                events.get("chainChanged")?.(chain);
                return null;
              case "eth_getCode":
                return "0x1234";
              case "eth_estimateGas":
                return "0x5208";
              case "eth_getBalance":
                return "0xde0b6b3a7640000";
              case "eth_gasPrice":
                return "0x3b9aca00";
              case "eth_call": {
                const data = params[0].data;
                if (data === "0x") return "0x";
                if (data.startsWith("0x0f902a40")) throw Error("LFJ unavailable");
                if (data.startsWith("0xd06ca61f") || data.startsWith("0xa2a1623d"))
                  return (
                    "0x" +
                    [32n, 2n, 10n ** 16n, 200000n]
                      .map((n) => n.toString(16).padStart(64, "0"))
                      .join("")
                  );
                if (data === "0xa0d065c3")
                  return "0x" + (9n * 10n ** 15n).toString(16).padStart(64, "0");
                const value = data.startsWith("0x313ce567")
                  ? 6
                  : data.startsWith("0x70a08231")
                    ? 2000000
                    : 1;
                return "0x" + value.toString(16).padStart(64, "0");
              }
              case "eth_sendTransaction": {
                const requests = JSON.parse(sessionStorage.getItem("submitted") ?? "[]");
                requests.push(params[0]);
                sessionStorage.setItem("submitted", JSON.stringify(requests));
                if (outcome === "declined") throw { code: 4001 };
                if (outcome === "uncertain") throw Error("Provider disconnected");
                return hash;
              }
              default:
                throw Error(method);
            }
          },
        },
      });
    },
    { account, hash, network: options.network ?? "0xa869", outcome: options.outcome },
  );
  await page.goto("/chat/");
}

for (const asset of ["AVAX", "USDC"]) {
  test("review and submit " + asset + " via the wallet on Fuji", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 750 });
    await setup(page);
    await button(page, "Wallet options").click();
    await button(page, "Connect MetaMask").click();
    await page.getByRole("dialog").getByRole("button", { name: "Send AVAX or tokens" }).click();
    await page.getByRole("combobox", { name: "Asset" }).selectOption({ label: asset });
    await page.getByLabel("Recipient address").fill(recipient);
    await page.getByLabel("Amount in " + asset).fill("0.1");
    await button(page, "Preview transfer").click();
    await expect(page.getByText("Estimated fee")).toBeVisible();
    expect(await submitted(page)).toEqual([]);
    expect(await page.getByRole("dialog").evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(
      true,
    );
    await button(page, "Review in MetaMask").click();
    await expect(page.getByText("Submitted · Checking Fuji…")).toBeVisible();
    const [tx] = await submitted(page);
    expect(tx.to).toBe(asset === "AVAX" ? recipient : token.address);
    await page.route("**/api/investigate*", (route) => route.fulfill({ status: 503 }));
    const tracking = page.waitForRequest("**/api/investigate*");
    await button(page, "Track transfer").click();
    expect((await tracking).postDataJSON()).toMatchObject({
      address: recipient,
      amount: "0.1",
      tx_hash: hash,
      asset: asset === "AVAX" ? "AVAX" : tx.to,
    });
  });
}

for (const native of [true, false]) {
  const asset = native ? "AVAX" : token.address;
  const amount = native ? "0.1" : "1.000001";
  test(
    "chat previews " + (native ? "AVAX" : "USDC") + " locally, then checks the exact transfer",
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const questions: unknown[] = [];
      await page.route("**/api/config", (route) =>
        route.fulfill({ json: { openrouter: true, model: "test-model", guestbook: null } }),
      );
      await page.route("**/api/investigate*", (route) => {
        questions.push(route.request().postDataJSON());
        return route.fulfill({ status: 503 });
      });
      await setup(page, { network: "0x1" });
      let reads = 0;
      await page.route("**/api/transfer", (route) => {
        expect(route.request().postDataJSON()).toEqual({
          address: recipient,
          amount,
          asset,
          tx_hash: hash,
        });
        const base = {
          kind: "transfer",
          tx_hash: hash,
          chain_id: 43113,
          amount,
          asset,
          address: recipient,
        };
        return route.fulfill({
          json:
            ++reads === 1
              ? { ...base, state: "pending" }
              : {
                  ...base,
                  state: "matched",
                  success: true,
                  sender: account,
                  destination: native ? recipient : asset,
                  value: native ? amount : "0",
                  movements: [{ sender: account, recipient, amount, asset }],
                },
        });
      });
      await page.locator(".model-menu summary").click();
      await button(page, "test-model").click();
      await command(
        page,
        (native ? "Please Send a AVAX 0.1 to this address " : "Sende 1,000001 USDC an ") +
          recipient,
      );
      await button(page, "Connect MetaMask").click();
      await button(page, "Switch to Fuji").click();
      const review = button(page, "Review in MetaMask");
      await expect(review).toBeInViewport();
      await expect(page.locator(".transfer-amount")).toContainText(
        amount + (native ? " AVAX" : " USDC"),
      );
      await expect(page.locator(".transfer")).toContainText(recipient);
      await expect(page.locator(".transfer")).toContainText(account);
      await expect(page.locator(".transfer")).toContainText("Estimated fee");
      if (!native) await expect(page.locator(".transfer")).toContainText(token.address);
      expect(await submitted(page)).toEqual([]);
      expect(reads).toBe(0);
      await review.click();
      await expect(page.getByText("Submitted · Checking Fuji…")).toBeVisible();
      await expect(page.getByText("Transfer confirmed on Fuji")).toBeVisible();
      const expected = native
        ? { to: recipient, data: "0x", value: "0x16345785d8a0000" }
        : {
            to: token.address,
            value: "0x0",
            data: "0xa9059cbb" + recipient.slice(2).padStart(64, "0") + "f4241".padStart(64, "0"),
          };
      expect(await submitted(page)).toEqual([{ from: account, chainId: "0xa869", ...expected }]);
      expect(reads).toBe(2);
      expect(questions).toEqual([]);
      await expect(page.getByRole("link", { name: "Fuji Explorer" })).toHaveAttribute(
        "href",
        new RegExp(hash + "$"),
      );
      const saved = await page.evaluate(() =>
        JSON.parse(sessionStorage.getItem("fuji-rescue.transfer")!),
      );
      expect(saved).toEqual({
        from: account,
        recipient,
        symbol: native ? "AVAX" : "USDC",
        amount,
        asset,
        hash,
      });
      await page.evaluate(
        (data) =>
          sessionStorage.setItem(
            "fuji-rescue.transfer",
            JSON.stringify({ ...data, status: "confirmed" }),
          ),
        saved,
      );
      await page.reload();
      await button(page, "MetaMask account " + account).click();
      await expect(page.getByRole("dialog")).toContainText(hash);
      await expect(page.getByRole("dialog")).toContainText("Saved transfer");
      await expect(page.getByRole("dialog")).not.toContainText("Transfer confirmed");
      await expect(review).toHaveCount(0);
      expect(await submitted(page)).toHaveLength(1);
      expect(reads).toBe(2);
    },
  );
}

test("edit, cancel, account checks and a decline never resend a draft", async ({ page }) => {
  await setup(page, { outcome: "declined" });
  await command(page, "Send AVAX");
  await button(page, "Connect MetaMask").click();
  await page.getByLabel("Amount in AVAX").fill("0.01");
  await page.getByLabel("Recipient address").fill(recipient);
  await button(page, "Preview transfer").click();
  await button(page, "Edit transfer").click();
  await page.getByLabel("Amount in AVAX").fill("0.02");
  await button(page, "Preview transfer").click();
  await expect(page.locator(".transfer-amount")).toContainText("0.02 AVAX");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mockChain", { detail: "0x1" })));
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  await button(page, "Switch to Fuji").click();
  await button(page, "Preview transfer").click();
  await button(page, "Review in MetaMask").click();
  await expect(page.getByText("Request declined in MetaMask.")).toBeVisible();
  expect(await submitted(page)).toHaveLength(1);
  await expect(page.locator(".address-book summary")).toHaveCount(0);
  await expect(page.getByLabel("Amount in AVAX")).toHaveValue("0.02");
  await button(page, "Cancel").click();
  await expect(page.getByText("Draft closed.")).toBeVisible();
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
});

test("inconclusive wallet result survives reload without opening another prompt", async ({
  page,
}) => {
  await setup(page, { outcome: "uncertain" });
  await command(page, "Send 0.5 AVAX to " + recipient);
  await button(page, "Connect MetaMask").click();
  await button(page, "Review in MetaMask").click();
  await expect(page.getByText("Submission uncertain")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Check MetaMask activity before sending again/)).toBeVisible();
  await command(page, "Send 0.5 AVAX to " + recipient);
  await expect(page.getByText("Submission uncertain")).toBeVisible();
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  expect(await submitted(page)).toHaveLength(1);
});

test("a user can correct a low balance without reconnecting or opening a wallet prompt", async ({
  page,
}) => {
  await setup(page);
  await command(page, "Sende 3 USDC an " + recipient);
  await button(page, "Connect MetaMask").click();
  await expect(page.getByRole("alert")).toContainText("Insufficient USDC. Your balance is 2.");
  await page.getByRole("combobox", { name: "Asset" }).selectOption({ label: "AVAX" });
  await page.getByLabel("Amount in AVAX").fill("1");
  await button(page, "Preview transfer").click();
  await expect(page.getByRole("link", { name: /Fuji faucet/ })).toHaveAttribute(
    "href",
    /\/faucet$/,
  );
  await page.getByLabel("Amount in AVAX").fill("0,1");
  await button(page, "Preview transfer").click();
  await expect(page.locator(".transfer-amount")).toHaveText("0.1 AVAX");
  await expect(page.locator(".transfer")).toContainText(recipient);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await button(page, "Cancel").click();
  await expect(page.getByText("Draft closed.")).toBeVisible();
  expect(await submitted(page)).toHaveLength(0);
});

test("unsupported and ambiguous token names never silently become AVAX", async ({ page }) => {
  await setup(page, { tokens: [token, { ...token, address: "0x" + "4".repeat(40) }] });
  await command(page, "send 0.5 USDT to " + recipient);
  await button(page, "Connect MetaMask").click();
  await expect(page.getByText(/That asset isn’t available/)).toBeVisible();
  await expect(button(page, "Preview transfer")).toBeDisabled();
  await command(page, "send 0.5 USDC to " + recipient);
  await expect(page.getByText(/Several assets/)).toBeVisible();
  await expect(button(page, "Preview transfer")).toBeDisabled();
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  expect(await submitted(page)).toEqual([]);
});

test("the connected home action opens an empty draft and an old receipt stays in its chat", async ({
  page,
}) => {
  await setup(page);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/transfer", async (route) => {
    await wait;
    await route.fulfill({
      json: {
        kind: "transfer",
        chain_id: 43113,
        state: "matched",
        tx_hash: hash,
        sender: account,
        destination: recipient,
        value: "0.1",
        success: true,
        movements: [{ sender: account, recipient, amount: "0.1", asset: "AVAX" }],
      },
    });
  });
  await button(page, "Wallet options").click();
  await button(page, "Connect MetaMask").click();
  await button(page, "Close").click();
  await button(page, "Send AVAX or tokens").click();
  await expect(page.getByLabel("Recipient address")).toHaveValue("");
  await page.getByRole("combobox", { name: "Asset" }).selectOption({ label: "AVAX" });
  await page.getByLabel("Amount in AVAX").fill("0.1");
  await page.getByLabel("Recipient address").fill(recipient);
  await button(page, "Preview transfer").click();
  await button(page, "Review in MetaMask").click();
  await expect(page.getByText("Submitted · Checking Fuji…")).toBeVisible();
  await button(page, "New chat").click();
  await command(page, "Send 1 USDC to " + recipient);
  await expect(page.getByText(/Check your previous transfer/)).toBeVisible();
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  release();
  await expect(button(page, "Continue with new transfer")).toBeVisible();
  await expect(page.locator(".thread")).not.toContainText(hash);
  await button(page, "Toggle sidebar").click();
  await page
    .getByRole("navigation", { name: "Recent chats" })
    .getByRole("button", { name: "Send AVAX or tokens", exact: true })
    .click();
  await expect(page.getByText("Transfer confirmed on Fuji")).toBeVisible();
  await expect(page.locator(".thread")).toContainText(hash);
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  expect(await submitted(page)).toHaveLength(1);
});

test("a confirmed receipt with an unexpected sender is never shown as a successful send", async ({
  page,
}) => {
  await setup(page);
  const funds = {
    kind: "transfer",
    chain_id: 43113,
    state: "matched",
    tx_hash: hash,
    block: 123,
    amount: "0.1",
    asset: "AVAX",
    address: recipient,
    sender: token.address,
    destination: recipient,
    value: "0.1",
    success: true,
    movements: [{ sender: token.address, recipient, amount: "0.1", asset: "AVAX" }],
  };
  await page.route("**/api/transfer", (route) => route.fulfill({ json: funds }));
  await page.route("**/api/investigate*", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ tx_hash: hash, use_openrouter: false });
    return route.fulfill({ json: { state: "funds", agent: "local", trace: [], funds } });
  });
  await command(page, "Send 0.1 AVAX to " + recipient);
  await button(page, "Connect MetaMask").click();
  await button(page, "Review in MetaMask").click();
  await expect(page.getByText("Transfer details don’t match")).toBeVisible();
  await command(page, "Did it actually work?");
  await expect(page.getByText("Transfer mismatch", { exact: true })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Sender" })).toContainText("Mismatch");
  await expect(page.getByText("Transfer verified")).toHaveCount(0);
  await command(page, "Send 0.1 AVAX to " + recipient);
  await expect(page.getByText(/Check your previous transfer/)).toBeVisible();
  await expect(page.getByText("Transfer details don’t match")).toHaveCount(1);
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  expect(await submitted(page)).toHaveLength(1);
});

for (const asset of ["AVAX", "USDC"]) {
  test("simulate and verify " + asset + " via the Send tokens editor", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 750 });
    await setup(page);
    await button(page, "Send tokens").click();
    await page.getByLabel("Recipient address").fill(recipient);
    await page.getByLabel("Asset or ERC-20 contract address").fill(asset);
    await page.getByLabel("Amount", { exact: true }).fill("0.1");
    await button(page, "Connect MetaMask").click();
    await button(page, "Simulate transaction").click();
    const card = page.locator(".wallet-action");
    await expect(card).toContainText("Estimated fee");
    expect(await submitted(page)).toEqual([]);
    expect(await card.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
    await button(page, "Review in MetaMask").click();
    await expect(card).toContainText("Submitted on Fuji");
    const [tx] = await submitted(page);
    expect(tx).toMatchObject({
      chainId: "0xa869",
      to: asset === "AVAX" ? recipient : token.address,
      value: asset === "AVAX" ? "0x16345785d8a0000" : "0x0",
      data:
        asset === "AVAX"
          ? "0x"
          : "0xa9059cbb" + recipient.slice(2).padStart(64, "0") + "186a0".padStart(64, "0"),
    });
    await page.route("**/api/investigate*", (route) => route.fulfill({ status: 503 }));
    const tracking = page.waitForRequest("**/api/investigate*");
    await button(page, "Verify transfer").click();
    expect((await tracking).postDataJSON()).toMatchObject({
      address: recipient,
      amount: "0.1",
      tx_hash: hash,
      asset: asset === "AVAX" ? "AVAX" : tx.to,
    });
  });
}

test("beginner examples open editable Fuji drafts and sample results without a wallet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 750 });
  await page.goto("/chat/");
  async function example(command: string) {
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    await page.getByRole("button", { name: "Examples", exact: true }).click();
    await page.getByRole("dialog").getByText(command, { exact: true }).click();
  }
  await example("Discover DEXes on Fuji");
  await expect(page.locator(".reply")).toContainText("decentralized exchange");
  const card = page.locator(".wallet-action");
  for (const [command, selected] of [
    ["Swap 0.01 AVAX to USDC", "Best output"],
    ["Swap 0.01 AVAX to USDC on LFJ", "LFJ"],
    ["Swap 0.01 AVAX to USDC via Pangolin", "Pangolin"],
  ]) {
    await example(command);
    await expect(page.getByLabel("Amount in AVAX")).toHaveValue("0.01");
    await expect(card.locator('[aria-pressed="true"]')).toHaveText(selected);
  }
  await card.getByText("See a sample swap without a wallet").click();
  await expect(card.getByText(/at least 0.199 USDC/)).toBeVisible();
  await example("Stake 0.01 AVAX");
  await page.getByLabel("Amount in AVAX").fill("0.02");
  await card.getByText("See a sample stake without a wallet").click();
  await expect(card.getByText(/0.009 stAVAX/)).toBeVisible();
  await expect(page.locator(".address-book summary")).toHaveCount(0);
  await expect(page.getByLabel("Amount in AVAX")).toHaveValue("0.02");
  await expect(card.getByRole("button", { name: "Connect MetaMask" })).toBeVisible();
});

test("discover DEXes, preview a swap, then stake from chat with a separate review", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 750 });
  await setup(page);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Swap or stake AVAX");
  await click("Swap AVAX to USDC");
  await page.getByLabel("Amount in AVAX").fill("0.01");
  await click("Connect MetaMask");
  await click("Compare quotes & simulate");
  const card = page.locator(".wallet-action");
  await expect(card).toContainText("0.2 USDC via Pangolin");
  await expect(card).toContainText("0.199 USDC");
  expect(await card.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  await click("Cancel preview");
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill("Stake 0.01 AVAX");
  await field.press("Enter");
  await click("Simulate transaction");
  await expect(card).toContainText("0.009 stAVAX");
  expect(await submitted(page)).toEqual([]);
  await click("Review in MetaMask");
  await expect(card).toContainText("Submitted on Fuji");
  expect((await submitted(page))[0]).toMatchObject({
    chainId: "0xa869",
    to: "0x3F964A0630b429FFB1797f2CE9fd8e5a45C5AD18",
    value: "0x2386f26fc10000",
    data: "0xa0d065c3",
  });
  await expect(page.getByRole("button", { name: "Check receipt" })).toBeVisible();
});

test("confirmed token recipients can be named, reused and removed on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 });
  await setup(page);
  await page.route("**/api/transfer", (route) =>
    route.fulfill({
      json: {
        kind: "transfer",
        tx_hash: hash,
        chain_id: 43113,
        state: "matched",
        success: true,
        sender: account,
        destination: token.address,
        value: "0",
        movements: [{ sender: account, recipient, amount: "1", asset: token.address }],
      },
    }),
  );
  await command(page, "Send 1 USDC to " + recipient);
  await button(page, "Connect MetaMask").click();
  await button(page, "Review in MetaMask").click();
  await expect(page.getByText("Transfer confirmed on Fuji")).toBeVisible();
  await button(page, "MetaMask account " + account).click();
  const wallet = page.getByRole("dialog");
  await button(page, "Done").click();
  await wallet.getByRole("button", { name: "Send AVAX or tokens" }).click();
  await expect(wallet.getByText(/Address book/)).toBeVisible();
  // Simulate upgrading a browser with chat history but no address book.
  await page.evaluate(
    (sender) => localStorage.removeItem("fuji-rescue.recipients." + sender),
    account,
  );
  await page.reload();
  await command(page, "Send AVAX");
  await page.locator(".address-book summary").click();
  await button(page, "Edit name for " + recipient).click();
  await page.getByLabel("Recipient name").fill("Test wallet");
  await button(page, "Save name").click();
  await page.reload();
  await command(page, "Send AVAX");
  await page.locator(".address-book summary").click();
  await page.getByRole("button", { name: /Test wallet/ }).click();
  await expect(page.getByLabel("Recipient address")).toHaveValue(recipient);
  expect(await submitted(page)).toHaveLength(1);
  await page.locator(".address-book summary").click();
  await button(page, "Remove recipient " + recipient).click();
  await expect(page.locator(".address-book summary")).toHaveCount(0);
  await page.reload();
  await command(page, "Send AVAX");
  await expect(page.getByLabel("Recipient address")).toBeVisible();
  await expect(page.locator(".address-book summary")).toHaveCount(0);
});

test("the default agent accepts a recipient then the amount without sharing either with AI", async ({
  page,
}) => {
  const model = {
    id: "@cf/zai-org/glm-4.7-flash",
    agent: "workers_ai",
    label: "GLM 4.7 Flash",
    provider: "Cloudflare Workers AI",
  };
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { models: [model], model: model.id, openrouter: false } }),
  );
  const upstream: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/investigate")) upstream.push(r.url());
  });
  await setup(page);
  await expect(page.getByLabel("Choose model, GLM 4.7 Flash")).toBeVisible();
  await command(page, "Send to this address " + recipient);
  await expect(page.getByLabel("Recipient address")).toHaveValue(recipient);
  await expect(page.getByText(/How much should I prepare/)).toBeVisible();
  await command(page, "0.1 AVAX");
  await button(page, "Connect MetaMask").click();
  await expect(page.locator(".transfer-amount")).toContainText("0.1 AVAX");
  await expect(page.locator(".transfer")).toContainText(recipient);
  expect(await submitted(page)).toEqual([]);
  await button(page, "Review in MetaMask").click();
  await expect.poll(async () => (await submitted(page)).length).toBe(1);
  expect(upstream).toEqual([]);
});

test("the interrupted transfer warning survives reload with chat history disabled", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: "fuji_choices_v1", value: "0000", url: baseURL! }]);
  await setup(page, { outcome: "uncertain" });
  await command(page, "Send 0.1 AVAX to " + recipient);
  await button(page, "Connect MetaMask").click();
  await button(page, "Review in MetaMask").click();
  await expect(page.getByText("Submission uncertain")).toBeVisible();
  await page.reload();
  await expect(page.locator(".reply")).toHaveCount(0);
  await expect(page.getByText(/Check MetaMask activity before sending again/)).toBeVisible();
  await button(page, "View transfer").click();
  await expect(page.getByRole("dialog")).toContainText(recipient);
  await expect(button(page, "Review in MetaMask")).toHaveCount(0);
  expect(await submitted(page)).toHaveLength(1);
});
