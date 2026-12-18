import { CopyButton, CopyValue } from "./CopyValue";
import { ArrowUpRight, Blocks, CircleAlert, CircleCheck, Hash, ReceiptText } from "lucide-react";
import { messages, tips, type Result } from "./data";
import { Investigation } from "./Investigation";

function CompactValue({ value }: { value: string }) {
  return (
    <CopyButton value={value} className="copy">
      <span>
        {value.slice(0, 9)}…{value.slice(-7)}
      </span>
    </CopyButton>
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
  const ranges = result.path?.ranges;
  const success = ["confirmed", "verified"].includes(result.state);
  const explorerHash = receipt?.tx_hash ?? result.requested_hash;
  const [title, body] = messages()[result?.state || ""] || ["", ""];
  return (
    <section className="report">
      <span className={"origin " + (demo ? "sim" : "")}>
        {demo ? "Demo · Sample data" : "Live · Fuji test network"}
      </span>
      {result && (
        <div className="outcome">
          {result.extracted && (
            <p className="prior">
              Detected message · {result.extracted}{" "}
              <CopyButton value={result.extracted} label="detected message" />
            </p>
          )}
          {result.original_state && (
            <p className="prior">
              Original transaction ID · {messages()[result.original_state]?.[0]}.{" "}
              {result.original_receipt?.message && (
                <CopyValue value={result.original_receipt.message} label="original message">
                  {JSON.stringify(result.original_receipt.message)}
                </CopyValue>
              )}{" "}
              Separate message lookup below.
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
                  : result.next_step && tips()[result.next_step]}
              </p>
            </div>
          </div>
          <dl className="comparison">
            {result.requested_hash && !result.original_state && !receipt && (
              <>
                <dt>Transaction ID</dt>
                <dd>
                  <CopyValue value={result.requested_hash} />
                </dd>
              </>
            )}
            {result.original_state && result.requested_hash && (
              <>
                <dt>Original transaction ID</dt>
                <dd>
                  <CopyValue value={result.requested_hash} />
                </dd>
              </>
            )}
            {result.expected_contract && (
              <>
                <dt>Expected guestbook</dt>
                <dd>
                  <CopyValue value={result.expected_contract} />
                </dd>
              </>
            )}
            {result.expected_signer && (
              <>
                <dt>Expected sender</dt>
                <dd>
                  <CopyValue value={result.expected_signer} />
                </dd>
              </>
            )}
            {result.expected_message && (
              <>
                <dt>Expected message</dt>
                <dd>
                  <bdi>{JSON.stringify(result.expected_message)}</bdi>{" "}
                  <CopyButton value={result.expected_message} label="message" />
                </dd>
              </>
            )}
            {receipt?.message != null && (
              <>
                <dt>Recorded message</dt>
                <dd>
                  <bdi>{JSON.stringify(receipt.message)}</bdi>{" "}
                  <CopyButton value={receipt.message} label="message" />
                </dd>
              </>
            )}
          </dl>
          {ranges?.length && (
            <div className="scan-note">
              <Blocks size={15} /> {format(ranges[0][0])} – {format(ranges.at(-1)![1])}
              {scan && (
                <span>
                  {scan.completed}/{scan.total} windows
                </span>
              )}
            </div>
          )}
          {result.candidates.map((tx) => (
            <div className="flex items-center mt-3" key={tx}>
              <button className="candidate" onClick={() => inspect(tx)}>
                <Hash size={14} />
                {tx.slice(0, 14)}…{tx.slice(-10)} <ArrowUpRight size={16} />
              </button>
              <CopyButton value={tx} />
            </div>
          ))}
          {receipt && (
            <div className="evidence">
              <dl>
                <div>
                  <dt>Transaction</dt>
                  <dd>{receipt.success ? "Succeeded" : "Failed"}</dd>
                </div>
                <div>
                  <dt>ID (hash)</dt>
                  <dd>
                    <CompactValue value={receipt.tx_hash} />
                  </dd>
                </div>
                <div>
                  <dt>Block</dt>
                  <dd>{format(receipt.block)}</dd>
                </div>
                <div>
                  <dt>Block time</dt>
                  <dd>{new Date(receipt.timestamp * 1000).toLocaleString("en-GB")}</dd>
                </div>
                <div>
                  <dt>From</dt>
                  <dd>
                    <CompactValue value={receipt.sender} />
                  </dd>
                </div>
                <div>
                  <dt>To</dt>
                  <dd>
                    {receipt.target ? <CompactValue value={receipt.target} /> : "Contract creation"}
                  </dd>
                </div>
              </dl>
              {receipt.signed && !result.expected_signer && (
                <p className="hint">
                  Check the “From” address against your wallet to see who posted the message.
                </p>
              )}
            </div>
          )}
          {!demo && explorerHash && (
            <a
              className="explorer"
              href={"https://explorer-test.avax.network/c-chain/tx/" + explorerHash}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ReceiptText size={17} />
              Open in Fuji Explorer
              <ArrowUpRight size={16} />
            </a>
          )}
          <Investigation steps={result.trace} agent={result.agent} />
          {demo && <p className="disclaimer">Simulated data · not a real blockchain receipt</p>}
        </div>
      )}
    </section>
  );
}
