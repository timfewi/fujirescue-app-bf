import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FundsReport, type FundsResult } from "./Funds";

const address = "0x" + "11".repeat(20);
const token = "0x" + "22".repeat(20);
const snapshot = { address, block: 123, chain_id: 43113, retry_after: null };

function render(result: FundsResult) {
  return renderToStaticMarkup(<FundsReport result={result} />);
}

test("zero AVAX with tokens explains gas, keeps exact decimals and escapes untrusted labels", () => {
  const report = render({
    ...snapshot,
    kind: "balance",
    state: "ok",
    assets: [
      { asset: "AVAX", state: "ok", amount: "0", symbol: "AVAX" },
      { asset: token, state: "ok", amount: "9007199254740993.000001", symbol: "<img src=x>" },
    ],
  });
  for (const text of [
    address,
    token,
    "43113",
    "123",
    "9007199254740993.000001",
    "Fuji faucet",
    "&lt;img",
  ]) {
    expect(report).toContain(text);
  }
  expect(report).not.toContain("<img");
});

test("unavailable gas funds cannot be mistaken for zero", () => {
  const report = render({
    ...snapshot,
    kind: "balance",
    state: "partial",
    assets: [{ asset: "AVAX", state: "unavailable", amount: null, symbol: "AVAX" }],
  });
  expect(report).toContain("I couldn’t check how much test AVAX");
  expect(report).not.toContain("Fuji faucet");
});

test("a successful transaction can send a different amount", () => {
  const tx = "0x" + "bb".repeat(32);
  const report = render({
    ...snapshot,
    kind: "transfer",
    state: "wrong_amount",
    tx_hash: tx,
    success: true,
    asset: token,
    amount: "12.34",
    value: "0",
    sender: address,
    destination: token,
    movements: [
      { asset: token, amount: "5.67", recipient: address, sender: address, symbol: "LAB" },
    ],
  });
  for (const text of [
    "Succeeded",
    "No single transfer",
    "12.34",
    "5.67",
    token,
    "c-chain/tx/" + tx,
  ]) {
    expect(report).toContain(text);
  }
  expect(report).not.toContain("verdict success");
});
