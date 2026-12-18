import { CopyButton, CopyValue } from "./CopyValue";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, Wallet } from "lucide-react";
import {
  artifact,
  readiness,
  simulate,
  type Deployment,
  type Intent,
  type Readiness,
} from "./contracts";
import type { WalletState } from "./MetaMask";
import {
  LessonReceipt,
  type Rescue,
  type RequestInput,
  type ProgressHandler,
} from "./LessonReceipt";
import { fujiId } from "./wallet";
import { approve, loadAttempt, saveAttempt, type Attempt, type Review } from "./walletReview";
import "./Lesson.css";

type Props = {
  wallet: WalletState;
  mode: "post" | "deploy";
  demo: boolean;
  rescue: Rescue;
  requestInput: RequestInput;
  editingMessage?: boolean;
  selectPost: () => void;
  onProgress?: ProgressHandler;
};

function WalletStep({ wallet }: Pick<Props, "wallet">) {
  const { account, chain, notice, pending } = wallet;
  return (
    <section>
      <h3>1 · Connect a test account</h3>
      <p>
        Choose a separate test account in MetaMask. Connecting shares its public address with this
        page. You’ll decide whether to approve the transaction later.
      </p>
      {account && <CopyValue value={account} />}
      {pending ? (
        <p role="status">Check MetaMask…</p>
      ) : !account ? (
        <button className="outline" onClick={wallet.connect}>
          <Wallet size={16} /> Connect MetaMask
        </button>
      ) : chain !== fujiId ? (
        <button className="outline" onClick={wallet.switchNetwork}>
          Switch to the Fuji test network
        </button>
      ) : (
        <p className="lesson-ok">Connected to Fuji</p>
      )}
      {notice && (
        <p role="status">
          {notice === "missing"
            ? "MetaMask not detected. Enable the extension to continue. You can still look up a public address without it."
            : notice}
        </p>
      )}
      <p>
        Fuji uses practice tokens called test AVAX to pay the network fee.{" "}
        <a
          href="https://build.avax.network/console/primary-network/faucet"
          target="_blank"
          rel="noreferrer"
        >
          Get test AVAX <ExternalLink size={13} />
        </a>
      </p>
    </section>
  );
}

function Template() {
  return (
    <>
      <h3>2 · Review the guestbook</h3>
      <p>
        You’re creating a public message board on Fuji. The program that stores the entries is
        called a smart contract. Posting a message will need a separate approval.
      </p>
      <details>
        <summary>Technical details</summary>
        <dl>
          <dt>Solidity compiler</dt>
          <dd>{artifact.compiler}</dd>
          <dt>Settings</dt>
          <dd>{JSON.stringify(artifact.settings)}</dd>
          <dt>Creation bytecode hash</dt>
          <dd>
            <CopyValue value={artifact.creationHash} />
          </dd>
          <dt>Runtime hash</dt>
          <dd>
            <CopyValue value={artifact.runtimeHash} />
          </dd>
        </dl>
      </details>
      <details>
        <summary>Inspect Guestbook.sol</summary>
        <a href={artifact.sourceUrl} target="_blank" rel="noreferrer">
          Team1 source <ExternalLink size={13} />
        </a>
        <CopyButton value={artifact.source} label="contract source" />
        <pre tabIndex={0}>{artifact.source}</pre>
      </details>
    </>
  );
}

type ComposerProps = Pick<
  Props,
  "wallet" | "mode" | "rescue" | "requestInput" | "editingMessage"
> & {
  selected?: Deployment;
  pending: boolean;
  send: (review: Review, current: () => boolean) => Promise<string>;
  resumeDeployment: () => void;
};

function Composer({
  wallet,
  mode,
  selected,
  pending,
  send,
  rescue,
  resumeDeployment,
  requestInput,
  editingMessage,
}: ComposerProps) {
  const deploy = mode === "deploy";
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState<Readiness | Deployment | undefined>(selected);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review>();
  const version = useRef(0);
  const bytes = new TextEncoder().encode(message).length;
  const wrongDeployer =
    !deploy &&
    target &&
    "sender" in target &&
    target.sender.toLowerCase() !== wallet.account?.toLowerCase();
  const eligible =
    wallet.chain === fujiId &&
    !wallet.pending &&
    !pending &&
    !checking &&
    !editingMessage &&
    (deploy || (!wrongDeployer && target?.status === "ready" && bytes > 0 && bytes <= 280));

  useLayoutEffect(() => {
    setReview(undefined);
    setBusy(false);
    setError("");
    return () => {
      version.current++;
    };
  }, [wallet.session, target, message, editingMessage]);

  useLayoutEffect(() => {
    if (!review) return;
    const timer = setTimeout(() => {
      version.current++;
      setReview(undefined);
      setError("Preview expired. Preview again to update the fee and balance.");
    }, review.preview.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [review]);

  async function checkTarget() {
    setChecking(true);
    setTarget(undefined);
    try {
      setTarget(await readiness());
    } catch {
      setError("I couldn’t check the guestbook. Ask your workshop host for help.");
    } finally {
      setChecking(false);
    }
  }

  async function preview() {
    const session = wallet.session;
    if (!session || !eligible || !wallet.isCurrent(session)) return;
    const intent: Intent = deploy
      ? { kind: "deploy", sender: session.account }
      : { kind: "sign", sender: session.account, target: target!, message };
    const id = ++version.current;
    setBusy(true);
    setError("");
    try {
      const result = await simulate(intent);
      if (id === version.current && wallet.isCurrent(session)) {
        setReview({ intent, session, preview: result });
      }
    } catch (e) {
      if (id === version.current)
        setError(e instanceof Error ? e.message : "Simulation unavailable.");
    } finally {
      if (id === version.current) setBusy(false);
    }
  }

  async function reviewInWallet() {
    if (!review || !eligible) return;
    const id = version.current;
    const reason = await send(
      review,
      () => id === version.current && wallet.isCurrent(review.session),
    );
    if (id === version.current) {
      setReview(undefined);
      setError(reason);
    }
  }

  return (
    <>
      <section>
        {deploy ? (
          <button className="ghost" disabled={pending} onClick={resumeDeployment}>
            Already created one? Find it by transaction ID <ArrowRight size={15} />
          </button>
        ) : (
          <button className="ghost" onClick={() => rescue("", "", "", "")}>
            Already tried? Check your transaction ID or message <ArrowRight size={15} />
          </button>
        )}
        <WalletStep wallet={wallet} />
        {deploy ? (
          <Template />
        ) : (
          <>
            <h3>2 · Choose where to post</h3>
            {!target && <p>You can check the shared guestbook before connecting a wallet.</p>}
            {target && (
              <div role="status">
                <p className={target.status === "ready" ? "lesson-ok" : "lesson-warn"}>
                  {"hash" in target ? "Your guestbook" : "Workshop guestbook"} · {target.status}
                </p>
                {target.address && <CopyValue value={target.address} />}
                {target.status !== "ready" && (
                  <>
                    <p>Ask your workshop host to check the guestbook before you post.</p>
                    <details>
                      <summary>Check details</summary>
                      <p>{target.detail}</p>
                    </details>
                  </>
                )}
                {wrongDeployer && "sender" in target && (
                  <p className="lesson-warn">
                    Switch to the account that created this guestbook.{" "}
                    <CopyValue value={target.sender} />
                  </p>
                )}
                {target.total != null && (
                  <p>
                    Entries · {target.total} at block {target.block}
                  </p>
                )}
              </div>
            )}
            <button className="outline" disabled={checking || pending} onClick={checkTarget}>
              {checking ? "Checking…" : "Check workshop guestbook"}
            </button>
            {selected && target !== selected && (
              <button
                className="outline"
                disabled={checking || pending}
                onClick={() => setTarget(selected)}
              >
                Use my verified guestbook
              </button>
            )}
            <p>
              Your message and wallet address will be public. Entries can’t be changed or deleted.
              Leave out personal details.
            </p>
            {message && (
              <p>
                Public message · <bdi>{JSON.stringify(message)}</bdi>{" "}
                <CopyButton value={message} label="message" /> · {bytes}/280 bytes
              </p>
            )}
            <button
              className="outline"
              disabled={pending || editingMessage}
              onClick={() => requestInput("message", setMessage, message)}
            >
              {message ? "Change message" : "Write a public message"}
            </button>
          </>
        )}
      </section>
      <section>
        <h3>3 · Preview the fee</h3>
        <p>
          A preview shares the details with the lab server and Fuji to estimate the fee. It won’t
          publish anything or guarantee success. MetaMask shows the final fee.
        </p>
        {review ? (
          <>
            <dl>
              <dt>Your account</dt>
              <dd>
                <CopyValue value={review.preview.tx.from} />
              </dd>
              {!deploy && (
                <>
                  <dt>Guestbook</dt>
                  <dd>{review.preview.tx.to && <CopyValue value={review.preview.tx.to} />}</dd>
                  <dt>Public message · sign(string)</dt>
                  <dd>
                    <bdi>{JSON.stringify(message)}</bdi>{" "}
                    <CopyButton value={message} label="message" />
                  </dd>
                </>
              )}
              <dt>Network</dt>
              <dd>Fuji · 43113 · Block {review.preview.block}</dd>
              <dt>Amount sent, excluding the fee</dt>
              <dd>0 AVAX</dd>
              <dt>Estimated network usage (gas)</dt>
              <dd>{review.preview.gas}</dd>
              <dt>Estimated fee</dt>
              <dd>{review.preview.fee} test AVAX</dd>
              <dt>Available</dt>
              <dd>{review.preview.balance} test AVAX</dd>
            </dl>
            <p>
              Approving in MetaMask will{" "}
              {deploy ? "create this public guestbook" : "publish this message permanently"} on Fuji
              if the transaction succeeds. Compare these details and cancel if anything differs.
            </p>
            <p>This tab saves the public details and transaction ID for later checks.</p>
            <div>
              <button className="primary" disabled={!eligible} onClick={reviewInWallet}>
                {pending ? "Rechecking…" : "Review in MetaMask"}
              </button>
              <button className="outline" disabled={pending} onClick={() => setReview(undefined)}>
                Cancel preview
              </button>
            </div>
          </>
        ) : (
          <>
            <button className="primary" disabled={!eligible || busy} onClick={preview}>
              {busy ? "Estimating…" : deploy ? "Preview setup fee" : "Preview message and fee"}
            </button>
            {!eligible && !busy && !pending && !checking && (
              <p>
                {wallet.chain !== fujiId
                  ? "Connect a test account on Fuji to preview the fee."
                  : wrongDeployer || target?.status !== "ready"
                    ? "Choose a verified guestbook for this account first."
                    : "Finish writing your message to see the preview."}
              </p>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="lesson-warn">
            {error}
          </p>
        )}
        <h3>4 · Check the result</h3>
        <p>
          Save the transaction ID (hash). After approval this lesson checks it automatically while
          open. You can stop the checks at any time.
        </p>
      </section>
    </>
  );
}

export function Lesson({
  mode,
  wallet,
  demo,
  rescue,
  selectPost,
  onProgress,
  requestInput,
  editingMessage,
}: Props) {
  const [selected, setSelected] = useState<Deployment>();
  const [attempts, setAttempts] = useState(() => ({
    post: loadAttempt("sign"),
    deploy: loadAttempt("deploy"),
  }));
  const [pending, setPending] = useState<Props["mode"]>();
  const [notice, setNotice] = useState<Props["mode"]>();
  const [submitted, setSubmitted] = useState<Attempt>();
  const [lookup, setLookup] = useState(false);
  const lock = useRef(false);
  const attempt = attempts[mode];

  const report = useEffectEvent((record: Attempt) =>
    onProgress?.(record, record.hash ? "submitted" : "unresolved"),
  );
  useEffect(() => {
    if (submitted) {
      report(submitted);
      setSubmitted(undefined); // A later visit to this lesson requires a manual check.
    }
  }, [submitted]);

  function remember(next?: Attempt) {
    saveAttempt(mode === "post" ? "sign" : "deploy", next);
    setAttempts((current) => ({ ...current, [mode]: next }));
  }

  async function send(review: Review, current: () => boolean) {
    if (lock.current || attempt || demo) return "";
    lock.current = true;
    setPending(mode);
    setNotice(undefined);
    try {
      const response = await approve(review, demo, current, remember);
      if (response.state === "blocked") return response.reason;
      if (response.state === "cancelled") {
        remember(undefined);
        setNotice(mode);
      } else {
        remember(response.attempt);
        setSubmitted(response.attempt);
      }
      return "";
    } finally {
      lock.current = false;
      setPending(undefined);
    }
  }

  if (demo) return <p>Demo mode · Wallet transactions are disabled.</p>;
  return (
    <div className="lesson">
      {notice === mode && <p role="status">Cancelled in MetaMask. No transaction was sent.</p>}
      {attempt || (lookup && mode === "deploy") ? (
        <LessonReceipt
          key={mode}
          auto={!!attempt?.hash && attempt === submitted}
          onProgress={onProgress}
          recover={remember}
          attempt={attempt}
          account={wallet.account}
          prompting={pending === mode}
          requestInput={requestInput}
          rescue={rescue}
          reset={() => (attempt ? remember(undefined) : setLookup(false))}
          select={(deployment) => {
            setSelected(deployment);
            setLookup(false);
            selectPost();
          }}
        />
      ) : (
        <Composer
          key={mode}
          mode={mode}
          wallet={wallet}
          selected={selected}
          send={send}
          pending={!!pending}
          editingMessage={editingMessage}
          requestInput={requestInput}
          rescue={rescue}
          resumeDeployment={() => setLookup(true)}
        />
      )}
    </div>
  );
}
