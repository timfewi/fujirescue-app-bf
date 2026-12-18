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
const word = (n: number | bigint) => "0x" + n.toString(16).padStart(64, "0");

function setup() {
  const submitted: unknown[] = [];
  const answers: Record<string, unknown> = {
    eth_accounts: [sender],
    eth_chainId: "0xa869",
    eth_getCode: "0x1234",
    eth_getBalance: "0xde0b6b3a7640000",
    eth_estimateGas: "0x10000",
    eth_gasPrice: "0x1",
    eth_call: word(1),
    eth_sendTransaction: hash,
    tokenBalance: word(2000000),
  };
  const session: Session = {
    account: sender,
    chain: 43113,
    provider: {
      on() {},
      removeListener() {},
      async request({ method, params }) {
        if (method === "eth_sendTransaction") submitted.push(params?.[0]);
        if (method === "eth_call") {
          const input = params?.[0] as { data: string } | undefined;
          if (!input) throw Error("Missing eth_call parameters");
          const selector = input.data.slice(0, 10);
          if (selector in answers) return answers[selector];
          if (input.data === "0x313ce567") return word(6);
          if (selector === "0x70a08231") return answers.tokenBalance;
        }
        const answer = answers[method];
        if (answer instanceof Error) throw answer;
        return answer;
      },
    },
  };
  const preview = (draft: Draft) => previewAction(draft, tokens, session, () => true);
  return { preview, submitted, answers };
}

test("only explicit commands open a draft, never a lookup or an output target", () => {
  expect(parseMessage(`Please send 0.01 AVAX to ${recipient}`, "auto", [])).toMatchObject({
    outgoing: { recipient, amount: "0.01", symbol: "AVAX" },
  });
  expect(parseMessage("send 1 " + usdc + " to " + recipient, "auto", tokens)).toMatchObject({
    draft: { kind: "send", recipient, amount: "1", asset: usdc },
  });
  expect(parseDraft(`send 1.000001 USDC to ${recipient}`)).toEqual(token);
  expect(parseDraft(`send 1 ${usdc} to ${recipient}`)).toMatchObject({ asset: usdc });
  for (const msg of [
    `I sent 1 AVAX to ${recipient}`,
    "Demo send 1 AVAX",
    "swap to 1 USDC",
    `send 1 USDC to ${recipient} or ${sender}`,
    `check transfer ${hash}`,
  ])
    expect(parseMessage(msg, "auto", tokens)).not.toHaveProperty("draft");
});

test("DEX discovery is informational; native input commands open local editors", () => {
  for (const msg of ["Discover DEXes on Fuji", "Which DEX can I use?", "How does staking work?"]) {
    const reply = parseMessage(msg, "funds", tokens);
    expect(reply).toMatchObject({ topic: "defi" });
    expect(reply).not.toHaveProperty("draft");
  }
  expect(parseMessage("Please exchange 0.1 AVAX to USDC", "auto", tokens)).toMatchObject({
    draft: { kind: "swap", amount: "0.1", venue: "Best output" },
  });
  expect(parseDraft("swap AVAX for USDC via Pangolin")).toEqual({
    kind: "swap",
    amount: "",
    venue: "Pangolin",
  });
  expect(parseDraft("stake it")).toEqual({ kind: "stake", amount: "" });
  expect(parseDraft("Stake 0.01 AVAX")).toEqual({ kind: "stake", amount: "0.01" });
  for (const msg of [
    "swap 1 USDC to AVAX",
    "Demo stake 1 AVAX",
    `stake 1 AVAX with ${recipient}`,
    "Swap 0.1 AVAX for 2 USDC",
    `swap 1 AVAX to USDC to ${recipient}`,
  ])
    expect(parseMessage(msg, "auto", tokens)).not.toHaveProperty("draft");
  expect(
    parseMessage("stake 1 AVAX", "auto", [], {
      query: { task: "receipt" },
      next: "code",
      text: "",
    }),
  ).toEqual({ task: "receipt", code: "stake 1 AVAX" });
});

const words = (...values: bigint[]) => "0x" + values.map((n) => word(n).slice(2)).join("");
const amount = 10n ** 16n;
const swap: Draft = { kind: "swap", amount: "0.01", venue: "Best output" };
const wavax = 0xd00ae08403b9bbb9124bb305c09058e32c39a48cn;
// Fuji LFJ LBQuoter response for a single V2.2 pair, plus a competing Pangolin quote.
function market() {
  const mocks = setup();
  mocks.answers["0x0f902a40"] = words(
    32n,
    224n,
    320n,
    384n,
    448n,
    512n,
    608n,
    704n,
    2n,
    wavax,
    BigInt(usdc),
    1n,
    0xf3b3ad0c0ef783d45c70fcdd6e50cb9bffa887e4n,
    1n,
    10n,
    1n,
    3n,
    2n,
    amount,
    188060n,
    2n,
    amount,
    188095n,
    1n,
    1000000000000000n,
  );
  mocks.answers["0xb066ea7c"] = word(188060);
  mocks.answers["0xd06ca61f"] = mocks.answers["0xa2a1623d"] = words(32n, 2n, amount, 32058n);
  return mocks;
}

test("best direct swap binds native value, USDC, wallet, slippage and original deadline", async () => {
  const { preview, submitted } = market();
  const quote = await preview(swap);
  expect(quote.output).toBe("0.18806");
  expect(quote.swap?.estimates).toEqual({ LFJ: 188060n, Pangolin: 32058n });
  const deadline = BigInt(Math.floor(quote.expires / 1000) + 240);
  const args = words(
    187120n,
    128n,
    BigInt(sender),
    deadline,
    96n,
    160n,
    224n,
    1n,
    10n,
    1n,
    3n,
    2n,
    wavax,
    BigInt(usdc),
  );
  expect(quote.tx).toEqual({
    from: sender,
    to: "0x18556DA13313f3532c54711497A8FedAC273220E",
    value: "0x2386f26fc10000",
    data: `0xb066ea7c${args.slice(2)}`,
  });
  expect(submitted).toHaveLength(0);
  await submitAction(
    quote,
    [],
    () => true,
    () => {},
  );
  expect(submitted).toEqual([{ ...quote.tx, chainId: "0xa869" }]);
});

test("one unavailable pool permits fallback but never substitutes for an explicit DEX", async () => {
  const { preview, answers, submitted } = market();
  const best = await preview(swap);
  answers["0x0f902a40"] = "0x";
  await expect(
    submitAction(
      best,
      [],
      () => true,
      () => {},
    ),
  ).rejects.toThrow("changed");
  await expect(preview({ ...swap, venue: "LFJ" })).rejects.toThrow("No quote");
  const fallback = await preview(swap);
  expect(fallback.swap?.venue).toBe("Pangolin");
  expect(fallback.output).toBe("0.032058");
  expect(fallback.tx.to).toBe("0x2D99ABD9008Dc933ff5c0CD271B88309593aB921");
  answers["0xa2a1623d"] = words(32n, 2n, amount, 1n);
  await expect(
    submitAction(
      fallback,
      [],
      () => true,
      () => {},
    ),
  ).rejects.toThrow("differs");
  answers["0xd06ca61f"] = words(32n, 2n, amount, 0n);
  await expect(preview(swap)).rejects.toThrow("No direct");
  expect(submitted).toHaveLength(0);
});

test("liquid staking attaches AVAX to depositAVAX and requires positive, stable shares plus gas", async () => {
  const { preview, answers, submitted } = setup();
  const stake: Draft = { kind: "stake", amount: "0.01" };
  answers.eth_call = word(9n * 10n ** 15n);
  const quote = await preview(stake);
  expect(quote.output).toBe("0.009");
  expect(quote.tx).toEqual({
    from: sender,
    to: "0x3F964A0630b429FFB1797f2CE9fd8e5a45C5AD18",
    data: "0xa0d065c3",
    value: "0x2386f26fc10000",
  });
  answers.eth_call = word(2);
  await expect(
    submitAction(
      quote,
      [],
      () => true,
      () => {},
    ),
  ).rejects.toThrow("changed");
  answers.eth_getBalance = quote.tx.value;
  await expect(preview(stake)).rejects.toThrow("Insufficient");
  answers.eth_getBalance = "0xde0b6b3a7640000";
  answers.eth_call = word(0);
  await expect(preview(stake)).rejects.toThrow("shares");
  expect(submitted).toHaveLength(0);
});

test("staking retries unavailable reads with the exact deposit and rechecks before wallet approval", async () => {
  const { preview, answers, submitted } = setup();
  const original = globalThis.fetch;
  const reads: { method: string; params: unknown[] }[] = [];
  answers.eth_call = answers.eth_estimateGas = Error("RPC unavailable");
  globalThis.fetch = Object.assign(
    async (url: unknown, init?: RequestInit) => {
      expect(url).toBe("https://api.avax-test.network/ext/bc/C/rpc");
      const request = JSON.parse(String(init?.body));
      reads.push(request);
      const result = request.method === "eth_call" ? word(8705480860483992n) : "0x17f3d";
      return Response.json({ jsonrpc: "2.0", id: request.id, result });
    },
    { preconnect: original.preconnect },
  );
  try {
    const quote = await preview({ kind: "stake", amount: "0.01" });
    expect(quote.output).toBe("0.008705480860483992");
    expect(quote.fee).toBe(0x17f3dn);
    expect(submitted).toHaveLength(0);
    await submitAction(
      quote,
      [],
      () => true,
      () => {},
    );
    const checks = [
      { method: "eth_call", params: [quote.tx, "latest"] },
      { method: "eth_estimateGas", params: [quote.tx] },
    ];
    expect(reads).toMatchObject([...checks, ...checks]);
    expect(submitted).toEqual([{ ...quote.tx, chainId: "0xa869" }]);
  } finally {
    globalThis.fetch = original;
  }
});

test("staking stops on insufficient funds, a vault revert or a declined wallet request", async () => {
  const { preview, answers, submitted } = setup();
  const stake: Draft = { kind: "stake", amount: "0.01" };
  answers.eth_call = Error("execution reverted");
  answers.eth_getBalance = "0x1";
  await expect(preview(stake)).rejects.toThrow("Insufficient AVAX");
  answers.eth_getBalance = "0xde0b6b3a7640000";
  await expect(preview(stake)).rejects.toThrow("GoGoPool rejected");
  answers.eth_call = Object.assign(Error(), { code: 4001 });
  await expect(preview(stake)).rejects.toThrow("declined");
  expect(submitted).toHaveLength(0);
});

test("AVAX uses exact wei and only a fresh single-use quote can prompt", async () => {
  const { preview, submitted, answers } = setup();
  answers.eth_getCode = "0x";
  const quote = await preview(native);
  expect(submitted).toHaveLength(0);
  const send = () =>
    submitAction(
      quote,
      tokens,
      () => true,
      () => {},
    );
  const pending = send();
  await expect(send()).rejects.toThrow("expired");
  expect(await pending).toMatchObject({ state: "submitted", hash });
  expect(submitted).toEqual([
    {
      from: sender,
      to: recipient,
      data: "0x",
      chainId: "0xa869",
      value: "0x2386f26fc10000",
    },
  ]);
});

test("ERC-20 sends use on-chain decimals, zero value and the exact recipient", async () => {
  const { preview, answers, submitted } = setup();
  const quote = await preview(token);
  expect(quote.tx).toEqual({
    from: sender,
    to: usdc,
    value: "0x0",
    data: `0xa9059cbb${recipient.slice(2).padStart(64, "0")}${word(1000001).slice(2)}` as const,
  });
  await submitAction(
    quote,
    tokens,
    () => true,
    () => {},
  );
  expect(submitted).toEqual([{ ...quote.tx, chainId: "0xa869" }]);
  await expect(preview({ ...token, amount: "1.0000001" })).rejects.toThrow("fractional digits");
  answers.eth_call = word(0);
  await expect(preview(token)).rejects.toThrow("did not return success");
  answers.tokenBalance = word(1000000);
  await expect(preview(token)).rejects.toThrow("Insufficient USDC");
});

test("contract reads cannot be submitted; writes require typed arguments and simulation", async () => {
  const { preview, submitted } = setup();
  const read = parseDraft(`read ${recipient} total() returns (uint256)`)!;
  const quote = await preview(read);
  expect(quote.output).toBe('"1"');
  await expect(
    submitAction(
      quote,
      tokens,
      () => true,
      () => {},
    ),
  ).rejects.toThrow();
  const write = parseDraft(`call ${recipient} set(uint256) [42]`)!;
  const call = await preview(write);
  expect(call.tx.data).toBe(`0x60fe47b1${word(42).slice(2)}` as const);
  expect(submitted).toHaveLength(0);
  await submitAction(
    call,
    tokens,
    () => true,
    () => {},
  );
  expect(submitted).toEqual([{ ...call.tx, chainId: "0xa869" }]);
  await expect(preview(parseDraft(`call ${recipient} set(uint256) [1.5]`)!)).rejects.toThrow(
    "signature",
  );
});

test("changing account, network, fee, bytecode, balance or session prevents signing", async () => {
  for (const [field, next] of Object.entries({
    eth_accounts: [recipient],
    eth_chainId: "0x1",
    eth_gasPrice: "0x2",
    eth_getCode: "0x5678",
    eth_getBalance: "0x0",
    session: false,
  })) {
    const { preview, answers, submitted } = setup();
    const quote = await preview(token);
    answers[field] = next;
    await expect(
      submitAction(
        quote,
        tokens,
        () => field !== "session",
        () => {},
      ),
    ).rejects.toThrow();
    expect(submitted).toHaveLength(0);
  }
});

test("wallet rejection and uncertain submission are distinct and never replayed", async () => {
  for (const code of [4001, -32000]) {
    const { preview, answers, submitted } = setup();
    answers.eth_sendTransaction = Object.assign(Error(), { code });
    const quote = await preview(native);
    const send = () =>
      submitAction(
        quote,
        tokens,
        () => true,
        () => {},
      );
    expect(await send()).toEqual(code === 4001 ? undefined : { state: "uncertain" });
    await expect(send()).rejects.toThrow();
    expect(submitted).toHaveLength(1);
  }
});
