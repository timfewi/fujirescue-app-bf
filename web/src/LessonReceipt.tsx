import { useLayoutEffect, useState } from "react";
import { ArrowRight, Check, Copy, ExternalLink } from "lucide-react";
import type { Deployment } from "./contracts";
import { checkAttempt, type Attempt, type Check as Verification } from "./walletReview";

export type Rescue = (hash: string, guestbook: string, signer: string, message: string) => void;

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="lesson-copy"
      title="Copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
        } catch {
          window.prompt("Copy value", value);
        }
      }}
    >
      <code>{value}</code> {copied ? <Check size={16} /> : <Copy size={16} />}
    </button>
  );
}

function Proof({ message }: { message: string }) {
  const [answer, setAnswer] = useState<string>();
  const other = message === "WIEN-71" ? "WIEN-17" : "WIEN-71";
  return (
    <>
      <h3>Signed event</h3>
      <code>
        <bdi>{JSON.stringify(message)}</bdi>
      </code>
      <p>Practice with two simulated successes. Which Signed message proves this task?</p>
      <div>
        {[other, message].map((choice) => (
          <button className="outline" key={choice} onClick={() => setAnswer(choice)}>
            <bdi>{JSON.stringify(choice)}</bdi>
          </button>
        ))}
      </div>
      {answer && (
        <p role="status">
          {answer === message
            ? "Correct. The exact text, sender and contract match your entry."
            : "That simulated receipt succeeded with a different message. Compare the exact text."}
        </p>
      )}
    </>
  );
}

export type RequestInput = (
  field: "message" | "sender" | "hash",
  accept: (value: string) => void,
  initial?: string,
) => void;

type ReceiptProps = {
  requestInput: RequestInput;
  rescue: Rescue;
  recover: (attempt: Attempt) => void;
  attempt?: Attempt;
  account?: string;
  prompting: boolean;
  select: (deployment: Deployment) => void;
  reset: () => void;
};

export function LessonReceipt({
  attempt,
  requestInput,
  account,
  prompting,
  rescue,
  recover,
  select,
  reset,
}: ReceiptProps) {
  const [status, setStatus] = useState<Verification>();
  const [input, setInput] = useState("");
  const hash = attempt?.hash || input;
  const [sender, setSender] = useState(attempt?.sender ?? "");
  const [busy, setBusy] = useState(false);
  const valid = /^0x[a-f\d]{64}$/i.test(hash) && /^0x[a-f\d]{40}$/i.test(sender);
  const confirmed = status?.state === "confirmed";
  const done = confirmed || status?.state === "reverted";

  useLayoutEffect(() => {
    if (attempt && !attempt.hash && done) recover({ ...attempt, hash });
  }, [attempt, hash, done, recover]);

  async function check() {
    setBusy(true);
    setStatus(
      await checkAttempt(attempt ? { ...attempt, hash } : { kind: "deploy", sender, hash }),
    );
    setBusy(false);
  }

  return (
    <>
      <section>
        <h3>
          {prompting
            ? "Check MetaMask"
            : attempt
              ? "4 · Verify your receipt"
              : "Find your deployment"}
        </h3>
        {attempt ? (
          <dl>
            <dt>Sender</dt>
            <dd>{attempt.sender}</dd>
            {attempt.kind === "sign" && (
              <>
                <dt>Guestbook</dt>
                <dd>{attempt.guestbook}</dd>
                <dt>Expected text</dt>
                <dd>
                  <bdi>{JSON.stringify(attempt.message)}</bdi>
                </dd>
              </>
            )}
          </dl>
        ) : (
          <>
            {sender && <code>{sender}</code>}
            <button
              className="outline"
              disabled={busy}
              onClick={() =>
                requestInput("sender", (value) => {
                  setSender(value);
                  setStatus(undefined);
                })
              }
            >
              {sender ? "Change deployer address" : "Add public deployer address"}
            </button>
          </>
        )}
        {account && sender && sender.toLowerCase() !== account.toLowerCase() && (
          <p>
            Connected account (unused) <code>{account}</code>
          </p>
        )}
        {prompting ? (
          <p role="status">
            Compare the account, Fuji network and fee. You can cancel in MetaMask. If the request
            stalls, check your wallet activity before doing anything else.
          </p>
        ) : attempt?.hash ? (
          <>
            <p>Save your transaction hash</p>
            <CopyValue value={hash} />
          </>
        ) : (
          <>
            {attempt && <p>Submission uncertain. Copy the hash from MetaMask activity.</p>}
            {hash && <CopyValue value={hash} />}
            <button
              className="outline"
              disabled={busy || (!!attempt && done)}
              onClick={() =>
                requestInput("hash", (value) => {
                  setInput(value);
                  setStatus(undefined);
                })
              }
            >
              {hash ? "Change transaction hash" : "Add transaction hash"}
            </button>
          </>
        )}
        {valid && (
          <a
            href={"https://explorer-test.avax.network/c-chain/tx/" + hash}
            target="_blank"
            rel="noreferrer"
          >
            Open in Fuji Explorer <ExternalLink size={13} />
          </a>
        )}
      </section>
      <section>
        <div role="status">
          <h3 className={confirmed ? "lesson-ok" : "lesson-warn"}>
            {prompting
              ? "Awaiting wallet"
              : (status?.state ?? (attempt?.hash ? "Submitted" : "Unresolved"))}
          </h3>
          {confirmed ? (
            <p>Verified at block {status.block}.</p>
          ) : (
            <p>
              {status?.detail ?? "Wait for the receipt before considering another transaction."}
            </p>
          )}
        </div>
        {!done && !prompting && (
          <>
            <p>Use a read-only check on Fuji. Do not send again while the outcome is unknown.</p>
            <button className="primary" disabled={busy || !valid} onClick={check}>
              {busy ? "Checking…" : "Check status"}
            </button>
          </>
        )}
        {attempt?.kind === "sign" && !prompting && (
          <button
            className="ghost"
            disabled={busy}
            onClick={() =>
              rescue(valid ? hash : "", attempt.guestbook, attempt.sender, attempt.message)
            }
          >
            Open receipt rescue <ArrowRight size={15} />
          </button>
        )}
        {confirmed && status.deployment && (
          <>
            <h3>Verified guestbook</h3>
            <CopyValue value={status.deployment.address!} />
            <p>The deployed code matches the pinned runtime. Entries · {status.deployment.total}</p>
            <button className="primary" onClick={() => select(status.deployment!)}>
              Select for a separate post
            </button>
          </>
        )}
        {confirmed && attempt?.kind === "sign" && <Proof message={attempt.message} />}
        {(!attempt || done) && (
          <button className="outline" onClick={reset}>
            {attempt ? "Start a new lesson" : "Leave lookup"}
          </button>
        )}
      </section>
    </>
  );
}
