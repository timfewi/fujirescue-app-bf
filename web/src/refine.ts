import { sendRequest } from "./sendRequest";
import { parseMessage, type Agent } from "./chat";
import { parseDraft } from "./walletActions";

function localPrompt(text: string, agent: Agent) {
  if (/^(?:https?:\/\/\S+|0x[\da-f]{40,64})$/i.test(text)) {
    if (/0x[\da-f]{64}/i.test(text))
      return agent === "funds"
        ? "Track the transfer on Fuji and verify its status: " + text
        : "Check this Fuji transaction and explain its status: " + text;
    if (/0x[\da-f]{40}/i.test(text))
      return agent === "receipt"
        ? "Show recent transactions on Fuji for " + text
        : "Check the balance on Fuji for " + text;
  }
  if (/^(?:my )?(?:wallet |avax )?balance\??$/i.test(text))
    return "What is my " + (/avax/i.test(text) ? "AVAX " : "") + "balance on Avalanche Fuji?";
  if (/^(?:mein )?(?:guthaben|kontostand)\??$/i.test(text))
    return "Wie hoch ist mein Guthaben auf Avalanche Fuji?";
  if (/^(?:tx|transaction|receipt)(?: status)?\??$/i.test(text))
    return "Check my Fuji transaction and explain whether it succeeded.";
  if (/^(?:wallet|gas|avax|testnet|smart contract|guestbook|transaction hash)\??$/i.test(text))
    return "Explain " + text.replace(/\?$/, "") + ".";
  // Definitions and short follow-ups rely on an exact match in the local parser.
  const parsed = parseMessage(text, agent, []);
  if ("topic" in parsed && parsed.topic) {
    const term = text.replace(/^(?:what(?: is|[’']s| are)|explain|was ist|was sind)\s+/i, "")
      .replace(/[?.!]+$/, "");
    if (/^was (ist|sind)/i.test(text)) return text.replace(/[?.!]*$/, "?");
    return /^explain /i.test(text) ? "What is " + term + "?" : "Explain " + term + ".";
  }
  if (/^(?:demo\b|check (it|that) again|recheck|did (it|that)|what happened to)\b/i.test(text))
    return text;
  if (/^(?:wallet )?(?:activity|history)\??$/i.test(text))
    return "Show my recent wallet activity on Avalanche Fuji.";
  if (/^(?:gas fees?|fees?)\??$/i.test(text)) return "Explain gas fees.";
  if (/^(?:tx|transaction) (failed|pending|stuck)\??$/i.test(text))
    return "My Fuji transaction is marked " + text.split(/\s+/)[1].replace(/\?$/, "") +
      ". Check its status and explain what I can do next.";
  const german = /\b(wie|was|wo|warum|ich|mein|meine|bitte|kannst|ist|auf|mir|guthaben|transaktion|erkläre|prüfe)\b/i.test(text);
  const detail = german
    ? "\nBitte erkläre die wichtigsten Schritte in einfacher Sprache."
    : "\nPlease explain the key steps in plain language.";
  return text.endsWith(detail) ? text : text + detail;
}

export async function refinePrompt(draft: string, agent: Agent, grok: boolean, signal: AbortSignal) {
  const text = draft.trim();
  // Keep wallet commands local and never turn a model rewrite into a wallet action.
  if (sendRequest(text)) {
    if (/^(send|transfer)\b/i.test(text)) return "Please " + text;
    if (/^(sende?|versende|schick(?:e)?|überweise)\b/i.test(text)) return "Bitte " + text;
    return text;
  }
  if (parseDraft(text)) return text;
  if (!grok) return localPrompt(text, agent);
  const response = await fetch("/api/refine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: text }),
    signal,
  });
  if (!response.ok) throw Error();
  const { prompt } = await response.json();
  if (typeof prompt !== "string" || !prompt.trim() || sendRequest(prompt) || parseDraft(prompt.trim())) throw Error();
  return prompt;
}
