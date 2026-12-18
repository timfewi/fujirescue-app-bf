import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Moon, PanelLeft, Sun, X } from "lucide-react";
import {
  agents,
  Composer,
  Pending,
  Reply,
  Safety,
  Sidebar,
  Starters,
  type Thread,
} from "./ChatView";
import {
  agentFor,
  ask,
  demoQuery,
  investigate,
  parseMessage,
  type Agent,
  type Answer,
  type Query,
} from "./chat";
import { examples, type Config } from "./data";
import type { Token } from "./Funds";
import { Lesson } from "./Lesson";
import type { RequestInput } from "./LessonReceipt";
import { Report } from "./Report";
import { WelcomeBlocks } from "./Visual";
import { Replay } from "./Replay";
import { useMetaMask, WalletButton, WalletPanel } from "./MetaMask";
import { compact, normalizeLookup } from "./playback";

const panels = {
  sidebar: "Chats and agents",
  examples: "Examples",
  help: "Help & safety",
  wallet: "MetaMask",
  report: "Receipt report",
  replay: "Replay check",
};
type Panel = keyof typeof panels;
type LessonMode = "post" | "deploy";
type LessonInput = { field: Parameters<RequestInput>[0]; accept: Parameters<RequestInput>[1] };
const lessonPrompt = {
  message: "Write your public guestbook message. The limit is 280 bytes.",
  hash: "Paste the transaction hash or explorer link.",
  sender: "Paste the public address that deployed the guestbook.",
};
const blank: Thread = { id: 0, agent: "auto", turns: [] };

function initialDarkMode() {
  if (typeof window === "undefined") return false;
  try {
    const saved = localStorage.getItem("fuji-rescue.theme");
    if (saved) return saved === "dark";
  } catch {
    // The theme switch still works without persistent storage.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function App() {
  const [dark, setDark] = useState(initialDarkMode);
  const themeLabel = dark ? "Switch to light mode" : "Switch to dark mode";
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#090909" : "#ffffff");
  }, [dark]);
  function toggleTheme() {
    setDark(!dark);
    try {
      localStorage.setItem("fuji-rescue.theme", dark ? "light" : "dark");
    } catch {
      // Storage may be disabled in private browsing.
    }
  }

  const wallet = useMetaMask();
  const [config, setConfig] = useState<Config>();
  const [tokens, setTokens] = useState<Token[]>([]);
  const [grok, setGrok] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [current, setCurrent] = useState(blank);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const [selected, setSelected] = useState<Answer>();
  const [collapsed, setCollapsed] = useState(false);
  const [lesson, setLesson] = useState<LessonMode>();
  const [lessonInput, setLessonInput] = useState<LessonInput>();
  const followUp = current.followUp;
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const counter = useRef(0);
  const { agent, turns } = current;
  const empty = !turns.length && !pending;

  useEffect(() => {
    fetch("/api/config")
      .then(async (r) => {
        if (!r.ok) throw Error();
        setConfig(await r.json());
      })
      .catch(() => setError("I couldn’t reach the Lab. Check that the local API is running."));
    fetch("/api/tokens")
      .then(async (r) => {
        if (r.ok) setTokens(await r.json());
      })
      .catch(() => setTokens([]));
    return () => request.current?.abort();
  }, []);
  useLayoutEffect(() => {
    if (panel) {
      if (!dialog.current?.open) dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [panel]);
  useLayoutEffect(() => {
    const list = thread.current;
    if (!list) return;
    if (lesson) list.querySelector(".live-lesson")?.scrollIntoView({ block: "start" });
    else if (!pending)
      list.querySelector(".reply:last-of-type")?.scrollIntoView({ block: "nearest" });
    else list.scrollTop = list.scrollHeight;
  }, [turns, pending, lesson]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (dialog.current?.open) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        start("auto");
      } else if (e.key === "/" && e.target !== input.current) {
        e.preventDefault();
        input.current?.focus();
      } else if (
        e.key === "Escape" &&
        e.target === input.current &&
        (lessonInput || followUp?.next)
      )
        cancelReply();
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });

  function focus() {
    requestAnimationFrame(() => input.current?.focus());
  }
  function stop() {
    request.current?.abort();
    request.current = null;
    setPending("");
  }
  function openLesson(mode?: LessonMode) {
    if (mode && request.current) return;
    if (mode) changeContext(agent);
    if (lessonInput) setDraft("");
    setLesson(mode);
    setLessonInput(undefined);
    setError("");
  }
  function select(chat: Thread) {
    stop();
    setPanel(undefined);
    setCurrent(chat);
    openLesson();
    setDraft("");
    focus();
  }
  function start(agent: Agent) {
    select({ ...blank, agent });
  }
  function changeContext(id: Agent) {
    const next = { ...current, agent: id, followUp: undefined };
    setCurrent(next);
    setThreads((list) => list.map((t) => (t.id === next.id ? next : t)));
  }
  function chooseAgent(id: Agent) {
    if (id !== agent || followUp?.next) {
      changeContext(id);
      openLesson();
    }
    focus();
  }
  function append(message: string, answer: Answer) {
    const next = {
      ...current,
      id: current.id || ++counter.current,
      followUp: answer,
      turns: [...turns, { message, answer }],
    };
    setThreads((list) => [next, ...list.filter((t) => t.id !== next.id)]);
    setCurrent(next);
  }
  async function send(message: string, value: Query | Answer) {
    if (request.current) return;
    setPanel(undefined);
    setError("");
    if ("code" in value && value.code && new TextEncoder().encode(value.code).length > 280) {
      setError("Please shorten the guestbook message to 280 bytes or less.");
      return;
    }
    setDraft("");
    openLesson();
    focus();
    if ("text" in value) {
      append(message, value);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(message);
    try {
      const answer = await investigate(value, grok, controller.signal);
      if (!controller.signal.aborted) append(message, answer);
    } catch {
      if (!controller.signal.aborted)
        append(message, {
          query: value,
          failed: true,
          text: "I couldn’t reach the Lab. Check your connection and try again.",
        });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending("");
      }
    }
  }
  function cancelReply() {
    setLessonInput(undefined);
    changeContext(agent);
    setDraft("");
    setError("");
  }
  function submit() {
    if (lessonInput) {
      const { field, accept } = lessonInput;
      const value = field === "message" ? draft : normalizeLookup(draft);
      if (field === "message" && new TextEncoder().encode(value).length > 280)
        return setError("Your message is over 280 bytes. Please shorten it.");
      if (field === "hash" && !/^0x[0-9a-f]{64}$/i.test(value))
        return setError("Paste a full public transaction hash or link.");
      if (field === "sender" && !/^0x[0-9a-f]{40}$/i.test(value))
        return setError("Paste a public address with 40 characters after 0x.");
      accept(value);
      setLessonInput(undefined);
      setDraft("");
      setError("");
      return;
    }
    if (draft.length > 400) return setError("Please keep your question under 400 characters.");
    void send(draft, parseMessage(draft, agent, tokens, followUp));
  }
  function example(index = 1) {
    const [name, input] = examples()[index];
    void send((index ? "Demo · " : "") + name + " · " + compact(input), demoQuery(index));
  }
  const sidebar = {
    threads,
    current,
    select,
    start,
    remove: (chat: Thread) => {
      if (chat.id === current.id) start("auto");
      setThreads((list) => list.filter((t) => t !== chat));
    },
    help: () => setPanel("help"),
    demos: () => setPanel("examples"),
  };
  function inspect(hash: string) {
    if (selected) void send("Check " + compact(hash), { ...selected.query, tx_hash: hash });
  }
  const title = turns[0]?.message ?? (agent === "auto" ? "New chat" : agents[agent].name);
  return (
    <div className={"workspace" + (collapsed ? " collapsed" : "")}>
      {!collapsed && <Sidebar {...sidebar} />}
      <main>
        <header>
          <button
            className="icon-btn"
            aria-label="Toggle sidebar"
            onClick={() => {
              if (matchMedia("(max-width: 800px)").matches) setPanel("sidebar");
              else setCollapsed(!collapsed);
            }}
          >
            <PanelLeft size={19} />
          </button>
          <span className="thread-title">{title}</span>
          <span className="network">
            <span aria-hidden="true" /> Fuji Testnet
          </span>
          <button
            className="icon-btn theme-toggle"
            onClick={toggleTheme}
            title={themeLabel}
            aria-label={themeLabel}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <WalletButton wallet={wallet} open={() => setPanel("wallet")} />
        </header>
        <div className={empty ? "chat welcome" : "chat"}>
          {empty && (
            <div className="introduction">
              <WelcomeBlocks dark={dark} />
              <h1>{agent === "auto" ? "How can I help today?" : agents[agent].name}</h1>
            </div>
          )}
          <div className="thread" ref={thread} hidden={empty}>
            <div className="column" role="log" aria-label="Conversation">
              {turns.map(({ message, answer }, i) => (
                <Fragment key={current.id + "-" + i}>
                  <p className="user-message">{message}</p>
                  <Reply
                    answer={answer}
                    latest={i === turns.length - 1 && followUp === answer && !pending}
                    send={send}
                    lesson={openLesson}
                    account={wallet.account}
                    tokens={tokens}
                    demo={() => example()}
                    report={() => {
                      setSelected(answer);
                      setPanel("report");
                    }}
                    play={() => {
                      setSelected(answer);
                      setPanel("replay");
                    }}
                  />
                </Fragment>
              ))}
              {pending && <Pending message={pending} />}
            </div>
            <div className="column live-lesson" hidden={!lesson}>
              <div className="panel-title">
                <h2>{lesson === "post" ? "Post a guestbook entry" : "Deploy a guestbook"}</h2>
                <button aria-label="Close lesson" onClick={() => openLesson()}>
                  <X size={18} />
                </button>
              </div>
              <Lesson
                wallet={wallet}
                mode={lesson ?? "post"}
                demo={!lesson}
                editingMessage={lessonInput?.field === "message"}
                requestInput={(field, accept, initial = "") => {
                  setLessonInput({ field, accept });
                  setDraft(initial);
                  setError("");
                  focus();
                }}
                selectPost={() => openLesson("post")}
                rescue={(hash, guestbook, signer, code) =>
                  void send(
                    "Check my guestbook entry",
                    code && guestbook && signer
                      ? {
                          task: "receipt",
                          tx_hash: hash || undefined,
                          guestbook,
                          signer,
                          code,
                          reviewed: true,
                        }
                      : ask({ task: "receipt" }, "lookup"),
                  )
                }
              />
            </div>
          </div>
          <div className="column compose-area">
            <Composer
              agent={agent}
              input={input}
              select={chooseAgent}
              busy={!!pending}
              draft={draft}
              change={(value) => {
                setDraft(value);
                setError("");
              }}
              send={submit}
              cancel={() => {
                stop();
                if (!draft) setDraft(pending);
                focus();
              }}
              prompt={
                lessonInput
                  ? lessonPrompt[lessonInput.field]
                  : followUp?.next && !pending
                    ? "Replying to " + agents[agentFor(followUp.query.task)].name
                    : undefined
              }
              cancelInput={cancelReply}
              grok={grok && !lessonInput}
              error={error}
              paste={async () => {
                try {
                  setDraft(draft + (await navigator.clipboard.readText()));
                  setError("");
                } catch {
                  setError("Paste directly into the chat to continue.");
                }
                focus();
              }}
            />
            {empty && <Starters agent={agent} send={send} demo={() => example()} />}
          </div>
        </div>
        <Safety />
      </main>
      <dialog
        ref={dialog}
        aria-label={panel && panels[panel]}
        className={panel}
        onClose={() => {
          if (!dialog.current?.open) {
            setPanel(undefined);
            setSelected(undefined);
          }
        }}
      >
        {panel === "sidebar" ? (
          <Sidebar {...sidebar} close={() => setPanel(undefined)} />
        ) : (
          panel && (
            <>
              <div className="panel-title">
                <h2>{panels[panel]}</h2>
                <button onClick={() => setPanel(undefined)} aria-label="Close">
                  <X size={19} />
                </button>
              </div>
              {panel === "wallet" && (
                <WalletPanel
                  wallet={wallet}
                  search={() => {
                    if (wallet.account)
                      void send(
                        "Find receipts from " + wallet.account,
                        ask({ task: "receipt", signer: wallet.account }, "lookup"),
                      );
                  }}
                />
              )}
              {panel === "examples" && (
                <>
                  <p>
                    Try a simulated receipt or check a real transaction on Fuji. No wallet needed.
                    Start a message with “Demo” to try your own simulated receipt search.
                  </p>
                  {[1, 2, 3, 4, 5, 6, 0].map((index) => (
                    <button key={index} disabled={!!pending} onClick={() => example(index)}>
                      {examples()[index][0]}
                      <small>{index ? "Demo" : "Live"}</small>
                    </button>
                  ))}
                </>
              )}
              {panel === "help" && (
                <>
                  <h3>Start with a question</h3>
                  <p>
                    Paste a public transaction link, wallet address or guestbook code. I’ll ask for
                    any other details. Cancel a reply with × to change topics. Use Shift + Enter for
                    a new line. Chats clear when you reload.
                  </p>
                  <h3>How checks work</h3>
                  <p>
                    Live checks send public details to Avalanche Fuji. Recent activity uses the
                    Avalanche Data API. Examples marked Demo use simulated data.
                  </p>
                  <h3>Keep your wallet safe</h3>
                  <p>
                    Only use a separate test account. Guestbook messages are permanent and public.
                    Each transaction needs your approval in MetaMask. If you’re unsure whether it
                    went through, check the original receipt before sending again.
                  </p>
                  <h3>Assistant</h3>
                  <p>
                    Local rules match questions to workshop tasks. Chat can’t sign transactions.
                  </p>
                  {config?.grok && (
                    <>
                      <p>
                        Grok receives questions with hex IDs removed, available inputs and check
                        states. Charges may apply.
                      </p>
                      <button
                        className="outline"
                        aria-pressed={grok}
                        onClick={() => setGrok(!grok)}
                      >
                        {grok ? "Turn off Grok" : "Use Grok this session"} · {config.model}
                      </button>
                    </>
                  )}
                  <a
                    className="explorer"
                    href="https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Guestbook workshop <ArrowUpRight size={16} />
                  </a>
                </>
              )}
              {panel === "report" && selected?.result && (
                <Report
                  result={selected.result}
                  demo={selected.query.mode === "demo"}
                  inspect={inspect}
                />
              )}
              {panel === "replay" && selected?.result && (
                <Replay
                  result={selected.result}
                  inspect={inspect}
                  input={selected.query.tx_hash || selected.query.code || ""}
                />
              )}
            </>
          )
        )}
      </dialog>
    </div>
  );
}
