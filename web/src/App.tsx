import { allows } from "./privacy";
import { rememberVerification } from "./recipients";
import { useChatHistory, type ChatHistory } from "./chatHistory";
import { MessageText } from "./CopyValue";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Moon, PanelLeft, Plus, Sun, Users, X } from "lucide-react";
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
  ask,
  basics,
  demoQuery,
  isEntryLookup,
  parseMessage,
  remember,
  replyLabels,
  type Agent,
  type Answer,
  type Query,
} from "./chat";
import { availableModels, defiExamples, examples, type Config, type Step } from "./data";
import type { Asset } from "./transfer";
import { SendFunds, TransferReceipt, useTransfer } from "./SendFunds";
import { completeTransfer, type SendDraft } from "./sendRequest";
import { transferLookup } from "./transferReceipt";
import { Lesson } from "./Lesson";
import type { RequestInput } from "./LessonReceipt";
import { useWorkshop } from "./useWorkshop";
import { Workshop } from "./Workshop";
import { investigate } from "./investigationClient";
import { monitor } from "./monitor";
import { Report } from "./Report";
import { Guide } from "./Guide";
import { WelcomeBlocks } from "./Visual";
import { Replay } from "./Replay";
import { fujiId } from "./wallet";
import { useMetaMask, WalletButton, WalletPanel } from "./MetaMask";
import { WalletAction } from "./WalletAction";
import type { Submission } from "./walletActions";
import { compact, normalizeLookup } from "./playback";

const panels = {
  sidebar: "Chats and topics",
  examples: "Examples",
  help: "Help & safety",
  wallet: "MetaMask wallet",
  workshop: "Fuji workshop",
  report: "Receipt report",
  replay: "Replay check",
};
type Panel = keyof typeof panels;
type LessonMode = "post" | "deploy";
type LessonInput = { field: Parameters<RequestInput>[0]; accept: Parameters<RequestInput>[1] };
const lessonPrompt = {
  message: "Draft your public note. Leave out personal details. You’ll review it before posting.",
  hash: "Paste the transaction ID (hash) or link.",
  sender: "Paste the public wallet address you used to create the guestbook.",
};
const homepage =
  typeof location !== "undefined" && location.hostname === "chat.fujirescue.app"
    ? "https://fujirescue.app/"
    : "/";
const blank: Thread = { id: 0, agent: "auto", turns: [] };

function initialDarkMode() {
  if (typeof window === "undefined") return false;
  try {
    const saved = allows("preferences") && localStorage.getItem("fuji-rescue.theme");
    if (saved) return saved === "dark";
  } catch {
    // The theme switch still works without persistent storage.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function App({ savedChats = { threads: [] } }: { savedChats?: ChatHistory }) {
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
      if (allows("preferences")) localStorage.setItem("fuji-rescue.theme", dark ? "light" : "dark");
    } catch {
      // Storage may be disabled in private browsing.
    }
  }

  const wallet = useMetaMask();
  const workshop = useWorkshop(wallet.session);
  const [config, setConfig] = useState<Config>();
  const [tokens, setTokens] = useState<Asset[]>([]);
  const transfer = useTransfer();
  const activeSend = useRef<SendDraft | undefined>(undefined);
  const [selection, setSelection] = useState<string>();
  const models = availableModels(config);
  const model = selection === undefined ? models[0] : models.find((item) => item.id === selection);
  // Only share guidance produced since this model was selected in this page.
  const aiReplies = useRef(new WeakSet<Answer>());
  function selectModel(id: string) {
    aiReplies.current = new WeakSet();
    setSelection(id);
  }
  const [threads, setThreads] = useState(savedChats.threads);
  const [current, setCurrent] = useState(savedChats.active ?? blank);
  const historyUnavailable = useChatHistory(savedChats, threads, current.id);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const [selected, setSelected] = useState<Answer>();
  const [collapsed, setCollapsed] = useState(true);
  const [lesson, setLesson] = useState<LessonMode>();
  const [lessonInput, setLessonInput] = useState<LessonInput>();
  const followUp = current.followUp;
  const [tracking, setTracking] = useState<Answer>();
  const watching = !!followUp && followUp === tracking && !pending;
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const { agent, turns } = current;
  const empty = !turns.length && !pending;

  useEffect(() => {
    if (location.hash === "#demo") {
      history.replaceState(null, "", location.pathname);
      example();
    }
    fetch("/api/config", { signal: AbortSignal.timeout(6000) })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setConfig(await r.json());
      })
      .catch(() => {
        setConfig({ guestbook: null, openrouter: false, model: "", models: [] });
        setError("I couldn’t reach Fuji Rescue. Refresh the page to try again.");
      });
    fetch("/api/tokens")
      .then(async (r) => {
        if (r.ok) setTokens(await r.json());
      })
      .catch(() => setTokens([]));
    return () => request.current?.abort();
  }, []);
  // Store the receipt on its originating turn even if the user switched chats
  // while MetaMask was open. Old messages can only open a read-only check.
  useLayoutEffect(() => {
    const { source, result } = transfer;
    if (!source || !result) return;
    function record(chat: Thread): Thread {
      const turn = chat.turns.find((t) => t.answer.outgoing === source);
      if (!turn || !result || turn.answer.sent === result) return chat;
      const answer = { ...turn.answer, sent: result };
      const last = turn.answer === chat.followUp;
      return {
        ...chat,
        turns: chat.turns.map((t) => (t === turn ? { ...turn, answer } : t)),
        followUp: last ? answer : chat.followUp,
        memory: last ? { check: transferLookup(result) } : chat.memory,
      };
    }
    setCurrent(record);
    setThreads((list) => list.map(record));
  }, [transfer.source, transfer.result, turns]);
  useEffect(() => {
    if (!watching || !followUp) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Refresh only the submitted hash. Never call an AI model or initiate a wallet action.
    const query = { ...followUp.query, question: undefined };
    if (!query.reviewed && followUp.result?.expected_contract)
      query.guestbook = followUp.result.expected_contract;
    void monitor(
      signal,
      (s) => investigate(query, undefined, s),
      (answer) => {
        if ((answer.result?.funds?.state ?? answer.result?.state) === "pending") return true;
        rememberVerification(answer);
        const updated = turns.map((t) => (t.answer === followUp ? { ...t, answer } : t));
        const next = {
          ...current,
          turns: updated,
          followUp: answer,
          memory: remember(answer, current.memory),
        };
        setCurrent(next);
        setThreads((list) => list.map((t) => (t.id === next.id ? next : t)));
        setSelected((value) => (value === followUp ? answer : value));
        return false;
      },
      2000,
    )
      .catch(() => {
        if (!signal.aborted) setError("Monitoring interrupted. Check the original hash again.");
      })
      .finally(() => {
        if (!signal.aborted) setTracking(undefined);
      });
    return () => controller.abort();
  }, [watching, current, followUp, turns]);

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
  }, [turns, pending, steps, lesson]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (dialog.current?.open) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        start("auto");
      } else if (
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        e.target !== input.current
      ) {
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
    const previous = document.activeElement;
    requestAnimationFrame(() => {
      // A user may already be typing in a newly opened wallet form.
      if (document.activeElement === previous || document.activeElement === document.body) {
        input.current?.focus();
      }
    });
  }
  function stop() {
    setTracking(undefined);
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
    activeSend.current = undefined;
    setCurrent(chat);
    openLesson();
    setDraft("");
    focus();
  }
  function start(agent: Agent) {
    select({ ...blank, agent });
  }
  function changeContext(id: Agent) {
    const next = { ...current, agent: id, followUp: undefined, memory: undefined };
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
    if (model && answer.result?.agent === model.agent) aiReplies.current.add(answer);
    const state = answer.result?.funds?.state ?? answer.result?.state;
    const live = answer.query.mode !== "demo" && answer.query.tx_hash;
    setTracking(live && state === "pending" ? answer : undefined);
    const id = current.id || Date.now() * 1024 + Math.floor(Math.random() * 1024);
    // Keep renames and wallet updates that arrived while waiting for the reply.
    const addTurn = (chat: Thread): Thread => ({
      ...chat,
      id,
      followUp: answer,
      memory: remember(answer, chat.memory),
      turns: [...chat.turns, { message, answer }],
    });
    setThreads((list) => [
      addTurn(list.find((t) => t.id === id) ?? current),
      ...list.filter((t) => t.id !== id),
    ]);
    setCurrent(addTurn);
  }
  function recordSubmission(answer: Answer, submission?: Submission) {
    // The user may change chats while the MetaMask prompt is open.
    const update = (chat: Thread): Thread => {
      if (chat.id !== current.id) return chat;
      return {
        ...chat,
        turns: chat.turns.map((turn) => (turn.answer === answer ? { ...turn, submission } : turn)),
        memory:
          chat.followUp === answer && submission?.state === "submitted"
            ? { check: { task: "receipt", tx_hash: submission.hash, signer: submission.sender } }
            : chat.memory,
      };
    };
    setCurrent(update);
    setThreads((list) => list.map(update));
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
    const explanation = model && "text" in value && value.topic ? value : undefined;
    if ("text" in value && !explanation) {
      if (
        value.outgoing &&
        (transfer.result?.status === "confirmed" || transfer.result?.status === "reverted")
      )
        transfer.clear();
      activeSend.current = value.outgoing;
      // Starter buttons reuse a template. Each wallet turn needs its own identity.
      append(message, value.draft ? { ...value } : value);
      return;
    }
    const query: Query = "text" in value ? { task: "auto", question: message } : value;
    const controller = new AbortController();
    request.current = controller;
    setSteps([]);
    setPending(message);
    try {
      const answer = await investigate(
        query,
        model,
        controller.signal,
        (step) => {
          if (!controller.signal.aborted) setSteps((list) => [...list, step]);
        },
        query.address?.toLowerCase() === wallet.account?.toLowerCase() ? wallet.chain : undefined,
        model && query.task === "auto"
          ? turns.slice(-3).filter(({ answer }) => aiReplies.current.has(answer))
          : [],
        !!explanation,
      );
      if (!controller.signal.aborted) {
        rememberVerification(answer);
        append(
          message,
          explanation
            ? {
                ...explanation,
                result: answer.result,
                text:
                  answer.result?.agent === model?.agent && answer.result?.guidance
                    ? answer.text
                    : explanation.text,
              }
            : answer,
        );
      }
    } catch {
      if (!controller.signal.aborted)
        append(
          message,
          explanation
            ? { ...explanation, text: "AI unavailable. " + explanation.text }
            : {
                query,
                failed: true,
                text: "I couldn’t reach the Lab. Check your connection and try again.",
              },
        );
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
        return setError("Please shorten your message to 280 bytes. Emoji can take several bytes.");
      if (field === "hash" && !/^0x[0-9a-f]{64}$/i.test(value))
        return setError("Paste the full transaction ID or link from your wallet activity.");
      if (field === "sender" && !/^0x[0-9a-f]{40}$/i.test(value))
        return setError("Paste a public address with 40 characters after 0x.");
      accept(value);
      setLessonInput(undefined);
      setDraft("");
      setError("");
      return;
    }
    if (draft.length > 400) return setError("Please keep your question under 400 characters.");
    const continuation =
      activeSend.current &&
      followUp?.outgoing === activeSend.current &&
      !followUp.sent &&
      !transfer.pending &&
      !transfer.result &&
      !transfer.error
        ? completeTransfer(activeSend.current, draft)
        : undefined;
    void send(draft, continuation ?? parseMessage(draft, agent, tokens, followUp, current.memory));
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
    rename: (id: number, title: string) => {
      const update = (chat: Thread) => (chat.id === id ? { ...chat, title } : chat);
      setCurrent(update);
      setThreads((list) => list.map(update));
    },
    remove: (chat: Thread) => {
      if (chat.id === current.id) start("auto");
      setThreads((list) => list.filter((t) => t !== chat));
    },
    help: () => setPanel("help"),
    demos: () => setPanel("examples"),
    workshop: () => setPanel("workshop"),
  };
  function trackTransfer(query: Query) {
    void send("Track transfer " + compact(query.tx_hash!), query);
  }
  function inspect(hash: string) {
    if (selected) void send("Check " + compact(hash), { ...selected.query, tx_hash: hash });
  }
  const title =
    current.title ?? turns[0]?.message ?? (agent === "auto" ? "New chat" : agents[agent].name);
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
          {collapsed && !empty && (
            <button className="icon-btn" onClick={() => start("auto")} aria-label="New chat">
              <Plus size={19} />
            </button>
          )}
          <span className="thread-title">
            {empty && collapsed ? (
              <a href={homepage} className="home-link">
                Fuji Rescue
              </a>
            ) : (
              title
            )}
          </span>
          <span
            className="network"
            role="status"
            title={`Lab checks always use Avalanche Fuji C-Chain (testnet, ${fujiId}).`}
          >
            {!wallet.account ? (
              "Lab · Fuji Testnet"
            ) : wallet.chain === fujiId ? (
              "Wallet · Fuji Testnet"
            ) : (
              <strong>
                Wallet ·{" "}
                {Number.isSafeInteger(wallet.chain) ? "Chain " + wallet.chain : "Unknown network"}
              </strong>
            )}
          </span>
          <button
            className="icon-btn theme-toggle"
            onClick={toggleTheme}
            title={themeLabel}
            aria-label={themeLabel}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {workshop.room && (
            <button
              className="workshop-button"
              aria-label="Workshop"
              aria-haspopup="dialog"
              data-active="true"
              onClick={() => setPanel("workshop")}
            >
              <Users size={18} />
              <span>{workshop.room.number ? "Sharing" : "Dashboard"}</span>
            </button>
          )}
          <WalletButton wallet={wallet} open={() => setPanel("wallet")} />
        </header>
        <div className={empty ? "chat welcome" : "chat"}>
          {empty &&
            (agent === "auto" ? (
              <Guide dark={dark} title={agents.auto.title} demo={() => example()} />
            ) : (
              <div className="introduction">
                <WelcomeBlocks dark={dark} />
                <h1>{agents[agent].title}</h1>
                <p>{agents[agent].description}</p>
              </div>
            ))}
          <div className="thread" ref={thread} hidden={empty}>
            <div className="column" role="log" aria-label="Conversation">
              {turns.map(({ message, answer, submission }, i) => (
                <Fragment key={current.id + "-" + i}>
                  <p className="user-message">
                    <MessageText text={message} />
                  </p>
                  <Reply
                    answer={answer}
                    guestbook={config?.guestbook}
                    latest={i === turns.length - 1 && followUp === answer && !pending}
                    send={send}
                    lesson={openLesson}
                    account={wallet.account}
                    remembered={current.memory?.address}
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
                  >
                    {answer.sent ? (
                      <section className="transfer">
                        <TransferReceipt
                          sent={answer.sent}
                          track={trackTransfer}
                          stop={transfer.stop}
                        />
                      </section>
                    ) : (
                      answer.outgoing &&
                      (followUp === answer && !pending ? (
                        <SendFunds
                          draft={answer.outgoing}
                          onEdit={() => {
                            activeSend.current = undefined;
                          }}
                          wallet={wallet}
                          tokens={tokens}
                          transfer={transfer}
                          track={trackTransfer}
                          cancel={() => changeContext(agent)}
                        />
                      ) : (
                        <p>Draft closed.</p>
                      ))
                    )}
                    {answer.draft && (submission || (followUp === answer && !pending)) && (
                      <WalletAction
                        initial={answer.draft}
                        submission={submission}
                        record={(status) => recordSubmission(answer, status)}
                        tokens={tokens}
                        wallet={wallet}
                        send={send}
                      />
                    )}
                  </Reply>
                </Fragment>
              ))}
              {watching && (
                <button className="outline" onClick={() => setTracking(undefined)}>
                  Monitoring Fuji · Stop monitoring
                </button>
              )}
              {pending && <Pending message={pending} steps={steps} />}
            </div>
            <div className="column live-lesson" hidden={!lesson}>
              <div className="panel-title">
                <h2>{lesson === "post" ? "Post a guestbook entry" : "Create a guestbook"}</h2>
                <button aria-label="Close lesson" onClick={() => openLesson()}>
                  <X size={18} />
                </button>
              </div>
              <Lesson
                onProgress={workshop.onProgress}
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
                      : ask({ task: "receipt", question: "Check my guestbook entry" }, "lookup"),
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
                    ? followUp.next === "lookup" && isEntryLookup(followUp.query)
                      ? "Guestbook transaction link or ID"
                      : replyLabels[followUp.next]
                    : undefined
              }
              cancelInput={cancelReply}
              model={model}
              models={models}
              loading={!config}
              selectModel={lessonInput ? undefined : selectModel}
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
            {empty && (
              <Starters
                agent={agent}
                send={send}
                welcome
                connected={!!wallet.account}
                demo={agent === "auto" || agent === "post" ? () => example() : undefined}
              />
            )}
          </div>
        </div>
        {/* The pre-signing tab record survives even if chat history never committed. */}
        {!transfer.source && transfer.result?.hash === null && (
          <p className="history-warning" role="alert">
            Transfer status unknown. Check MetaMask activity before sending again.{" "}
            <button className="underline" onClick={() => setPanel("wallet")}>
              View transfer
            </button>
          </p>
        )}
        {historyUnavailable && allows("history") && (
          <p className="history-warning" role="status">
            Chat storage unavailable. Changes may not survive a reload.
          </p>
        )}
        <Safety model={model} />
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
              {panel === "workshop" && (
                <Workshop workshop={workshop} wallet={wallet} model={model} />
              )}
              {panel === "wallet" && (
                <WalletPanel
                  transfer={
                    (wallet.chain === fujiId || transfer.pending || transfer.result) && (
                      <SendFunds
                        wallet={wallet}
                        tokens={tokens}
                        transfer={transfer}
                        track={trackTransfer}
                      />
                    )
                  }
                  wallet={wallet}
                  busy={!!pending}
                  health={() => {
                    if (wallet.account)
                      void send("Wallet health check · " + compact(wallet.account), {
                        task: "health",
                        address: wallet.account,
                      });
                  }}
                  search={() => {
                    if (wallet.account)
                      void send("Find receipts from " + wallet.account, {
                        task: "discover",
                        address: wallet.account,
                        signer: wallet.account,
                      });
                  }}
                />
              )}
              {panel === "examples" && (
                <>
                  <h3>Guestbook</h3>
                  <p>
                    Post an entry to add a public message to an existing guestbook. Create a
                    guestbook to deploy a new contract that others can sign.
                  </p>
                  <button
                    disabled={!!pending}
                    onClick={() => void send("Create a guestbook", { task: "deploy" })}
                  >
                    <span>Create a guestbook</span> <small>Setup guide</small>
                  </button>
                  <h3>Swap or stake AVAX</h3>
                  <p>
                    Pick an example to try in chat. You can change the amount and see sample results
                    without a wallet. Nothing is sent unless you approve it in MetaMask.
                  </p>
                  {defiExamples.map(([command, hint]) => (
                    <button
                      className="defi-example"
                      key={command}
                      disabled={!!pending}
                      onClick={() => void send(command, parseMessage(command, "auto", tokens))}
                    >
                      <span>
                        <span>{command}</span>
                        <small>{hint}</small>
                      </span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                  <h3>Check a transaction</h3>
                  <p>
                    Demos use made-up guestbook transactions. Start a message with “Demo” to try
                    your own simulated search. The live example checks a public Fuji receipt.
                  </p>
                  {[1, 2, 3, 4, 5, 6, 0].map((index) => (
                    <button key={index} disabled={!!pending} onClick={() => example(index)}>
                      {index === 1 ? "Find a guestbook entry" : examples()[index][0]}
                      <small>{index ? "Demo" : "Live"}</small>
                    </button>
                  ))}
                </>
              )}
              {panel === "help" && (
                <>
                  <h3>New to Fuji?</h3>
                  <p>
                    {basics.fuji} Ask about sending or swapping tokens, paste a transaction link or
                    check a public wallet address. Choose “Try a demo” to find a sample guestbook
                    message without connecting a wallet.
                  </p>
                  <h3>What’s a guestbook?</h3>
                  <p>
                    {basics.guestbook} Choose Guestbook to write or find a message. To set up your
                    own public board, open Examples and choose Create a guestbook.
                  </p>
                  <h3>Do I need a wallet?</h3>
                  <p>
                    {basics.wallet} {basics.fee}
                  </p>
                  <h3>How can I check what happened?</h3>
                  <p>
                    {basics.hash} If you’re unsure whether it went through, check the original
                    receipt before sending again.
                  </p>
                  <p>
                    <a href={homepage}>Fuji Rescue</a> · <a href="/privacy/">Privacy</a> ·{" "}
                    <a href="/legal/">Legal notice</a>
                  </p>
                  <h3>What gets shared?</h3>
                  <p>
                    Live checks send public details to Avalanche Fuji. Recent activity uses the
                    Avalanche Data API. Use a separate test account. Only you can approve a
                    transaction in MetaMask. Never paste passwords, recovery words or private keys.
                  </p>
                  <h3>Using the chat</h3>
                  <p>
                    Ask a new question to change topics. Use × to cancel an exact guestbook message
                    reply first. Press Shift + Enter for a new line. With history enabled, chats and
                    receipts are saved in this browser. Delete chats in the sidebar. Public posts
                    are permanent. To prepare a transfer, type “Send 0.1 AVAX to” followed by a
                    public Fuji address. Try “Swap 0.1 AVAX to USDC” or “Stake 0.1 AVAX” to simulate
                    a Fuji transaction. Review the fee and confirm in MetaMask.
                  </p>
                  {models.length > 0 && (
                    <>
                      <p>
                        {model
                          ? model.provider + " processes questions and masked edits."
                          : "Local rules are active."}{" "}
                        AI can receive up to three recent exchanges with the same model, input flags
                        and check results. Processing may occur outside the EEA. Wallet commands
                        stay in the browser until you preview them with your wallet.
                      </p>
                      <button
                        className="outline"
                        disabled={!!pending}
                        onClick={() => selectModel(model ? "" : models[0].id)}
                      >
                        {model ? "Use local rules" : "Use " + models[0].label}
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
                  dark={dark}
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
