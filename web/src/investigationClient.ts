import { answerFor, ask, latestSent, type Answer, type Health, type Query } from "./chat";
import type { Turn } from "./ChatView";
import { modelFields, type AIModel, type Result, type Step } from "./data";
import demoResults from "./demoResults.json";

// Only the exact simulated lookups have bundled evidence. Never reuse a sample
// for a real receipt, a custom question or a follow-up with extra constraints.
export function offlineDemo(query: Query): Result | undefined {
  const { task, mode, code, tx_hash, ...extra } = query;
  if (mode !== "demo" || task !== "receipt" || Object.values(extra).some((v) => v !== undefined))
    return;
  return (demoResults as Result[]).find(
    (result) =>
      result.expected_message === (code ?? null) && result.requested_hash === (tx_hash ?? null),
  );
}

export async function investigate(
  query: Query,
  model: AIModel | undefined,
  signal: AbortSignal,
  onStep?: (step: Step) => void,
  chain?: number,
  turns: Turn[] = [],
  explainOnly = false,
): Promise<Answer> {
  signal.throwIfAborted();
  const sample = offlineDemo(query);
  if (sample) return answerFor(query, sample);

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
                ? "Deploy a guestbook"
                : fields.question,
          ...modelFields(fields.question && fields.mode !== "demo" ? model : undefined),
          explain_only: explainOnly || undefined,
          history:
            model && fields.mode !== "demo" && task === "auto" && fields.question && turns.length
              ? turns
                  .slice(-3)
                  .flatMap(({ message, answer }) =>
                    answer.result?.agent === model.agent && answer.result.guidance
                      ? [{ question: message, answer: answer.result.guidance }]
                      : [],
                  )
              : undefined,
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
    investigate({ task: "funds", address }, undefined, signal, record),
    investigate({ task: "discover", address }, undefined, signal),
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
      health.receipt = (await investigate(health.latest, undefined, signal, record)).result;
    } catch {
      if (signal.aborted) throw Error("Stopped");
    }
    if (!health.receipt) record({ action: "receipt_unavailable", status: "warning", detail: "" });
  }
  return { query, health, text: "" };
}
