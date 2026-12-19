import { AddressBook } from "./AddressBook";
import { rememberTransfer } from "./recipients";
import { CopyValue } from "./CopyValue";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, CircleCheck, LoaderCircle } from "lucide-react";
import {
  lowGas,
  native,
  previewTransfer,
  submitTransfer,
  type Asset,
  type Transfer,
} from "./transfer";
import {
  checkSentTransfer,
  loadTransfer,
  saveTransfer,
  transferLookup,
  type SentTransfer,
} from "./transferReceipt";
import { monitor } from "./monitor";
import { fujiId } from "./wallet";
import type { WalletState } from "./MetaMask";
import type { Query } from "./chat";
import { transferPrompt, type SendDraft } from "./sendRequest";

// One submission lock for the wallet panel and all chats. Closing either view
// doesn't discard a wallet request or interrupt its read-only receipt checks.
export function useTransfer() {
  const [result, setResult] = useState(loadTransfer);
  const [source, setSource] = useState<SendDraft>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  useEffect(() => {
    if (result) rememberTransfer(result);
  }, [result]);

  useEffect(() => {
    if (result?.status !== "checking") return;
    const controller = new AbortController();
    const { signal } = controller;
    void monitor(
      signal,
      (s) => checkSentTransfer(result, s),
      (status) => {
        if (status === "checking") return true;
        setResult((previous) => (previous === result ? { ...result, status } : previous));
        return false;
      },
    )
      .catch(() => {
        // Keep the original hash for a manual check if the API is unreachable.
      })
      .finally(() => {
        if (!signal.aborted)
          setResult((previous) =>
            previous === result ? { ...result, status: "unresolved" } : previous,
          );
      });
    return () => controller.abort();
  }, [result]);

  async function submit(review: Transfer, wallet: WalletState, draft?: SendDraft) {
    if (lock.current || result) return;
    lock.current = true;
    setSource(draft);
    setPending(true);
    setError("");
    const attempt: SentTransfer = {
      from: review.tx.from,
      recipient: review.recipient,
      asset: review.asset,
      amount: review.amount,
      symbol: review.symbol,
      hash: null,
      status: "unresolved",
    };
    try {
      const hash = await submitTransfer(
        review,
        () => wallet.isCurrent(review.session),
        () => saveTransfer(attempt),
      );
      const sent: SentTransfer = { ...attempt, hash, status: hash ? "checking" : "unresolved" };
      saveTransfer(sent);
      setResult(sent);
    } catch (e) {
      saveTransfer();
      setError(e instanceof Error ? e.message : "Could not verify the wallet.");
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  function clear() {
    saveTransfer();
    setResult(undefined);
    setSource(undefined);
    setError("");
  }
  function stop() {
    setResult((previous) =>
      previous?.status === "checking" ? { ...previous, status: "saved" } : previous,
    );
  }
  return { result, source, pending, submit, error, setError, clear, stop };
}

type Controller = ReturnType<typeof useTransfer>;
type Track = (query: Query) => void;

const statusLabels = {
  checking: "Submitted · Checking Fuji…",
  confirmed: "Transfer confirmed on Fuji",
  reverted: "Transfer reverted on Fuji",
  mismatch: "Transfer details don’t match",
  unresolved: "Confirmation unavailable",
  saved: "Saved transfer · Status not checked",
};

function Addresses({
  from,
  recipient,
  token,
}: {
  from: string;
  recipient: string;
  token?: string;
}) {
  return (
    <>
      <div>
        <dt>To</dt>
        <dd>
          <CopyValue value={recipient} />
        </dd>
      </div>
      <div>
        <dt>From</dt>
        <dd>
          <CopyValue value={from} />
        </dd>
      </div>
      {token && (
        <div>
          <dt>Token contract</dt>
          <dd>
            <CopyValue value={token} />
          </dd>
        </div>
      )}
    </>
  );
}

export function TransferReceipt({
  sent,
  track,
  stop,
}: {
  sent: SentTransfer;
  track: Track;
  stop: () => void;
}) {
  const lookup = transferLookup(sent);
  return (
    <>
      <strong role="status">
        {sent.status === "checking" && <LoaderCircle className="animate-spin" size={16} />}
        {sent.status === "confirmed" && <CircleCheck size={17} />}
        {sent.hash ? statusLabels[sent.status] : "Submission uncertain"}
      </strong>
      <strong className="transfer-amount">
        {sent.amount} <bdi>{sent.symbol}</bdi>
      </strong>
      <dl>
        <Addresses
          from={sent.from}
          recipient={sent.recipient}
          token={sent.asset === native.address ? undefined : sent.asset}
        />
        {sent.hash && (
          <div>
            <dt>Transaction ID</dt>
            <dd>
              <CopyValue value={sent.hash} />
            </dd>
          </div>
        )}
      </dl>
      {sent.status === "unresolved" && (
        <p role="alert">
          Check MetaMask activity before continuing. Do not send again while the outcome is unclear.
        </p>
      )}
      {sent.status === "reverted" && (
        <p>No funds were transferred. A network fee can still apply.</p>
      )}
      {sent.status === "mismatch" && (
        <p role="alert">Check the original transaction and token events before continuing.</p>
      )}
      {lookup && (
        <div className="transfer-actions">
          <button
            className="outline"
            onClick={() => {
              if (sent.status === "checking") stop();
              track(lookup);
            }}
          >
            Track transfer
          </button>
          <a
            target="_blank"
            rel="noreferrer"
            href={"https://explorer-test.avax.network/c-chain/tx/" + sent.hash}
          >
            Fuji Explorer <ArrowUpRight size={14} />
          </a>
          {sent.status === "checking" && (
            <button className="ghost" onClick={stop}>
              Stop monitoring
            </button>
          )}
        </div>
      )}
    </>
  );
}

type Props = {
  wallet: WalletState;
  tokens: Asset[];
  transfer: Controller;
  track: Track;
  draft?: SendDraft;
  onEdit?: () => void;
  cancel?: () => void;
};

export function SendFunds(props: Props) {
  const { transfer, draft, track } = props;
  const [open, setOpen] = useState(!!draft);
  const { result, pending, error, source } = transfer;

  if (pending && !open) return <p role="status">Check MetaMask for the transfer request…</p>;
  if (result) {
    const active = result.status === "checking";
    const uncertain =
      result.status === "unresolved" || result.status === "mismatch" || result.status === "saved";
    const priorChat = draft && source && source !== draft;
    return (
      <section className="transfer">
        {priorChat ? (
          <p role="status">
            {active || uncertain
              ? "Check your previous transfer in Wallet before starting another."
              : "Your previous transfer is complete."}
          </p>
        ) : (
          <>
            {draft && source !== draft && <p>Finish reviewing your previous transfer first.</p>}
            <TransferReceipt sent={result} track={track} stop={transfer.stop} />
          </>
        )}
        {!active && (
          <button
            className="ghost"
            onClick={() => {
              setOpen(!!draft);
              transfer.clear();
            }}
          >
            {uncertain
              ? "I checked wallet activity"
              : draft
                ? "Continue with new transfer"
                : "Done"}
          </button>
        )}
      </section>
    );
  }
  if (!open)
    return (
      <>
        <button
          className="primary"
          onClick={() => {
            setOpen(true);
            transfer.setError("");
          }}
        >
          Send AVAX or tokens <ArrowUpRight size={17} />
        </button>
        {error && source === draft && <p role="alert">{error}</p>}
      </>
    );
  return <Editor {...props} cancel={props.cancel ?? (() => setOpen(false))} />;
}

function Editor({ wallet, tokens, transfer, draft, cancel, onEdit }: Props) {
  const [assetId, setAssetId] = useState<string | undefined>(draft ? undefined : native.address);
  const [recipient, setRecipient] = useState(draft?.recipient ?? "");
  const [amount, setAmount] = useState(draft?.amount ?? "");
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState<Transfer>();
  const [error, setError] = useState("");
  const assets = [native, ...tokens];
  const matches = assets.filter((a) => a.symbol.toLowerCase() === draft?.symbol?.toLowerCase());
  const selected = assetId ?? (matches.length === 1 ? matches[0].address : "");
  const asset = assets.find((a) => a.address === selected);
  const session = wallet.session;
  const review = preview && preview.session === session ? preview : undefined;
  const ready = !!session && session.chain === fujiId && !wallet.pending;
  const attempted = useRef(false);
  const section = useRef<HTMLElement>(null);
  const submissionError = transfer.source === draft ? transfer.error : "";

  async function check() {
    if (!session || !asset || checking || !ready) return;
    attempted.current = true;
    setPreview(undefined);
    setError("");
    transfer.setError("");
    setChecking(true);
    try {
      if (tokens.some((t) => t.address.toLowerCase() === recipient.trim().toLowerCase()))
        throw Error("That address is a token contract. Enter the recipient’s wallet address.");
      setPreview(
        await previewTransfer(session, () => wallet.isCurrent(session), asset, recipient, amount),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Simulation failed. Check balances and the network.",
      );
    } finally {
      setChecking(false);
    }
  }

  // A complete typed command can request a read-only estimate once. Editing,
  // rejection, expiry and wallet changes all require a new explicit preview.
  const autoPreview = useEffectEvent(check);
  const complete = !!(draft?.amount && draft.recipient && draft.symbol && asset);
  useEffect(() => {
    if (!transfer.pending && !submissionError && ready && complete && !attempted.current)
      void autoPreview();
  }, [ready, complete, transfer.pending, submissionError]);
  useLayoutEffect(() => {
    if (review || submissionError || error) section.current?.scrollIntoView({ block: "nearest" });
  }, [review, submissionError, error]);
  useEffect(() => {
    if (!review) return;
    const timer = setTimeout(() => {
      setPreview(undefined);
      setError("Preview expired. Check the fee again.");
    }, review.expires - Date.now());
    return () => clearTimeout(timer);
  }, [review]);

  function edit() {
    onEdit?.();
    attempted.current = true;
    setPreview(undefined);
    transfer.setError("");
    setError("");
  }
  if (transfer.pending) return <p role="status">Check MetaMask for the transfer request…</p>;
  const problem =
    error ||
    submissionError ||
    (preview && !review && "Wallet changed. Check the details and preview again.");
  return (
    <section className="transfer" ref={section}>
      <strong>{review ? "Review transfer" : "Send tokens"} · Fuji Testnet</strong>
      {review ? (
        <>
          <strong className="transfer-amount">
            {review.amount} <bdi>{review.symbol}</bdi>
          </strong>
          <dl>
            <Addresses from={review.tx.from} recipient={review.recipient} token={review.token} />
            <div>
              <dt>Balance</dt>
              <dd>
                {review.balance} <bdi>{review.symbol}</bdi>
              </dd>
            </div>
            <div>
              <dt>Estimated fee</dt>
              <dd>{review.fee} AVAX</dd>
            </div>
          </dl>
          <p>Check the recipient and final fee in MetaMask. Transfers are irreversible.</p>
          <div className="transfer-actions">
            <button
              className="primary"
              disabled={!ready}
              onClick={() => {
                setPreview(undefined);
                void transfer.submit(review, wallet, draft);
              }}
            >
              Review in MetaMask
            </button>
            <button className="ghost" onClick={() => setPreview(undefined)}>
              Edit transfer
            </button>
            <button className="ghost" onClick={cancel}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          {draft && !attempted.current && transferPrompt(draft) && <p>{transferPrompt(draft)}</p>}
          <div className="transfer-fields">
            <label>
              Asset
              <select
                value={selected}
                disabled={checking}
                onChange={(e) => {
                  edit();
                  setAssetId(e.target.value);
                }}
              >
                {!selected && (
                  <option value="" disabled>
                    Choose asset
                  </option>
                )}
                {assets.map((a) => (
                  <option key={a.address} value={a.address}>
                    {a.symbol}
                    {assets.filter((b) => b.symbol.toLowerCase() === a.symbol.toLowerCase())
                      .length > 1
                      ? a === native
                        ? " (native)"
                        : " · " + a.address
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Amount
                {asset && (
                  <>
                    {" "}
                    in <bdi>{asset.symbol}</bdi>
                  </>
                )}
              </span>
              <input
                inputMode="decimal"
                placeholder="0.00"
                disabled={checking}
                maxLength={260}
                value={amount}
                onChange={(e) => {
                  edit();
                  setAmount(e.target.value);
                }}
              />
            </label>
          </div>
          {!selected && draft?.symbol && (
            <p role="alert">
              {matches.length > 1
                ? "Several assets use that name. Choose the exact contract."
                : "That asset isn’t available. Choose AVAX or a configured Fuji token."}
            </p>
          )}
          {asset && asset !== native && (
            <span>
              Token contract <CopyValue value={asset.address} />
            </span>
          )}
          <label>
            Recipient address
            <input
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              disabled={checking}
              value={recipient}
              onChange={(e) => {
                edit();
                setRecipient(e.target.value);
              }}
            />
          </label>
          {session && (
            <AddressBook
              key={session.account}
              account={session.account}
              disabled={checking}
              select={(address) => {
                edit();
                setRecipient(address);
              }}
            />
          )}
          {problem && (
            <p role="alert">
              {problem}
              {problem === lowGas && (
                <>
                  {" "}
                  <a
                    href="https://build.avax.network/console/primary-network/faucet"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Get test AVAX at the Fuji faucet ↗
                  </a>
                </>
              )}
            </p>
          )}
          {!session && (
            <p>Connect a test account to check the fee. Only you can approve a transfer.</p>
          )}
          {session && session.chain !== fujiId && (
            <p>Switch to Avalanche Fuji to send test tokens.</p>
          )}
          {!ready && wallet.notice && (
            <p role="alert">
              {wallet.notice === "missing"
                ? "MetaMask not detected. Open the Lab with MetaMask enabled."
                : wallet.notice}
            </p>
          )}
          <div className="transfer-actions">
            {!ready ? (
              <button
                className="primary"
                disabled={wallet.pending}
                onClick={session ? wallet.switchNetwork : wallet.connect}
              >
                {wallet.pending
                  ? "Check MetaMask…"
                  : session
                    ? "Switch to Fuji"
                    : "Connect MetaMask"}
              </button>
            ) : (
              <button
                className="primary"
                disabled={!asset || !recipient || !amount || checking}
                onClick={check}
              >
                {checking ? "Checking Fuji…" : "Preview transfer"}
              </button>
            )}
            <button
              className="ghost"
              onClick={() => {
                edit();
                cancel?.();
              }}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
