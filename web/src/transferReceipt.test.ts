import { expect, test } from "bun:test";
import type { FundsResult } from "./Funds";
import { transferLookup, transferStatus, type SentTransfer } from "./transferReceipt";
import { fujiId } from "./wallet";

const from = "0x" + "a".repeat(40);
const recipient = "0x" + "b".repeat(40);
const contract = "0x" + "c".repeat(40);
const hash = "0x" + "d".repeat(64);
const amount = "0.001";
const sent: SentTransfer = { from, recipient, hash, asset: contract, symbol: "LAB", amount, status: "checking" };
const movement = { asset: contract, sender: from, recipient, amount, symbol: "LAB" };
const receipt: Extract<FundsResult, { kind: "transfer" }> = {
  kind: "transfer", chain_id: fujiId, block: 1, retry_after: null, tx_hash: hash,
  state: "matched", success: true, sender: from, destination: contract, value: "0",
  address: recipient, asset: contract, amount, movements: [movement],
};

test("the read-only follow-up only checks the submitted hash and exact expectations", () => {
  expect(transferLookup(sent)).toEqual({
    task: "transfer", tx_hash: hash, address: recipient, signer: from, asset: contract, amount,
  });
  expect(transferLookup({ ...sent, hash: null })).toBeUndefined();
  expect(transferStatus({ ...sent, hash: null }, receipt)).toBe("unresolved");
  for (const patch of [{ chain_id: 1 }, { tx_hash: "0x" + "e".repeat(64) }, { state: "rpc_error" },
    { state: "unsupported_asset" }, { state: "limited" }])
    expect(transferStatus(sent, { ...receipt, ...patch })).toBe("unresolved");
});

test("ERC-20 confirmation needs the right transaction and a single exact Transfer event", () => {
  expect(transferStatus(sent, receipt)).toBe("confirmed");
  for (const patch of [{ sender: recipient }, { destination: recipient }, { value: amount },
    { state: "wrong_asset" }, { movements: [] },
    { movements: [{ ...movement, asset: recipient }, { ...movement, sender: recipient },
      { ...movement, recipient: from }, { ...movement, amount: "0.01" }] }])
    expect(transferStatus(sent, { ...receipt, ...patch })).toBe("mismatch");
});

test("direct AVAX must match value and destination even with an apparently valid movement", () => {
  const native = { ...sent, asset: "AVAX", symbol: "AVAX" };
  const transfer = { ...receipt, asset: "AVAX", value: amount, destination: recipient,
    movements: [{ ...movement, asset: "AVAX", symbol: "AVAX" }] };
  expect(transferStatus(native, transfer)).toBe("confirmed");
  expect(transferStatus(native, { ...transfer, value: "0" })).toBe("mismatch");
  expect(transferStatus(native, { ...transfer, destination: contract })).toBe("mismatch");
});

test("wait for a missing receipt, distinguish a revert from an unrelated transaction", () => {
  for (const state of ["pending", "unknown"])
    expect(transferStatus(sent, { ...receipt, state, success: null })).toBe("checking");
  const reverted = { ...receipt, state: "reverted", success: false, movements: [] };
  expect(transferStatus(sent, reverted)).toBe("reverted");
  expect(transferStatus(sent, { ...reverted, sender: recipient })).toBe("mismatch");
  expect(transferStatus(sent, { ...receipt, success: null })).toBe("unresolved");
});
