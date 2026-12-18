import {
  revalidate,
  transactionFor,
  verifyDeployment,
  type Deployment,
  type Intent,
  type Preview,
} from "./contracts";
import { messages, type Result } from "./data";
import { firstAccount, fujiId, type Session } from "./wallet";

export type Review = { preview: Preview; intent: Intent; session: Session };
export type Attempt = { sender: string; hash: string } & (
  { kind: "deploy" } | { kind: "sign"; guestbook: string; message: string }
);

const hashPattern = /^0x[0-9a-f]{64}$/i;
const addressPattern = /^0x[0-9a-f]{40}$/i;
const used = new WeakSet<Preview>();
type Approval =
  | { state: "blocked"; reason: string }
  | { state: "cancelled" }
  | { state: "submitted" | "uncertain"; attempt: Attempt };

// Consume the preview synchronously, including on rejection or an RPC failure.
// An ambiguous response can mean the wallet already sent the transaction.
export async function approve(
  { session, preview, intent }: Review,
  demo: boolean,
  current: () => boolean,
  onPrompt: (attempt: Attempt) => void,
): Promise<Approval> {
  const { provider, account, chain } = session;
  const blocked = {
    state: "blocked",
    reason: "Wallet or preview changed. Check your details.",
  } as const;
  if (demo || chain !== fujiId || account !== intent.sender || !current() || used.has(preview)) {
    return blocked;
  }
  used.add(preview);
  try {
    await revalidate(preview, intent);
    if (!current()) return blocked;
  } catch (error) {
    return {
      state: "blocked",
      reason: error instanceof Error ? error.message : "Simulation unavailable.",
    };
  }

  let tx;
  try {
    const [accounts, network] = await Promise.all([
      provider.request({ method: "eth_accounts" }),
      provider.request({ method: "eth_chainId" }),
    ]);
    if (
      firstAccount(accounts)?.toLowerCase() !== account.toLowerCase() ||
      typeof network !== "string" ||
      !/^0x[a-f0-9]+$/i.test(network) ||
      Number(network) !== fujiId ||
      !current()
    )
      return blocked;
    tx = transactionFor(preview, intent);
  } catch {
    return blocked;
  }

  const attempt: Attempt =
    intent.kind === "sign"
      ? { kind: "sign", sender: account, guestbook: tx.to!, message: intent.message, hash: "" }
      : { kind: "deploy", sender: account, hash: "" };
  onPrompt(attempt);
  try {
    const hash = await provider.request({
      method: "eth_sendTransaction",
      params: [{ ...tx, chainId: "0x" + fujiId.toString(16) }],
    });
    if (typeof hash === "string" && hashPattern.test(hash)) {
      return { state: "submitted", attempt: { ...attempt, hash } };
    }
  } catch (error) {
    if ((error as { code?: number })?.code === 4001) return { state: "cancelled" };
  }
  return { state: "uncertain", attempt };
}

// Keep public receipt inputs across a reload of this tab. The saved record
// can only trigger a manual read, never reconstruct a preview or a send.
const storageKey = (kind: Attempt["kind"]) => "fuji-rescue." + kind;
export function saveAttempt(kind: Attempt["kind"], attempt?: Attempt) {
  try {
    if (attempt) sessionStorage.setItem(storageKey(kind), JSON.stringify(attempt));
    else sessionStorage.removeItem(storageKey(kind));
  } catch {
    // The in-memory record is still available in restricted browsers.
  }
}

export function loadAttempt(kind: Attempt["kind"]): Attempt | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(kind)) ?? "null");
    if (
      value?.kind !== kind ||
      typeof value.sender !== "string" ||
      typeof value.hash !== "string" ||
      !addressPattern.test(value.sender) ||
      (value.hash !== "" && !hashPattern.test(value.hash))
    )
      return;
    if (
      kind === "sign" &&
      (typeof value.guestbook !== "string" ||
        !addressPattern.test(value.guestbook) ||
        typeof value.message !== "string" ||
        !value.message ||
        new TextEncoder().encode(value.message).length > 280)
    )
      return;
    return value;
  } catch {
    return;
  }
}

export type Check =
  | { state: "confirmed"; block: number; deployment?: Deployment }
  | { state: "reverted" | "pending" | "unresolved"; detail: string; retry?: boolean };

export async function checkAttempt(attempt: Attempt, signal?: AbortSignal): Promise<Check> {
  const { sender, hash } = attempt;
  const unresolved = {
    state: "unresolved",
    detail: "No matching proof yet. Check your wallet activity.",
  } as const;
  if (!hashPattern.test(hash) || !addressPattern.test(sender)) return unresolved;
  try {
    if (attempt.kind === "deploy") {
      const result = await verifyDeployment(hash, sender, signal);
      if (result.status === "ready") {
        if (
          !result.address ||
          !addressPattern.test(result.address) ||
          result.block == null ||
          result.hash.toLowerCase() !== hash.toLowerCase()
        )
          return unresolved;
        return { state: "confirmed", block: result.block, deployment: result };
      }
      return { state: result.status, detail: result.detail, retry: result.retry };
    }
    const response = await fetch("/api/verify-post", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_hash: hash,
        signer: sender,
        guestbook: attempt.guestbook,
        code: attempt.message,
      }),
      signal: signal ?? AbortSignal.timeout(30000),
    });
    if (!response.ok) return unresolved;
    const { state, receipt }: Result = await response.json();
    if (state === "pending") return { state, detail: "No mined receipt yet. Check again later." };
    if (state === "unknown") return { ...unresolved, retry: true };
    if (
      !receipt ||
      receipt.tx_hash.toLowerCase() !== hash.toLowerCase() ||
      !Number.isSafeInteger(receipt.block) ||
      receipt.block < 0 ||
      receipt.sender.toLowerCase() !== sender.toLowerCase() ||
      receipt.target?.toLowerCase() !== attempt.guestbook.toLowerCase()
    )
      return unresolved;
    if (state === "reverted" && receipt.success === false) {
      return { state, detail: "Execution failed. The receipt alone cannot tell us why." };
    }
    if (state === "verified") {
      if (
        receipt.signed !== true ||
        receipt.success !== true ||
        receipt.message !== attempt.message
      )
        return unresolved;
      return { state: "confirmed", block: receipt.block };
    }
    return { state: "unresolved", detail: messages()[state]?.[1] ?? unresolved.detail };
  } catch {
    return {
      ...unresolved,
      detail: "Fuji verification is unavailable. Keep the hash and check again later.",
    };
  }
}
