import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./App";
import {
  answerFor,
  ask,
  demoQuery,
  explain,
  isEntryLookup,
  parseMessage,
  remember,
  type Answer,
} from "./chat";
import { sampleHash } from "./data";

const address = "0x" + "12".repeat(20);
const token = { address: "0x" + "ab".repeat(20), symbol: "USDC" };
const explorer = "https://explorer-test.avax.network/c-chain/tx/" + sampleHash;

function follow(text: string, previous?: Answer) {
  const response = parseMessage(text, "auto", [token], previous);
  if (!("next" in response)) throw Error("Expected a follow-up question");
  return response;
}

test("the chat starts with one composer and no task forms", () => {
  const html = renderToStaticMarkup(<App />);
  expect(html.match(/<textarea/g)).toHaveLength(1);
  expect(html).not.toContain("<input");
  expect(html).not.toContain("<form");
  expect(html).toContain("<canvas");
  expect(html).toContain("Pause block animation");
  expect(html).toContain("Switch to dark mode");
  for (const name of [
    "Check a transaction",
    "Balances &amp; transfers",
    "Guestbook",
    "New here? Take a tour",
    "Check my balance",
    "Try a demo without a wallet",
  ])
    expect(html).toContain(name);
});

test("basic questions get local explanations without starting a transaction", () => {
  for (const question of [
    "What’s a guestbook?",
    "What is the guestbook?",
    "Was ist dieses Guestbook?",
  ]) {
    const reply = parseMessage(question, "deploy", []);
    expect(reply).toMatchObject({ topic: "guestbook", query: { task: "auto" } });
    if (!("text" in reply)) throw Error("Expected a local explanation");
    expect(reply.text).toContain("public message board");
    expect(reply.text).toContain("wallet address");
    expect(reply.text).toContain("can’t edit or delete");
  }
  for (const term of [
    "test AVAX",
    "a wallet",
    "a wallet address",
    "Fuji",
    "a hash",
    "a smart contract",
  ])
    expect(parseMessage("What is " + term + "?", "auto", [])).toHaveProperty("text");
});

test("asking for help keeps a lookup active and exact messages stay literal", () => {
  const search = follow("Track a transfer");
  const help = follow("What is a transaction ID?", search);
  expect(help.topic).toBe("hash");
  expect(help.next).toBe("hash");
  expect(follow("Here is the transaction ID " + explorer, help)).toMatchObject({
    query: { task: "transfer", tx_hash: sampleHash },
    next: "recipient",
  });
  const entry = ask({ task: "receipt" }, "code");
  expect(parseMessage("What's a guestbook?", "auto", [], entry)).toEqual({
    task: "receipt",
    code: "What's a guestbook?",
  });
});

test("transfer follow-ups keep the hash, recipient, token and exact decimal amount", () => {
  const first = follow("Where is my transfer?");
  expect(first.next).toBe("hash");
  const second = follow("Here is the hash " + explorer, first);
  expect(second.next).toBe("recipient");
  const third = follow("To " + address, second);
  expect(third.next).toBe("asset");
  const query = parseMessage("0.001230 USDC", "auto", [token], third);
  expect(query).toMatchObject({
    task: "transfer",
    address,
    tx_hash: sampleHash,
    amount: "0.001230",
    asset: token.address,
  });
  expect(parseMessage(token.address, "auto", [], third)).toMatchObject({
    address,
    asset: token.address,
  });
});

test("transfer details can arrive together or out of order", () => {
  const question = "I sent 0.1 AVAX to " + address;
  const expected = { task: "transfer", address, asset: "AVAX", amount: "0.1", tx_hash: sampleHash };
  expect(parseMessage(question + " " + sampleHash, "auto", [])).toMatchObject(expected);
  expect(parseMessage(explorer, "auto", [], follow(question))).toMatchObject(expected);
});

test("addresses default to balances and a new question drops completed checks", () => {
  const old: Answer = {
    query: { task: "transfer", tx_hash: sampleHash, asset: "AVAX" },
    text: "Done",
  };
  expect(parseMessage(address, "auto", [], old)).toEqual({
    task: "funds",
    address,
    question: address,
  });
  expect(follow("Recent activity").query.task).toBe("discover");
  expect(follow("Check my balance").next).toBe("address");
});

test("receipt fields never default to balance checks or tutorial requests", () => {
  expect(parseMessage(explorer, "auto", [])).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
  });
  const guestbook = ask({ task: "receipt", tx_hash: sampleHash }, "guestbook");
  expect(parseMessage(address, "auto", [], guestbook)).toMatchObject({
    task: "receipt",
    guestbook: address,
    tx_hash: sampleHash,
  });
  const exact = ask({ task: "receipt", guestbook: address }, "code");
  for (const code of ["  hello\nworld  ", sampleHash, "Deploy a contract", "  ALP-42  "])
    expect(parseMessage(code, "auto", [], exact)).toEqual({ ...exact.query, code });
  expect(parseMessage('Find "  hi  " from ' + address, "auto", [])).toMatchObject({
    task: "receipt",
    signer: address,
    code: "  hi  ",
  });
});

test("uncertain transactions stay read-only even with a lesson agent selected", () => {
  expect(parseMessage("Do I sign again?", "post", [])).toMatchObject({ task: "receipt" });
  expect(parseMessage("My deployment failed", "deploy", [])).toMatchObject({ task: "receipt" });
  expect(parseMessage("Help me post my first message", "auto", [])).toMatchObject({ task: "post" });
  expect(parseMessage("Deploy a guestbook", "auto", [])).toMatchObject({ task: "deploy" });
  expect(
    parseMessage("How to create a guestbook", "auto", [], follow("Track a transfer")),
  ).toMatchObject({ task: "deploy" });
});

test("contract requests after a balance check don't reuse a wallet or assume a transfer", () => {
  const previous: Answer = { query: { task: "funds", address }, text: "Done" };
  for (const question of [
    "could you initiate a smart contarct interaction?",
    "Call contract " + token.address,
  ])
    expect(parseMessage(question, "funds", [], previous, { address })).toEqual({
      task: "auto",
      question,
    });
  expect(parseMessage("Check contract call " + sampleHash, "funds", [], previous)).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
  });
  expect(parseMessage(explorer, "funds", [], explain("contract"))).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
  });
});

test("bad input preserves the pending request for a corrected reply", () => {
  const q = follow("Track a transfer");
  for (const invalid of [
    "0xabc",
    "https://example.com/tx/",
    sampleHash + " 0x" + "ff".repeat(32),
  ]) {
    const response = follow(invalid, q);
    expect(response.next).toBe("hash");
    expect(response.query).toEqual(q.query);
  }
});

test("simulated checks stay separate from live receipts", () => {
  expect(demoQuery(1)).toMatchObject({ mode: "demo", code: "ALP-42" });
  expect(demoQuery(5)).toMatchObject({
    mode: "demo",
    code: "ALP-42",
    tx_hash: "0x" + "66".repeat(32),
  });
  expect(demoQuery(0)).toMatchObject({ mode: "live", tx_hash: sampleHash });
  expect(parseMessage("Demo ALP-42", "auto", [])).toMatchObject({ mode: "demo", code: "ALP-42" });
  expect(parseMessage(address, "auto", [], ask(demoQuery(3), "signer"))).toMatchObject({
    mode: "demo",
    signer: address,
  });
});

test("a missing hash suggests wallet activity unless this is an entry search", () => {
  const receipt = ask({ task: "receipt" }, "lookup");
  const entry = ask({ task: "receipt", question: "Check my guestbook entry" }, "lookup");
  expect(parseMessage(explorer, "auto", [], entry)).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
    question: entry.query.question,
  });
  for (const missing of ["I lost the link", "I lost the transaction ID"]) {
    expect(follow(missing, receipt)).toMatchObject({
      query: { task: "discover" },
      next: "address",
    });
    expect(follow(missing, entry).next).toBe("code");
  }
  expect(follow("I lost the guestbook link", receipt).next).toBe("code");
  expect(follow("I don't have a hash", follow("Track a transfer")).query.task).toBe("discover");
  expect(parseMessage("Demo ALP-42", "auto", [], receipt)).toMatchObject({
    mode: "demo",
    code: "ALP-42",
  });
});

test("switching from transfer tracking to sender history to DEX help never binds a message", () => {
  const tracking = follow("Track a transfer");
  const history = parseMessage("Find receipts from " + address, "auto", [], tracking);
  expect(history).toMatchObject({ task: "discover", address, signer: address });
  const question = "can you initatte a token transfer on a well avax dex";
  for (const previous of [
    tracking,
    ask({ task: "receipt", signer: address }, "lookup"),
    ask({ task: "receipt", code: "ALP-42" }, "guestbook"),
    ask(demoQuery(2), "signer"),
    ask({ task: "transfer", tx_hash: sampleHash }, "asset"),
    ask({ task: "funds" }, "address"),
  ]) {
    expect(parseMessage(question, "receipt", [], previous)).toEqual({ task: "auto", question });
  }
});

test("a generic lookup accepts an address, but never treats prose as an entry", () => {
  const lookup = ask({ task: "receipt" }, "lookup");
  expect(parseMessage(address, "auto", [], lookup)).toMatchObject({ task: "discover", address });
  for (const question of [
    "What is ERC-20?",
    "How do I send AVAX?",
    'Explain "gas"',
    "help",
    "Swap AVAX-USDC",
  ]) {
    expect(parseMessage(question, "auto", [], lookup)).toEqual({ task: "auto", question });
  }
  expect(parseMessage("Check my balance " + address, "receipt", [], lookup)).toMatchObject({
    task: "funds",
    address,
  });
  expect(parseMessage("Track a transfer", "auto", [], lookup)).toMatchObject({
    next: "hash",
    query: { task: "transfer" },
  });
});

test("a generic lookup never assumes the guestbook", () => {
  const lookup = ask({ task: "receipt" }, "lookup");
  expect(isEntryLookup(lookup.query)).toBe(false);
  expect(lookup.text).not.toMatch(/guestbook|find an entry/i);
  expect(follow("Find my entry", lookup)).toMatchObject({
    query: { task: "discover" },
    next: "address",
  });
  expect(follow("I lost the guestbook link", lookup).next).toBe("code");
  expect(
    isEntryLookup(ask({ task: "receipt", question: "Check my guestbook entry" }, "lookup").query),
  ).toBe(true);
  expect(ask({ task: "receipt" }, "code").text).toContain("exact guestbook message");
});

test("a misspelled request to initiate keeps the swap target and never reuses a previous hash", () => {
  const question = "can you swap to 1 usdc";
  const guide = answerFor(
    { task: "auto", question },
    {
      state: "guide",
      guidance: "Swap explanation",
      next_step: "guide_swap",
      agent: "local",
      receipt: null,
      scan: null,
      path: null,
      original_state: null,
      retry_after: null,
      extracted: null,
      candidates: [],
      trace: [],
    },
  );
  const memory = remember(guide, { address, check: { task: "receipt", tx_hash: sampleHash } });
  expect(memory).toEqual({ address });
  for (const message of ["pleas einitate for me", "please initiate it", "Can you do it for me?"]) {
    const reply = parseMessage(message, "auto", [token], guide, memory);
    if (!("text" in reply)) throw Error("Expected local advice");
    expect(reply.text).toContain("can’t initiate a swap for 1 USDC");
    expect(reply.text).toContain("Nothing was submitted");
    expect(reply.query).toEqual({ task: "auto" });
  }
  expect(parseMessage("please initiate it", "auto", [])).not.toHaveProperty(
    "action",
    "a swap for 1 USDC",
  );
  expect(parseMessage("Check " + sampleHash, "auto", [], guide)).toMatchObject({
    tx_hash: sampleHash,
  });
  expect(
    parseMessage("please initiate it", "auto", [], ask({ task: "receipt" }, "code")),
  ).toMatchObject({ code: "please initiate it" });
});

test("purchase requests do not fill an outstanding transfer amount or token", () => {
  const pending = ask({ task: "transfer", tx_hash: sampleHash, address }, "asset");
  for (const question of ["ould you please buy me USD for 1 dollar?", "Buy 1 USDC"]) {
    expect(parseMessage(question, "funds", [token], pending)).toEqual({ task: "auto", question });
  }
  expect(parseMessage("1 USDC", "funds", [token], pending)).toMatchObject({
    task: "transfer",
    tx_hash: sampleHash,
    amount: "1",
    asset: token.address,
  });
});

test("a hash can interrupt a balance check and plain questions can interrupt tracking", () => {
  const balances = follow("Check my balance");
  expect(parseMessage(explorer, "funds", [], balances)).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
  });
  const question = "new to crypto";
  expect(parseMessage(question, "funds", [], follow("Track a transfer"))).toEqual({
    task: "auto",
    question,
  });
});

test("quoted identifiers stay usable outside guestbook searches", () => {
  expect(parseMessage(`Check transaction "${sampleHash}"`, "auto", [])).toMatchObject({
    task: "receipt",
    tx_hash: sampleHash,
  });
  expect(parseMessage(`Check my balance “${address}”`, "auto", [])).toMatchObject({
    task: "funds",
    address,
  });
  expect(parseMessage(`Find guestbook entry "${address}"`, "auto", [])).toEqual({
    task: "receipt",
    code: address,
  });
});

test("a missing hash does not discard a supplied guestbook message", () => {
  for (const message of ["ALP-42", '"hello"']) {
    expect(parseMessage(`Find guestbook entry ${message}, no hash`, "auto", [])).toMatchObject({
      task: "receipt",
      code: message.replaceAll('"', ""),
    });
  }
});
