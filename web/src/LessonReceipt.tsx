import { useEffect, useEffectEvent, useLayoutEffect, useState } from "react";
import { ArrowRight, Check, Copy, ExternalLink } from "lucide-react";
import { monitor } from "./monitor";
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
      <h3>Message recorded in the guestbook</h3>
      <code>
        <bdi>{JSON.stringify(message)}</bdi>
      </code>
      <p>Both sample transactions succeeded. Which message matches your entry?</p>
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

export type ProgressHandler = (attempt: Attempt, state: Verification["state"] | "submitted") => void;

type ReceiptProps = {
  auto: boolean;
  onProgress?: ProgressHandler;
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
  auto,
  onProgress,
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
  useEffect(() => {
    if (auto) setBusy(true);
  }, [auto]);
  const valid = /^0x[a-f\d]{64}$/i.test(hash) && /^0x[a-f\d]{40}$/i.test(sender);
  const confirmed = status?.state === "confirmed";
  const done = confirmed || status?.state === "reverted";

  useLayoutEffect(() => {
    if (attempt && !attempt.hash && done) recover({ ...attempt, hash });
  }, [attempt, hash, done, recover]);

  const report = useEffectEvent((record: Attempt, result: Verification) => {
    setStatus(result);
    if (attempt) onProgress?.(record, result.state);
    return result.state === "pending" || (result.state === "unresolved" && result.retry === true);
  });

  useEffect(() => {
    if (!busy || !valid || prompting) return;
    const record: Attempt = attempt ? { ...attempt, hash } : { kind: "deploy", sender, hash };
    const controller = new AbortController();
    const { signal } = controller;
    void monitor(signal, (s) => checkAttempt(record, s), (result) => report(record, result))
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [busy, valid, prompting, attempt, hash, sender]);

  return (
    <>
      <section>
        <h3>
          {prompting
            ? "Check MetaMask"
            : attempt
              ? "4 · Check the result"
              : "Find your guestbook"}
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
              {sender ? "Change wallet address" : "Add the wallet address you used"}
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
            <p>Save your transaction ID (hash)</p>
            <CopyValue value={hash} />
          </>
        ) : (
          <>
            {attempt && <p>Submission uncertain. Copy the transaction ID from MetaMask activity.</p>}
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
              {hash ? "Change transaction ID" : "Add transaction ID"}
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
            <p>You can check as often as you like. Don’t send again while the result is unknown.</p>
            <button className="primary" disabled={!valid} onClick={() => setBusy(!busy)}>
              {busy ? "Stop monitoring" : "Check status"}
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
            Find my entry in chat <ArrowRight size={15} />
          </button>
        )}
        {confirmed && status.deployment && (
          <>
            <h3>Verified guestbook</h3>
            <CopyValue value={status.deployment.address!} />
            <p>The guestbook matches the reviewed template. Entries · {status.deployment.total}</p>
            <button className="primary" onClick={() => select(status.deployment!)}>
              Write a message here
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
