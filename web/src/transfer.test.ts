import { expect, setSystemTime, test } from "bun:test";
import { toHex } from "viem";
import { native, previewTransfer, submitTransfer, transferAmount } from "./transfer";
import { fujiId, type Session } from "./wallet";

const account = "0x" + "1".repeat(40);
const recipient = "0x" + "2".repeat(40);
const token = { address: "0x" + "3".repeat(40), symbol: "USDC", decimals: 6 };
const current = () => true;
function setup(overrides: Record<string, unknown> = {}) {
  const sent: unknown[] = [];
  const replies: Record<string, unknown> = {
    eth_accounts: [account], eth_chainId: toHex(fujiId), eth_estimateGas: "0x5208", eth_getCode: "0x1234",
    eth_gasPrice: "0x1", eth_getBalance: toHex(10n ** 18n),
    eth_sendTransaction: "0x" + "b".repeat(64),
    "0x313ce567": 6, "0x70a08231": 2000000, "0xa9059cbb": 1, ...overrides,
  };
  const session: Session = { account, chain: fujiId, provider: {
    on() {}, removeListener() {},
    async request({ method, params }) {
      if (method === "eth_sendTransaction") sent.push(params![0]);
      if (method === "eth_call") {
        const { data } = params![0] as { data: string };
        if (data === "0x") return "0x";
        return toHex(replies[data.slice(0, 10)] as number, { size: 32 });
      }
      if (replies[method] instanceof Error) throw replies[method];
      return replies[method];
    },
  }};
  return { session, sent, replies };
}

test("exact quantities, no rounding or scientific notation", () => {
  expect(transferAmount("0.000000000000000001", 18)).toBe(1n);
  for (const bad of ["0", "0.0000001", "-1", "1e2", "1.1.1", "9".repeat(80)])
    expect(() => transferAmount(bad, 6)).toThrow();
});

test("only the reviewed AVAX transfer can be sent once", async () => {
  const { session, sent } = setup();
  const review = await previewTransfer(session, current, native, recipient, "0,01");
  expect(sent).toHaveLength(0);
  await submitTransfer(review, current);
  await expect(submitTransfer(review, current)).rejects.toThrow();
  expect(sent).toEqual([{ from: account, to: recipient, data: "0x", value: toHex(10n ** 16n), chainId: "0xa869" }]);
});

test("ERC-20 transfer targets the configured token with zero AVAX and exact units", async () => {
  const { session, sent } = setup();
  const review = await previewTransfer(session, current, token, recipient, "1.000001");
  await submitTransfer(review, current);
  expect(sent).toEqual([{ from: account, to: token.address, value: "0x0", chainId: "0xa869",
    data: "0xa9059cbb" + recipient.slice(2).padStart(64, "0") + (1000001).toString(16).padStart(64, "0") }]);
});

test("reject failed simulations, mismatched precision, low balances and wrong network", async () => {
  for (const patch of [{ "0xa9059cbb": 0 }, { "0x313ce567": 18 }, { "0x70a08231": 0 },
    { eth_getBalance: "0x0" }, { eth_chainId: "0x1" }]) {
    const { session, sent } = setup(patch);
    await expect(previewTransfer(session, current, token, recipient, "1")).rejects.toThrow();
    expect(sent).toHaveLength(0);
  }
});

test("wallet changes invalidate a review even before the provider event", async () => {
  const { session, sent, replies } = setup();
  const review = await previewTransfer(session, current, native, recipient, "0.5");
  replies.eth_accounts = [recipient];
  await expect(submitTransfer(review, current)).rejects.toThrow();
  expect(sent).toHaveLength(0);
});

test("low balances give actionable errors before a reverting estimate can hide the reason", async () => {
  const { session, sent } = setup({ eth_estimateGas: Error("long provider error") });
  await expect(previewTransfer(session, current, token, recipient, "2.1")).rejects.toThrow("Insufficient USDC");
  await expect(previewTransfer(session, current, native, recipient, "1.1")).rejects.toThrow("Insufficient AVAX");
  await expect(previewTransfer(session, current, native, recipient, "1")).rejects.toThrow("network fee");
  await expect(previewTransfer(session, current, native, recipient, "0.5")).rejects.toThrow("couldn’t simulate");
  expect(sent).toHaveLength(0);
});

test("decline and ambiguous result never trigger a retry", async () => {
  for (const response of [Object.assign(Error(), { code: 4001 }), null]) {
    const { session, sent } = setup({ eth_sendTransaction: response });
    const review = await previewTransfer(session, current, native, recipient, "0.5");
    if (response) await expect(submitTransfer(review, current)).rejects.toThrow("declined");
    else expect(await submitTransfer(review, current)).toBeNull();
    await expect(submitTransfer(review, current)).rejects.toThrow();
    expect(sent).toHaveLength(1);
  }
});

test("reject malformed, zero, sender and token contract recipients", async () => {
  const { session, sent } = setup();
  for (const target of ["0xabc", "0x" + "0".repeat(40), account, token.address])
    await expect(previewTransfer(session, current, token, target, "1")).rejects.toThrow();
  expect(sent).toHaveLength(0);
});

test("expired previews cannot prompt the wallet", async () => {
  const { session, sent } = setup();
  const review = await previewTransfer(session, current, native, recipient, "0.5");
  try {
    setSystemTime(new Date(review.expires));
    await expect(submitTransfer(review, current)).rejects.toThrow("expired");
  } finally {
    setSystemTime();
  }
  expect(sent).toHaveLength(0);
});

test("only the original estimate can be used, with fresh balances and fees", async () => {
  for (const change of [{ eth_gasPrice: "0x2" }, { eth_getBalance: "0x1" }, { "0xa9059cbb": 0 }]) {
    const { session, replies, sent } = setup();
    const review = await previewTransfer(session, current, token, recipient, "1");
    await expect(submitTransfer({ ...review, recipient: review.tx.from }, current)).rejects.toThrow();
    Object.assign(replies, change);
    await expect(submitTransfer(review, current)).rejects.toThrow();
    await expect(submitTransfer(review, current)).rejects.toThrow("already used");
    expect(sent).toHaveLength(0);
  }
});

test("a double click has only one wallet prompt and cannot reuse a preview", async () => {
  const { session, sent } = setup();
  const review = await previewTransfer(session, current, native, recipient, "0.1");
  let prompts = 0;
  const results = await Promise.allSettled([1, 2].map(() => submitTransfer(review, current, () => prompts++)));
  expect(results.map(r => r.status)).toEqual(["fulfilled", "rejected"]);
  expect(prompts).toBe(1);
  expect(sent).toHaveLength(1);
});
