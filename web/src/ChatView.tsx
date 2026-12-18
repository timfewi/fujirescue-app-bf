import { useLayoutEffect, useRef, type RefObject } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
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
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { agentFor, ask, transferQuery, type Agent, type Answer, type Query } from "./chat";
import { FundsReport, Indexed, type Token } from "./Funds";
import { compact } from "./playback";

export const agents = {
  auto: {
    name: "Auto-select",
    icon: Sparkles,
    prompt: "Ask a question or paste a transaction link…",
  },
  receipt: {
    name: "Receipt Finder",
    icon: ReceiptText,
    prompt: "Paste a transaction link, hash or guestbook message…",
  },
  funds: {
    name: "Funds Tracker",
    icon: Wallet,
    prompt: "Ask about a transfer or paste a public wallet address…",
  },
  post: {
    name: "Guestbook Guide",
    icon: BookOpen,
    prompt: "Ask how to post your first guestbook message…",
  },
  deploy: {
    name: "Contract Builder",
    icon: Blocks,
    prompt: "Ask how to create a guestbook on Fuji…",
  },
};
const ids = Object.keys(agents) as Agent[];

export type Turn = { message: string; answer: Answer };
export type Thread = { id: number; turns: Turn[]; agent: Agent; followUp?: Answer };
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
  remove,
  start,
  help,
  demos,
  close,
}: {
  threads: Thread[];
  current: Thread;
  select: (thread: Thread) => void;
  remove: (thread: Thread) => void;
  start: (agent: Agent) => void;
  help: () => void;
  demos: () => void;
  close?: () => void;
}) {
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
      <nav aria-label="Agents">
        <h2>Agents</h2>
        {ids.slice(1).map((id) => (
          <button key={id} onClick={() => start(id)} aria-pressed={id === current.agent}>
            <Badge agent={id} />
            {agents[id].name}
          </button>
        ))}
      </nav>
      <nav className="recent" aria-label="Recent chats">
        <h2>Recent chats</h2>
        {!threads.length && <p>No chats yet</p>}
        {threads.map((thread) => (
          <div className="history-item" key={thread.id}>
            <button
              onClick={() => select(thread)}
              aria-current={thread.id === current.id ? "page" : undefined}
            >
              <MessageSquare size={16} />
              <span>{thread.turns[0].message}</span>
            </button>
            <button
              className="icon-btn"
              aria-label={"Delete chat " + thread.turns[0].message}
              onClick={() => remove(thread)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </nav>
      <div className="utilities">
        <button onClick={demos}>
          <CirclePlay size={18} />
          Examples
        </button>
        <button onClick={help}>
          <CircleHelp size={18} />
          Help & safety
        </button>
      </div>
    </aside>
  );
}

const receipt = ["Find a receipt", ReceiptText, ask({ task: "receipt" }, "lookup")] as const;
const entry = ["Find my guestbook entry", BookOpen, ask({ task: "receipt" }, "code")] as const;
const balance = ["Check my balance", Wallet, ask({ task: "funds" }, "address")] as const;
const transfer = ["Track a transfer", ArrowRightLeft, ask({ task: "transfer" }, "hash")] as const;

const starters: Record<Agent, (readonly [string, LucideIcon, Query | Answer])[]> = {
  auto: [receipt, balance, transfer],
  receipt: [receipt, entry],
  funds: [balance, transfer, ["Recent activity", History, ask({ task: "discover" }, "address")]],
  post: [["Post my first entry", PenLine, { task: "post" }], entry],
  deploy: [["Deploy a guestbook", Blocks, { task: "deploy" }]],
};

export function Starters({ agent, send, demo }: { agent: Agent; send: Send; demo: () => void }) {
  return (
    <div className="chips starters">
      {starters[agent].map(([label, Icon, request]) => (
        <button key={label} onClick={() => send(label, request)}>
          <Icon size={16} />
          {label}
        </button>
      ))}
      {(agent === "auto" || agent === "receipt") && (
        <button onClick={demo}>
          <CirclePlay size={16} />
          Try a demo
        </button>
      )}
    </div>
  );
}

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
  grok,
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
  grok: boolean;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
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
          rows={1}
          value={draft}
          onChange={(event) => change(event.target.value)}
          placeholder={prompt ? "Type your reply…" : placeholder}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy && draft.trim()) send();
            }
          }}
        />
        <div className="toolbar">
          <button
            className="paste"
            aria-label="Paste from clipboard"
            title="Paste from clipboard"
            onClick={paste}
          >
            <ClipboardPaste size={18} />
          </button>
          <details
            className="agent-menu"
            ref={menu}
            onMouseDown={(event) => {
              if ((event.target as Element).closest("button")) event.preventDefault();
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary aria-label={"Choose agent, " + name}>
              <Icon className={agent} size={17} />
              {name}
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
          {grok && <span className="model">Grok</span>}
          {busy ? (
            <button className="send" onClick={cancel} aria-label="Stop">
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button
              className="send"
              onClick={send}
              disabled={!draft.trim()}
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
  send,
  report,
  play,
  lesson,
  tokens,
  account,
  latest,
  demo,
}: {
  answer: Answer;
  send: Send;
  report: () => void;
  play: () => void;
  lesson: (mode: "post" | "deploy") => void;
  tokens: Token[];
  account?: string;
  latest: boolean;
  demo: () => void;
}) {
  const { query, text, next, result, discovery, failed } = answer;
  const agent = agentFor(query.task);
  const funds = result?.funds;
  const intent = result?.intent;
  const receipt =
    result &&
    !intent &&
    !funds &&
    !["needs_topic", "needs_input", "needs_address", "needs_transfer"].includes(result.state) &&
    (result.state !== "needs_contract" || result.receipt);
  const possibleAccount = next && ["recipient", "address", "signer"].includes(next);
  return (
    <article className="reply">
      <Badge agent={agent} />
      <div>
        <h3>
          {agent === "auto" ? "Fuji Rescue" : agents[agent].name}
          {query.mode === "demo" && <span>Demo</span>}
          {result?.agent === "fallback" && <small>Grok unavailable · Local check</small>}
          {result?.agent === "grok" && <small>Grok</small>}
        </h3>
        {text && <p>{text}</p>}
        {next === "address" && query.task === "discover" && (
          <p className="hint">This shares the address with the Avalanche Data API.</p>
        )}
        {funds && <FundsReport result={funds} />}
        {discovery && (
          <Indexed
            data={discovery}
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
          {failed && <button onClick={() => send("Try again", query)}>Try again</button>}
          {intent && (
            <button onClick={() => lesson(intent.lesson)}>
              {intent.lesson === "post" ? "Open posting lesson" : "Open deployment lesson"}
              <ArrowRight size={15} />
            </button>
          )}
          {receipt && (
            <>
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
              {result.state === "confirmed" && (
                <button onClick={() => send("Verify guestbook entry", ask(query, "guestbook"))}>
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
              {next === "lookup" && (
                <button onClick={() => send("I only have the message", ask(query, "code"))}>
                  I only have the message
                </button>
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
                        : { ...query, [next === "signer" ? "signer" : "address"]: account },
                    )
                  }
                >
                  Use connected account · {compact(account)}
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
              {funds?.kind === "balance" && (
                <button
                  onClick={() => send("Find recent activity", ask({ task: "discover" }, "address"))}
                >
                  Recent activity
                </button>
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

export function Pending({ message }: { message: string }) {
  return (
    <>
      <p className="user-message">{message}</p>
      <p className="pending" role="status">
        <LoaderCircle size={16} className="animate-spin" />
        Checking…
      </p>
    </>
  );
}

export function Safety() {
  return (
    <footer>
      <ShieldCheck size={15} />
      Never share your private key or recovery phrase.
    </footer>
  );
}
