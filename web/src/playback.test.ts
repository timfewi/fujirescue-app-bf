import { expect, test } from "bun:test";
import { sampleHash, type Result } from "./data";
import { framesFor, groupsFor, normalizeLookup, previewRanges } from "./playback";

const basic: Result = {
  state: "confirmed",
  agent: "local",
  receipt: null,
  scan: null,
  candidates: [],
  path: null,
  original_state: null,
  retry_after: null,
  extracted: null,
  next_step: "open_receipt",
  trace: [{ action: "network", status: "ok", detail: "43113" }],
};

test("a single hash can be extracted from an explorer URL", () => {
  expect(normalizeLookup(" https://testnet.snowtrace.io/tx/" + sampleHash + "?view=logs ")).toBe(
    sampleHash,
  );
  expect(normalizeLookup(" ALP-42  ")).toBe("ALP-42");
  const mixed = "https://invalid.example/" + sampleHash + "/" + sampleHash;
  expect(normalizeLookup(mixed)).toBe(mixed);
});

test("direct receipts skip the window search", () => {
  const frames = framesFor({
    ...basic,
    receipt: {
      tx_hash: sampleHash,
      block: 62859629,
      sender: "",
      target: null,
      timestamp: 1,
      success: true,
      signed: false,
    },
  });
  expect(frames.map((f) => f.phase)).toEqual(["network", "receipt", "done"]);
  expect(frames[1].title).toBe("#62,859,629");
});

test("probe playback uses the server bounds and keeps a gap distinct from absence", () => {
  const frames = framesFor({
    ...basic,
    state: "partial",
    path: {
      ranges: previewRanges,
      selected: [18],
      blocks: [],
      read: [],
      gap: 18,
      probes: [
        { pivot: 9, left: 10, right: 19, target: 7864, timestamp: 7000 },
        { pivot: 14, left: 15, right: 19, target: 7864, timestamp: 7500 },
        { pivot: 17, left: 18, right: 19, target: 7864, timestamp: 7800 },
        { pivot: 18, left: 18, right: 18, target: 7864, timestamp: 7900 },
      ],
    },
  });
  expect(frames.filter((f) => f.phase === "split").map((f) => f.active?.length)).toEqual([10, 5, 2, 1]);
  expect(groupsFor(frames).map((f) => f.phase)).toEqual(["network", "index", "split", "logs", "done"]);
  expect(frames.at(-2)?.title).toBe("Missing data");
  expect(frames.at(-1)?.title).toBe("Incomplete search");
});
