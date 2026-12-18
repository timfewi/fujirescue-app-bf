import {
  decodeFunctionData,
  encodeFunctionData,
  formatEther,
  keccak256,
  stringToHex,
  type Abi,
  type Hex,
} from "viem";
import pinned from "../../contracts/Guestbook.json";
import source from "../../contracts/Guestbook.sol?raw";

const { sourceUrl, sourceHash, compiler, settings, creationHash, runtimeHash } = pinned;
export const artifact = Object.freeze({ source, sourceUrl, compiler, settings, creationHash, runtimeHash });
const abi = pinned.abi as Abi;
const chain = 43113;
const stale = "Preview changed or expired. Run the simulation again.";
const unavailable = "Fuji checks are unavailable or incomplete. Check again later.";

type Evidence = { detail: string; address?: string; total?: string; block?: number };
export type Readiness = Evidence & { status: "ready" | "misconfigured" | "unavailable" };
export type Deployment = Evidence & {
  hash: string;
  sender: string;
  retry?: boolean;
  status: "ready" | "pending" | "reverted" | "unresolved";
};
export type Intent =
  | { kind: "sign"; sender: string; message: string; target: Readiness | Deployment }
  | { kind: "deploy"; sender: string };
export type Transaction = Readonly<{ from: string; to?: string; data: Hex; value: "0x0" }>;
export type Preview = Readonly<{
  tx: Transaction;
  block: number;
  fee: string;
  balance: string;
  expiresAt: number;
  gas: number;
}>;

// Copies from a search result, model output or tab storage cannot stand in for live checks.
const ready = new WeakSet<Readiness | Deployment>();
const quotes = new WeakMap<Preview, bigint>();

function address(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-f]{40}$/i.test(value) && BigInt(value) !== 0n;
}

function amount(value: unknown): value is string {
  return typeof value === "string" && /^(0|[1-9][0-9]{0,77})$/.test(value);
}

async function request(path: string, input?: object, signal?: AbortSignal) {
  const response = await fetch("/api/contracts/" + path, {
    ...(input && {
      method: "POST",
      body: JSON.stringify(input),
      headers: { "Content-Type": "application/json" },
    }),
    signal: signal ?? AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(typeof result?.detail === "string" ? result.detail : unavailable);
  if (result?.chain !== chain) throw Error(unavailable);
  return result;
}

function validateTarget(result: Evidence & { status: string; runtime_hash?: string }) {
  if (
    !address(result.address) || result.runtime_hash !== runtimeHash || !amount(result.total) ||
    !Number.isSafeInteger(result.block) || result.block! < 0
  ) throw Error(unavailable);
  ready.add(Object.freeze(result as Readiness | Deployment));
}

export async function readiness(): Promise<Readiness> {
  try {
    const result = await request("readiness");
    if (result.status === "ready") validateTarget(result);
    else if (!["misconfigured", "unavailable"].includes(result.status)) throw Error(unavailable);
    return result;
  } catch {
    return { status: "unavailable", detail: unavailable };
  }
}

export async function verifyDeployment(hash: string, sender: string, signal?: AbortSignal): Promise<Deployment> {
  const unresolved: Deployment = { hash, sender, status: "unresolved", detail: unavailable };
  if (!/^0x[0-9a-f]{64}$/i.test(hash) || !address(sender)) return unresolved;
  try {
    const result = await request("verify", { hash, sender }, signal);
    if (result.hash !== hash || result.sender !== sender) return unresolved;
    if (result.status === "ready") validateTarget(result);
    else if (!["pending", "reverted", "unresolved"].includes(result.status)) return unresolved;
    return result;
  } catch {
    return unresolved;
  }
}

// Only exact, reviewed inputs cross the builder boundary. Neither path accepts raw bytes.
export function build(intent: Intent): Transaction {
  const from = intent.sender;
  if (!address(from)) throw Error("Connect a Fuji test account.");
  const keys = Object.keys(intent).sort().join(",");
  if (intent.kind === "deploy" && keys === "kind,sender") {
    const data = pinned.creationBytecode as Hex;
    if (keccak256(data) !== creationHash || keccak256(stringToHex(source)) !== sourceHash) {
      throw Error("The template differs from the reviewed build.");
    }
    return Object.freeze({ from, data, value: "0x0" });
  }
  if (intent.kind !== "sign" || keys !== "kind,message,sender,target") {
    throw Error("Only a reviewed guestbook action is supported.");
  }
  const { message, target } = intent;
  if (
    !ready.has(target) || target.status !== "ready" || !address(target.address) ||
    ("sender" in target && target.sender.toLowerCase() !== from.toLowerCase())
  ) throw Error("Choose a verified Fuji guestbook for this account.");
  if (typeof message !== "string" || !message || new TextEncoder().encode(message).length > 280) {
    throw Error("Use 1–280 UTF-8 bytes. An emoji can take several bytes.");
  }
  const data = encodeFunctionData({ abi, functionName: "sign", args: [message] });
  const decoded = decodeFunctionData({ abi, data });
  if (!data.startsWith("0x79d6348d") || decoded.functionName !== "sign" || decoded.args?.[0] !== message) {
    throw Error("The public message did not round-trip as UTF-8.");
  }
  return Object.freeze({ from, to: target.address, data, value: "0x0" });
}

export async function simulate(intent: Intent): Promise<Preview> {
  const tx = build(intent);
  const started = Date.now();
  const result = await request("simulate", {
    kind: intent.kind,
    sender: tx.from,
    ...(intent.kind === "sign" && {
      message: intent.message,
      deployment_hash: "hash" in intent.target ? intent.target.hash : undefined,
    }),
  });
  const { block, gas, gas_price, balance } = result;
  if (
    result.sender !== tx.from || result.address !== tx.to || result.data_hash !== keccak256(tx.data) ||
    !Number.isSafeInteger(block) || block < 0 || !Number.isSafeInteger(gas) || gas < 21000 ||
    !amount(gas_price) || gas_price === "0" || !amount(balance)
  ) throw Error(unavailable);
  const fee = BigInt(gas) * BigInt(gas_price);
  if (fee > BigInt(balance)) throw Error("Get more test AVAX on Fuji to cover the estimated fee.");
  const preview = Object.freeze({
    tx, block, gas, fee: formatEther(fee), balance: formatEther(BigInt(balance)), expiresAt: started + 60000,
  });
  quotes.set(preview, fee);
  transactionFor(preview, intent);
  return preview;
}

export function transactionFor(preview: Preview, intent: Intent): Transaction {
  if (!quotes.has(preview) || Date.now() >= preview.expiresAt) throw Error(stale);
  const tx = build(intent);
  const reviewed = preview.tx;
  if (
    tx.from !== reviewed.from || tx.to !== reviewed.to ||
    tx.data !== reviewed.data || tx.value !== reviewed.value
  ) throw Error(stale);
  return tx;
}

// A fresh quote can reduce the fee. Any increase needs a new review.
export async function revalidate(preview: Preview, intent: Intent) {
  transactionFor(preview, intent);
  const latest = await simulate(intent);
  transactionFor(preview, intent);
  if (latest.block < preview.block) throw Error(stale);
  if (quotes.get(latest)! > quotes.get(preview)!) {
    throw Error("Estimated fee increased. Review a new simulation.");
  }
}
