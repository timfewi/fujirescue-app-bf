import { expect, test } from "bun:test";
import { match } from "../cloudflare/matcher.js";
import results from "../web/src/demoResults.json";

test("the public matcher covers the six synthetic receipt states", () => {
  const cases = [
    "Did my guestbook message arrive?",
    "wrong contract",
    "two identical entries",
    "missing receipt",
    "wrong message",
    "why did my transaction fail?",
  ];
  expect(cases.map(match)).toEqual(results.map((result) => result.state));
});

test("unknown questions and identifiers do not get simulated verdicts", () => {
  for (const input of [
    "",
    "wrong",
    "how do wallets work?",
    "0xaaaaaa failed",
    "private key",
    "message@example.org",
  ]) {
    expect(match(input)).toBeUndefined();
  }
});
