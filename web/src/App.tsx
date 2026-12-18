import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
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
import { Report } from "./Report";
import { useMetaMask, WalletButton, WalletPanel } from "./MetaMask";
import { Visual } from "./Visual";
import { normalizeLookup, framesFor, compact, groupsFor } from "./playback";

const hashPattern = /^0x[0-9a-f]{64}$/i;
const addressPattern = /^0x[0-9a-f]{40}$/i;
const icons = [Radio, Link2Off, FileWarning, Split, Unplug, Ban];
const order = [1, 3, 2, 4, 5, 0];
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
type SearchForm = Inquiry & { useAccount?: boolean };
const panelNames = {
  form: "Custom search",
  help: "Quick guide",
  report: "Inspection log",
  wallet: "MetaMask",
};

export function App() {
  const wallet = useMetaMask();
  const [config, setConfig] = useState<Config>();
  const [entry, setEntry] = useState("");
  const [form, setForm] = useState<SearchForm>(initial);
  const [active, setActive] = useState<Inquiry>({ ...initial, mode: "demo", input: "ALP-42" });
  const [open, setOpen] = useState(false);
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
  const demo = form.mode === "demo";
  const pinned = demo ? "" : config?.guestbook;
  const isCode = !!form.input.trim() && !normalizeLookup(form.input).startsWith("0x");
  const showFields = open || !!form.useAccount || (isCode && !demo && !pinned);
  const { useAccount, ...fields } = form;
  const signer = useAccount ? wallet.account : form.signer;
  const label = "Hash, explorer link or exercise code";
  const cases = examples();
  const frames = result ? framesFor(result) : [];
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
    dialog.current?.showModal();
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
  function change(patch: Partial<SearchForm>) {
    setForm({ ...form, ...patch });
    setError("");
  }
  function cancel() {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
  }
  function reset() {
    cancel();
    setResult(null);
    setForm(initial);
    setEntry("");
    setError("");
    setStep(0);
    setPaused(false);
    setActive({ ...initial, mode: "demo", input: "ALP-42" });
    setGraph(false);
    setOpen(false);
  }
  function select(i: number) {
    const [, input, question] = cases[i];
    const query: Inquiry = { ...initial, input, question, mode: i ? "demo" : "live" };
    setGraph(i === 3);
    void investigate(query);
  }
  function custom(query: SearchForm = { ...initial, input: entry }) {
    setForm(query);
    setOpen(!!query.signer || !!query.guestbook);
    show("form");
  }
  function quick(value: string) {
    const input = normalizeLookup(value);
    const data = { ...initial, input };
    setEntry(input);
    if (hashPattern.test(input) || (input && config?.guestbook && !input.startsWith("http")))
      void investigate(data);
    else custom(data);
  }
  function inspect(hash: string) {
    void investigate(active, hash);
  }

  async function investigate(data: Inquiry, candidate?: string) {
    cancel();
    setError("");
    const input = normalizeLookup(data.input);
    const guestbook = data.mode === "live" ? config?.guestbook || data.guestbook.trim() || null : null;
    const byHash = input.startsWith("0x");
    if (/^https?:\/\//i.test(input)) {
      return setError("The link must contain one transaction hash.");
    }
    if (byHash && !hashPattern.test(input)) {
      return setError("A hash should contain 0x and 64 hexadecimal digits.");
    }
    if (!byHash && new TextEncoder().encode(input).length > 280) {
      return setError("Code cannot exceed 280 bytes.");
    }
    if (
      (guestbook && !addressPattern.test(guestbook)) ||
      (data.signer.trim() && !addressPattern.test(data.signer.trim()))
    ) {
      setOpen(true);
      return setError("Addresses require 0x and 40 hexadecimal digits.");
    }
    dialog.current?.close();
    const selected = { ...data, input };
    setActive(candidate ? { ...selected, input: candidate } : selected);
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
      const response = await fetch("/api/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          mode: data.mode,
          use_grok: grok,
          guestbook,
          signer: data.signer.trim() || null,
          tx_hash: candidate || (byHash ? input : null),
          code: byHash ? null : input || null,
          question: data.question,
        }),
      });
      if (!response.ok) throw Error(String(response.status));
      const next: Result = await response.json();
      if (abort.current !== controller) return;
      setResult(next);
      if (reduce.matches) setStep(framesFor(next).length - 1);
      if (input && !candidate)
        setRecent((last) =>
          [selected, ...last.filter((i) => i.input !== input || i.mode !== selected.mode)].slice(0, 4),
        );
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(
        e instanceof Error && e.message === "422"
          ? "Review your inputs. Use only one hash per request."
          : "Check unavailable. Is the local API running?",
      );
    } finally {
      if (abort.current === controller) cancel();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (signer === undefined) return;
    void investigate({ ...fields, signer });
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
              aria-label={label}
              placeholder="Hash, explorer link or code"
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
        {error && !dialog.current?.open && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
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
                    <p>Follow a search across 2,000 blocks to the matching guestbook entry.</p>
                  </>
                ) : busy ? (
                  <>
                    <h1>
                      Searching<em>…</em>
                    </h1>
                    <p>
                      {grok
                        ? "Grok and the inspection tools are working on your query."
                        : "Fetching and checking the data."}
                    </p>
                  </>
                ) : (
                  frame && (
                    <div className="story" key={step}>
                      <div className="eyecode">
                        {compact(active.input) || "Custom question"} <ChevronRight size={14} />
                        {frame.label}
                      </div>
                      <h1>
                        {done && <span className="result-dot">{ok ? <Check /> : <FileWarning />}</span>}
                        {frame.title}
                      </h1>
                      <p>{frame.body}</p>
                      {done && result?.retry_after && <p>Retry after · {result.retry_after}s</p>}
                      {done && result?.original_state && <p>Separate lookup after a hash mismatch.</p>}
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
                    <button className="primary" onClick={() => (done ? show("report") : togglePlay())}>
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
              {done &&
                result &&
                [
                  "needs_input",
                  "needs_contract",
                  "ambiguous",
                  "wrong_contract",
                  "wrong_code",
                  "wrong_signer",
                  "unknown",
                  "not_found",
                ].includes(result.state) && (
                  <button className="next-action" onClick={() => custom(active)}>
                    Add details <ArrowRight size={15} />
                  </button>
                )}
              {result?.agent === "fallback" && <p className="hint">Grok unavailable · local check</p>}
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
                      <span>{current > i ? <Check size={12} /> : String(i + 1).padStart(2, "0")}</span>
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
            <button title={"Clear history"} aria-label={"Clear history"} onClick={() => setRecent([])}>
              <X size={15} />
            </button>
          </div>
        )}
        <footer>
          <span>
            <ShieldCheck size={14} />
            Read only · No wallet connection required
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
        onClose={() => setError("")}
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
        {panel === "form" && (
          <>
            {modalTitle(panelNames.form)}
            <form onSubmit={submit} className="inquiry">
              <div className="switch" role="group" aria-label={"Source"}>
                {(["live", "demo"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={form.mode === mode}
                    onClick={() => {
                      if (form.mode !== mode) {
                        setForm({ ...initial, mode });
                        setError("");
                        setOpen(false);
                      }
                    }}
                  >
                    {mode === "demo" ? "Demo" : "Live"}
                  </button>
                ))}
              </div>
              <label htmlFor="lookup">{label}</label>
              <div className="input-wrap">
                <input
                  id="lookup"
                  className="mono"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={form.input}
                  onChange={(e) => change({ input: e.target.value })}
                  placeholder={"0x…, link or code"}
                  maxLength={280}
                />
                <button
                  type="button"
                  aria-label={"Paste"}
                  title={"Paste"}
                  onClick={async () => {
                    try {
                      change({ input: (await navigator.clipboard.readText()).trim() });
                    } catch {
                      setError("Please paste into the field directly.");
                    }
                  }}
                >
                  <Clipboard size={17} />
                </button>
              </div>
              <button
                type="button"
                className="preset"
                onClick={() => change({ input: cases[demo ? 1 : 0][1] })}
              >
                <Zap size={13} /> {demo ? "Use ALP-42" : "Use an example hash"}
              </button>
              <label htmlFor="ask">
                What happened? <small>optional</small>
              </label>
              <textarea
                id="ask"
                maxLength={400}
                rows={2}
                placeholder={"I see my entry, but the link is missing …"}
                value={form.question}
                onChange={(e) => change({ question: e.target.value })}
              />
              <button
                type="button"
                className="extra-toggle"
                aria-expanded={showFields}
                onClick={() => setOpen(!showFields)}
                disabled={form.useAccount || (!demo && isCode && !pinned)}
              >
                <ChevronDown size={16} />
                {demo ? "Filter by wallet" : "Guestbook & wallet"}
              </button>
              {showFields && (
                <div className="extra">
                  {!demo && (
                    <label>
                      Contract address
                      <input
                        className="mono"
                        value={pinned || form.guestbook}
                        readOnly={!!pinned}
                        placeholder="0x…"
                        onChange={(e) => change({ guestbook: e.target.value })}
                      />
                    </label>
                  )}
                  <label>
                    {form.useAccount ? "MetaMask account" : "Public wallet address"}
                    <small>optional</small>
                    <input
                      className="mono"
                      value={signer ?? ""}
                      readOnly={form.useAccount}
                      placeholder={signer === undefined ? "MetaMask disconnected" : "0x…"}
                      onChange={(e) => change({ signer: e.target.value })}
                    />
                  </label>
                  {!demo && (wallet.account || form.useAccount) && (
                    <button
                      type="button"
                      className="preset"
                      onClick={() => {
                        change({ useAccount: !form.useAccount });
                        setOpen(true);
                      }}
                    >
                      {form.useAccount
                        ? "Use manual address"
                        : `Use MetaMask · ${compact(wallet.account!)}`}
                    </button>
                  )}
                </div>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="submit-row">
                <button
                  type="submit"
                  className="primary"
                  disabled={busy || signer === undefined || (!form.input.trim() && !form.question.trim())}
                >
                  {busy ? "Checking" : "Check receipt"}
                  <ArrowRight size={18} />
                </button>
                <button
                  className="reset"
                  type="button"
                  aria-label={"Reset"}
                  title={"Reset"}
                  onClick={() => {
                    setForm(initial);
                    setError("");
                    setOpen(false);
                  }}
                >
                  <RotateCcw size={17} />
                </button>
              </div>
              <p className="hint">Only enter public information. Never paste private keys.</p>
            </form>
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
            <h3>With a hash</h3>
            <p>
              Paste the public hash from your wallet. Live reads only the Fuji testnet. The live example
              uses a real public test receipt.
            </p>
            <h3>Without a hash</h3>
            <p>
              Enter the exact exercise code and guestbook address. The search covers up to 2,000 blocks
              in batches of 100. Examples marked Demo use simulated data.
            </p>
            <h3>
              <KeyRound size={15} /> Grok
            </h3>
            <p>
              Set XAI_API_KEY in .env.local and restart the server. If enabled, Grok receives your
              question and check states. The backend verifies all receipts. Local mode uses fixed rules.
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
