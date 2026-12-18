import { expect, test } from "bun:test";
import { demoQuery } from "./chat";
import { examples } from "./data";
import { offlineDemo } from "./investigationClient";

test("each built-in demo has its own receipt evidence and replay", () => {
  const states = examples()
    .slice(1)
    .map((_, index) => {
      const sample = offlineDemo(demoQuery(index + 1));
      expect(sample?.trace.length).toBeGreaterThan(1);
      return sample?.state;
    });
  expect(states).toEqual([
    "verified",
    "wrong_contract",
    "ambiguous",
    "partial",
    "wrong_code",
    "reverted",
  ]);
});

test("never substitute a sample for a live or more specific lookup", () => {
  const sample = demoQuery(1);
  expect(offlineDemo(demoQuery(0))).toBeUndefined();
  expect(offlineDemo({ ...sample, mode: "live" })).toBeUndefined();
  expect(offlineDemo({ ...sample, mode: undefined })).toBeUndefined();
  expect(offlineDemo({ ...sample, code: "ALP-42 " })).toBeUndefined();
  expect(offlineDemo({ ...sample, signer: "0x" + "a".repeat(40) })).toBeUndefined();
  expect(offlineDemo({ ...sample, question: "Check another entry" })).toBeUndefined();
  expect(offlineDemo({ ...sample, tx_hash: "0x" + "b".repeat(64) })).toBeUndefined();
});
