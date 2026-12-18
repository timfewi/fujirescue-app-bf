import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Report } from "./Report";
import { sampleHash, type Result } from "./data";

const hash = sampleHash;
const base: Result = {
  state: "pending",
  receipt: null,
  requested_hash: hash,
  path: null,
  original_state: null,
  extracted: null,
  retry_after: null,
  agent: "local",
  next_step: "try_again",
  scan: null,
  candidates: [],
  trace: [],
};

function report(result: Result, demo = false) {
  return renderToStaticMarkup(<Report result={result} demo={demo} inspect={() => {}} />);
}

test("pending hash stays available for read-only inspection", () => {
  const view = report(base);
  expect(view).toContain("Pending");
  expect(view).toContain("c-chain/tx/" + hash);
  expect(view).toContain("retry the read-only check");
  expect(view).not.toContain("verdict success");
  expect(report(base, true)).not.toContain("c-chain/tx/");
});

test("successful execution and a mismatched untrusted message remain distinct", () => {
  const view = report({
    ...base,
    state: "wrong_code",
    expected_message: " ALP-42 ",
    next_step: "check_workshop",
    receipt: {
      tx_hash: hash,
      sender: "0x" + "12".repeat(20),
      target: "0x" + "34".repeat(20),
      timestamp: 123,
      block: 42,
      success: true,
      signed: false,
      message: "<img src=x>",
    },
  });
  expect(view).toContain("Succeeded");
  expect(view).toContain(" ALP-42 ");
  expect(view).toContain("&lt;img src=x&gt;");
  expect(view).not.toContain("verdict success");
  expect(view).not.toContain("<img");
});
