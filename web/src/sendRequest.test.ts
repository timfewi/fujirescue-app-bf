import { expect, test } from "bun:test";
import { ask, parseMessage } from "./chat";
import { completeTransfer, sendRequest } from "./sendRequest";

const to = "0x" + "ab".repeat(20);
const other = "0x" + "11".repeat(20);
const hash = "0x" + "ef".repeat(32);

test("explicit English and German send commands produce local, editable drafts", () => {
  for (const [command, amount, symbol] of [
    ["send 0.1 avax to this address: " + to, "0.1", "avax"],
    ["Please Send a AVAX 0.1 to this address " + to, "0.1", "AVAX"],
    ["Send an AVAX 0.25 to " + to, "0.25", "AVAX"],
    ["Transfer USDC.e 12.30 to " + to, "12.30", "USDC.e"],
    ["Sende AVAX 0,1 an diese Adresse " + to, "0,1", "AVAX"],
    ["Please send 1.002 USDC to " + to, "1.002", "USDC"],
    ["Transfer 12.30 USDC.e to " + to, "12.30", "USDC.e"],
    ["Send 0.1 AVAX to:\n" + to, "0.1", "AVAX"],
    ["Kannst du bitte 0,5 AVAX an " + to + " senden?", "0,5", "AVAX"],
    ["Sende 0,1 AVAX an " + to, "0,1", "AVAX"],
    ["Überweise 1 USDC an die Adresse " + to, "1", "USDC"],
    ["Schicke 42 TEST an " + to, "42", "TEST"],
    ["Can you send 0.3 AVAX to " + to + "?", "0.3", "AVAX"],
  ]) {
    const response = parseMessage(
      command,
      "funds",
      [],
      ask({ task: "transfer", tx_hash: hash }, "recipient"),
      { address: other },
    );
    expect(response).toEqual({
      query: { task: "funds" },
      text: "",
      outgoing: { recipient: to, symbol, amount },
    });
  }
});

test("incomplete requests never guess an asset or reuse a previous destination", () => {
  const prior = { address: other };
  expect(parseMessage("send 1 USDC", "auto", [], undefined, prior)).toMatchObject({
    outgoing: { amount: "1", symbol: "USDC", recipient: undefined },
  });
  expect(sendRequest("send 0.5 to " + to)?.outgoing).toEqual({ amount: "0.5", recipient: to });
  expect(sendRequest("Send AVAX")?.outgoing?.symbol).toBe("AVAX");
  expect(sendRequest("Send tokens")?.outgoing).toEqual({});
  expect(sendRequest("Send AVAX or tokens")?.outgoing).toEqual({});
  expect(sendRequest("Send ERC-20")?.outgoing).toEqual({});
});

test("lookups, advice, demos and exact guestbook text do not prepare a send", () => {
  for (const text of [
    "How do I send tokens?",
    "Do not send 0.1 AVAX to " + to,
    "I sent 0.1 AVAX to " + to,
    "Track a transfer",
    "Transfer history",
    "Transfer status " + hash,
    "Demo send 1 AVAX to " + to,
    "Swap USDC for AVAX",
    "Send again?",
    'Find "send 0.1 AVAX to ' + to + '"',
  ])
    expect(parseMessage(text, "auto", [])).not.toHaveProperty("outgoing");
  const code = "send 0.1 avax to " + to;
  expect(parseMessage(code, "auto", [], ask({ task: "receipt" }, "code"))).toEqual({
    task: "receipt",
    code,
  });
});

test("multiple recipients, unrelated context and malformed amounts never yield executable fields", () => {
  for (const text of [
    "send 1 AVAX to " + to + " and " + other,
    "send 1 AVAX and 2 USDC to " + to,
    "send 1e4 AVAX to " + to,
    "send -1 AVAX to " + to,
    "send 1 AVAX 2 to " + to,
    "send AVAX USDC 1 to " + to,
    "send a AVAX -1 to " + to,
    "send AVAX 1e4 to " + to,
    "send AVAX 0.1 to " + to + " and " + other,
    "send 1 AVAX to 0x1234",
    "send 0.1 AVAX to " + hash,
    "send 1 AVAX to " + to + " on mainnet",
    "send 1 AVAX to https://example.com/" + to,
    "send 0.1 AVAX" + to,
  ]) {
    const reply = sendRequest(text);
    expect(reply?.text).toBeTruthy();
    expect(reply?.outgoing).toBeUndefined();
  }
});

test("address-first commands and incomplete chat drafts accept only exact follow-ups", () => {
  const draft = sendRequest("Send to this address " + to)!.outgoing!;
  const complete = { recipient: to, amount: "0.1", symbol: "AVAX" };
  expect(completeTransfer(draft, "0.1 AVAX")?.outgoing).toEqual(complete);
  expect(
    sendRequest("Could you please send to this address " + to + " 0.1 AVAX")?.outgoing,
  ).toEqual(complete);
  expect(completeTransfer({ amount: "0.1", symbol: "AVAX" }, to)?.outgoing).toEqual(complete);
  for (const reply of [
    "0.1 AVAX to " + other,
    "-1 AVAX",
    "send again",
    "1e9 AVAX",
    "0.1 AVAX and 3 USDC",
    other,
  ])
    expect(completeTransfer(draft, reply)).toBeUndefined();
  expect(completeTransfer(complete, "1 USDC")).toBeUndefined();
});
