import { afterEach, expect, setSystemTime, test } from "bun:test";
import { keccak256, type Hex } from "viem";
import {
  artifact,
  build,
  readiness,
  revalidate,
  simulate,
  transactionFor,
  verifyDeployment,
  type Intent,
} from "./contracts";
import pinned from "../../contracts/Guestbook.json";

const sender = "0x" + "11".repeat(20);
const address = "0x" + "22".repeat(20);
const hash = "0x" + "33".repeat(32);
const deploy = { kind: "deploy", sender } as const;
const target = {
  status: "ready", chain: 43113, address, block: 1, total: "0", detail: "OK",
  runtime_hash: artifact.runtimeHash,
};
const quote = {
  chain: 43113, block: 2, gas: 200000, gas_price: "1000000000",
  balance: "1000000000000000000", sender, data_hash: artifact.creationHash,
};

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
  setSystemTime();
});

function fixture(data: object) {
  globalThis.fetch = Object.assign(async () => Response.json(data), { preconnect: original.preconnect });
}

async function post(message = "ALP-42") {
  fixture(target);
  return { kind: "sign" as const, sender, target: await readiness(), message };
}

test("sign(string) matches Python ABI bytes and preserves exact UTF-8 through decoding", async () => {
  const intent = await post();
  const data = "0x79d6348d" + "20".padStart(64, "0") + "6".padStart(64, "0") +
    "414c502d3432".padEnd(64, "0");
  expect(build(intent)).toEqual({ from: sender, to: address, value: "0x0", data: data as Hex });
  for (const message of ["🚀".repeat(70), "a".repeat(280), " Ａ\t\n", "\uFEFFx", "e\u0301"]) {
    expect(() => build({ ...intent, message })).not.toThrow();
  }
  for (const message of ["", "🚀".repeat(70) + "a", "a".repeat(281), "\ud800"]) {
    expect(() => build({ ...intent, message })).toThrow();
  }
});

test("copies, extra data, token approvals, nonzero value and arbitrary targets are rejected", async () => {
  const intent = await post();
  for (const edit of [
    { target: { ...intent.target, address: sender } }, { data: "0x" }, { method: "approve" },
    { to: address }, { value: "0x1" }, { sender: "bad" }, { chainId: 1 },
  ]) {
    expect(() => build({ ...intent, ...edit } as Intent)).toThrow();
  }
  fixture({ ...target, chain: 1 });
  expect((await readiness()).status).toBe("unavailable");
  fixture({ ...target, runtime_hash: hash });
  expect((await readiness()).status).toBe("unavailable");
});

test("deploy uses only pinned creation bytes with no destination", () => {
  const tx = build(deploy);
  expect(tx).toEqual({ from: sender, value: "0x0", data: pinned.creationBytecode as Hex });
  expect(keccak256(tx.data)).toBe(artifact.creationHash as Hex);
  expect(() => build({ ...deploy, to: address } as Intent)).toThrow();
  const saved = pinned.creationBytecode;
  try {
    pinned.creationBytecode = "0x00";
    expect(() => build(deploy)).toThrow();
  } finally {
    pinned.creationBytecode = saved;
  }
});

test("only a matching deployment check yields a selectable target for its deployer", async () => {
  fixture({ ...target, hash, sender });
  const result = await verifyDeployment(hash, sender);
  expect(result.status).toBe("ready");
  const intent = { kind: "sign", sender, target: result, message: "ALP-42" } as const;
  expect(build(intent).to).toBe(address);
  expect(() => build({ ...intent, sender: address })).toThrow();
  fixture({ ...target, hash, sender: address });
  expect((await verifyDeployment(hash, sender)).status).toBe("unresolved");
});

test("simulation binds the exact call, rejects edited or expired previews", async () => {
  const intent = await post();
  const tx = build(intent);
  fixture({ ...quote, address, data_hash: keccak256(tx.data) });
  const preview = await simulate(intent);
  expect(preview.fee).toBe("0.0002");
  expect(preview.balance).toBe("1");
  expect(transactionFor(preview, intent)).toEqual(tx);
  expect(() => transactionFor({ ...preview, fee: "0" }, intent)).toThrow();
  expect(() => transactionFor(preview, { ...intent, message: "ALP-24" })).toThrow();
  expect(() => transactionFor(preview, { ...intent, sender: address })).toThrow();
  expect(() => transactionFor(preview, deploy)).toThrow();
  setSystemTime(new Date(preview.expiresAt));
  expect(() => transactionFor(preview, intent)).toThrow();
});

test("preflight blocks incomplete checks and requires fresh review if fees increase", async () => {
  for (const edit of [
    { data_hash: hash }, { address }, { sender: address }, { chain: 1 },
    { block: null }, { gas_price: "0" }, { gas: -1 }, { balance: "2" }, { balance: 2 },
  ]) {
    fixture({ ...quote, ...edit });
    await expect(simulate(deploy)).rejects.toThrow();
  }
  fixture(quote);
  const preview = await simulate(deploy);
  await revalidate(preview, deploy);
  fixture({ ...quote, gas_price: "1000000001" });
  await expect(revalidate(preview, deploy)).rejects.toThrow("fee increased");
  fixture({ ...quote, block: 1 });
  await expect(revalidate(preview, deploy)).rejects.toThrow("expired");
});
