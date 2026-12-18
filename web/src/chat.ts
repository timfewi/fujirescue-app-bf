import { examples, messages, type Result } from "./data";
import type { Discovery, Token } from "./Funds";
import { numberText } from "./playback";

export type Agent = "auto" | "receipt" | "funds" | "post" | "deploy";
export type Task = Agent | "transfer" | "discover";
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
    "Open the transaction in your wallet’s activity. Copy its link or ID (called a hash) and paste it here. For a guestbook entry, you can also search by the exact message.",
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
  lookup: "Transaction link, ID or exact guestbook message",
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
  topic?: keyof typeof basics;
  next?: Detail;
  result?: Result;
  discovery?: Discovery;
  failed?: boolean;
};

export const basics = {
  guestbook: "A guestbook is a public message board on Fuji. You can practice posting a short note like “Hello Fuji!” and check that it arrived. Anyone can see your message, wallet address and posting time. You can’t edit or delete an entry, so leave out personal details.",
  wallet: "A wallet is an app for managing an account and approving transactions. MetaMask is the wallet this lab uses. You can try demos and look up public information without connecting one.",
  address: "A public wallet address identifies an account. On Fuji it starts with 0x. Copy it from your wallet to check a balance. Keep your password, private key and recovery words secret.",
  fuji: "Fuji is Avalanche’s practice network, also called a testnet. You use test tokens here. Your real Avalanche balance is separate.",
  hash: "A transaction is an action sent to the network. Its ID, called a hash, works like a tracking number. Copy it from your wallet’s activity to check the result, called a receipt.",
  fee: "Test AVAX is the practice currency on Fuji. Posting a message or creating a guestbook costs a small network fee in test AVAX. Looking things up is free.",
  contract: "A smart contract is a program on the network. The guestbook program saves public messages. You only need to create a new guestbook if you want a separate message board.",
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
  task === "discover" || task === "transfer" ? "funds" : task;

export function ask(query: Query, next: Detail): Answer {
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

function taskFrom(text: string, agent: Agent, tx?: string, addr?: string, code?: string): Task {
  if (/\b(discover|activity|recent transfers)\b/i.test(text)) return "discover";
  if (/\b(transfer\w*|sent|received?)\b/i.test(text) && !/\b(entry|message|receipt)\b/i.test(text))
    return "transfer";
  if (/\b(balance\w*|funds|gas|money|tokens?|avax)\b/i.test(text) || agent === "funds")
    return tx ? "transfer" : "funds";
  // A previous attempt always takes precedence over starting a new lesson.
  if (
    tx ||
    code ||
    /\b(lost|missing|again|pending|already|failed|receipt|reverted|hash)\b/i.test(text)
  )
    return "receipt";
  if (/\b(deploy\w*|first contract|create (a |my )?(new )?(contract|guestbook))\b/i.test(text))
    return "deploy";
  if (
    /\b(first (fuji )?(transaction|entry|post)|post|publish|sign|write|add an entry)\b/i.test(text)
  )
    return "post";
  if (/\b(guestbook|message|entry|transaction)\b/i.test(text)) return "receipt";
  if (addr && agent !== "receipt") return "funds";
  return agent;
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

export function parseMessage(
  message: string,
  agent: Agent,
  tokens: Token[],
  previous?: Answer,
): Query | Answer {
  const text = message.trim();
  const demo = /^demo\b/i.test(text) && previous?.next !== "code";
  const prior = previous?.next && !demo ? previous : undefined;
  const detail = prior?.next;
  // A requested literal is never interpreted as an instruction or identifier.
  if (prior && detail === "code") return { ...prior.query, code: message };
  if (!demo) {
    const answer = definition(text);
    if (answer) {
      if (!prior) return answer;
      return { ...answer, query: prior.query, next: detail };
    }
  }
  const problem = (reason: string): Answer => ({
    query: prior?.query ?? { task: agent },
    next: detail,
    text: reason,
  });
  if (
    prior &&
    /\b(no |lost |missing |don[’']t have |can[’']t find )(my |the |a |an )?(link|hash|(?:transaction )?id)\b/i.test(text) &&
    !/0x/i.test(text)
  ) {
    if (detail === "hash") return ask({ task: "discover" }, "address");
    if (detail === "lookup") return ask(prior.query, "code");
  }
  const ids = text.match(/\b0x\w*/gi) ?? [];
  if (ids.some((id) => !address.test(id) && !hash.test(id)))
    return problem(
      "That ID looks incomplete. Copy the full value from your wallet. After 0x, an address has 40 characters and a transaction ID has 64.",
    );
  const hashes = [...new Set(ids.filter((id) => hash.test(id)).map((id) => id.toLowerCase()))];
  const addresses = ids.filter((id) => address.test(id)).map((id) => id.toLowerCase());
  if (hashes.length > 1) return problem("Please send just one transaction at a time.");
  const tx = hashes[0];
  const addr = addresses[0];
  if (/https?:\/\//i.test(text) && !tx && !addr)
    return problem(
      "I couldn’t find a transaction in that link. Paste the transaction ID from your wallet’s activity.",
    );
  // The host explorer-test.avax.network isn't an instruction to check an AVAX transfer.
  const question = text.replace(/https?:\/\/\S+/gi, "").trim();
  const code = question.match(quoted)?.[1] ?? question.match(/\b[A-Z]{2,12}-[A-Z0-9]{2,12}\b/)?.[0];
  // Bind replies to the active question. "Here is the hash" can be a transfer detail.
  const q: Query = demo
    ? { task: "receipt", mode: "demo", question }
    : prior
      ? { ...prior.query }
      : { task: taskFrom(question, agent, tx, addr, code), question };
  if (tx) q.tx_hash = tx;
  if (q.task === "receipt") {
    if (addresses.length > 1)
      return problem("Send one address at a time. Use “from” before a sender address.");
    if (detail === "guestbook" && !addr) return problem(prompts.guestbook);
    if (detail === "signer" && !addr && !tx) return problem(prompts.signer);
    if (addr) {
      if (
        detail === "signer" ||
        (detail !== "guestbook" && /\b(sender|signer|wallet|from)\b/i.test(text))
      )
        q.signer = addr;
      else q.guestbook = addr;
    }
    if (code) q.code = code;
    const literal =
      !prior &&
      agent === "receipt" &&
      !demo &&
      !text.includes("?") &&
      taskFrom(text, "auto") === "auto";
    if (
      (detail === "lookup" || literal) &&
      !addr &&
      !tx &&
      !text.match(quoted) &&
      (!code || code === text)
    )
      q.code = message;
    // Keep an address supplied as a search filter out of the API's balance inference.
    if (addr || q.signer || q.code || prior) q.question = undefined;
    if (!q.tx_hash && !q.code && !q.question) return ask(q, "lookup");
  } else if (q.task === "transfer") {
    if (addresses.length > 1)
      return problem("Send the recipient first, then the token contract separately.");
    if (addr && detail === "asset") q.asset = addr;
    else if (addr) q.address = addr;
    const asset = readAsset(question, tokens);
    if (asset) q.asset = asset;
    const value = text.split(/\s+/).find((part) => amount.test(part));
    if (value) q.amount = value;
    if (detail === "amount" && !value) return problem(prompts.amount);
    return transferQuery(q);
  } else if (q.task === "funds" || q.task === "discover") {
    if (addresses.length > 1) return problem("Please send one public wallet address at a time.");
    if (addr) q.address = addr;
    if (!q.address) return ask(q, "address");
  }
  return q;
}

export function answerFor(query: Query, result: Result): Answer {
  const { state, funds, intent, receipt } = result;
  if (intent)
    return {
      query: { task: intent.lesson },
      result,
      text:
        intent.lesson === "post"
          ? "The guestbook is a public message board. Your note and wallet address will stay visible to everyone. I’ll show you a preview before you decide whether to publish in MetaMask."
          : "This creates a new public message board on Fuji. Anyone can add a note. You’ll see the fee in test AVAX before you decide whether to approve in MetaMask.",
    };
  if (funds)
    return {
      query: { ...query, task: funds.kind === "balance" ? "funds" : "transfer" },
      result,
      text: "",
    };
  if (state === "needs_topic")
    return {
      query: { task: "auto" },
      result,
      text: "I can check a transaction, show your test balance or help with the guestbook. Choose an option below, or ask “What’s a wallet?”",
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
  if (state === "needs_input") return { ...ask(q, "lookup"), result };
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
): Promise<Answer> {
  const { task, reviewed, ...fields } = query;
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
              ? "My first transaction"
              : task === "deploy"
                ? "Deploy a contract"
                : fields.question,
          use_grok: grok && !!fields.question,
        };
  const response = await fetch("/api/" + route, {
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
  const data = await response.json();
  if (discover)
    return {
      query,
      discovery: data,
      text: "Here’s the activity search. Check individual transfers to confirm them.",
    };
  return answerFor(query, data);
}
