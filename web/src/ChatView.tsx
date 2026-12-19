import { MessageText } from "./CopyValue";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  CirclePlay,
  ClipboardPaste,
  History,
  LoaderCircle,
  MessageSquare,
  PenLine,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  WandSparkles,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  agentFor,
  ask,
  demoQuery,
  editAction,
  explain,
  isEntryLookup,
  latestSent,
  transferQuery,
  withAddress,
  type Agent,
  type Answer,
  type Memory,
  type Query,
} from "./chat";
import { refinePrompt } from "./refine";
import { startTransfer } from "./sendRequest";
import type { AIModel, Step } from "./data";
import type { Submission } from "./walletActions";
import { FundsReport, Indexed, type Token } from "./Funds";
import { IntentComparison, Investigation, Steps, WalletHealth } from "./Investigation";
import { compact } from "./playback";

export const agents = {
  auto: {
    name: "All topics",
    icon: Sparkles,
    title: "What would you like to do?",
    description: "Fuji is Avalanche’s practice network.",
    prompt: "Ask or paste a transaction ID…",
  },
  receipt: {
    name: "Check a transaction",
    icon: ReceiptText,
    title: "Did it go through?",
    description: "Look up a receipt to see if your transaction succeeded. No wallet needed.",
    prompt: "Paste a link, ID or address…",
  },
  funds: {
    name: "Balances & transfers",
    icon: Wallet,
    title: "Where are my test funds?",
    description: "Check a balance or trace a transfer. Connect MetaMask to send test tokens.",
    prompt: "Paste an address or transfer link…",
  },
  post: {
    name: "Guestbook",
    icon: BookOpen,
    title: "Write or find an entry",
    description:
      "Post a permanent public message to an existing guestbook, or look up a past entry. To create your own guestbook, open Examples.",
    prompt: "Ask about a guestbook entry…",
  },
  deploy: {
    name: "Create a guestbook",
    icon: Blocks,
    title: "Create your own guestbook",
    description:
      "Set up a public message board that anyone can sign. You’ll need a MetaMask wallet and test AVAX to pay the network fee.",
    prompt: "Ask about guestbook setup…",
  },
};
const ids = ["auto", "receipt", "funds", "post"] as const;
const groups = [
  ["Look up", ["receipt", "funds"]],
  ["Write & find", ["post"]],
] as const;

export type Turn = { message: string; answer: Answer; submission?: Submission };
export type Thread = {
  id: number;
  title?: string;
  turns: Turn[];
  agent: Agent;
  followUp?: Answer;
  memory?: Memory;
};
export type Send = (message: string, input: Query | Answer) => void;

export function Badge({ agent }: { agent: Agent }) {
  const Icon = agents[agent].icon;
  return (
    <span className={"badge " + agent}>
      <Icon size={17} />
    </span>
  );
}

export function Sidebar({
  threads,
  current,
  select,
  rename,
  remove,
  start,
  help,
  demos,
  workshop,
  close,
}: {
  threads: Thread[];
  current: Thread;
  select: (thread: Thread) => void;
  rename: (id: number, title: string) => void;
  remove: (thread: Thread) => void;
  start: (agent: Agent) => void;
  help: () => void;
  demos: () => void;
  workshop: () => void;
  close?: () => void;
}) {
  const [editing, setEditing] = useState<number>();
  return (
    <aside className="sidebar">
      <div className="brand">
        <img src="/mark.svg" alt="" width="34" height="31" /> Fuji Rescue
        {close && (
          <button className="icon-btn" onClick={close} aria-label="Close sidebar">
            <X size={20} />
          </button>
        )}
      </div>
      <button className="new-chat" onClick={() => start("auto")}>
        <Plus size={19} /> New chat <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      {groups.map(([title, topics]) => (
        <nav key={title} aria-label={title}>
          <h2>{title}</h2>
          {topics.map((id) => (
            <button key={id} onClick={() => start(id)} aria-pressed={id === current.agent}>
              <Badge agent={id} />
              {agents[id].name}
            </button>
          ))}
        </nav>
      ))}
      <nav className="recent" aria-label="Recent chats">
        <h2>
          Recent chats <small>On this device</small>
        </h2>
        {!threads.length && <p>No chats yet</p>}
        {threads.map((thread) => {
          const title = thread.title ?? thread.turns[0].message;
          if (editing === thread.id)
            return (
              <form
                key={thread.id}
                className="history-item"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = String(new FormData(event.currentTarget).get("title")).trim();
                  if (name && name !== title) rename(thread.id, name);
                  setEditing(undefined);
                }}
              >
                <input
                  name="title"
                  aria-label="Chat title"
                  defaultValue={title}
                  autoFocus
                  onFocus={(event) => event.currentTarget.select()}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setEditing(undefined);
                    }
                  }}
                />
                <button className="icon-btn" type="submit" aria-label="Save chat title">
                  <Check size={16} />
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label="Cancel rename"
                  onClick={() => setEditing(undefined)}
                >
                  <X size={16} />
                </button>
              </form>
            );
          return (
            <div className="history-item" key={thread.id}>
              <button
                onClick={() => select(thread)}
                aria-current={thread.id === current.id ? "page" : undefined}
              >
                <MessageSquare size={16} />
                <span title={title}>{title}</span>
              </button>
              <button
                className="icon-btn"
                aria-label={"Rename chat " + title}
                title="Rename chat"
                onClick={() => setEditing(thread.id)}
              >
                <PenLine size={15} />
              </button>
              <button
                className="icon-btn"
                aria-label={"Delete chat " + title}
                onClick={() => remove(thread)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          );
        })}
      </nav>
      <div className="utilities">
        <button onClick={demos}>
          <CirclePlay size={18} />
          Examples
        </button>
        <button onClick={workshop} aria-haspopup="dialog">
          <Users size={18} />
          Workshop
        </button>
        <button onClick={help}>
          <CircleHelp size={18} />
          Help & safety
        </button>
      </div>
    </aside>
  );
}

const receipt = ["Check a transaction", ReceiptText, ask({ task: "receipt" }, "lookup")] as const;
const recent = ["Recent transactions", History, ask({ task: "discover" }, "address")] as const;
const entry = ["Find an entry", BookOpen, ask({ task: "receipt" }, "code")] as const;
const balance = ["Check my balance", Wallet, ask({ task: "funds" }, "address")] as const;
const healthCheck = [
  "Wallet health check",
  ShieldCheck,
  ask({ task: "health" }, "address"),
] as const;
const transfer = ["Track a transfer", ArrowRightLeft, ask({ task: "transfer" }, "hash")] as const;
const defi = ["Swap or stake AVAX", ArrowRightLeft, explain("defi")] as const;
const swap = [
  "Swap AVAX to USDC",
  ArrowRightLeft,
  editAction({
    kind: "swap",
    amount: "",
    venue: "Best output",
  }),
] as const;
const stake = ["Stake AVAX", Wallet, editAction({ kind: "stake", amount: "" })] as const;
const sendTokens = [
  "Send tokens",
  ArrowRight,
  editAction({
    kind: "send",
    asset: "",
    amount: "",
    recipient: "",
  }),
] as const;
const interact = [
  "Interact with a contract",
  Blocks,
  editAction({
    kind: "read",
    contract: "",
    signature: "",
    args: "[]",
  }),
] as const;
const guestbook = ["What’s a guestbook?", BookOpen, explain("guestbook")] as const;
const write = ["Post a message", PenLine, { task: "post" }] as const;
const create = ["How to create a guestbook", Blocks, { task: "deploy" }] as const;
const basics = ["Crypto basics", BookOpen, { task: "auto", question: "Crypto basics" }] as const;
const guideQuestions = {
  guide_send: "How do I send tokens?",
  guide_swap: "How do swaps work?",
  guide_gas: "What is gas?",
  guide_wallet: "What is a wallet?",
};

type Suggestion = readonly [string, LucideIcon, Query | Answer];
const starters: Record<Agent, Suggestion[]> = {
  auto: [receipt, balance, sendTokens, defi, interact, transfer, basics, guestbook],
  receipt: [receipt, recent, transfer],
  funds: [
    sendTokens,
    defi,
    healthCheck,
    balance,
    transfer,
    ["Recent activity", History, ask({ task: "discover" }, "address")],
  ],
  post: [write, entry],
  deploy: [create, guestbook],
};

const shortLabels: Record<string, string> = {
  "Check a transaction": "Transaction",
  "Check my balance": "Balance",
  "Send AVAX or tokens": "Send tokens",
  "Swap or stake AVAX": "Swap or stake",
  "Interact with a contract": "Contract",
  "Try a demo without a wallet": "Try a demo",
};

function TaskLabel({ label }: { label: string }) {
  const short = shortLabels[label];
  return short ? (
    <>
      <span className="task-full">{label}</span>
      <span className="task-short">{short}</span>
    </>
  ) : (
    label
  );
}

function SendButton({ send }: { send: Send }) {
  return (
    <button
      aria-label="Send AVAX or tokens"
      onClick={() => send("Send AVAX or tokens", startTransfer())}
    >
      <ArrowUpRight size={16} /> <TaskLabel label="Send AVAX or tokens" />
    </button>
  );
}

function SuggestionButton({ item, send }: { item: Suggestion; send: Send }) {
  const [label, Icon, request] = item;
  return (
    <button aria-label={label} onClick={() => send(label, request)}>
      <Icon size={16} />
      <TaskLabel label={label} />
    </button>
  );
}

export function Starters({
  agent,
  send,
  demo,
  welcome,
  connected,
}: {
  agent: Agent;
  send: Send;
  demo?: () => void;
  welcome?: boolean;
  connected?: boolean;
}) {
  const simple = welcome && agent === "auto";
  const items = simple ? [receipt, balance, sendTokens, defi, interact] : starters[agent];
  return (
    <div className={simple ? "chips starters task-grid" : "chips starters"}>
      {items.map((item) =>
        item === sendTokens && (agent === "funds" || (simple && connected)) ? (
          <SendButton key={item[0]} send={send} />
        ) : (
          <SuggestionButton key={item[0]} item={item} send={send} />
        ),
      )}
      {demo && (
        <button
          className="demo-starter"
          aria-label={simple ? "Try a demo without a wallet" : "Try a demo"}
          onClick={demo}
        >
          <CirclePlay size={16} />
          {simple ? <TaskLabel label="Try a demo without a wallet" /> : "Try a demo"}
        </button>
      )}
    </div>
  );
}

const menuEvents: React.HTMLAttributes<HTMLDetailsElement> = {
  onMouseDown(event) {
    if ((event.target as Element).closest("button")) event.preventDefault();
  },
  onBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  },
  onKeyDown(event) {
    if (event.key === "Escape") {
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }
  },
};

export function Composer({
  agent,
  select,
  input,
  busy,
  draft,
  change,
  send,
  cancel,
  prompt,
  cancelInput,
  paste,
  error,
  model,
  models,
  loading,
  selectModel,
}: {
  agent: Agent;
  select: (id: Agent) => void;
  input: RefObject<HTMLTextAreaElement | null>;
  busy: boolean;
  draft: string;
  change: (text: string) => void;
  send: () => void;
  cancel: () => void;
  prompt?: string;
  cancelInput: () => void;
  paste: () => void;
  error: string;
  model?: AIModel;
  models: AIModel[];
  loading: boolean;
  selectModel?: (id: string) => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const modelMenu = useRef<HTMLDetailsElement>(null);
  const [undo, setUndo] = useState<{ original: string; revised: string }>();
  const [refining, setRefining] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setNotice("");
    setRefining(false);
    setUndo((last) => (last?.revised === draft ? last : undefined));
    return () => request.current?.abort();
  }, [draft, agent, model?.id, busy, prompt]);

  async function refine() {
    if (undo) {
      change(undo.original);
      input.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setRefining(true);
    setNotice("");
    try {
      const revised = await refinePrompt(draft, model, controller.signal);
      if (controller.signal.aborted) return;
      if (revised === draft || revised.length > 400) {
        setNotice("No wording changes suggested.");
        return;
      }
      setUndo({ original: draft, revised });
      change(revised);
      input.current?.focus();
    } catch {
      if (!controller.signal.aborted)
        setNotice("Couldn’t refine the prompt. Your draft is unchanged.");
    } finally {
      if (!controller.signal.aborted) setRefining(false);
    }
  }
  const refineLabel = undo ? "Undo refinement" : refining ? "Refining prompt…" : "Refine prompt";
  const currentModel = model?.label ?? (loading ? "Connecting…" : "Local");
  function chooseModel(id: string) {
    modelMenu.current!.open = false;
    selectModel?.(id);
    input.current?.focus();
  }
  const { name, icon: Icon, prompt: placeholder } = agents[agent];
  useLayoutEffect(() => {
    const field = input.current!;
    field.style.height = "auto";
    field.style.height = field.scrollHeight + "px";
  }, [draft, input]);
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="error" role="status">
          {notice}
        </p>
      )}
      <div className="composer">
        {prompt && (
          <div className="replying">
            {prompt}
            <button onClick={cancelInput} aria-label="Cancel reply">
              <X size={16} />
            </button>
          </div>
        )}
        <textarea
          ref={input}
          aria-label="Message"
          aria-busy={loading}
          readOnly={loading}
          rows={1}
          value={draft}
          onChange={(event) => change(event.target.value)}
          placeholder={
            loading ? "Connecting to Fuji Rescue…" : prompt ? "Type your reply…" : placeholder
          }
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy && !refining && !loading && draft.trim()) send();
            }
          }}
        />
        <div className="toolbar">
          <button
            className="composer-action"
            disabled={loading}
            aria-label="Paste from clipboard"
            title="Paste from clipboard"
            onClick={paste}
          >
            <ClipboardPaste size={18} />
          </button>
          {!prompt && (
            <button
              className="composer-action"
              aria-label={refineLabel}
              title={refineLabel}
              disabled={loading || busy || refining || !draft.trim() || draft.length > 400}
              onClick={refine}
            >
              {refining ? (
                <LoaderCircle size={18} className="animate-spin" />
              ) : undo ? (
                <Undo2 size={18} />
              ) : (
                <WandSparkles size={18} />
              )}
            </button>
          )}
          <details className="agent-menu" ref={menu} {...menuEvents}>
            <summary aria-label={"Choose topic, " + name}>
              <Icon className={agent} size={17} />
              <span>{name}</span>
              <ChevronDown size={14} />
            </summary>
            <div>
              {ids.map((id) => (
                <button
                  key={id}
                  disabled={busy}
                  onClick={() => {
                    menu.current!.open = false;
                    select(id);
                  }}
                >
                  <Badge agent={id} />
                  {agents[id].name} {agent === id && <Check size={16} />}
                </button>
              ))}
            </div>
          </details>
          {selectModel && (
            <details className="agent-menu model-menu" ref={modelMenu} {...menuEvents}>
              <summary aria-label={"Choose model, " + currentModel}>
                <span>{currentModel}</span>
                <ChevronDown size={14} />
              </summary>
              <div>
                {models.map((item) => (
                  <button
                    key={item.id}
                    aria-label={item.label}
                    aria-pressed={model?.id === item.id}
                    disabled={busy}
                    onClick={() => chooseModel(item.id)}
                  >
                    <span>
                      {item.label}
                      <small>{item.provider}</small>
                    </span>
                    {item.id === model?.id && <Check size={16} />}
                  </button>
                ))}
                <button aria-pressed={!model} disabled={busy} onClick={() => chooseModel("")}>
                  Local rules {!model && <Check size={16} />}
                </button>
                <p>
                  {loading
                    ? "Checking available models…"
                    : models.length
                      ? "AI receives your question, up to three recent exchanges and check states. Processing may occur outside the EEA. Select Local rules to turn AI off."
                      : "No AI model is connected to this server."}
                </p>
              </div>
            </details>
          )}
          {busy ? (
            <button className="send" onClick={cancel} aria-label="Stop">
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button
              className="send"
              onClick={send}
              disabled={loading || refining || !draft.trim()}
              aria-label="Send message"
            >
              <ArrowUp size={22} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}

export function Reply({
  answer,
  children,
  send,
  report,
  play,
  lesson,
  tokens,
  account,
  remembered,
  latest,
  demo,
  guestbook,
}: {
  answer: Answer;
  children?: ReactNode;
  send: Send;
  report: () => void;
  play: () => void;
  lesson: (mode: "post" | "deploy") => void;
  tokens: Token[];
  account?: string;
  remembered?: string;
  latest: boolean;
  demo: () => void;
  guestbook?: string | null;
}) {
  const { query, text, next, result, discovery, failed, health } = answer;
  const agent = next === "code" || next === "guestbook" ? "post" : agentFor(query.task);
  const funds = result?.funds;
  const intent = result?.intent;
  const contractGuide = answer.topic === "contract";
  const purchaseGuide = ["guide_buy", "guide_usd", "guide_usdc"].includes(result?.next_step ?? "");
  const noGuestbook = guestbook === null;
  const guestbookReceipt =
    isEntryLookup(query) ||
    (guestbook && result?.receipt?.target?.toLowerCase() === guestbook.toLowerCase());
  const needsGuestbook = noGuestbook && (answer.topic === "guestbook" || intent?.lesson === "post");
  const showReceipt =
    result &&
    !intent &&
    !funds &&
    !["needs_topic", "needs_input", "needs_address", "needs_transfer", "guide"].includes(
      result.state,
    ) &&
    (result.state !== "needs_contract" || result.receipt);
  const possibleAccount = next && ["recipient", "address", "signer"].includes(next);
  const newest = health?.latest ?? (discovery && latestSent(discovery));
  const newestHash = newest?.tx_hash;
  const healthAddress = health && query.address;
  return (
    <article className="reply">
      <Badge agent={agent} />
      <div>
        <h3>
          {query.task === "discover"
            ? "Recent transactions"
            : agent === "auto"
              ? "Fuji Rescue"
              : agents[agent].name}
          {query.mode === "demo" && <span>Demo</span>}
          {result?.agent === "fallback" && <small>AI unavailable · Local check</small>}
          {result?.agent === "openrouter" && <small>OpenRouter</small>}
          {result?.agent === "workers_ai" && <small>Workers AI</small>}
        </h3>
        {text && (
          <p>
            <MessageText text={text} />
          </p>
        )}
        {children}
        {needsGuestbook && (
          <p className="hint">
            This lab has no shared guestbook yet. Try a demo or create your own guestbook.
          </p>
        )}
        {next === "address" && query.task === "discover" && (
          <p className="hint">This shares the address with the Avalanche Data API.</p>
        )}
        {next === "address" && query.task === "health" && (
          <p className="hint">
            This shares the address with Fuji RPC and the Avalanche Data API to check balances,
            activity and the newest sent transaction in the sample.
          </p>
        )}
        {health && query.address && (
          <>
            <WalletHealth health={health} address={query.address} />
            <Investigation steps={health.steps} agent="local" />
          </>
        )}
        {result && (showReceipt || funds) && (
          <>
            <IntentComparison result={result} />
            <Investigation steps={result.trace} agent={result.agent} />
          </>
        )}
        {funds && <FundsReport result={funds} />}
        {newest && newestHash && (
          <div className="chips">
            <button
              onClick={() => send("Check newest sent receipt · " + compact(newestHash), newest)}
            >
              <ReceiptText size={15} /> Check newest sent receipt · {compact(newestHash)}
            </button>
          </div>
        )}
        {discovery && (
          <Indexed
            data={discovery}
            sender={query.signer}
            receipt={(tx_hash) =>
              send("Check receipt " + compact(tx_hash), {
                task: "receipt",
                tx_hash,
                signer: query.signer,
              })
            }
            inspect={(item) => {
              const incoming = item.recipient.toLowerCase() === discovery.address.toLowerCase();
              const q: Query = {
                task: "transfer",
                tx_hash: item.tx_hash,
                asset: item.asset,
                address: incoming ? discovery.address : undefined,
              };
              send("Check transfer " + compact(item.tx_hash), incoming ? q : ask(q, "recipient"));
            }}
          />
        )}
        {result?.state === "needs_topic" && <Starters agent="auto" send={send} demo={demo} />}
        <div className="chips">
          {healthAddress && (
            <>
              <button
                onClick={() => send("Refresh wallet health · " + compact(healthAddress), query)}
              >
                Refresh health check
              </button>
              <button
                onClick={() =>
                  send("Recent activity", { task: "discover", address: query.address })
                }
              >
                Recent activity
              </button>
            </>
          )}
          {(answer.topic === "defi" || answer.action?.startsWith("a swap")) && (
            <>
              <SuggestionButton item={swap} send={send} />
              <SuggestionButton item={stake} send={send} />
            </>
          )}
          {(answer.topic === "guestbook" || needsGuestbook) && (
            <button onClick={demo}>
              <CirclePlay size={16} /> Try a demo
            </button>
          )}
          {answer.topic === "guestbook" && (
            <>
              <SuggestionButton item={entry} send={send} />
              <SuggestionButton item={noGuestbook ? create : write} send={send} />
            </>
          )}
          {needsGuestbook && intent && <SuggestionButton item={create} send={send} />}
          {contractGuide ? (
            <>
              <SuggestionButton item={interact} send={send} />
              <SuggestionButton item={receipt} send={send} />
            </>
          ) : result?.next_step === "guide_send" ? (
            <>
              <SuggestionButton item={sendTokens} send={send} />
              <SuggestionButton item={transfer} send={send} />
            </>
          ) : purchaseGuide ? (
            <>
              {result?.next_step === "guide_usd" && (
                <button
                  onClick={() => send("I meant USDC", { task: "auto", question: "I meant USDC" })}
                >
                  I meant USDC
                </button>
              )}
              <SuggestionButton item={balance} send={send} />
              {result?.next_step === "guide_usdc" ? (
                <SuggestionButton item={transfer} send={send} />
              ) : (
                <button
                  onClick={() =>
                    send(guideQuestions.guide_swap, {
                      task: "auto",
                      question: guideQuestions.guide_swap,
                    })
                  }
                >
                  {guideQuestions.guide_swap}
                </button>
              )}
            </>
          ) : answer.action &&
            (!result ||
              result.next_step === "guide_swap" ||
              result.next_step === "guide_limit_order") ? (
            <>
              <SuggestionButton item={balance} send={send} />
              <SuggestionButton item={receipt} send={send} />
            </>
          ) : (
            result?.guidance && (
              <>
                {Object.entries(guideQuestions).map(
                  ([topic, question]) =>
                    topic !== result.next_step && (
                      <button
                        key={question}
                        onClick={() => send(question, { task: "auto", question })}
                      >
                        {question}
                      </button>
                    ),
                )}
                {result.next_step === "guide_basics" && (
                  <button onClick={() => send("Practice with the guestbook", { task: "post" })}>
                    Practice with the guestbook
                  </button>
                )}
                <SuggestionButton item={balance} send={send} />
              </>
            )
          )}
          {failed && <button onClick={() => send("Try again", query)}>Try again</button>}
          {intent && (
            <button onClick={() => lesson(intent.lesson)}>
              {intent.lesson === "post" ? "Show posting steps" : "Show setup steps"}
              <ArrowRight size={15} />
            </button>
          )}
          {showReceipt && (
            <>
              {query.mode === "demo" &&
                result.state === "verified" &&
                result.expected_message === "ALP-42" && (
                  <button
                    onClick={() =>
                      send(
                        "Demo · Compare a successful transaction with the wrong message",
                        demoQuery(5),
                      )
                    }
                  >
                    <ArrowRightLeft size={15} /> Try a wrong message
                  </button>
                )}
              <button onClick={report}>
                <ReceiptText size={15} />
                View report
              </button>
              {result.trace.length > 1 && (
                <button onClick={play}>
                  <CirclePlay size={15} />
                  Replay check
                </button>
              )}
              {result.state === "confirmed" && guestbookReceipt && (
                <button onClick={() => send("Verify guestbook entry", ask(query, "code"))}>
                  Verify guestbook entry
                </button>
              )}
              {!query.signer && !query.reviewed && !next && result.receipt && (
                <button onClick={() => send("Check the sender", ask(query, "signer"))}>
                  Check sender
                </button>
              )}
              {result.next_step === "try_again" && (
                <button onClick={() => send("Check again", query)}>Check again</button>
              )}
            </>
          )}
          {latest && (
            <>
              {next === "lookup" && isEntryLookup(query) && (
                <button onClick={() => send(entry[0], ask(query, "code"))}>{entry[0]}</button>
              )}
              {next === "lookup" && !isEntryLookup(query) && (
                <>
                  <SuggestionButton item={recent} send={send} />
                  <SuggestionButton item={transfer} send={send} />
                </>
              )}
              {next === "hash" && (
                <button
                  onClick={() => send("Find recent activity", ask({ task: "discover" }, "address"))}
                >
                  I don’t have the link
                </button>
              )}
              {possibleAccount && account && query.mode !== "demo" && (
                <button
                  onClick={() =>
                    send(
                      "Use " + account,
                      next === "recipient"
                        ? transferQuery({ ...query, address: account })
                        : next === "signer"
                          ? { ...query, signer: account }
                          : withAddress(query, account),
                    )
                  }
                >
                  Use connected account · {compact(account)}
                </button>
              )}
              {next === "address" &&
                remembered &&
                remembered.toLowerCase() !== account?.toLowerCase() && (
                  <button onClick={() => send("Use " + remembered, withAddress(query, remembered))}>
                    Use last address · {compact(remembered)}
                  </button>
                )}
              {next === "asset" &&
                [{ symbol: "AVAX", address: "AVAX" }, ...tokens].map((token) => (
                  <button
                    key={token.address}
                    title={token.address}
                    onClick={() => send(token.symbol, { ...query, asset: token.address })}
                  >
                    {token.symbol}
                  </button>
                ))}
              {funds?.kind === "balance" && <SendButton send={send} />}
              {funds?.kind === "balance" && (
                <>
                  <button
                    title="Share this address with the Avalanche Data API"
                    onClick={() =>
                      send("Recent activity · " + compact(funds.address), {
                        task: "discover",
                        address: funds.address,
                      })
                    }
                  >
                    Recent activity · {compact(funds.address)}
                  </button>
                  <SuggestionButton item={defi} send={send} />
                </>
              )}
              {funds?.kind === "transfer" && (
                <>
                  <button onClick={() => send("Compare amount", ask(query, "amount"))}>
                    Compare amount
                  </button>
                  <button
                    onClick={() =>
                      send("Check current balance", { task: "funds", address: funds.address })
                    }
                  >
                    Check current balance
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function Pending({ message, steps }: { message: string; steps: Step[] }) {
  return (
    <>
      <p className="user-message">{message}</p>
      <div className="trace live-check" role="status">
        <p className="pending">
          <LoaderCircle size={16} className="animate-spin" />
          Investigating…
        </p>
        <Steps steps={steps} />
      </div>
    </>
  );
}

export function Safety({ model }: { model?: AIModel }) {
  return (
    <footer>
      <ShieldCheck size={15} />
      <span>
        {model && <>Sending a question shares it with {model.provider}. </>}
        Never share passwords, private keys or recovery words.{" "}
        <button data-settings className="underline">
          Cookie settings
        </button>
      </span>
    </footer>
  );
}
