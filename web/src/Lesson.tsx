import { useLayoutEffect, useRef, useState } from "react";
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
import { LessonReceipt, type Rescue, type RequestInput } from "./LessonReceipt";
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
};

function WalletStep({ wallet }: Pick<Props, "wallet">) {
  const { account, chain, notice, pending } = wallet;
  return (
    <section>
      <h3>1 · Prepare a test account</h3>
      <p>
        Use a separate MetaMask account on Avalanche Fuji (43113). Keep your recovery phrase
        private.
      </p>
      {account && <code>{account}</code>}
      {pending ? (
        <p role="status">Check MetaMask…</p>
      ) : !account ? (
        <button className="outline" onClick={wallet.connect}>
          <Wallet size={16} /> Connect MetaMask
        </button>
      ) : chain !== fujiId ? (
        <button className="outline" onClick={wallet.switchNetwork}>
          Switch to Fuji from chain {chain}
        </button>
      ) : (
        <p className="lesson-ok">Connected to Fuji</p>
      )}
      {notice && (
        <p role="status">
          {notice === "missing"
            ? "MetaMask not detected. Enable the extension or use read-only checks with a public address."
            : notice}
        </p>
      )}
      <p>
        You need test AVAX to pay the network fee.{" "}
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
        Deploy a new contract. It stores public entries. Posting a message takes a separate
        approval.
      </p>
      <details>
        <summary>Build details</summary>
        <dl>
          <dt>Solidity compiler</dt>
          <dd>{artifact.compiler}</dd>
          <dt>Settings</dt>
          <dd>{JSON.stringify(artifact.settings)}</dd>
          <dt>Creation bytecode hash</dt>
          <dd>{artifact.creationHash}</dd>
          <dt>Runtime hash</dt>
          <dd>{artifact.runtimeHash}</dd>
        </dl>
      </details>
      <details>
        <summary>Inspect Guestbook.sol</summary>
        <a href={artifact.sourceUrl} target="_blank" rel="noreferrer">
          Team1 source <ExternalLink size={13} />
        </a>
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
      setError("Preview expired. Simulate again to refresh the fee and balance.");
    }, review.preview.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [review]);

  async function checkTarget() {
    setChecking(true);
    setTarget(undefined);
    try {
      setTarget(await readiness());
    } catch {
      setError("Workshop readiness unavailable. Check with your facilitator.");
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
            Already deployed? Resume with a hash <ArrowRight size={15} />
          </button>
        ) : (
          <button className="ghost" onClick={() => rescue("", "", "", "")}>
            Already tried? Check a hash or message <ArrowRight size={15} />
          </button>
        )}
        <WalletStep wallet={wallet} />
        {deploy ? (
          <Template />
        ) : (
          <>
            <h3>2 · Check your destination</h3>
            {target && (
              <div role="status">
                <p className={target.status === "ready" ? "lesson-ok" : "lesson-warn"}>
                  {"hash" in target ? "Your deployment" : "Workshop"} · {target.status}
                </p>
                <code>{target.address}</code>
                <p>{target.detail}</p>
                {wrongDeployer && "sender" in target && (
                  <p className="lesson-warn">
                    Use the deploying account in MetaMask to post here. <code>{target.sender}</code>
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
                Use verified deployment
              </button>
            )}
            {message && (
              <p>
                Public message · <bdi>{JSON.stringify(message)}</bdi> · {bytes}/280 bytes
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
        <h3>3 · Simulate and review</h3>
        <p>
          Simulation sends your public transaction details to the Lab API and Avalanche Fuji RPC. It
          cannot guarantee success. MetaMask shows the final fee.
        </p>
        {review ? (
          <>
            <dl>
              <dt>{deploy ? "Deployer" : "From"}</dt>
              <dd>{review.preview.tx.from}</dd>
              {!deploy && (
                <>
                  <dt>Guestbook</dt>
                  <dd>{review.preview.tx.to}</dd>
                  <dt>sign(string)</dt>
                  <dd>
                    <bdi>{JSON.stringify(message)}</bdi>
                  </dd>
                </>
              )}
              <dt>Network</dt>
              <dd>Fuji · 43113 · Block {review.preview.block}</dd>
              <dt>Send</dt>
              <dd>0 AVAX</dd>
              <dt>Estimated gas</dt>
              <dd>{review.preview.gas}</dd>
              <dt>Estimated fee</dt>
              <dd>{review.preview.fee} AVAX</dd>
              <dt>Available</dt>
              <dd>{review.preview.balance} AVAX</dd>
            </dl>
            <p>
              {deploy ? "Deploy this contract permanently" : "Publish this message permanently"} on
              Fuji. Compare these details in MetaMask. You can reject the request there.
            </p>
            <p>This tab saves your public details and hash for receipt checks.</p>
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
          <button className="primary" disabled={!eligible || busy} onClick={preview}>
            {busy ? "Simulating…" : deploy ? "Simulate deployment" : "Simulate entry"}
          </button>
        )}
        {error && (
          <p role="alert" className="lesson-warn">
            {error}
          </p>
        )}
        <h3>4 · Verify your receipt</h3>
        <p>
          A hash lets you check the result without sending again. Save it before leaving this tab.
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
  const [lookup, setLookup] = useState(false);
  const lock = useRef(false);
  const attempt = attempts[mode];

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
