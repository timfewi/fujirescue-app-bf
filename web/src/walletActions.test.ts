import { expect, test } from "bun:test";
import { parseMessage } from "./chat";
import { parseDraft, previewAction, submitAction, type Draft } from "./walletActions";
import type { Session } from "./wallet";

const sender = `0x${"12".repeat(20)}` as const;
const recipient = "0x" + "34".repeat(20);
const usdc = "0x5425890298aed601595a70AB815c96711a31Bc65";
const hash = "0x" + "ab".repeat(32);
const tokens = [{ address: usdc, decimals: 6, symbol: "USDC" }];
const native: Draft = { kind: "send", amount: "0.01", recipient, asset: "AVAX" };
const token: Draft = { ...native, amount: "1.000001", asset: "USDC" };
const word = (n: number) => "0x" + n.toString(16).padStart(64, "0");

function setup() {
  const submitted: unknown[] = [];
  const answers: Record<string, unknown> = {
    eth_accounts: [sender], eth_chainId: "0xa869", eth_getCode: "0x1234",
    eth_getBalance: "0xde0b6b3a7640000", eth_estimateGas: "0x10000", eth_gasPrice: "0x1",
    eth_call: word(1), eth_sendTransaction: hash, tokenBalance: word(2000000),
  };
  const session: Session = {
    account: sender, chain: 43113,
    provider: {
      on() {}, removeListener() {},
      async request({ method, params }) {
        if (method === "eth_sendTransaction") submitted.push(params?.[0]);
        if (method === "eth_call" && (params?.[0] as { data: string }).data === "0x313ce567")
          return word(6);
        if (method === "eth_call" && (params?.[0] as { data: string }).data.startsWith("0x70a08231"))
          return answers.tokenBalance;
        const answer = answers[method];
        if (answer instanceof Error) throw answer;
        return answer;
      },
    },
  };
  const preview = (draft: Draft) => previewAction(draft, tokens, session, () => true);
  return { preview, submitted, answers };
}

test("only explicit commands open a draft, never a lookup or a swap", () => {
  expect(parseMessage(`Please send 0.01 AVAX to ${recipient}`, "auto", []))
    .toMatchObject({ draft: native });
  expect(parseDraft(`send 1.000001 USDC to ${recipient}`)).toEqual(token);
  expect(parseDraft(`send 1 ${usdc} to ${recipient}`)).toMatchObject({ asset: usdc });
  for (const msg of [
    `I sent 1 AVAX to ${recipient}`, "Demo send 1 AVAX", "swap to 1 USDC",
    `send 1 USDC to ${recipient} or ${sender}`, `check transfer ${hash}`,
  ]) expect(parseMessage(msg, "auto", tokens)).not.toHaveProperty("draft");
});

test("AVAX uses exact wei and only a fresh single-use quote can prompt", async () => {
  const { preview, submitted, answers } = setup();
  answers.eth_getCode = "0x";
  const quote = await preview(native);
  expect(submitted).toHaveLength(0);
  const send = () => submitAction(quote, tokens, () => true, () => {});
  const pending = send();
  await expect(send()).rejects.toThrow("expired");
  expect(await pending).toMatchObject({ state: "submitted", hash });
  expect(submitted).toEqual([{
    from: sender, to: recipient, data: "0x", chainId: "0xa869", value: "0x2386f26fc10000",
  }]);
});

test("ERC-20 sends use on-chain decimals, zero value and the exact recipient", async () => {
  const { preview, answers, submitted } = setup();
  const quote = await preview(token);
  expect(quote.tx).toEqual({
    from: sender, to: usdc, value: "0x0",
    data: `0xa9059cbb${recipient.slice(2).padStart(64, "0")}${word(1000001).slice(2)}` as const,
  });
  await submitAction(quote, tokens, () => true, () => {});
  expect(submitted).toEqual([{ ...quote.tx, chainId: "0xa869" }]);
  await expect(preview({ ...token, amount: "1.0000001" })).rejects.toThrow("fractional digits");
  answers.eth_call = word(0);
  await expect(preview(token)).rejects.toThrow("did not return success");
  answers.tokenBalance = word(1000000);
  await expect(preview(token)).rejects.toThrow("Insufficient token balance");
});

test("contract reads cannot be submitted; writes require typed arguments and simulation", async () => {
  const { preview, submitted } = setup();
  const read = parseDraft(`read ${recipient} total() returns (uint256)`)!;
  const quote = await preview(read);
  expect(quote.output).toBe('"1"');
  await expect(submitAction(quote, tokens, () => true, () => {})).rejects.toThrow();
  const write = parseDraft(`call ${recipient} set(uint256) [42]`)!;
  const call = await preview(write);
  expect(call.tx.data).toBe(`0x60fe47b1${word(42).slice(2)}` as const);
  expect(submitted).toHaveLength(0);
  await submitAction(call, tokens, () => true, () => {});
  expect(submitted).toEqual([{ ...call.tx, chainId: "0xa869" }]);
  await expect(preview(parseDraft(`call ${recipient} set(uint256) [1.5]`)!))
    .rejects.toThrow("signature");
});

test("changing account, network, fee, bytecode, balance or session prevents signing", async () => {
  for (const [field, next] of Object.entries({
    eth_accounts: [recipient], eth_chainId: "0x1", eth_gasPrice: "0x2",
    eth_getCode: "0x5678", eth_getBalance: "0x0", session: false,
  })) {
    const { preview, answers, submitted } = setup();
    const quote = await preview(token);
    answers[field] = next;
    await expect(submitAction(quote, tokens, () => field !== "session", () => {})).rejects.toThrow();
    expect(submitted).toHaveLength(0);
  }
});

test("wallet rejection and uncertain submission are distinct and never replayed", async () => {
  for (const code of [4001, -32000]) {
    const { preview, answers, submitted } = setup();
    answers.eth_sendTransaction = Object.assign(Error(), { code });
    const quote = await preview(native);
    const send = () => submitAction(quote, tokens, () => true, () => {});
    expect(await send()).toEqual(code === 4001 ? undefined : { state: "uncertain" });
    await expect(send()).rejects.toThrow();
    expect(submitted).toHaveLength(1);
  }
});
