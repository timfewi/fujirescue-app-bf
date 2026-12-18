import { examples, messages, type Result, type Step } from "./data";
import type { Discovery, FundsResult, Token } from "./Funds";
import { sendRequest, type SendDraft } from "./sendRequest";
import { transferStatus, type SentTransfer } from "./transferReceipt";
import { numberText } from "./playback";
import { parseDraft, type Draft } from "./walletActions";

export type Agent = "auto" | "receipt" | "funds" | "post" | "deploy";
export type Task = Agent | "transfer" | "discover" | "health";
export type Query = {
  task: Task;
  question?: string;
  mode?: "demo" | "live";
  tx_hash?: string;
  guestbook?: string;
  code?: string;
  signer?: string;
  address?: string;
  asset?: string;
  amount?: string;
  reviewed?: boolean;
};

export const prompts = {
  lookup:
    "Open the transaction in your wallet’s activity. Paste its link or ID (called a hash), or share a public wallet address to find recent transactions on Fuji.",
  code: "What was the exact guestbook message? Include every space. This only searches for an entry.",
  guestbook: "Which guestbook should I search? Ask the workshop host for its public address. It starts with 0x and is different from your wallet address.",
  signer: "Which account sent it? Paste the sender’s public wallet address or the transaction ID.",
  address: "Copy the public address under the account name in your wallet and paste it here. It starts with 0x. You can leave your wallet disconnected.",
  recipient: "Who should have received the transfer? Paste their public wallet address, starting with 0x.",
  hash: "Open the transfer in your wallet’s activity. Copy its link or transaction ID (called a hash) and paste it here.",
  asset:
    "What did you expect to receive? Pick a token below or enter an amount and name, like 0.1 AVAX. You can also paste the token’s contract address.",
  amount: "What amount did you expect? Send a number like 0.25.",
};
export type Detail = keyof typeof prompts;
export const replyLabels: Record<Detail, string> = {
  lookup: "Transaction link, ID or public wallet address",
  code: "Exact guestbook message, including spaces",
  guestbook: "Guestbook address (0x…)",
  signer: "Sender’s public address or transaction ID",
  address: "Public wallet address (0x…)",
  recipient: "Recipient’s public address (0x…)",
  hash: "Transfer link or transaction ID",
  asset: "Token name or address, for example AVAX",
  amount: "Amount, for example 0.25",
};
export type Answer = {
  query: Query;
  text: string;
  action?: string;
  draft?: Draft;
  topic?: keyof typeof basics;
  next?: Detail;
  result?: Result;
  discovery?: Discovery;
  health?: Health;
  failed?: boolean;
  outgoing?: SendDraft;
  sent?: SentTransfer;
};

export type Health = {
  chain?: number;
  balance?: Extract<FundsResult, { kind: "balance" }>;
  sample?: Discovery;
  latest?: Query;
  receipt?: Result;
  steps: Step[];
};

export type Memory = { address?: string; check?: Query };

// Keep only explicit lookup targets. Never infer a user's wallet from a receipt.
export function remember(answer: Answer, prior?: Memory): Memory {
  const { query, result, discovery, health } = answer;
  if (answer.action || answer.topic === "defi") return { address: prior?.address };
  if (answer.topic || result?.guidance) return prior ?? {};
  if (answer.next === "address") return { address: prior?.address };
  if (health) return { address: query.address, check: health.latest };
  if (discovery) return { address: discovery.address, check: latestSent(discovery) };
  if (result?.funds?.kind === "balance") return { address: result.funds.address };
  if (result && (query.task === "receipt" || query.task === "transfer")) {
    const tx_hash = query.tx_hash ?? result?.receipt?.tx_hash;
    if (tx_hash && !answer.next && !result?.original_state)
      return {
        address: query.mode !== "demo" && query.signer === prior?.address ? prior?.address : undefined,
        check: { ...query, tx_hash },
      };
  }
  return {};
}

export function latestSent(data: Discovery): Query | undefined {
  if (data.state !== "ok") return;
  const sent = data.transactions.filter(
    (tx) => tx.sender.toLowerCase() === data.address.toLowerCase(),
  );
  const block = Math.max(...sent.map((tx) => tx.block));
  const latest = sent.filter((tx) => tx.block === block);
  if (latest.length === 1)
    return { task: "receipt", tx_hash: latest[0].tx_hash, signer: data.address };
}

export function withAddress(query: Query, address: string): Query {
  if (query.task === "discover" && /\b(from|sent by|last|latest|most recent)\b/i.test(query.question ?? ""))
    return { ...query, address, signer: address };
  return { ...query, address };
}

export const basics = {
  defi: "A decentralized exchange (DEX) swaps one token for another. Compare LFJ (Trader Joe) and Pangolin for native AVAX → Circle test USDC on Fuji. For liquid staking, GoGoPool takes AVAX and issues stAVAX shares.",
  guestbook: "A guestbook is a public message board on Fuji. You can practice posting a short note like “Hello Fuji!” and check that it arrived. Anyone can see your message, wallet address and posting time. You can’t edit or delete an entry, so leave out personal details.",
  wallet: "A wallet is an app for managing an account and approving transactions. MetaMask is the wallet this lab uses. You can try demos and look up public information without connecting one.",
  address: "A public wallet address identifies an account. On Fuji it starts with 0x. Copy it from your wallet to check a balance. Keep your password, private key and recovery words secret.",
  fuji: "Fuji is Avalanche’s practice network, also called a testnet. You use test tokens here. Your real Avalanche balance is separate.",
  hash: "A transaction is an action sent to the network. Its ID, called a hash, works like a tracking number. Copy it from your wallet’s activity to check the result, called a receipt.",
  fee: "Gas measures the work a transaction requires. On Fuji, you pay the network fee in test AVAX, even when sending another token. Looking things up is free.",
  contract: "A smart contract is a program on the network. Choose Interact with a contract to read a function or simulate a write with MetaMask on Fuji. The guestbook is a guided example.",
};

export function explain(topic: keyof typeof basics): Answer {
  return { query: { task: "auto" }, topic, text: basics[topic] };
}

function definition(text: string) {
  const term = text.match(
    /^(?:what(?: is|[’']s| are)|explain|was ist|was sind)\s+(?:(?:a|an|the|this|ein|eine|das|dieses)\s+)?([\p{L} ]+?)\s*[?.!]*$/iu,
  )?.[1];
  if (!term) return;
  if (/^(?:guest ?book|gästebuch)$/i.test(term)) return explain("guestbook");
  if (/^(?:wallet|metamask)$/i.test(term)) return explain("wallet");
  if (/^(?:public )?(?:wallet )?address$/i.test(term)) return explain("address");
  if (/^(?:(?:avalanche )?fuji|testnet|test network)$/i.test(term)) return explain("fuji");
  if (/^(?:transaction(?: id| hash| receipt)?|receipt|hash)$/i.test(term)) return explain("hash");
  if (/^(?:(?:test )?avax|gas|(?:gas |network )?fees?)$/i.test(term)) return explain("fee");
  if (/^(?:smart )?contract$/i.test(term)) return explain("contract");
}

export const agentFor = (task: Task): Agent =>
  task === "discover" || task === "transfer" || task === "health" ? "funds" : task;

export function isEntryLookup(query: Query) {
  return (
    query.mode === "demo" ||
    !!query.guestbook ||
    /\b(guestbook|entry)\b/i.test(query.question ?? "")
  );
}

export function ask(query: Query, next: Detail): Answer {
  if (next === "lookup" && isEntryLookup(query))
    return {
      query,
      next,
      text: "Paste the transaction link or ID from your wallet’s activity. If you lost it, choose “Find my guestbook entry” to search by the exact message.",
    };
  return { query, text: prompts[next], next };
}

export function demoQuery(index: number): Query {
  const [, input, question, expected] = examples()[index];
  return {
    task: "receipt",
    mode: index === 0 ? "live" : "demo",
    question,
    tx_hash: input.startsWith("0x") ? input : undefined,
    code: input.startsWith("0x") ? expected : input,
  };
}

const hash = /^0x[0-9a-f]{64}$/i;
const address = /^0x[0-9a-f]{40}$/i;
const amount = /^\d+(?:\.\d+)?$/;
const quoted = /["“]([^"”]+)["”]/u;

// Classify instructions independently of the selected agent and the last prompt.
// No task means this can be a detail, e.g. "here's the hash" or "0.1 AVAX".
function instruction(text: string, tx?: string, addr?: string): Task | undefined {
  if (!tx && /\b(wallet health|health check)\b/i.test(text))
    return "health";
  if (!tx && /\b(last|latest|most recent) (transaction|tx)\b/i.test(text)) return "discover";
  const entry = /\b(guestbook|entries|entry)\b/i.test(text);
  const receipt = /\b(receipts?|transactions?(?! (?:hash|id)\b)|txs?)\b/i.test(text);
  const past =
    /\b(lost|missing|again|pending|already|failed|reverted|sent|received|stuck|transferred)\b/i.test(
      text,
    );
  const transfer = /\b(transfers?|transferred|sent|received)\b/i.test(text);
  const lookup = /\b(track|trace|check|find|where|verify|show|list|status)\b/i.test(text);
  if (
    !entry &&
    !tx &&
    (/\b(discover|activity|history|recent transfers)\b/i.test(text) ||
      (addr && receipt) ||
      (/\b(transactions|receipts)\b/i.test(text) && (lookup || /\brecent\b/i.test(text))))
  )
    return "discover";
  if (!entry && transfer && !receipt && (past || tx || lookup)) return "transfer";
  // Keep contract questions out of the selected topic's default address/hash lookup.
  if (!entry && !transfer && /\b(contract|contarct)s?\b/i.test(text)) {
    if (tx || (past && !addr)) return "receipt";
    if (/\b(interact(?:ing|ions?)?|calls?|calling|invoke|execute|problems?|issues?|errors?|troubleshoot|debug)\b/i.test(text))
      return "auto";
  }
  if (past || ((tx || lookup) && (receipt || entry))) return "receipt";
  if (/\b(guthaben|kontostand|wie viel (avax|gas))\b/i.test(text)) return "funds";
  if (/\bbalances?\b/i.test(text) || /\bhow much (gas|avax|money)\b/i.test(text)) return "funds";
  if (entry && /\b(create|deploy|set up)\b/i.test(text)) return "deploy";
  if (entry && /\b(post|publish|write|add|sign)\b/i.test(text)) return "post";
  // Open questions and requests to transact go to the guide, not a lookup
  // based solely on words like "token", "sign" or "AVAX".
  if (
    !tx &&
    /\b(dex|swap\w*|trad(e|ing)|buy(?:ing)?|purchas(?:e|ing)|sell(?:ing)?|send|bridge|faucet|explain|learn|what|how|can you|could you|teach|basics|first transaction)\b/i.test(
      text,
    )
  )
    return "auto";
  if (
    /\b(deploy\w* (a |my )?(contract|guestbook)|first contract|create (a |my )?(new )?(contract|guestbook))\b/i.test(
      text,
    )
  )
    return "deploy";
  if (/\bpost\b/i.test(text)) return "post";
  if (entry || (receipt && !/\bfirst transaction\b/i.test(text))) return "receipt";
  if (transfer || (!tx && text.includes("?"))) return "auto";
}

function readAsset(text: string, tokens: Token[]) {
  const words = text.toUpperCase().split(/[\s,?!.:]+/);
  if (words.includes("AVAX")) return "AVAX";
  const matches = tokens.filter((t) => words.includes(t.symbol.toUpperCase()));
  if (matches.length === 1) return matches[0].address;
}

export function transferQuery(q: Query): Query | Answer {
  if (!q.tx_hash) return ask(q, "hash");
  if (!q.address) return ask(q, "recipient");
  if (!q.asset) return ask(q, "asset");
  return q;
}

// Keep a description for follow-ups, never a wallet request or signing parameters.
function guidedAction(step: Result["next_step"], question = "") {
  switch (step) {
    case "guide_swap": {
      const target = question.match(/\b(?:to|for|into)\s+(\d+(?:\.\d+)?)\s*(USDC|AVAX)\b/i);
      return target ? `a swap for ${target[1]} ${target[2].toUpperCase()}` : "a swap";
    }
    case "guide_send": return "a token transfer";
    case "guide_bridge": return "a bridge transfer";
    case "guide_buy": return "a trade";
    case "guide_usd":
    case "guide_usdc": return "a purchase";
  }
}

function isActionFollowUp(text: string) {
  // Ignore misplaced spaces in short requests such as “pleas einitate for me”.
  const words = text.toLowerCase().replace(/[\s,]+/g, "")
    .replace(/^(?:(?:can|could|would)you)?(?:please|pls|plz)?/, "")
    .replace(/(?:forme)?(?:please|pls|now)?$/, "");
  return /^(?:(?:initi?ate|start|execute|proceed|goahead|do)(?:it|this|that)?)$/.test(words);
}

export function editAction(draft: Draft): Answer {
  if (draft.kind === "swap" || draft.kind === "stake") return {
    query: { task: "funds" },
    draft,
    text: draft.kind === "swap"
      ? "Enter the native AVAX to spend. Compare direct quotes from LFJ and Pangolin for Circle test USDC."
      : "GoGoPool liquid staking deposits native AVAX on Fuji C-Chain. You receive stAVAX shares in the same wallet.",
  };
  return {
    query: { task: draft.kind === "send" ? "funds" : "auto" },
    draft,
    text: draft.kind === "send"
      ? "Review the recipient and amount. Simulate on Fuji before opening MetaMask."
      : "Enter a Fuji contract address, function signature and JSON arguments. Read runs without a signature.",
  };
}

export function parseMessage(
  message: string,
  agent: Agent,
  tokens: Token[],
  previous?: Answer,
  memory?: Memory,
): Query | Answer {
  const text = message.trim();
  const demo = /^demo\b/i.test(text) && previous?.next !== "code";
  const pending = previous?.next && !demo ? previous : undefined;
  // A requested literal is never interpreted as an instruction or identifier.
  if (pending?.next === "code") return { ...pending.query, code: message };
  if (!demo) {
    const draft = parseDraft(text);
    // Explicit contract addresses use the contract-aware editor. Symbol sends can track receipts automatically.
    if (draft && (draft.kind !== "send" || draft.asset.startsWith("0x"))) return editAction(draft);
    const outgoing = sendRequest(text);
    if (outgoing) return outgoing;
    if (draft) return editAction(draft);
  }
  if (!demo && !/0x|https?:|["“”]|\b(guestbook|receipts?|history|transactions?|transfers?|failed|pending|balances?)\b/i.test(text)) {
    const discovery = /\b(discover|find|show|list|compare|which|where|available|best|supported)\b/i.test(text);
    if (/\b(defi|staking|stake|gogopool|lfj|pangolin|trader joe)\b/i.test(text) ||
        /^(?:dex(?:es|s)?|decentralized exchanges?)[?.!]?$/i.test(text) ||
        (discovery && /\b(dex(?:es|s)?|exchanges?|swaps?)\b/i.test(text)))
      return explain("defi");
  }
  if (!pending && !demo) {
    const follow = text.replace(/[?.!]+$/, "").trim();
    if (isActionFollowUp(follow)) {
      const action = previous?.action;
      if (action === "a token transfer")
        return editAction({ kind: "send", asset: "", recipient: "", amount: "" });
      if (action === "a swap") return editAction({ kind: "swap", amount: "", venue: "Best output" });
      if (action?.startsWith("a swap for "))
        return {
          query: { task: "auto" }, action,
          text: `I can’t initiate ${action} as an exact output. Enter how much AVAX to spend instead. Nothing was submitted.`,
        };
      if (previous?.topic === "contract")
        return editAction({ kind: "read", contract: "", signature: "", args: "[]" });
      return {
        query: { task: "auto" },
        action,
        text: action
          ? `I can’t initiate ${action} for you. Nothing was submitted. I can check your Fuji test balances or verify a transaction you’ve already made.`
          : "What would you like to initiate? Tell me the action, such as a token swap or a guestbook post.",
      };
    }
    const check = memory?.check;
    if (/^(?:did (?:it|that|the transaction) (?:actually )?(?:work|succeed|go through)|check (?:it |that )?again|recheck(?: it)?|what happened to (?:it|that))$/i.test(follow))
      return check ?? ask({ task: "receipt" }, "lookup");
    if (check?.task === "receipt" && !check.reviewed &&
        /^(?:verify|check|compare) (?:my |the |that )?(?:guestbook (?:entry|message)|message)$/i.test(follow))
      return ask({ ...check, question: undefined }, "code");
    if (memory?.address && /^(?:check |show )?(?:the )?balance (?:of|for) (?:that|this|the same) (?:address|wallet|account)$/i.test(follow))
      return { task: "funds", address: memory.address };
    if (memory?.address && /^(?:show )?(?:recent )?activity for (?:that|this|the same) (?:address|wallet|account)$/i.test(follow))
      return { task: "discover", address: memory.address };
  }
  if (!demo) {
    const answer = definition(text);
    if (answer) return pending ? { ...answer, query: pending.query, next: pending.next } : answer;
  }
  if (
    (pending?.next === "hash" || pending?.next === "lookup") &&
    /\b(no |lost |missing |don[’']t have |can[’']t find )(my |the |a |an )?(guestbook )?(link|hash|(?:transaction )?id)\b/i.test(
      text,
    ) &&
    !/0x/i.test(text)
  ) {
    if (isEntryLookup(pending.query)) return ask(pending.query, "code");
    if (/\b(guestbook|entry)\b/i.test(text)) return ask({ task: "receipt" }, "code");
    return ask({ task: "discover" }, "address");
  }
  const ids = text.match(/\b0x\w*/gi) ?? [];
  const hashes = [...new Set(ids.filter((id) => hash.test(id)).map((id) => id.toLowerCase()))];
  const addresses = ids.filter((id) => address.test(id)).map((id) => id.toLowerCase());
  const tx = hashes[0];
  const addr = addresses[0];
  // Don't classify explorer hostnames, IDs or quoted entry text as instructions.
  const question = text.replace(/https?:\/\/\S+/gi, "").trim();
  const words = question
    .replace(/\b0x\w*/gi, "")
    .replace(quoted, "")
    .trim();
  const literal = question.match(quoted)?.[1];
  const entry = /\b(guestbook|message|entry|wrote|posted|code)\b/i.test(words);
  const label = words.match(/\b(?!ERC-)[A-Z]{2,12}-[A-Z0-9]{2,12}\b/)?.[0];
  const code =
    literal && (!words || entry || /\bfind\b/i.test(words))
      ? literal
      : demo || entry || (words === label && /\d/.test(words))
        ? label
        : undefined;
  const fresh = code ? "receipt" : instruction(words, tx, addr);
  const asset = readAsset(question, tokens);
  const value = text.split(/\s+/).find((part) => amount.test(part));
  // Carry state only when this looks like a reply. Unrelated prose should reach
  // the general assistant even if it contains no recognized command.
  const invalidId = ids.some((id) => !address.test(id) && !hash.test(id));
  const missingId = /https?:\/\//i.test(text) && !tx && !addr;
  const detailReply =
    pending &&
    ((tx && !["funds", "discover", "health"].includes(pending.query.task)) ||
      addr ||
      code ||
      invalidId ||
      missingId ||
      (pending.query.task === "transfer" && (asset || value)));
  const prior =
    detailReply && (!fresh || (fresh === pending.query.task && pending.query.mode !== "demo"))
      ? pending
      : undefined;
  const detail = prior?.next;
  const problem = (reason: string): Answer => ({
    query: prior?.query ?? { task: fresh ?? agent },
    next: detail,
    text: reason,
  });
  if (invalidId)
    return problem(
      "That ID looks incomplete. Copy the full value from your wallet. After 0x, an address has 40 characters and a transaction ID has 64.",
    );
  if (hashes.length > 1) return problem("Please send just one transaction at a time.");
  if (missingId)
    return problem(
      "I couldn’t find a transaction in that link. Paste the transaction ID from your wallet’s activity.",
    );
  const fallback = tx
    ? agent === "funds" && !pending && previous?.topic !== "contract"
      ? "transfer"
      : "receipt"
    : addr
      ? agent === "receipt"
        ? "discover"
        : "funds"
      : "auto";
  const q: Query = demo
    ? { task: "receipt", mode: "demo", question }
    : prior
      ? { ...prior.query }
      : { task: fresh ?? fallback, question };
  if (tx) q.tx_hash = tx;
  if (q.task === "receipt") {
    if (addresses.length > 1)
      return problem("Send one address at a time. Use “from” before a sender address.");
    if (detail === "guestbook" && !addr) return problem(prompts.guestbook);
    if (detail === "signer" && !addr && !tx) return problem(prompts.signer);
    if (detail === "lookup" && addr && !code && !tx && !q.guestbook && q.mode !== "demo")
      return { task: "discover", address: addr };
    if (addr) {
      if (
        detail === "signer" ||
        (tx && detail !== "guestbook" && !code && !/\bguestbook\b/i.test(words)) ||
        (detail !== "guestbook" && /\b(sender|signer|wallet|from)\b/i.test(text))
      )
        q.signer = addr;
      else q.guestbook = addr;
    }
    if (code) q.code = code;
    // Keep an address supplied as a search filter out of the API's balance inference.
    if (addr || q.signer || q.code) q.question = undefined;
    else if (prior && tx) q.question = entry ? question : isEntryLookup(q) ? q.question : undefined;
    if (!q.tx_hash && !q.code && !q.question) return ask(q, "lookup");
  } else if (q.task === "transfer") {
    if (addresses.length > 1)
      return problem("Send the recipient first, then the token contract separately.");
    if (addr && detail === "asset") q.asset = addr;
    else if (addr) q.address = addr;
    if (asset) q.asset = asset;
    if (value) q.amount = value;
    if (detail === "amount" && !value) return problem(prompts.amount);
    return transferQuery(q);
  } else if (q.task === "funds" || q.task === "discover" || q.task === "health") {
    if (addresses.length > 1) return problem("Please send one public wallet address at a time.");
    if (addr) return withAddress(q, addr);
    if (!q.address) return ask(q, "address");
  }
  return q;
}

export function answerFor(query: Query, result: Result): Answer {
  const { state, funds, intent, receipt } = result;
  if (result.guidance) {
    const action = guidedAction(result.next_step, query.question);
    return {
      query: { task: "auto" },
      topic: result.next_step === "guide_contract" ? "contract" : undefined,
      action,
      result,
      text: result.next_step === "guide_swap" && action !== "a swap"
        ? `You asked for ${action}. Fuji swaps use an exact AVAX input. Enter the AVAX to spend to see the estimated and minimum USDC output.`
        : result.guidance,
    };
  }
  if (state === "needs_activity") return ask({ task: "discover" }, "address");
  if (intent)
    return {
      query: { task: intent.lesson },
      result,
      text:
        intent.lesson === "post"
          ? "The guestbook is a public message board. Your note and wallet address will stay visible to everyone. I’ll show you a preview before you decide whether to publish in MetaMask."
          : "This creates a new public message board on Fuji. Anyone can add a note. You’ll see the fee in test AVAX before you decide whether to approve in MetaMask.",
    };
  if (funds) {
    // Generic transfer searches can match a payment from any sender. Rechecks
    // of our own submission must also match the wallet and direct transaction.
    if (funds.kind === "transfer" && query.signer && query.tx_hash && query.address && query.asset && query.amount) {
      const expected = { from: query.signer, hash: query.tx_hash, recipient: query.address,
        asset: query.asset, amount: query.amount };
      const mismatch = funds.state === "matched" && transferStatus(expected, funds) !== "confirmed";
      result = {
        ...result, expected_signer: query.signer,
        funds: mismatch ? { ...funds, state: "review_mismatch" } : funds,
      };
    }
    return {
      query: { ...query, task: funds.kind === "balance" ? "funds" : "transfer" },
      result,
      text: "",
    };
  }
  if (state === "needs_topic")
    return {
      query: { task: "auto" },
      result,
      text: "I can check Fuji balances and receipts, prepare a token transfer or help you interact with a contract. Choose an option below or ask “What’s a wallet?”",
    };
  if (query.mode === "demo" && (state === "needs_address" || state === "needs_transfer"))
    return {
      query,
      text: "Demo data covers guestbook receipts. Choose Try a demo or ask about funds in a new chat.",
    };
  if (state === "needs_address") return { ...ask({ ...query, task: "funds" }, "address"), result };
  if (state === "needs_transfer") {
    return {
      ...ask(
        { ...query, task: "transfer" },
        !query.tx_hash ? "hash" : !query.address ? "recipient" : "asset",
      ),
      result,
    };
  }
  const q: Query = { ...query, task: "receipt", code: result.extracted ?? query.code };
  if (state === "needs_input")
    return { ...ask(q, result.next_step === "ask_code" ? "code" : "lookup"), result };
  if (state === "needs_contract") {
    const prompt = ask(q, "guestbook");
    return {
      ...prompt,
      result,
      text: (receipt ? "The transaction succeeded. " : "") + prompt.text,
    };
  }
  const next = state === "needs_code" ? "code" : state === "ambiguous" ? "signer" : undefined;
  const [title, body] = messages()[state];
  let text = `${title}. ${body}`;
  if (state === "verified" && receipt) {
    const entry = JSON.stringify(receipt.message);
    text = query.mode === "demo"
      ? `Imagine you posted ${entry} in a public guestbook and lost the link. I found the exact message in the sample records. Open the report to see the receipt. This demo didn’t post anything.`
      : `I found ${entry} in the guestbook at block ${numberText(receipt.block)}. ` +
        (query.signer ? "The sender matches the address you gave me." : "Check the sender in the report to see whose entry it is.");
  }
  if (next === "code") text = "I found a guestbook entry. " + prompts.code;
  if (next === "signer") text = "I found more than one matching entry. " + prompts.signer;
  if (result.original_state)
    text = "The original transaction ID didn’t confirm the entry. I checked the message separately. " + text;
  if (result.retry_after) text += ` Try again in ${result.retry_after} seconds.`;
  return { query: q, result, text, next };
}

export async function investigate(
  query: Query,
  grok: boolean,
  signal: AbortSignal,
  onStep?: (step: Step) => void,
  chain?: number,
): Promise<Answer> {
  const { task, reviewed, ...fields } = query;
  if (task === "health") return checkHealth(query, signal, onStep, chain);
  const discover = task === "discover";
  const route = discover ? "discover" : reviewed ? "verify-post" : "investigate";
  const body = discover
    ? { address: fields.address }
    : reviewed
      ? fields
      : {
          ...fields,
          question:
            task === "post"
              ? "Post a guestbook entry"
              : task === "deploy"
                ? "Deploy a contract"
                : fields.question,
          use_grok: grok && !!fields.question,
        };
  const streaming = !discover && onStep && typeof TextDecoderStream !== "undefined";
  const response = await fetch("/api/" + route + (streaming ? "?stream=true" : ""), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(body),
  });
  if (response.status === 422)
    return {
      query,
      text: "I couldn’t check those details. Please check the address, message or amount and try again.",
    };
  if (!response.ok) throw Error();
  if (streaming && response.headers.get("content-type")?.includes("application/x-ndjson"))
    return answerFor(query, await readInvestigation(response, onStep));
  const data = await response.json();
  if (discover)
    return {
      query,
      discovery: data,
      text: query.signer
        ? "I searched for recent transactions sent by this address on Fuji."
        : "I searched for recent activity on Fuji.",
    };
  data.trace.forEach((step: Step) => onStep?.(step));
  return answerFor(query, data);
}

export async function readInvestigation(response: Response, onStep: (step: Step) => void) {
  if (!response.body) throw Error("Missing investigation");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw Error("Investigation interrupted");
      const lines = (buffer + value).split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        const event: { step?: Step; result?: Result } = JSON.parse(line);
        if (event.result) return event.result;
        if (event.step) onStep(event.step);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function checkHealth(
  query: Query,
  signal: AbortSignal,
  onStep?: (step: Step) => void,
  chain?: number,
): Promise<Answer> {
  const { address } = query;
  if (!address) return ask(query, "address");
  const health: Health = { chain, steps: [] };
  function record(step: Step) {
    health.steps.push(step);
    onStep?.(step);
  }
  const [balances, activity] = await Promise.allSettled([
    investigate({ task: "funds", address }, false, signal, record),
    investigate({ task: "discover", address }, false, signal),
  ]);
  if (signal.aborted) throw Error("Stopped");
  const funds = balances.status === "fulfilled" && balances.value.result?.funds;
  if (funds && funds.kind === "balance") health.balance = funds;
  else record({ action: "balances_unavailable", status: "warning", detail: "" });
  if (activity.status === "fulfilled") health.sample = activity.value.discovery;
  const sample = health.sample;
  record({
    action: "activity",
    status: sample?.state === "ok" ? "ok" : "warning",
    detail: sample ? `${sample.pages} pages · ${sample.state}` : "Unavailable",
  });
  health.latest = sample && latestSent(sample);
  if (health.latest) {
    record({ action: "latest", status: "info", detail: "" });
    try {
      health.receipt = (await investigate(health.latest, false, signal, record)).result;
    } catch {
      if (signal.aborted) throw Error("Stopped");
    }
    if (!health.receipt)
      record({ action: "receipt_unavailable", status: "warning", detail: "" });
  }
  return { query, health, text: "" };
}
