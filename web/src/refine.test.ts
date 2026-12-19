import { expect, test } from "bun:test";
import { parseMessage } from "./chat";
import { refinePrompt } from "./refine";

const refine = (draft: string) => refinePrompt(draft, undefined, new AbortController().signal);

test("local refinement keeps the exact transfer details", async () => {
  const draft = "send 0.125 AVAX to 0x" + "Ab".repeat(20);
  expect(parseMessage(await refine(draft), "auto", [])).toEqual(parseMessage(draft, "auto", []));
});

test("swap, staking and contract drafts keep their exact syntax", async () => {
  for (const draft of [
    "Swap 0.1 AVAX to USDC",
    "Stake 1 AVAX",
    "call 0x" + "12".repeat(20) + " set(uint256) [1]",
  ]) {
    expect(await refine(draft)).toBe(draft);
  }
});

test("local refinement preserves identifiers, definitions and German wallet questions", async () => {
  const hash = "0x" + "ab".repeat(32);
  expect(parseMessage(await refine(hash), "auto", [])).toMatchObject({
    task: "receipt",
    tx_hash: hash,
  });
  expect(parseMessage(await refine("what is gas?"), "auto", [])).toMatchObject({ topic: "fee" });
  expect(await refine("Kontostand")).toBe("Kontostand");
});

test("refinement edits only the wording of the original request", async () => {
  expect(await refine("wie hoch ist mein Guthaben")).toBe("Wie hoch ist mein Guthaben?");
  expect(await refine("what’s my balance")).toBe("What is my balance?");
  expect(await refine("tx failed")).toBe("Tx failed");
  expect(await refine('Check "ALP-42"')).toBe('Check "ALP-42"');
  expect(await refine("0x" + "Ab".repeat(20))).toBe("0x" + "Ab".repeat(20));
});
