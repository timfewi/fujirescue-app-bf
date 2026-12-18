import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Lesson } from "./Lesson";
import { artifact } from "./contracts";
import { saveAttempt } from "./walletReview";
import type { WalletState } from "./MetaMask";

const wallet: WalletState = {
  account: undefined,
  chain: undefined,
  pending: false,
  notice: "missing",
  isCurrent: () => false,
  connect: () => undefined,
  switchNetwork: () => undefined,
  disconnect: () => undefined,
};

function render(mode: "post" | "deploy", demo = false) {
  return renderToStaticMarkup(
    <Lesson
      mode={mode}
      demo={demo}
      wallet={wallet}
      rescue={() => {}}
      requestInput={() => {}}
      selectPost={() => {}}
    />,
  );
}

test("missing wallet permits read-only rescue and template inspection, demo mode blocks writes", () => {
  const post = render("post");
  expect(post).toContain("MetaMask not detected");
  expect(post).toContain("Write a public message");
  expect(post).not.toContain("<textarea");
  expect(post).toContain("Check your transaction ID or message");
  expect(post).toContain("Get test AVAX");
  expect(post).not.toContain("Review in MetaMask");
  const deploy = render("deploy");
  for (const field of [
    artifact.compiler,
    artifact.creationHash,
    artifact.runtimeHash,
    artifact.sourceUrl,
  ]) {
    expect(deploy).toContain(field);
  }
  expect(render("deploy", true)).not.toContain("<button");
});

test("reloading a submitted or uncertain attempt only offers read-only follow-up", () => {
  const records = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: records.get.bind(records), setItem: records.set.bind(records) },
  });
  try {
    const sender = "0x" + "12".repeat(20);
    const guestbook = "0x" + "34".repeat(20);
    const hash = "0x" + "56".repeat(32);
    saveAttempt("sign", { kind: "sign", sender, guestbook, hash, message: "<a>public</a>" });
    const post = render("post");
    for (const text of [hash, "&lt;a&gt;public", "Check status", "Find my entry in chat"]) {
      expect(post).toContain(text);
    }
    expect(post).not.toContain("Preview message and fee");
    saveAttempt("deploy", { kind: "deploy", sender, hash: "" });
    const deployment = render("deploy");
    expect(deployment).toContain("Submission uncertain");
    expect(deployment).toContain("Add transaction ID");
    expect(deployment).not.toContain("<input");
    expect(deployment).not.toContain("Preview setup fee");
  } finally {
    Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
