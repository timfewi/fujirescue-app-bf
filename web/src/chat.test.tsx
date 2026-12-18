import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./App";
import { ask, demoQuery, parseMessage, type Answer } from "./chat";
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
    "Guestbook entry",
    "Create a guestbook",
    "What’s a guestbook?",
    "Try a demo without a wallet",
  ])
    expect(html).toContain(name);
});

test("basic questions get local explanations without starting a transaction", () => {
  for (const question of ["What’s a guestbook?", "What is the guestbook?", "Was ist dieses Guestbook?"]) {
    const reply = parseMessage(question, "deploy", []);
    expect(reply).toMatchObject({ topic: "guestbook", query: { task: "auto" } });
    if (!("text" in reply)) throw Error("Expected a local explanation");
    expect(reply.text).toContain("public message board");
    expect(reply.text).toContain("wallet address");
    expect(reply.text).toContain("can’t edit or delete");
  }
  for (const term of ["test AVAX", "a wallet", "a wallet address", "Fuji", "a hash", "a smart contract"])
    expect(parseMessage("What is " + term + "?", "auto", [])).toHaveProperty("text");
});

test("asking for help keeps a lookup active and exact messages stay literal", () => {
  const search = follow("Track a transfer");
  const help = follow("What is a transaction ID?", search);
  expect(help.topic).toBe("hash");
  expect(help.next).toBe("hash");
  expect(follow(explorer, help).query.tx_hash).toBe(sampleHash);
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

test("a missing hash leads to an alternative, without changing networks", () => {
  const receipt = ask({ task: "receipt" }, "lookup");
  expect(follow("I lost the link", receipt).next).toBe("code");
  expect(follow("I lost the transaction ID", receipt).next).toBe("code");
  expect(follow("I don't have a hash", follow("Track a transfer")).query.task).toBe("discover");
  expect(parseMessage("Demo ALP-42", "auto", [], receipt)).toMatchObject({
    mode: "demo",
    code: "ALP-42",
  });
});
