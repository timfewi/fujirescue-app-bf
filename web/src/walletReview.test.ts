import { afterEach, expect, test } from "bun:test";
import { keccak256 } from "viem";
import { artifact, build, readiness, simulate, type Intent } from "./contracts";
import { approve, checkAttempt, type Attempt, type Review } from "./walletReview";
import type { Provider } from "./wallet";

const sender = "0x" + "12".repeat(20);
const guestbook = "0x" + "34".repeat(20);
const message = " HI 🏔 ";
const hash = "0x" + "56".repeat(32);
const post: Attempt = { kind: "sign", sender, guestbook, message, hash };
const ready = {
  status: "ready",
  chain: 43113,
  block: 100,
  total: "0",
  address: guestbook,
  runtime_hash: artifact.runtimeHash,
  detail: "Guestbook ready",
};

const original = globalThis.fetch;
function respond(value: unknown) {
  globalThis.fetch = Object.assign(
    async () => {
      if (value instanceof Error) throw value;
      return Response.json(value);
    },
    { preconnect: original.preconnect },
  );
}

afterEach(() => {
  globalThis.fetch = original;
});

async function prepare(kind: "sign" | "deploy" = "sign") {
  respond(ready);
  const intent: Intent =
    kind === "deploy" ? { kind, sender } : { kind, sender, target: await readiness(), message };
  const transaction = build(intent);
  const quote = {
    sender,
    address: transaction.to,
    chain: 43113,
    block: 100,
    balance: "1000000000000000",
    gas: 200000,
    gas_price: "1000000000",
    data_hash: keccak256(transaction.data),
  };
  respond(quote);
  const preview = await simulate(intent);
  const calls: string[] = [];
  const responses: Record<string, unknown> = {
    eth_accounts: [sender],
    eth_chainId: "0xa869",
    eth_sendTransaction: hash,
  };
  const provider: Provider = {
    async request({ method, params }) {
      calls.push(method);
      if (method === "eth_sendTransaction") {
        expect(params).toEqual([{ ...transaction, chainId: "0xa869" }]);
      }
      const result = responses[method];
      if (result instanceof Error) throw result;
      return result;
    },
    on() {},
    removeListener() {},
  };
  const review: Review = { preview, intent, session: { account: sender, chain: 43113, provider } };
  const attempts: Attempt[] = [];
  const prompt = (attempt: Attempt) => {
    attempts.push(attempt);
  };
  return { review, calls, responses, prompt, attempts, quote };
}

test("double click and a repeated click after success produce one prompt and preserve the hash", async () => {
  const { review, calls, prompt, attempts } = await prepare();
  const click = () => approve(review, false, () => true, prompt);
  const submitted = click();
  expect((await click()).state).toBe("blocked");
  expect(await submitted).toEqual({ state: "submitted", attempt: post });
  expect((await click()).state).toBe("blocked");
  expect(calls).toEqual(["eth_accounts", "eth_chainId", "eth_sendTransaction"]);
  expect(attempts).toEqual([{ ...post, hash: "" }]);
});

test("cancelled creation and uncertain post cannot be retried from the same preview", async () => {
  const deploy = await prepare("deploy");
  deploy.responses.eth_sendTransaction = Object.assign(Error(), { code: 4001 });
  expect((await approve(deploy.review, false, () => true, deploy.prompt)).state).toBe("cancelled");
  expect(deploy.attempts).toEqual([{ kind: "deploy", sender, hash: "" }]);
  expect((await approve(deploy.review, false, () => true, deploy.prompt)).state).toBe("blocked");

  const sign = await prepare();
  sign.responses.eth_sendTransaction = Error("timed out");
  expect(await approve(sign.review, false, () => true, sign.prompt)).toEqual({
    state: "uncertain",
    attempt: { ...post, hash: "" },
  });
  expect((await approve(sign.review, false, () => true, sign.prompt)).state).toBe("blocked");
});

test("demo mode, changed inputs, fees, account, chain or a session event block approval", async () => {
  for (const change of ["demo", "account", "chain", "event", "message", "fee"]) {
    const { review, calls, responses, prompt, attempts, quote } = await prepare();
    if (change === "account") responses.eth_accounts = [guestbook];
    if (change === "chain") responses.eth_chainId = "0x1";
    if (change === "message" && review.intent.kind === "sign") review.intent.message = "edited";
    if (change === "fee") quote.gas_price = "2000000000";
    let active = true;
    const result = approve(review, change === "demo", () => active, prompt);
    if (change === "event") active = false;
    expect((await result).state).toBe("blocked");
    expect(calls).not.toContain("eth_sendTransaction");
    expect(attempts).toHaveLength(0);
  }
});

test("preserves a late hash even after disconnect during a prompt", async () => {
  const { review, responses, prompt } = await prepare();
  const delayed = Promise.withResolvers<string>();
  responses.eth_sendTransaction = delayed.promise;
  let active = true;
  const result = approve(
    review,
    false,
    () => active,
    (attempt) => {
      prompt(attempt);
      active = false;
      delayed.resolve(hash);
    },
  );
  expect(await result).toEqual({ state: "submitted", attempt: post });
});

test("receipt rescue distinguishes pending, reverted, mismatched and confirmed posts", async () => {
  const receipt = {
    success: true,
    sender,
    block: 100,
    tx_hash: hash,
    target: guestbook,
    message,
    signed: true,
  };
  respond({ state: "pending" });
  expect((await checkAttempt(post)).state).toBe("pending");
  respond({ state: "reverted", receipt: { ...receipt, success: false } });
  expect((await checkAttempt(post)).state).toBe("reverted");
  for (const patch of [
    { message: message.trim() },
    { target: sender },
    { sender: guestbook },
    { tx_hash: "0x" },
    { signed: false },
    { success: false },
  ]) {
    respond({ state: "verified", receipt: { ...receipt, ...patch } });
    expect((await checkAttempt(post)).state).toBe("unresolved");
  }
  respond({ state: "verified", receipt });
  expect(await checkAttempt(post)).toEqual({ state: "confirmed", block: 100 });
  respond(Error("offline"));
  expect((await checkAttempt(post)).state).toBe("unresolved");
});
