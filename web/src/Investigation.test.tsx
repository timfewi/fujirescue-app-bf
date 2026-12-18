import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { IntentComparison, WalletHealth } from "./Investigation";
import { answerFor, latestSent, parseMessage, remember } from "./chat";
import { readInvestigation } from "./investigationClient";
import { sampleHash, type Result, type Step } from "./data";
import type { Discovery } from "./Funds";

const address = "0x" + "12".repeat(20);
const target = "0x" + "ab".repeat(20);
const evidence = {
  tx_hash: sampleHash,
  sender: address,
  target,
  block: 300,
  timestamp: 123,
  success: true,
  signed: false,
  message: "<img> ",
};
const result: Result = {
  state: "wrong_code",
  receipt: evidence,
  expected_contract: target,
  expected_message: "<img>",
  path: null,
  scan: null,
  candidates: [],
  extracted: null,
  original_state: null,
  next_step: null,
  retry_after: null,
  agent: "local",
  trace: [],
};
const index: Discovery = {
  kind: "discovery",
  state: "ok",
  address,
  pages: 2,
  fetched_at: 1700000000,
  stale: false,
  truncated: true,
  tokens: [],
  activity: [],
  transactions: [
    { ...evidence, block: 301, sender: target, target: address },
    evidence,
    { ...evidence, block: 299, tx_hash: "0x" + "ff".repeat(32) },
  ],
};

test("intent comparison isolates untrusted messages and never infers success from equal text", () => {
  const view = renderToStaticMarkup(<IntentComparison result={result} />);
  expect(view).toContain("Transaction succeeded");
  expect(view).toContain("Intent mismatch");
  expect(view).toContain("&lt;img&gt; ");
  expect(view).not.toContain("<img");
  const conflict = { ...result, state: "unverified", expected_message: evidence.message };
  const unresolved = renderToStaticMarkup(<IntentComparison result={conflict} />);
  expect(unresolved).toContain("Entry unverified");
  expect(unresolved).not.toContain("Entry verified");
});

test("a separate search cannot relabel the original failed comparison", () => {
  const view = renderToStaticMarkup(
    <IntentComparison
      result={{
        ...result,
        state: "verified",
        original_state: "wrong_code",
        original_receipt: evidence,
        receipt: { ...evidence, block: 402, message: "<img>", signed: true },
      }}
    />,
  );
  expect(view).toContain("Original receipt · Block 300");
  expect(view).toContain("Separate search · Block 402");
  expect(view).toContain("Intent mismatch");
  expect(view).toContain("Entry verified");
});

test("an amount from a different recipient cannot complete the intended transfer", () => {
  const view = renderToStaticMarkup(
    <IntentComparison
      result={{
        ...result,
        receipt: null,
        state: "funds",
        funds: {
          kind: "transfer",
          state: "wrong_amount",
          block: 100,
          chain_id: 43113,
          retry_after: null,
          success: true,
          tx_hash: sampleHash,
          asset: target,
          address,
          amount: "12",
          sender: address,
          destination: target,
          value: "0",
          movements: [
            { sender: address, recipient: address, amount: "1", symbol: "LAB", asset: target },
            { sender: address, recipient: target, amount: "12", symbol: "LAB", asset: target },
          ],
        },
      }}
    />,
  );
  expect(view).toContain("Transfer mismatch");
  expect(view).not.toContain("Transfer verified");
  expect(view).not.toContain("<table");
});

test("only an unambiguous newest outgoing hash can be checked automatically", () => {
  expect(latestSent(index)).toEqual({ task: "receipt", tx_hash: sampleHash, signer: address });
  expect(latestSent({ ...index, state: "limited" })).toBeUndefined();
  expect(
    latestSent({
      ...index,
      transactions: [...index.transactions, { ...evidence, tx_hash: "0x" + "aa".repeat(32) }],
    }),
  ).toBeUndefined();
});

test("wallet health differentiates an unknown gas balance from zero and warns on a wrong chain", () => {
  const render = (amount: string | null) =>
    renderToStaticMarkup(
      <WalletHealth
        address={address}
        health={{
          chain: 1,
          steps: [],
          balance: {
            kind: "balance",
            state: "partial",
            block: 30,
            chain_id: 43113,
            address,
            retry_after: null,
            assets: [
              { asset: "AVAX", symbol: "AVAX", state: amount ? "ok" : "unavailable", amount },
            ],
          },
        }}
      />,
    );
  expect(render(null)).toContain("Unavailable");
  expect(render(null)).not.toContain("faucet");
  expect(render("0")).toContain("Fuji faucet");
  expect(render("0")).toContain("Other network");
  expect(render("0")).toContain("Incomplete index");
});

test("follow-ups use this chat's lookup, preserve demo scope and yield to explicit IDs", () => {
  const answer = answerFor({ task: "receipt", mode: "demo", code: "<img>" }, result);
  const memory = remember(answer, { address });
  expect(memory.address).toBeUndefined();
  const ask = (text: string) => parseMessage(text, "auto", [], answer, memory);
  expect(ask("Did it actually work?")).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
    code: "<img>",
    mode: "demo",
  });
  expect(ask("Verify my guestbook entry")).toMatchObject({
    next: "code",
    query: { tx_hash: sampleHash, mode: "demo" },
  });
  expect(ask("0x" + "44".repeat(32))).not.toHaveProperty("mode");
  expect(parseMessage("Did it work?", "auto", [])).toMatchObject({ next: "lookup" });
  const prior = remember({ query: { task: "discover", address }, discovery: index, text: "" });
  expect(parseMessage("Balance for that wallet", "auto", [], undefined, prior)).toEqual({
    task: "funds",
    address,
  });
  expect(parseMessage("What was my last transaction?", "auto", [])).toMatchObject({
    next: "address",
    query: { task: "discover" },
  });
  expect(parseMessage("Wallet health check " + address, "auto", [])).toMatchObject({
    task: "health",
    address,
  });
});

test("split progress frames survive chunking; a truncated stream never becomes a verdict", async () => {
  const step = { action: "network", status: "ok", detail: "43113" };
  const frame = JSON.stringify({ step }) + "\n";
  const response = new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(frame.slice(0, 7)));
        controller.enqueue(
          new TextEncoder().encode(frame.slice(7) + JSON.stringify({ result }) + "\n"),
        );
        controller.close();
      },
    }),
  );
  const steps: Step[] = [];
  expect(await readInvestigation(response, (s) => steps.push(s))).toEqual(result);
  expect(steps).toEqual([step]);
  await expect(readInvestigation(new Response(frame), () => {})).rejects.toThrow("interrupted");
});
