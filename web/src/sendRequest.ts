import type { Answer } from "./chat";

// A draft is only a set of editable fields. It is never a wallet request.
export type SendDraft = { amount?: string; symbol?: string; recipient?: string };

export function startTransfer(outgoing: SendDraft = {}): Answer {
  return { query: { task: "funds" }, outgoing, text: "" };
}

// Parse only explicit instructions typed by the user. Never take the destination from a
// previous lookup, a generated answer, a transaction link or the last connected account.
export function sendRequest(input: string): Answer | undefined {
  const line = input
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?]$/, "");
  const command =
    line.match(
      /^(?:(?:please|bitte|(?:can|could|would) you(?: please)?|i want to|i would like to|i’d like to|ich möchte) )?(?:sende?|transfer|versende|schicke?|überweise)\b *(?:bitte )?(.*)$/iu,
    ) ?? line.match(/^(?:kannst du |bitte )(?:bitte )?(.+) (?:senden|schicken|überweisen)$/iu);
  if (!command) return;
  let details = command[1];
  if (
    /^(?:history|status|details?|hash|id|receipt|failed|pending|again|0x[\da-f]{64})\b/i.test(
      details,
    )
  )
    return;
  if (
    !details ||
    /^(?:avax or tokens|erc-?20|(?:(?:erc-?20|test) )?(?:tokens?|funds))$/i.test(details)
  )
    return startTransfer();

  // Address-first instructions such as “send to this address 0x… 0.1 AVAX”.
  const first = details.match(
    /^(?:to|an) (?:(?:this address|diese adresse):? )?(0x[\da-f]{40})[, ]+([0-9]+(?:[.,][0-9]+)?) ([a-z][a-z\d._-]{0,23})$/i,
  );
  if (first) return startTransfer({ recipient: first[1], amount: first[2], symbol: first[3] });

  const invalid = (text: string): Answer => ({ query: { task: "funds" }, text });
  const targets = details.match(/0x\w*/gi) ?? [];
  if (targets.length > 1)
    return invalid("Send to one address at a time. Include one amount and one token.");
  const recipient = targets[0];
  if (recipient) {
    if (!/^0x[\da-f]{40}$/i.test(recipient))
      return invalid("Enter the full recipient address with 40 hexadecimal characters after 0x.");
    if (!details.endsWith(recipient) || !/(?:^|[ :])0x[\da-f]{40}$/i.test(details))
      return invalid("Put the recipient address at the end of the command.");
    details = details.slice(0, -recipient.length).trim();
  }
  // An incomplete command can open the form. Leave each missing field blank.
  details = details
    .replace(
      /(?:^| )(?:to|an)(?: (?:this |the |die |diese )?(?:wallet |wallet-)?(?:address|adresse|wallet))? *:?$/i,
      "",
    )
    .trim();

  if (!details) return startTransfer({ recipient });
  // Accept either order, but consume only one amount and validate the entire remainder.
  const words = details.split(" ");
  const decimal = /^\d+(?:[.,]\d+)?$/;
  let amount: string | undefined;
  if (decimal.test(words[0])) {
    amount = words.shift();
  } else if (decimal.test(words[words.length - 1])) {
    amount = words.pop();
    if (words.length > 1 && /^an?$/i.test(words[0])) words.shift();
  }
  if (!words.length) return startTransfer({ amount, recipient });
  const asset = words.join(" ").match(/^(?:test )?([a-z][a-z\d._-]{0,23})$/i);
  if (asset) return startTransfer({ amount, symbol: asset[1], recipient });
  return invalid(
    "Use one amount, one token and one recipient, like “Send 0.1 AVAX to” followed by the address.",
  );
}

// Continue only the current, unedited chat draft. Never read a recipient from chat history.
export function completeTransfer(draft: SendDraft, reply: string): Answer | undefined {
  const value = reply.trim();
  if (!draft.recipient && /^(?:to |an )?0x[\da-f]{40}$/i.test(value))
    return startTransfer({ ...draft, recipient: value.slice(-42) });
  if (!draft.recipient || (draft.amount && draft.symbol)) return;
  const amount = /^(\d+(?:[.,]\d+)?)(?:\s+([a-z][a-z\d._-]{0,23}))?$/i.exec(value);
  if (!draft.amount && amount && (!amount[2] || !draft.symbol))
    return startTransfer({ ...draft, amount: amount[1], symbol: draft.symbol || amount[2] });
  if (!draft.symbol && /^(?:AVAX|USDC|USDT)$/i.test(value))
    return startTransfer({ ...draft, symbol: value });
}

export function transferPrompt(draft: SendDraft): string {
  if (!draft.recipient) return "Paste the recipient’s public Fuji address to continue.";
  if (!draft.amount && !draft.symbol)
    return "How much should I prepare? Reply with an amount and token, like 0.1 AVAX.";
  if (!draft.amount) return "What amount should I prepare?";
  if (!draft.symbol) return "Which token? Choose an asset below or reply with its symbol.";
  return "";
}
