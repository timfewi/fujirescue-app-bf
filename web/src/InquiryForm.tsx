import { useState } from "react";
import { ArrowRight, ChevronDown, Clipboard, RotateCcw, Zap } from "lucide-react";
import { examples, initial, type Config, type Inquiry } from "./data";
import { compact, normalizeLookup } from "./playback";

export type SearchForm = Inquiry & { useAccount?: boolean };
type Props = {
  form: SearchForm;
  setForm: (next: SearchForm) => void;
  account?: string;
  config?: Config;
  busy: boolean;
  error: string;
  setError: (message: string) => void;
  grok: boolean;
  setGrok: (enabled: boolean) => void;
  assistant: boolean;
  submit: (query: Inquiry) => void;
};

export function InquiryForm({
  form,
  setForm,
  account,
  config,
  busy,
  error,
  setError,
  grok,
  setGrok,
  assistant,
  submit,
}: Props) {
  const [open, setOpen] = useState(!!form.signer || !!form.guestbook);
  const label = "Hash, explorer link or exercise code";
  const demo = form.mode === "demo";
  const pinned = demo ? "" : config?.guestbook;
  const isCode = !!form.input.trim() && !normalizeLookup(form.input).startsWith("0x");
  const showFields = open || !!form.useAccount || (isCode && !demo && !pinned);
  const { useAccount, ...fields } = form;
  const signer = useAccount ? account : form.signer;

  function change(patch: Partial<SearchForm>) {
    setForm({ ...form, ...patch });
    setError("");
  }
  const question = (
    <>
      <label htmlFor="ask">
        {assistant ? (
          "Your question"
        ) : (
          <>
            What happened? <small>optional</small>
          </>
        )}
      </label>
      <textarea
        id="ask"
        maxLength={400}
        rows={2}
        placeholder={
          assistant
            ? "Ask about funds, a receipt or a first transaction…"
            : "I see my entry, but the link is missing …"
        }
        value={form.question}
        onChange={(e) => change({ question: e.target.value })}
      />
    </>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (signer !== undefined) submit({ ...fields, signer });
      }}
      className="inquiry"
    >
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
      {assistant && question}
      {assistant && !demo && (
        <div className="prompts">
          {[
            "Where is my transfer?",
            "Check my balance",
            "My first transaction",
            "Deploy a contract",
          ].map((text) => (
            <button
              className="preset"
              key={text}
              type="button"
              onClick={() => {
                setForm({ ...initial, question: text });
                setError("");
              }}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {demo && (
        <div className="prompts">
          <button
            type="button"
            className="preset"
            onClick={() =>
              setForm({
                ...initial,
                mode: "demo",
                input: "0x" + "66".repeat(32),
                expected: "ALP-42",
              })
            }
          >
            Compare a successful receipt with the wrong text
          </button>
        </div>
      )}
      <label htmlFor="lookup">
        {label} {assistant && <small>optional</small>}
      </label>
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
              change({ input: await navigator.clipboard.readText() });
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
        onClick={() => change({ input: examples()[demo ? 1 : 0][1] })}
      >
        <Zap size={13} /> {demo ? "Use ALP-42" : "Use an example hash"}
      </button>
      {!isCode && (!assistant || !!form.input) && (
        <label className="expected">
          Expected guestbook message <small>exact text, including spaces</small>
          <textarea
            rows={2}
            maxLength={280}
            value={form.expected ?? ""}
            onChange={(e) => change({ expected: e.target.value })}
          />
        </label>
      )}
      {!assistant && question}
      {!demo && assistant && (
        <details
          className="extra funds-details"
          open={
            !!(
              form.address ||
              form.asset ||
              form.amount ||
              /balance|transfer|funds|gas/i.test(form.question)
            )
          }
        >
          <summary>Funds details</summary>
          <label>
            Public address or expected recipient
            <input
              placeholder="0x…"
              value={form.address ?? ""}
              onChange={(e) => change({ address: e.target.value })}
            />
          </label>
          {account && form.address && form.address.toLowerCase() !== account.toLowerCase() && (
            <p className="hint other-account">Connected account (unused) · {account}</p>
          )}
          <label>
            Transfer asset
            <input
              placeholder="AVAX or token contract"
              value={form.asset ?? ""}
              onChange={(e) => change({ asset: e.target.value })}
            />
          </label>
          <label>
            Expected amount <small>optional</small>
            <input
              inputMode="decimal"
              placeholder="0.1"
              value={form.amount ?? ""}
              onChange={(e) => change({ amount: e.target.value })}
            />
          </label>
        </details>
      )}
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
          {!demo &&
            account &&
            form.signer &&
            account.toLowerCase() !== form.signer.toLowerCase() && (
              <p className="hint other-account">
                {form.useAccount
                  ? "Manual filter (inactive) · " + form.signer
                  : "Connected account (unused) · " + account}
              </p>
            )}
          {!demo && (account || form.useAccount) && (
            <button
              type="button"
              className="preset"
              onClick={() => {
                change({ useAccount: !form.useAccount });
                setOpen(true);
              }}
            >
              {form.useAccount ? "Use manual address" : `Use MetaMask · ${compact(account!)}`}
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {config?.grok && (
        <div className="opt-in">
          <label>
            <input type="checkbox" checked={grok} onChange={(e) => setGrok(e.target.checked)} />
            Use Grok for questions this session
          </label>
          <p className="hint">
            Sends the question with hex IDs removed, field availability and check states. Charges
            may apply.
          </p>
        </div>
      )}
      <div className="submit-row">
        <button
          type="submit"
          className="primary"
          disabled={
            busy ||
            signer === undefined ||
            (!form.input && !form.expected && !form.question.trim() && !form.address)
          }
        >
          {busy ? "Checking" : assistant ? "Ask assistant" : "Check receipt"}
          <ArrowRight size={18} />
        </button>
        <button
          className="reset"
          type="button"
          aria-label={"Reset"}
          title={"Reset"}
          onClick={() => {
            setForm({ ...initial, mode: form.mode });
            setError("");
            setOpen(false);
          }}
        >
          <RotateCcw size={17} />
        </button>
      </div>
      <p className="hint">
        Live checks share public lookup details with Avalanche Fuji RPC. Never enter private keys or
        seed phrases.
      </p>
    </form>
  );
}
