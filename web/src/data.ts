export type Config = { guestbook: string | null; grok: boolean; model: string };
export type Inquiry = {
  mode: "live" | "demo";
  question: string;
  input: string;
  guestbook: string;
  signer: string;
};
export type Evidence = {
  tx_hash: string;
  block: number;
  sender: string;
  target: string | null;
  timestamp: number;
  success: boolean;
  signed: boolean;
};
export type Probe = { target: number; pivot: number; left: number; right: number; timestamp: number };
export type SearchPath = {
  ranges: [number, number][];
  probes: Probe[];
  selected: number[];
  read: number[];
  blocks: number[];
  gap: number | null;
};
export type Result = {
  path: SearchPath | null;
  state: string;
  extracted: string | null;
  original_state: string | null;
  retry_after: number | null;
  agent: "local" | "grok" | "fallback";
  receipt: Evidence | null;
  next_step: string;
  scan: { first: number; last: number; completed: number; total: number; matches: number } | null;
  candidates: string[];
  trace: { action: string; detail: string; status: string }[];
};
export const initial: Inquiry = { mode: "live", question: "", input: "", guestbook: "", signer: "" };
export const sampleHash = "0x19bd32b1be2be88bd8a22d4ab302bc34d35765f3f928415bb8c732bc44c9113c";
export const examples = () => [
  ["Real Fuji receipt", sampleHash, "Did this transaction succeed?"],
  ["Missing link", "ALP-42", "I see my entry. Do I have to sign again?"],
  ["Wrong contract", "0x" + "22".repeat(32), "Did I use the right guestbook?"],
  ["Duplicate code", "ECHO-09", "Which of the two entries is mine?"],
  ["RPC outage", "GAP-10", "Is the search complete?"],
  ["Reverted", "0x" + "55".repeat(32), "Why can't I see my entry?"],
];

export function messages(): Record<string, [string, string]> {
  return {
    verified: ["Entry verified", "The receipt contains a matching Signed event from the guestbook."],
    confirmed: [
      "Transaction confirmed",
      "The transaction succeeded on Fuji. No guestbook was checked.",
    ],
    needs_input: ["One more detail", "Enter a public transaction hash or exercise code to begin."],
    needs_contract: [
      "Guestbook needed",
      "The public guestbook address is required to match the entry.",
    ],
    wrong_contract: [
      "Different destination",
      "The transaction succeeded at a different address. It doesn't prove this entry.",
    ],
    wrong_signer: ["Different wallet", "The sender does not match the given wallet."],
    wrong_code: ["Different exercise code", "The guestbook recorded a different message."],
    missing_event: ["Missing event", "The receipt lacks a unique guestbook Signed event."],
    ambiguous: [
      "Multiple matches",
      "This code appears more than once. Check your wallet's hash separately.",
    ],
    partial: [
      "Incomplete search",
      "Some blocks could not be read. A missing match does not prove a failure.",
    ],
    not_found: [
      "No recent match",
      "The entry may be older than the search window of up to 2,000 blocks.",
    ],
    pending: ["Pending", "The transaction is known but has no block yet."],
    unknown: ["Hash not found", "Fuji does not know this hash yet. Check the network in your wallet."],
    reverted: ["Execution failed", "The receipt indicates a failure. The changes were reverted."],
    unverified: ["Conflicting evidence", "Block, event and receipt cannot be reconciled."],
    limited: ["Fuji rate limit", "The public endpoint asked us to wait."],
    unsupported: ["No guestbook found", "This address returned no guestbook data."],
    rpc_error: [
      "Fuji unavailable",
      "The RPC could not provide a reliable response. Status is unknown.",
    ],
    network_mismatch: ["Wrong network", "The endpoint is not on Fuji."],
  };
}

export function tips(): Record<string, string> {
  return {
    ask_hash: "Copy the public hash from your wallet activity.",
    ask_code: "Enter the exact code from your exercise.",
    ask_contract: "Ask the facilitator for the contract address.",
    open_receipt: "Compare the block and sender with your wallet.",
    save_proof: "Save the receipt. No need to sign again.",
    check_workshop: "Check the address and code with the workshop team.",
    narrow_search: "Narrow your search with your public wallet address.",
    try_again: "Wait a moment and retry the read-only check.",
    contact_mentor: "Show the trace to your mentor.",
  };
}

export function labels(): Record<string, string> {
  return {
    network: "Chain ID",
    rpc: "RPC request",
    block: "Block check",
    receipt: "Receipt · Block",
    inspect_receipt: "Inspect hash",
    find_entry: "Find entry",
    windows: "100-block windows",
    matches: "Matching entries",
    contract: "Target contract",
    signer: "Check wallet",
    extract_entry: "Message copied from question",
    guestbook: "Guestbook entries",
    limited: "Wait in seconds",
    event: "Signed event",
    clarify: "Ask for details",
    retry_code: "Switch to code search",
    fallback: "Grok unavailable · local check",
  };
}
