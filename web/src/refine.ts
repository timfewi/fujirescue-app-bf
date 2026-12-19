import type { AIModel } from "./data";
import { sendRequest } from "./sendRequest";
import { parseDraft } from "./walletActions";

function localPrompt(text: string) {
  // Only edit the opening phrase and punctuation, leaving embedded values intact.
  const revised = text
    .replace(/^what['’]s\s+/i, "What is ")
    .replace(/^can you please\s+/i, "Could you please ")
    .replace(/^kannst du bitte\s+/i, "Könntest du bitte ")
    .replace(/^([a-zäöü])/, (first) => first.toUpperCase());
  const question =
    /^(what|where|why|when|who|how|can|could|does|did|is|are|wie|was|wo|wer|warum|wann|wieso|kannst|könntest|ist|sind)\s/i;
  if (question.test(revised) && !/[?!…]$/.test(revised) && !/https?:\/\/\S+$/i.test(revised))
    return revised.replace(/\.?$/, "?");
  return revised;
}

export async function refinePrompt(draft: string, model: AIModel | undefined, signal: AbortSignal) {
  const text = draft.trim();
  // Standalone identifiers and wallet commands have no prose to edit.
  if (/^(?:https?:\/\/\S+|0x\w+|\w+-[\w-]+)$/i.test(text) || sendRequest(text) || parseDraft(text))
    return text;
  if (!model || model.id === "scaledown/toolcall-fast:free") return localPrompt(text);
  const response = await fetch("/api/refine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: text, model: model.id }),
    signal,
  });
  if (!response.ok) throw Error();
  const { prompt } = await response.json();
  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    sendRequest(prompt) ||
    parseDraft(prompt.trim())
  )
    throw Error();
  return prompt;
}
