import { useState } from "react";
import {
  ArrowUpRight,
  Blocks,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Copy,
  Hash,
  ReceiptText,
} from "lucide-react";
import { labels, messages, tips, type Result } from "./data";

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy value", value);
    }
  }
  return (
    <button
      type="button"
      className="copy"
      onClick={copy}
      title={value}
      aria-label={copied ? "Copied" : "Copy" + " " + value}
    >
      <span>
        {value.slice(0, 9)}…{value.slice(-7)}
      </span>
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

type Props = {
  result: Result;
  demo: boolean;

  inspect: (hash: string) => void;
};

export function Report({ result, demo, inspect }: Props) {
  const format = (n: number) => n.toLocaleString("en-GB");
  const receipt = result?.receipt;
  const scan = result?.scan;
  const success = result && ["confirmed", "verified"].includes(result.state);
  const [title, body] = messages()[result?.state || ""] || ["", ""];
  const explain = labels();
  return (
    <section className="report">
      <span className={"origin " + (demo ? "sim" : "")}>{demo ? "Simulation" : "Fuji RPC"}</span>
      {result && (
        <div className="outcome">
          {result.extracted && <p className="prior">Detected message · {result.extracted}</p>}
          {result.original_state && (
            <p className="prior">
              Original hash · {messages()[result.original_state]?.[0]}. Separate code lookup below.
            </p>
          )}
          <div className={"verdict " + (success ? "success" : "caution")} role="status">
            {success ? <CircleCheck size={23} /> : <CircleAlert size={23} />}
            <div>
              <h3>{title}</h3>
              <p>{body}</p>
              {result.retry_after && <p>Wait · {result.retry_after} s</p>}
              <p className="tip">
                {demo && result.next_step === "save_proof"
                  ? "The exercise is complete."
                  : tips()[result.next_step]}
              </p>
            </div>
          </div>
          {scan && (
            <div className="scan-note">
              <Blocks size={15} /> {format(scan.first)} – {format(scan.last)}
              <span>
                {scan.completed}/{scan.total} windows
              </span>
            </div>
          )}
          {result.candidates.map((tx) => (
            <button className="candidate" key={tx} onClick={() => inspect(tx)}>
              <Hash size={14} />
              {tx.slice(0, 14)}…{tx.slice(-10)} <ArrowUpRight size={16} />
            </button>
          ))}
          {receipt && (
            <div className="evidence">
              <dl>
                <div>
                  <dt>Hash</dt>
                  <dd>
                    <CopyValue value={receipt.tx_hash} />
                  </dd>
                </div>
                <div>
                  <dt>Block</dt>
                  <dd>{format(receipt.block)}</dd>
                </div>
                <div>
                  <dt>From</dt>
                  <dd>
                    <CopyValue value={receipt.sender} />
                  </dd>
                </div>
                <div>
                  <dt>To</dt>
                  <dd>{receipt.target ? <CopyValue value={receipt.target} /> : "Contract creation"}</dd>
                </div>
              </dl>
              {!demo && (
                <a
                  className="explorer"
                  href={"https://testnet.snowtrace.io/tx/" + receipt.tx_hash}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ReceiptText size={17} />
                  Open receipt on Snowtrace
                  <ArrowUpRight size={16} />
                </a>
              )}
            </div>
          )}
          <details className="trace">
            <summary>
              <ChevronDown size={16} />
              {result.trace.length} check steps
              <span>
                {result.agent === "grok"
                  ? "Grok"
                  : result.agent === "local"
                    ? "Local"
                    : "Local · Grok failed"}
              </span>
            </summary>
            <ol>
              {result.trace.map((item, index) => (
                <li key={index} data-status={item.status}>
                  {item.status === "ok" ? (
                    <CircleCheck size={15} />
                  ) : item.status === "info" ? (
                    <CircleDashed size={15} />
                  ) : (
                    <CircleAlert size={15} />
                  )}
                  {explain[item.action] || item.action}
                  <span>{messages()[item.detail]?.[0] || item.detail}</span>
                </li>
              ))}
            </ol>
          </details>
          {demo && <p className="disclaimer">Simulated data · not a real blockchain receipt</p>}
        </div>
      )}
    </section>
  );
}
