import type { FundsResult } from "./Funds";

export type AIModel = {
  id: string;
  label: string;
  provider: string;
  agent: "workers_ai" | "openrouter";
};
export type Config = {
  guestbook: string | null;
  openrouter: boolean;
  model: string;
  models?: AIModel[];
};

export function availableModels(config?: Config): AIModel[] {
  if (!config) return [];
  if (config.models) return config.models;
  // Older backends expose a single OpenRouter model.
  return config.openrouter
    ? [{ id: config.model, label: config.model, provider: "OpenRouter", agent: "openrouter" }]
    : [];
}

export function modelFields(model?: AIModel) {
  return {
    use_openrouter: model?.agent === "openrouter",
    use_workers_ai: model?.agent === "workers_ai",
    model: model?.id,
  };
}
export type Evidence = {
  tx_hash: string;
  block: number;
  sender: string;
  target: string | null;
  timestamp: number;
  success: boolean;
  signed: boolean;
  message?: string | null;
};
export type Probe = {
  target: number;
  pivot: number;
  left: number;
  right: number;
  timestamp: number;
};
export type SearchPath = {
  ranges: [number, number][];
  probes: Probe[];
  selected: number[];
  read: number[];
  blocks: number[];
  gap: number | null;
};
export type Result = {
  guidance?: string | null;
  expected_message?: string | null;
  expected_signer?: string | null;
  expected_contract?: string | null;
  requested_hash?: string | null;
  original_receipt?: Evidence | null;
  funds?: FundsResult | null;
  intent?: { lesson: "post" | "deploy" } | null;
  path: SearchPath | null;
  state: string;
  extracted: string | null;
  original_state: string | null;
  retry_after: number | null;
  agent: "local" | AIModel["agent"] | "fallback";
  receipt: Evidence | null;
  next_step: string | null;
  scan: { first: number; last: number; completed: number; total: number; matches: number } | null;
  candidates: string[];
  trace: { action: string; detail: string; status: string }[];
};
export type Step = Result["trace"][number];
export const sampleHash = "0x19bd32b1be2be88bd8a22d4ab302bc34d35765f3f928415bb8c732bc44c9113c";
export const defiExamples = [
  ["Discover DEXes on Fuji", "Compare swaps and staking"],
  ["Swap 0.01 AVAX to USDC", "Compare two exchanges"],
  ["Swap 0.01 AVAX to USDC on LFJ", "Use LFJ (Trader Joe)"],
  ["Swap 0.01 AVAX to USDC via Pangolin", "Use Pangolin"],
  ["Stake 0.01 AVAX", "Estimate your stAVAX shares"],
] as const;

export const examples = () => [
  ["Real Fuji receipt", sampleHash],
  ["Did my guestbook message arrive?", "ALP-42"],
  ["Wrong guestbook", "0x" + "22".repeat(32)],
  ["Two identical messages", "ECHO-09"],
  ["Network unavailable", "GAP-10"],
  ["Wrong message", "0x" + "66".repeat(32), "ALP-42"],
  ["Failed transaction", "0x" + "55".repeat(32)],
];

export function messages(): Record<string, [string, string]> {
  return {
    lesson: [
      "Lesson available",
      "Open the tutorial to review the steps before connecting a wallet.",
    ],
    funds: ["Fuji funds check", "Review the observed amounts and coverage in the report."],
    needs_topic: [
      "Which task?",
      "Ask about wallets, gas fees, transfers, swaps or transaction receipts.",
    ],
    needs_address: [
      "Public address needed",
      "Use Live mode and give one wallet address to check balances.",
    ],
    needs_transfer: [
      "Transfer details needed",
      "In Live mode, add a hash, recipient and asset. Include an amount to compare.",
    ],
    needs_code: [
      "Message needed",
      "The guestbook recorded an entry. What message did you expect to see?",
    ],
    verified: [
      "Entry verified",
      "The receipt shows that the guestbook recorded the exact message you expected.",
    ],
    confirmed: [
      "Transaction confirmed",
      "The transaction succeeded on Fuji. Check the sender and destination in the report.",
    ],
    needs_input: ["One more detail", "Paste a transaction link, ID or public wallet address."],
    needs_contract: [
      "Guestbook needed",
      "The public guestbook address is required to match the entry.",
    ],
    wrong_contract: [
      "Different destination",
      "The transaction went to a different address. Check which guestbook you used.",
    ],
    wrong_signer: ["Different wallet", "The sender does not match the given wallet."],
    wrong_code: ["Different message", "The guestbook recorded a different message."],
    missing_event: [
      "Entry unconfirmed",
      "The receipt doesn’t show a single clear guestbook entry.",
    ],
    ambiguous: [
      "Multiple matches",
      "This message appears more than once. Use the transaction ID from your wallet to tell the entries apart.",
    ],
    partial: ["Incomplete search", "I couldn’t read all the records. The entry may still exist."],
    not_found: [
      "No recent match",
      "The entry may be older than the last 2,000 blocks. Try the transaction ID from your wallet.",
    ],
    pending: [
      "Pending",
      "Fuji has seen the transaction. Wait for confirmation before sending again.",
    ],
    unknown: [
      "Transaction ID not found",
      "Check that your wallet used Fuji. Keep the ID and check again later.",
    ],
    reverted: [
      "Execution failed",
      "Fuji undid the transaction’s changes. The receipt doesn’t say why.",
    ],
    unverified: [
      "Conflicting evidence",
      "The records disagree. Check the original transaction in your wallet before doing anything else.",
    ],
    limited: ["Fuji is busy", "Please wait before checking again."],
    unsupported: ["No guestbook found", "This address returned no guestbook data."],
    rpc_error: [
      "Fuji unavailable",
      "I couldn’t get a reliable answer from Fuji. The result is still unknown.",
    ],
    network_mismatch: [
      "Wrong network",
      "The service responded from a different network. I stopped the check.",
    ],
  };
}

export function tips(): Record<string, string> {
  return {
    ask_address: "Paste a public wallet address in the chat.",
    ask_transfer: "Tell me the expected recipient, asset and amount.",
    ask_topic: "Choose an example question or describe one task.",
    ask_hash: "Copy the transaction ID from your wallet activity.",
    ask_code: "Enter the exact message you expected.",
    ask_contract: "Ask your workshop host for the guestbook address.",
    open_receipt: "Compare the block and sender with your wallet.",
    save_proof: "Save the receipt. No need to post again.",
    check_workshop: "Check the guestbook address and message with your workshop host.",
    narrow_search: "Narrow your search with your public wallet address.",
    try_again: "Wait a moment and retry the read-only check.",
    contact_mentor: "Show the check steps to your workshop host.",
  };
}

export function labels(): Record<string, string> {
  return {
    payload: "Mined call matches preview",
    check_balances: "Read balances",
    balance_block: "Balance snapshot · Block",
    assets: "Balances available",
    funds_outcome: "Funds check",
    activity: "Recent activity · Data API",
    latest: "Inspect newest sent transaction in sample",
    balances_unavailable: "Balance check unavailable",
    receipt_unavailable: "Receipt check unavailable",
    trace_transfer: "Trace transfer",
    first_post: "First transaction lesson",
    first_contract: "Deployment lesson",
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
    fallback: "AI unavailable · local check",
  };
}
