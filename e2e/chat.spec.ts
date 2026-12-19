import { expect, test, type Page } from "./lab";
import artifact from "../contracts/Guestbook.json" with { type: "json" };

const account = "0x" + "a".repeat(40);
const other = "0x" + "b".repeat(40);
const hash = "0x" + "c".repeat(64);

// Keep chat flows independent of local model configuration and service latency.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: false, model: "openrouter-test", guestbook: null } }),
  );
});

async function ask(page: Page, text: string, expected: RegExp) {
  const replies = page.locator(".reply");
  const index = await replies.count();
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill(text);
  await field.press("Enter");
  await expect(replies.nth(index)).toContainText(expected);
}

async function wallet(page: Page, reject = false) {
  await page.addInitScript(
    ({ account, reject }) => {
      const events = new EventTarget();
      let chain = "0x1";
      const calls: string[] = [];
      const emit = (event: string, detail: unknown) =>
        events.dispatchEvent(new CustomEvent(event, { detail }));
      const listeners = new Map<Function, EventListener>();
      Object.assign(window, {
        calls,
        emit,
        ethereum: {
          isMetaMask: true,
          on(name: string, handler: (data: unknown) => void) {
            const listener = (e: Event) => handler((e as CustomEvent).detail);
            listeners.set(handler, listener);
            events.addEventListener(name, listener);
          },
          removeListener(name: string, handler: Function) {
            events.removeEventListener(name, listeners.get(handler)!);
            listeners.delete(handler);
          },
          async request({ method, params }: { method: string; params: { chainId: string }[] }) {
            calls.push(method);
            switch (method) {
              case "eth_requestAccounts":
                if (reject) throw { code: 4001 };
                return [account];
              case "eth_accounts":
                return sessionStorage.getItem("mockLocked") ? [] : [account];
              case "eth_chainId":
                return chain;
              case "wallet_switchEthereumChain":
                chain = params[0].chainId;
                emit("chainChanged", chain);
                return null;
              case "wallet_revokePermissions":
                return null;
              case "eth_sendTransaction":
                throw { code: 4001 };
              default:
                throw Error(method);
            }
          },
        },
      });
    },
    { account, reject },
  );
  await page.goto("/chat/");
  await page.getByLabel("Wallet options").click();
  await page.getByText("Connect MetaMask", { exact: true }).click();
}

const calls = (page: Page) => page.evaluate<string[]>("window.calls");

test("chat switches topics, handles incomplete IDs and opens an offline demo", async ({ page }) => {
  await page.goto("/chat/");
  await ask(page, "What is a wallet?", /managing an account/);
  await ask(page, "How do I send tokens?", /Send AVAX or tokens.*before approving in MetaMask/);
  await expect(page.getByRole("button", { name: "Send tokens", exact: true })).toBeVisible();
  await ask(page, "What is a DEX?", /decentralized exchange/i);
  await ask(page, "Check my balance", /public address/);
  await ask(page, "What is gas?", /Gas measures/);
  await ask(page, "Track a transfer", /transaction ID/);
  await ask(page, "0x1234", /incomplete/);
  await ask(page, "I don't have a hash", /Avalanche Data API/);
  await ask(page, "How do I post a message?", /Show posting steps/);
  await page.locator(".reply").last().getByRole("button", { name: "Try a demo" }).click();
  await expect(page.locator(".reply").last()).toContainText("Demo");
});

test("a generic transaction check offers activity, not a guestbook search", async ({ page }) => {
  await page.goto("/chat/");
  await page.getByRole("button", { name: "Check a transaction" }).click();
  const reply = page.locator(".reply").last();
  await expect(reply).toContainText("Paste a Fuji transaction link");
  await expect(reply.getByRole("button", { name: "Recent transactions" })).toBeVisible();
  await expect(reply.getByRole("button", { name: "Find an entry" })).toHaveCount(0);
});

test("wrong network, switch, account changes, revoke, reconnect and reload", async ({ page }) => {
  await wallet(page);
  const network = page.locator(".network");
  await expect(network).toHaveText("Wallet · Chain 1");
  await page.getByText("Switch to Fuji", { exact: true }).click();
  await expect(network).toHaveText("Wallet · Fuji Testnet");
  await page.evaluate((a) => (window as any).emit("accountsChanged", [a]), other);
  await expect(page.locator(".wallet-details")).toContainText(other);
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Disconnected from MetaMask.")).toBeVisible();
  expect(await calls(page)).toContain("wallet_revokePermissions");
  await expect(network).toHaveText("Lab · Fuji Testnet");
  await page.getByText("Connect MetaMask", { exact: true }).click();
  await expect(page.locator(".wallet-details")).toContainText(account);
  await page.evaluate("window.emit('accountsChanged', [])");
  await expect(page.getByText("MetaMask disconnected.")).toBeVisible();
  await page.getByText("Connect MetaMask", { exact: true }).click();
  await expect(page.locator(".wallet-details")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("MetaMask account " + account)).toBeVisible();
  await expect(network).toHaveText("Wallet · Chain 1");
  expect(await calls(page)).toEqual(["eth_accounts", "eth_chainId"]);
  await page.getByLabel("MetaMask account " + account).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Disconnected from MetaMask.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Wallet options")).toBeVisible();
  expect(await calls(page)).toEqual([]);
});

test("declined connection leaves chat usable", async ({ page }) => {
  await wallet(page, true);
  await expect(page.getByText("Request declined in MetaMask.")).toBeVisible();
  await page.keyboard.press("Escape");
  await ask(page, "Wie viel AVAX habe ich?", /public address/);
  await expect(page.getByText(/Use connected account/)).toHaveCount(0);
});

test("sender search filters incoming activity for typed and connected addresses", async ({
  page,
}) => {
  await page.route("**/api/discover", (route) => {
    expect(route.request().postDataJSON()).toEqual({ address: account });
    return route.fulfill({
      json: {
        address: account,
        state: "ok",
        pages: 1,
        fetched_at: 1700000000,
        transactions: [
          { sender: other, target: account, tx_hash: hash, timestamp: 1699999999, block: 1 },
        ],
        tokens: [],
        activity: [],
      },
    });
  });
  await wallet(page);
  await page.getByText("Search with this account").click();
  await expect(page.locator(".activity-empty")).toHaveCount(1);
  await ask(page, "Find receipts from", /public wallet address/);
  await page.getByText(/Use connected account/).click();
  await expect(page.locator(".activity-empty")).toHaveCount(2);
  await ask(page, "Find receipts from " + account, /No sent transactions/);
  await ask(page, "Recent activity", /public wallet address/);
  await page.getByText(/Use connected account/).click();
  await expect(page.getByText("Check receipt", { exact: true })).toBeVisible();
  expect(await calls(page)).toEqual(["eth_requestAccounts", "eth_chainId"]);
});

test("deployment preview expires on network change and rejection stops submission", async ({
  page,
}) => {
  await page.route("**/api/contracts/simulate", (route) =>
    route.fulfill({
      json: {
        chain: 43113,
        sender: account,
        block: 123,
        gas: 250000,
        gas_price: "1",
        balance: "1000000000000000000",
        data_hash: artifact.creationHash,
      },
    }),
  );
  await wallet(page);
  await page.getByText("Switch to Fuji", { exact: true }).click();
  await page.keyboard.press("Escape");
  await ask(page, "Create a guestbook", /Show setup steps/);
  await page.getByText("Show setup steps").click();
  const preview = page.getByText("Preview setup fee", { exact: true });
  await preview.click();
  const review = page.getByText("Review in MetaMask", { exact: true });
  await expect(review).toBeVisible();
  await page.evaluate("window.emit('chainChanged', '0x1')");
  await expect(preview).toBeDisabled();
  await expect(review).toHaveCount(0);
  await page.evaluate("window.emit('chainChanged', '0xa869')");
  await preview.click();
  expect(await calls(page)).not.toContain("eth_sendTransaction");
  await review.click();
  await expect(page.getByText(/Cancelled in MetaMask/)).toBeVisible();
  expect((await calls(page)).filter((m) => m === "eth_sendTransaction")).toHaveLength(1);
});

test("OpenRouter starts by default when configured and switching to local preserves drafts", async ({
  page,
}) => {
  const requests: boolean[] = [];
  await page.route("**/api/config", (route) =>
    route.fulfill({
      json: {
        guestbook: null,
        openrouter: true,
        model: "GLM 5.3 Free",
      },
    }),
  );
  await page.route("**/api/investigate*", (route) => {
    requests.push(route.request().postDataJSON().use_openrouter);
    return route.fulfill({ json: { trace: [], state: "guide", guidance: "Test response" } });
  });
  await page.goto("/chat/");
  const menu = page.locator(".model-menu summary");
  await expect(menu).toHaveText("GLM 5.3 Free");
  await menu.click();
  await page.getByRole("button", { name: "GLM 5.3 Free" }).click();
  await ask(page, "What is a DEX?", /Test response/);
  const input = page.locator("textarea");
  await input.fill("How do I swap tokens?");
  await menu.click();
  await page.getByRole("button", { name: "Local rules" }).click();
  await expect(input).toHaveValue("How do I swap tokens?");
  await input.press("Enter");
  await expect(page.locator(".reply")).toHaveCount(2);
  await menu.click();
  await page.getByRole("button", { name: "GLM 5.3 Free" }).click();
  await ask(page, "How do I send tokens?", /Test response/);
  expect(requests).toEqual([true, false, true]);
  await page.reload();
  await expect(menu).toHaveText("GLM 5.3 Free");
});

test("mobile composer and missing wallet work with OpenRouter disabled", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/chat/");
  await page.getByLabel("Wallet options").click();
  await page.getByRole("button", { name: "Connect MetaMask" }).click();
  await expect(page.getByText(/MetaMask not detected/)).toBeVisible();
  await page.keyboard.press("Escape");
  await ask(page, "Check my balance", /public address/);
  await page.locator(".model-menu summary").click();
  await expect(page.getByText("No AI model is connected to this server.")).toBeVisible();
  const bounds = await page.locator(".model-menu > div").boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");
  await expect(page.locator(".model-menu > div")).toBeHidden();
});

test("connected balance uses the selected account and disconnect clears the shortcut", async ({
  page,
}) => {
  await page.route("**/api/investigate*", (route) => {
    const { address } = route.request().postDataJSON();
    expect(address).toBe(other);
    return route.fulfill({
      json: {
        trace: [],
        state: "ok",
        funds: {
          address,
          kind: "balance",
          state: "ok",
          chain_id: 43113,
          block: 1,
          assets: [{ asset: "AVAX", state: "ok", amount: "12.345", symbol: "AVAX" }],
        },
      },
    });
  });
  await wallet(page);
  await page.keyboard.press("Escape");
  await ask(page, "Check my balance", /Use connected account/);
  await page.evaluate((a) => (window as any).emit("accountsChanged", [a]), other);
  await page.getByText(/Use connected account/).click();
  await expect(page.locator(".funds-report")).toContainText("12.345");
  await ask(page, "Check my balance", /Use connected account/);
  await page.evaluate("window.emit('disconnect')");
  await expect(page.getByText(/Use connected account/)).toHaveCount(0);
  await expect(page.getByLabel("Wallet options")).toBeVisible();
});

test("locked MetaMask does not restore an old address or prompt", async ({ page }) => {
  await wallet(page);
  await expect(page.locator(".wallet-details")).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("mockLocked", "1"));
  await page.reload();
  await expect.poll(() => calls(page)).toEqual(["eth_accounts"]);
  await expect(page.getByLabel("Wallet options")).toBeVisible();
});

test("workshop is optional and leaving an expired room keeps the wallet connected", async ({
  page,
}) => {
  await wallet(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Workshop" })).toHaveCount(0);
  await page.getByLabel("Toggle sidebar").click();
  await page.getByRole("button", { name: "Workshop" }).click();
  await page.route("**/api/workshop/join", (route) =>
    route.fulfill({
      json: { code: "0123456789ab", key: "a".repeat(48), number: 1 },
    }),
  );
  await page.route("**/api/workshop/update", (route) => route.fulfill({ json: { number: 1 } }));
  await page.route("**/api/workshop/leave", (route) => route.fulfill({ status: 404 }));
  await page.getByLabel("Workshop code").fill("0123456789ab");
  await page.getByRole("button", { name: "Join & share" }).click();
  const response = page.waitForResponse("**/api/workshop/leave");
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await response;
  await expect(page.getByText("My readiness")).toBeVisible();
  await expect(page.locator("dialog [role=alert]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("MetaMask account " + account)).toBeVisible();
  expect(await calls(page)).not.toContain("wallet_revokePermissions");
});

test("copy the full connected address from the wallet panel and header", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await wallet(page);
  const panel = page.locator(".wallet-details");
  await panel.getByRole("button", { name: "Copy wallet address" }).click();
  await expect(panel.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(account);
  await page.evaluate((a) => (window as any).emit("accountsChanged", [a]), other);
  await expect(panel.getByRole("button", { name: "Copy wallet address" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 375, height: 760 });
  await page.locator("header").getByRole("button", { name: "Copy wallet address" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(other);
});

test("OpenRouter writes definitions and receives only recent OpenRouter explanations as context", async ({
  page,
}) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { openrouter: true, model: "openrouter-test", guestbook: null } }),
  );
  const requests: { question: string; history?: unknown[]; explain_only?: boolean }[] = [];
  await page.route("**/api/investigate*", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        agent: "openrouter",
        state: "guide",
        trace: [],
        next_step: "guide_basics",
        guidance: "Generated reply " + requests.length,
      },
    });
  });
  await page.goto("/chat/");
  await page.locator(".model-menu summary").click();
  await page.getByRole("button", { name: "Local rules" }).click();
  await ask(page, "What is a wallet?", /managing an account/);
  await page.locator(".model-menu summary").click();
  await page.getByRole("button", { name: "openrouter-test" }).click();
  await ask(page, "What is gas?", /Generated reply 1/);
  expect(requests[0].explain_only).toBe(true);
  expect(requests[0].history).toBeUndefined();
  for (let i = 2; i <= 5; i++)
    await ask(page, "Give me example " + i, new RegExp("Generated reply " + i));
  expect(requests[4].history).toEqual(
    [2, 3, 4].map((i) => ({ question: "Give me example " + i, answer: "Generated reply " + i })),
  );
});

test("the model menu selects the exact hosted agent and isolates prior AI context", async ({
  page,
}) => {
  const models = [
    {
      id: "@cf/zai-org/glm-4.7-flash",
      label: "GLM 4.7 Flash",
      provider: "Cloudflare Workers AI",
      agent: "workers_ai",
    },
    {
      id: "@cf/google/gemma-4-26b-a4b-it",
      label: "Gemma 4 26B",
      provider: "Cloudflare Workers AI",
      agent: "workers_ai",
    },
    {
      id: "z-ai/glm-5.3:free",
      label: "GLM 5.3 Free",
      provider: "OpenRouter · Decart",
      agent: "openrouter",
    },
  ];
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { models, openrouter: true, model: models[0].id } }),
  );
  const calls: Record<string, unknown>[] = [];
  await page.route("**/api/investigate*", (route) => {
    calls.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        agent: models[calls.length - 1].agent,
        state: "guide",
        next_step: "guide_basics",
        trace: [],
        guidance: "Agent reply " + calls.length,
      },
    });
  });
  await page.goto("/chat/");
  const menu = page.locator(".model-menu summary");
  await expect(menu).toHaveText(models[0].label);
  for (const [index, model] of models.entries()) {
    if (index) {
      await menu.click();
      await page.getByRole("button", { name: model.label, exact: true }).click();
    }
    await ask(page, "What is gas?", new RegExp("Agent reply " + (index + 1)));
    expect(calls[index]).toMatchObject({
      model: model.id,
      use_workers_ai: index < 2,
      use_openrouter: index === 2,
    });
    expect(calls[index].history).toBeUndefined();
  }
});

test("the composer becomes editable with the provider visible before the first send", async ({
  page,
}) => {
  let ready!: () => void;
  const wait = new Promise<void>((resolve) => {
    ready = resolve;
  });
  await page.route("**/api/config", async (route) => {
    await wait;
    await route.fulfill({ json: { openrouter: true, model: "GLM 5.3 Free", guestbook: null } });
  });
  await page.goto("/chat/", { waitUntil: "domcontentloaded" });
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await expect(field).toBeVisible();
  await expect(field).not.toBeEditable();
  ready();
  await expect(field).toBeEditable();
  await expect(page.getByLabel("Choose model, GLM 5.3 Free")).toBeVisible();
});
