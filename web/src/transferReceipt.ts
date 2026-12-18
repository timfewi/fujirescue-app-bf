import { fujiId } from "./wallet";
import type { Query } from "./chat";
import type { FundsResult } from "./Funds";

export type TransferStatus = "checking" | "confirmed" | "reverted" | "mismatch" | "unresolved" | "saved";
export type SentTransfer = {
  from: string;
  recipient: string;
  asset: string;
  symbol: string;
  amount: string;
  hash: string | null;
  status: TransferStatus;
};

export function transferLookup(sent: SentTransfer): Query | undefined {
  if (!sent.hash) return;
  return {
    task: "transfer", tx_hash: sent.hash, address: sent.recipient, signer: sent.from,
    asset: sent.asset, amount: sent.amount,
  };
}

export async function checkSentTransfer(sent: SentTransfer, signal: AbortSignal): Promise<TransferStatus> {
  const lookup = transferLookup(sent);
  if (!lookup) return "unresolved";
  const { task: _, signer: _signer, ...body } = lookup;
  const response = await fetch("/api/transfer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) return "unresolved";
  return transferStatus(sent, await response.json());
}

// Require one matching movement from the original account, even after a wallet switch.
type Expectations = Pick<SentTransfer, "hash" | "from" | "recipient" | "amount" | "asset">;
export function transferStatus(sent: Expectations, data: FundsResult): TransferStatus {
  if (!sent.hash || data.kind !== "transfer" || data.chain_id !== fujiId ||
      data.tx_hash?.toLowerCase() !== sent.hash.toLowerCase()) return "unresolved";
  if (data.state === "pending" || data.state === "unknown" && data.success === null) return "checking";
  if (["limited", "rpc_error", "network_mismatch", "config_error", "unsupported_asset", "invalid_amount"]
    .includes(data.state)) return "unresolved";

  const native = sent.asset === "AVAX";
  const from = sent.from.toLowerCase();
  const to = sent.recipient.toLowerCase();
  const asset = sent.asset.toLowerCase();
  const transaction = data.sender?.toLowerCase() === from &&
    data.destination?.toLowerCase() === (native ? to : asset) &&
    data.value === (native ? sent.amount : "0");
  if (data.state === "reverted" && data.success === false) return transaction ? "reverted" : "mismatch";
  if (data.success !== true) return "unresolved";
  const exact = transaction && data.state === "matched" &&
    data.movements.some(m => m.asset.toLowerCase() === asset &&
      m.sender.toLowerCase() === from && m.recipient.toLowerCase() === to && m.amount === sent.amount);
  return exact ? "confirmed" : "mismatch";
}

const storageKey = "fuji-rescue.transfer";

// Keep only public receipt inputs for this tab, never calldata or a signing session.
// Restoring an interrupted attempt cannot request a signature or initiate a lookup.
export function saveTransfer(sent?: SentTransfer) {
  try {
    if (!sent) sessionStorage.removeItem(storageKey);
    else {
      const { from, recipient, asset, symbol, amount, hash } = sent;
      sessionStorage.setItem(storageKey, JSON.stringify({ from, recipient, asset, symbol, amount, hash }));
    }
  } catch {
    // In-memory tracking still works if browser storage is disabled.
  }
}

export function loadTransfer(): SentTransfer | undefined {
  try {
    const { from, recipient, asset, symbol, amount, hash } = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    const address = (s: unknown) => typeof s === "string" && /^0x[\da-f]{40}$/i.test(s);
    if (address(from) && address(recipient) && (asset === "AVAX" || address(asset)) &&
        typeof symbol === "string" && symbol.length > 0 && symbol.length <= 24 &&
        (asset !== "AVAX" || symbol === "AVAX") &&
        typeof amount === "string" && amount.length <= 260 && /^\d+(\.\d+)?$/.test(amount) &&
        (hash === null || typeof hash === "string" && /^0x[\da-f]{64}$/i.test(hash))) {
      return { from, recipient, asset, symbol, amount, hash, status: hash ? "saved" : "unresolved" };
    }
  } catch {
    // The tab has no usable record.
  }
}
