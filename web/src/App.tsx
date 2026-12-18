import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Coins,
  PenLine,
  Blocks,
  BookOpen,
  Check,
  CircleHelp,
  Clipboard,
  ClipboardCheck,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
  Pause,
  Play,
  Search,
  StepForward,
  Radio,
  FileSearch,
  Link2Off,
  Split,
  Unplug,
  Ban,
  FileWarning,
  SkipForward,
  LoaderCircle,
  ChevronRight,
  History,
  Maximize,
  Minimize,
  Zap,
} from "lucide-react";
import { examples, initial, type Config, type Inquiry, type Result } from "./data";
import { Funds, FundsReport } from "./Funds";
import { Lesson } from "./Lesson";
import { InquiryForm, type SearchForm } from "./InquiryForm";
import { Report } from "./Report";
import { useMetaMask, WalletButton, WalletPanel } from "./MetaMask";
import { Visual } from "./Visual";
import { normalizeLookup, framesFor, compact, groupsFor } from "./playback";

const hashPattern = /^0x[0-9a-f]{64}$/i;
const addressPattern = /^0x[0-9a-f]{40}$/i;
const icons = [Radio, Link2Off, FileWarning, Split, Unplug, Ban];
const order = [1, 3, 2, 4, 5, 0];
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

const pages = [
  ["rescue", "Receipt rescue", FileSearch],
  ["funds", "Funds & transfers", Coins],
  ["post", "First transaction", PenLine],
  ["deploy", "Deploy contract", Blocks],
] as const;
type Page = (typeof pages)[number][0];

const panelNames = {
  ask: "Ask the assistant",
  form: "Custom search",
  help: "Quick guide",
  report: "Inspection log",
  wallet: "MetaMask",
};

export function App() {
  const wallet = useMetaMask();
  const [page, setPage] = useState<Page>("rescue");
  const [address, setAddress] = useState("");
  const learning = page === "post" || page === "deploy";
  const [config, setConfig] = useState<Config>();
  const [entry, setEntry] = useState("");
  const [form, setForm] = useState<SearchForm>(initial);
  const [reviewedPost, setReviewedPost] = useState(false);
  const [active, setActive] = useState<Inquiry>({ ...initial, mode: "demo", input: "ALP-42" });
  const [grok, setGrok] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [panel, setPanel] = useState<keyof typeof panelNames>("help");
  const [speed, setSpeed] = useState(1);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [graph, setGraph] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [reduced, setReduced] = useState(reduce.matches);
  const [recent, setRecent] = useState<Inquiry[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const cases = examples();
  const support = result?.funds || result?.intent;
  const frames = result && !support ? framesFor(result) : [];
  const frame = frames[step];
  const done = frame?.phase === "done";
  const ok = !!result && ["verified", "confirmed"].includes(result.state);
  const groups = groupsFor(frames);
  const current = groups.findIndex((i) => i.phase === frame?.phase);
  const test = (!busy && !result) || active.mode === "demo";

  useEffect(() => {
    const change = () => setReduced(reduce.matches);
    reduce.addEventListener("change", change);
    fetch("/api/config")
      .then(async (r) => {
        if (!r.ok) throw Error();
        setConfig(await r.json());
      })
      .catch(() => setError("Local API unavailable."));
    return () => reduce.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (!frame || done || paused) return;
    const timer = setTimeout(
      () => setStep((n) => Math.min(n + 1, frames.length - 1)),
      frame.duration / speed,
    );
    return () => clearTimeout(timer);
  }, [step, result, paused, speed]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        page !== "rescue" ||
        support ||
        dialog.current?.open ||
        e.target instanceof HTMLTextAreaElement ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement
      )
        return;
      if (!immersive && e.key === "/") {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") setImmersive(false);
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (result) togglePlay();
        else if (!busy) select(1);
      }
      if (result && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        seek(step + (e.key === "ArrowRight" ? 1 : -1));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (immersive) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [immersive]);
  function show(which: typeof panel) {
    setPanel(which);
    setError("");
    if (!dialog.current?.open) dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  function seek(index: number) {
    setStep(Math.min(frames.length - 1, Math.max(index, 0)));
    setPaused(true);
  }
  function togglePlay() {
    if (done) {
      setStep(0);
      setPaused(false);
    } else setPaused(!paused);
  }
  function cancel() {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
  }
  function navigate(next: Page) {
    cancel();
    setError("");
    setImmersive(false);
    setPage(next);
    dialog.current?.close();
    window.scrollTo(0, 0);
  }
  function reset() {
    navigate("rescue");
    setResult(null);
    setForm(initial);
    setEntry("");
    setError("");
    setStep(0);
    setPaused(false);
    setActive({ ...initial, mode: "demo", input: "ALP-42" });
    setGraph(false);
  }
  function select(i: number) {
    const [, input, question] = cases[i];
    const query: Inquiry = { ...initial, input, question, mode: i ? "demo" : "live" };
    setGraph(i === 3);
    void investigate(query);
  }
  function custom(query: SearchForm = { ...initial, input: entry }, ask = false) {
    setForm(query);
    show(ask ? "ask" : "form");
  }
  function quick(value: string) {
    const input = normalizeLookup(value);
    const data = { ...initial, input: hashPattern.test(input) ? input : value };
    setEntry(data.input);
    if (addressPattern.test(input)) {
      setAddress(input);
      navigate("funds");
      return;
    }
    if (hashPattern.test(input) || (input && config?.guestbook && !input.startsWith("http")))
      void investigate(data);
    else custom(data);
  }
  function inspect(hash: string) {
    void investigate(
      {
        ...initial,
        mode: active.mode,
        input: hash,
        signer: active.signer,
        guestbook: active.guestbook,
        expected: result?.expected_message ?? "",
      },
      reviewedPost,
    );
  }

  function rescue(hash: string, guestbook: string, signer: string, expected: string) {
    if (!expected || !guestbook || !signer) {
      custom({ ...initial, input: hash, guestbook, signer, expected });
      return;
    }
    void investigate({ ...initial, input: hash, guestbook, signer, expected }, true);
  }

  async function investigate(data: Inquiry, reviewed = false) {
    cancel();
    setError("");
    const input = normalizeLookup(data.input);
    const guestbook = reviewed
      ? data.guestbook
      : data.mode === "live"
        ? config?.guestbook || data.guestbook.trim() || null
        : null;
    const byHash = input.startsWith("0x");
    if (/^https?:\/\//i.test(input)) {
      return setError("The link must contain one transaction hash.");
    }
    if (byHash && !hashPattern.test(input)) {
      return setError("A hash should contain 0x and 64 hexadecimal digits.");
    }
    const code = byHash || !data.input ? data.expected : data.input;
    if (code && new TextEncoder().encode(code).length > 280) {
      return setError("Code cannot exceed 280 bytes.");
    }
    if (
      (guestbook && !addressPattern.test(guestbook)) ||
      (data.signer.trim() && !addressPattern.test(data.signer.trim()))
    ) {
      return setError("Addresses require 0x and 40 hexadecimal digits.");
    }
    dialog.current?.close();
    setPage("rescue");
    const selected = { ...data, input: byHash ? input : data.input };
    setReviewedPost(reviewed);
    setActive(selected);
    setResult(null);
    setStep(0);
    setPaused(false);
    if (!immersive)
      requestAnimationFrame(() => {
        const top = stage.current?.getBoundingClientRect().top ?? 0;
        if (top < 0 || top > innerHeight * 0.45) stage.current?.scrollIntoView({ block: "start" });
      });
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    try {
      const response = await fetch(reviewed ? "/api/verify-post" : "/api/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(
          reviewed
            ? {
                guestbook,
                signer: data.signer,
                tx_hash: input || null,
                code,
              }
            : {
                address: data.address?.trim() || null,
                asset: data.asset?.trim() || null,
                amount: data.amount?.trim() || null,
                mode: data.mode,
                use_grok: grok && !!data.question.trim(),
                guestbook,
                signer: data.signer.trim() || null,
                tx_hash: byHash ? input : null,
                code: code || null,
                question: data.question,
              },
        ),
      });
      if (!response.ok) throw Error(String(response.status));
      const next: Result = await response.json();
      if (abort.current !== controller) return;
      setResult(next);
      if ((reduce.matches || next.state.startsWith("needs_")) && !next.funds && !next.intent)
        setStep(framesFor(next).length - 1);
      if (input && !reviewed && !next.funds && !next.intent)
        setRecent((last) =>
          [
            selected,
            ...last.filter((i) => i.input !== selected.input || i.mode !== selected.mode),
          ].slice(0, 4),
        );
    } catch (e) {
      if (controller.signal.aborted) return;
      if (e instanceof Error && e.message === "422" && !reviewed) {
        custom(selected, !!(data.address || data.amount || data.asset || data.question));
      }
      setError(
        e instanceof Error && e.message === "422"
          ? "Review the public inputs. Use one hash, 0x addresses, AVAX or a token contract, and decimal amounts."
          : "Check unavailable. Is the local API running?",
      );
    } finally {
      if (abort.current === controller) cancel();
    }
  }

  function modalTitle(text: string) {
    return (
      <div className="panel-title">
        <h2>{text}</h2>
        <button aria-label={"Close"} onClick={() => dialog.current?.close()}>
          <X size={20} />
        </button>
      </div>
    );
  }
  const actionText = done ? "View report" : paused ? "Continue" : "Pause";
  return (
    <>
      <header>
        <div className="wrap nav">
          <button className="brand" onClick={reset}>
            <img src="/mark.svg" alt="" width="34" />
            Fuji Rescue <span>LAB</span>
          </button>
          <form
            className="quick"
            onSubmit={(e) => {
              e.preventDefault();
              quick(entry);
            }}
          >
            <Search size={17} />
            <input
              ref={search}
              spellCheck={false}
              aria-label="Address, hash, explorer link or code"
              placeholder="Address, hash, explorer link or code"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
            />
            {entry ? (
              <button type="submit" title={"Search"} aria-label={"Search"}>
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                type="button"
                aria-label={"Paste and check"}
                title={"Paste and check"}
                onClick={async () => {
                  try {
                    quick(await navigator.clipboard.readText());
                  } catch {
                    search.current?.focus();
                    setError("Paste directly into the search field.");
                  }
                }}
              >
                <Clipboard size={16} />
              </button>
            )}
          </form>
          <nav>
            <button className="ai" onClick={() => show("help")}>
              <Sparkles size={16} />
              {grok ? "Grok" : "Local"}
            </button>
            <button title={"Quick guide"} aria-label={"Quick guide"} onClick={() => show("help")}>
              <CircleHelp size={18} />
            </button>
            <WalletButton wallet={wallet} open={() => show("wallet")} />
          </nav>
        </div>
      </header>
      <main className="wrap">
        <nav className="workshop" aria-label="Fuji workshop">
          {pages.map(([id, title, Icon]) => (
            <button
              key={id}
              aria-current={page === id ? "page" : undefined}
              onClick={() => {
                if (id === "rescue" && support) reset();
                else navigate(id);
              }}
            >
              <Icon size={17} /> {title}
            </button>
          ))}
          <button onClick={() => custom(initial, true)}>
            <Sparkles size={17} />
            Ask assistant
          </button>
        </nav>
        {error && !dialog.current?.open && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {page === "funds" && (
          <Funds key={address} initialAddress={address} account={wallet.account ?? null} />
        )}
        <div className="lesson-page" hidden={!learning}>
          <div className="eyebrow">
            <span className="live-dot" /> Live lesson · Avalanche Fuji
          </div>
          <h1>{page === "deploy" ? "Deploy a guestbook" : "Your first transaction"}</h1>
          <Lesson
            wallet={wallet}
            mode={page === "deploy" ? "deploy" : "post"}
            demo={!learning}
            rescue={rescue}
            selectPost={() => navigate("post")}
          />
        </div>
        {page === "rescue" && (
          <>
            {support && result ? (
              <section className="answer" aria-live="polite">
                <div className="eyebrow">
                  <Sparkles size={15} />
                  {result.agent === "fallback" ? "Grok unavailable · Local" : result.agent} · Fuji
                </div>
                <h2>{active.question || "Public data check"}</h2>
                {result.funds && <FundsReport result={result.funds} />}
                {result.intent && (
                  <>
                    <p>
                      Review the steps in the live Fuji lesson. Opening it does not request wallet
                      access or approval.
                    </p>
                    <button className="primary" onClick={() => navigate(result.intent!.lesson)}>
                      {result.intent.lesson === "post" ? "First transaction" : "Deploy contract"}
                      <ArrowRight size={17} />
                    </button>
                  </>
                )}
                <button className="next-action" onClick={() => custom(active, true)}>
                  Edit question
                </button>
              </section>
            ) : (
              <section
                ref={stage}
                className={
                  "stage-shell " +
                  (immersive ? "immersive " : "") +
                  (paused || reduced || done ? "still " : "") +
                  (done ? (ok ? "won" : "caution") : "")
                }
              >
                <div className="scene">
                  <div className="narration">
                    <div className="eyebrow">
                      <span className={test ? "demo-dot" : "live-dot"} />
                      {test ? "Simulation" : "Live"} <i /> Avalanche Fuji
                    </div>
                    <div aria-live="polite" className="copy-block">
                      {!result && !busy ? (
                        <>
                          <h1>
                            Find your <br />
                            <em>receipt.</em>
                          </h1>
                          <p>
                            Follow a search across 2,000 blocks to the matching guestbook entry.
                          </p>
                        </>
                      ) : busy ? (
                        <>
                          <h1>
                            Searching<em>…</em>
                          </h1>
                          <p>
                            {grok && active.question.trim()
                              ? "Grok and the inspection tools are working on your query."
                              : "Fetching and checking the data."}
                          </p>
                        </>
                      ) : (
                        frame && (
                          <div className="story" key={step}>
                            <div className="eyecode">
                              {compact(active.input) || "Custom question"}{" "}
                              <ChevronRight size={14} />
                              {frame.label}
                            </div>
                            <h1>
                              {done && (
                                <span className="result-dot">
                                  {ok ? <Check /> : <FileWarning />}
                                </span>
                              )}
                              {frame.title}
                            </h1>
                            <p>{frame.body}</p>
                            {done && result?.retry_after && (
                              <p>Retry after · {result.retry_after}s</p>
                            )}
                            {done && result?.original_state && (
                              <p>
                                This is a separate lookup. The original hash did not verify your
                                entry.
                              </p>
                            )}
                          </div>
                        )
                      )}
                    </div>
                    <div className="actions">
                      {busy ? (
                        <button className="outline" onClick={cancel}>
                          <LoaderCircle size={16} className="animate-spin" />
                          Cancel
                        </button>
                      ) : !result ? (
                        <>
                          <button className="primary" onClick={() => select(1)}>
                            <Play size={16} fill="currentColor" />
                            Start demo
                          </button>
                          <button className="ghost" onClick={() => select(0)}>
                            <Radio size={18} />
                            Live example
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="primary"
                            onClick={() => (done ? show("report") : togglePlay())}
                          >
                            {done ? (
                              <FileSearch size={18} />
                            ) : paused ? (
                              <Play size={16} fill="currentColor" />
                            ) : (
                              <Pause size={16} fill="currentColor" />
                            )}
                            {actionText}
                          </button>
                          <button
                            className="ghost"
                            onClick={() => (done ? togglePlay() : seek(frames.length - 1))}
                          >
                            {done ? <RotateCcw size={17} /> : <SkipForward size={17} />}
                            {done ? "Replay" : "Skip ahead"}
                          </button>
                        </>
                      )}
                    </div>
                    {done &&
                    result?.path?.probes.length &&
                    result.path.probes.every((p) => p.target === result.path!.probes[0].target) ? (
                      <div className="recap" aria-label="Blocks remaining after each search step">
                        {frames.map((f, i) =>
                          f.phase === "index" || f.phase === "split" ? (
                            <button title={"Jump to " + f.title} key={i} onClick={() => seek(i)}>
                              {f.title.split(" ")[0]}
                            </button>
                          ) : null,
                        )}
                      </div>
                    ) : null}
                    {done && reviewedPost && (
                      <button className="next-action" onClick={() => navigate("post")}>
                        Back to your submission <ArrowRight size={15} />
                      </button>
                    )}
                    {done &&
                      !reviewedPost &&
                      result &&
                      [
                        "needs_input",
                        "needs_contract",
                        "needs_address",
                        "needs_transfer",
                        "needs_topic",
                        "needs_code",
                        "confirmed",
                        "ambiguous",
                        "wrong_contract",
                        "wrong_code",
                        "wrong_signer",
                        "unknown",
                        "not_found",
                      ].includes(result.state) && (
                        <button
                          className="next-action"
                          onClick={() =>
                            custom(
                              active,
                              !!result.next_step?.match(/^ask_(address|transfer|topic)$/),
                            )
                          }
                        >
                          Add details <ArrowRight size={15} />
                        </button>
                      )}
                    {result?.agent === "fallback" && (
                      <p className="hint">Grok unavailable · local check</p>
                    )}
                  </div>
                  <Visual
                    result={result}
                    input={active.input}
                    pending={busy}
                    frame={frame}
                    playing={!paused && !done}
                    reduced={reduced}
                    graph={graph}
                    setGraph={setGraph}
                    inspect={inspect}
                  />
                </div>
                <div className="console">
                  <div className="steps">
                    {groups.length
                      ? groups.map((item, i) => (
                          <button
                            aria-label={item.label}
                            key={i}
                            className={current === i ? "now" : current > i ? "past" : ""}
                            onClick={() => seek(item.index)}
                            aria-current={current === i ? "step" : undefined}
                          >
                            <span>
                              {current > i ? <Check size={12} /> : String(i + 1).padStart(2, "0")}
                            </span>
                            <b>{item.label}</b>
                          </button>
                        ))
                      : ["Network", "Guestbook", "Time search", "Event", "Receipt"].map((s, i) => (
                          <div key={s}>
                            <span>0{i + 1}</span>
                            <b>{s}</b>
                          </div>
                        ))}
                  </div>
                  <div className="tools">
                    {result && (
                      <button
                        aria-label={"Step forward"}
                        title={"Step forward"}
                        onClick={() => seek((step + 1) % frames.length)}
                      >
                        <StepForward size={16} />
                      </button>
                    )}
                    <button
                      aria-label={"Playback speed " + speed + " times"}
                      title={"Speed"}
                      onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}
                    >
                      {speed}×
                    </button>
                    <button
                      aria-label={"Presentation mode"}
                      title={"Presentation mode"}
                      onClick={() => setImmersive(!immersive)}
                    >
                      {immersive ? <Minimize size={17} /> : <Maximize size={17} />}
                    </button>
                  </div>
                  {result && (
                    <input
                      className="scrubber"
                      type="range"
                      min="0"
                      max={frames.length - 1}
                      value={step}
                      onChange={(e) => seek(Number(e.target.value))}
                      aria-label={"Search step"}
                      style={{
                        background:
                          "linear-gradient(90deg, var(--accent) " +
                          ((step + 1) / frames.length) * 100 +
                          "%, var(--line) 0%)",
                      }}
                    />
                  )}
                </div>
              </section>
            )}
            <section className="cases">
              <div className="case-title">
                <h2>Try a case</h2>
                <button onClick={() => custom()}>
                  <Search size={15} />
                  Custom search <ArrowRight size={14} />
                </button>
              </div>
              <div className="tiles">
                {order.map((i) => {
                  const [name, input] = cases[i];
                  const Icon = icons[i];
                  return (
                    <button
                      className={"tile case-" + i}
                      key={i}
                      onClick={() => select(i)}
                      aria-label={name}
                      aria-pressed={!!(result || busy) && active.input === input}
                    >
                      <span className="tile-icon">
                        <Icon size={20} />
                      </span>
                      <ArrowRight size={15} className="tile-arrow" />
                      <b>{name}</b>
                      <small>
                        {i
                          ? "Demo · " + (input.startsWith("0x") ? compact(input) : input)
                          : "Live · Testnet"}
                      </small>
                    </button>
                  );
                })}
              </div>
            </section>
            {recent.length > 0 && (
              <div className="recent">
                <History size={15} />
                Recent
                {recent.map((item) => (
                  <button
                    key={item.mode + item.input}
                    onClick={() => (item.signer ? custom(item) : void investigate(item))}
                  >
                    {item.mode === "demo" ? "Demo · " : "Live · "}
                    {compact(item.input)}
                    {item.signer && " · " + compact(item.signer)}
                  </button>
                ))}
                <button
                  title={"Clear history"}
                  aria-label={"Clear history"}
                  onClick={() => setRecent([])}
                >
                  <X size={15} />
                </button>
              </div>
            )}
          </>
        )}
        <footer>
          <span>
            <ShieldCheck size={14} />
            {learning
              ? "Fuji testnet only · Each send needs MetaMask approval"
              : "Read only · No wallet connection required"}
          </span>
          <a
            href="https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md"
            target="_blank"
            rel="noreferrer"
          >
            <BookOpen size={14} /> Team1 Guestbook ↗
          </a>
        </footer>
      </main>
      <dialog
        aria-label={panelNames[panel]}
        ref={dialog}
        onClose={() => {
          if (!dialog.current?.open) setPanel("help");
        }}
      >
        {panel === "wallet" && (
          <>
            {modalTitle(panelNames.wallet)}
            <WalletPanel
              wallet={wallet}
              search={() => custom({ ...initial, input: entry, useAccount: true })}
            />
          </>
        )}
        {(panel === "form" || panel === "ask") && (
          <>
            {modalTitle(panelNames[panel])}
            <InquiryForm
              form={form}
              setForm={setForm}
              account={wallet.account}
              config={config}
              busy={busy}
              error={error}
              setError={setError}
              grok={grok}
              setGrok={setGrok}
              assistant={panel === "ask"}
              submit={investigate}
            />
          </>
        )}
        {panel === "report" && result && (
          <>
            {modalTitle(panelNames.report)}
            <Report result={result} demo={test} inspect={inspect} />
          </>
        )}
        {panel === "help" && (
          <>
            <div className="panel-title">
              <h2 id="guideTitle">
                <ClipboardCheck />
                Quick guide
              </h2>
              <button aria-label={"Close"} onClick={() => dialog.current?.close()}>
                <X size={20} />
              </button>
            </div>
            <h3>Choose a workshop task</h3>
            <p>
              Receipt rescue and funds checks are read only. The two live lessons can open MetaMask
              after a preview. Each transaction needs your approval.
            </p>
            <h3>With a hash</h3>
            <p>
              Paste the public hash from your wallet. Live reads only the Fuji testnet. The live
              example uses a real public test receipt.
            </p>
            <h3>Without a hash</h3>
            <p>
              Enter the exact exercise code and guestbook address. The search covers up to 2,000
              blocks in batches of 100. Examples marked Demo use simulated data.
            </p>
            <h3>
              <KeyRound size={15} /> Grok
            </h3>
            <p>
              Set XAI_API_KEY in .env.local and restart the server. If enabled, Grok receives your
              question with hex IDs removed, field availability and check states. Charges may apply.
              Local mode uses fixed rules.
            </p>
            {config?.grok && (
              <label className="consent">
                <input type="checkbox" checked={grok} onChange={(e) => setGrok(e.target.checked)} />
                Send question to Grok · {config.model}
              </label>
            )}
            <h3>
              <Zap size={16} />
              Playback
            </h3>
            <p>
              Playback shows the computed steps. Each column represents one block. The height is
              decorative. Space pauses and arrow keys change steps.
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
