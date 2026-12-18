import { AddressBook } from "./AddressBook";
import { CopyValue } from "./CopyValue";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { formatEther, formatUnits, keccak256 } from "viem";
import type { Send } from "./ChatView";
import { usdc } from "./defi";
import type { Token } from "./Funds";
import type { WalletState } from "./MetaMask";
import { fujiId } from "./wallet";
import {
  previewAction,
  submitAction,
  type Draft,
  type Quote,
  type Submission,
} from "./walletActions";
import "./WalletAction.css";

type Props = {
  initial: Draft;
  submission?: Submission;
  record: (status?: Submission) => void;
  tokens: Token[];
  wallet: WalletState;
  send: Send;
};

function Submitted({ status, send }: { status: Submission; send: Send }) {
  if (status.state === "prompt") return <p role="status">Review the request in MetaMask…</p>;
  if (status.state !== "submitted")
    return <p role="alert">Submission uncertain. Check MetaMask activity before sending again.</p>;
  const { hash, draft, sender, target } = status;
  return (
    <div className="wallet-action">
      <strong>Submitted on Fuji · awaiting verification</strong>
      <CopyValue value={hash} />
      <div className="chips">
        <button
          onClick={() =>
            send("Check submitted receipt", {
              task: "receipt",
              tx_hash: hash,
              signer: sender,
            })
          }
        >
          Check receipt
        </button>
        {draft.kind === "send" && (
          <button
            onClick={() =>
              send("Verify submitted transfer", {
                task: "transfer",
                tx_hash: hash,
                signer: sender,
                address: draft.recipient,
                amount: draft.amount,
                asset: draft.asset.toUpperCase() === "AVAX" ? "AVAX" : target,
              })
            }
          >
            Verify transfer
          </button>
        )}
      </div>
    </div>
  );
}

export function WalletAction({ initial, submission, record, tokens, wallet, send }: Props) {
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState<Quote>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  const card = useRef<HTMLDivElement>(null);
  const { session } = wallet;
  const quote = preview?.session === session ? preview : undefined;
  const read = draft.kind === "read";

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (quote || notice) card.current?.scrollIntoView({ block: "nearest" });
  }, [quote, notice]);

  async function run(review?: Quote) {
    if (busy || !session) return;
    const current = () => mounted.current && wallet.isCurrent(session);
    setBusy(true);
    setNotice("");
    setPreview(undefined);
    try {
      if (!review) {
        setPreview(await previewAction(draft, tokens, session, current));
        return;
      }
      const status = await submitAction(review, tokens, current, () => record({ state: "prompt" }));
      record(status);
      if (!status) setNotice("Request declined. Nothing was submitted.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "The wallet check failed. Review the inputs.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (submission) return <Submitted status={submission} send={send} />;
  const disabled = busy || wallet.pending;
  return (
    <div className="wallet-action" ref={card}>
      <div className="eyebrow">Avalanche Fuji · 43113 · Test assets</div>
      {quote ? (
        <>
          <strong>{read ? "Read result" : "Review simulation"}</strong>
          <dl>
            <dt>From</dt>
            <dd>
              <CopyValue value={quote.tx.from} />
            </dd>
            {draft.kind === "send" ? (
              <>
                <dt>Send</dt>
                <dd>
                  {draft.amount} {draft.asset}
                </dd>
                <dt>Balance</dt>
                <dd>
                  {quote.balance} {draft.asset}
                </dd>
                <dt>Recipient</dt>
                <dd>
                  <CopyValue value={draft.recipient} />
                </dd>
                {quote.tx.data !== "0x" && (
                  <>
                    <dt>ERC-20 contract</dt>
                    <dd>
                      <CopyValue value={quote.tx.to} />
                    </dd>
                  </>
                )}
              </>
            ) : draft.kind === "swap" || draft.kind === "stake" ? (
              <>
                <dt>Call value</dt>
                <dd>{draft.amount} AVAX</dd>
                <dt>Balance</dt>
                <dd>{quote.balance} AVAX</dd>
                {quote.swap ? (
                  <>
                    {Object.entries(quote.swap.estimates).map(([venue, output]) => (
                      <Fragment key={venue}>
                        <dt>{venue}</dt>
                        <dd>{output ? `${formatUnits(output, 6)} USDC` : "Quote unavailable"}</dd>
                      </Fragment>
                    ))}
                    <dt>Receive</dt>
                    <dd>
                      <strong>
                        {quote.output} USDC via {quote.swap.venue}
                      </strong>
                    </dd>
                    <dt>Minimum</dt>
                    <dd>{formatUnits(quote.swap.minimum, 6)} USDC · 0.5% slippage limit</dd>
                    <dt>Deadline</dt>
                    <dd>{new Date(Number(quote.swap.deadline) * 1000).toLocaleTimeString()}</dd>
                    <dt>USDC</dt>
                    <dd>
                      <CopyValue value={usdc} />
                    </dd>
                    <dt>Router</dt>
                    <dd>
                      <CopyValue value={quote.tx.to} />
                    </dd>
                  </>
                ) : (
                  <>
                    <dt>GoGoPool</dt>
                    <dd>
                      <CopyValue value={quote.tx.to} />
                    </dd>
                    <dt>Estimate</dt>
                    <dd>
                      <strong>{quote.output} stAVAX</strong>
                    </dd>
                  </>
                )}
                <dt>Recipient</dt>
                <dd>
                  <CopyValue value={quote.tx.from} />
                </dd>
              </>
            ) : (
              <>
                <dt>Contract</dt>
                <dd>
                  <CopyValue value={quote.tx.to} />
                </dd>
                <dt>Function</dt>
                <dd>
                  <CopyValue value={draft.signature} />
                </dd>
                <dt>Arguments</dt>
                <dd>
                  <CopyValue value={draft.args} label="arguments">
                    <bdi>{draft.args}</bdi>
                  </CopyValue>
                </dd>
                <dt>Call value</dt>
                <dd>0 AVAX</dd>
                <dt>Result</dt>
                <dd>
                  <CopyValue value={quote.output} label="result">
                    <bdi>{quote.output}</bdi>
                  </CopyValue>
                </dd>
              </>
            )}
            {!read && (
              <>
                <dt>Estimated fee</dt>
                <dd>{formatEther(quote.fee)} AVAX</dd>
              </>
            )}
          </dl>
          {quote.tx.data !== "0x" && (
            <details>
              <summary>Encoded call</summary>
              <CopyValue value={quote.tx.data} />
            </details>
          )}
          {draft.kind === "send" &&
            quote.tx.data === "0x" &&
            quote.codeHash !== keccak256("0x") && (
              <p>The recipient is a contract. Receiving AVAX may execute its code.</p>
            )}
          {!read && (
            <p>
              {draft.kind === "call" &&
                "The contract can change balances or permissions. Verify the function and arguments. "}
              {draft.kind === "stake" &&
                "This deposit has no minimum share guarantee. Withdrawals may be queued. "}
              Preview valid for 60 seconds. Check the final fee and destination in MetaMask.
            </p>
          )}
          <div className="chips">
            {!read && (
              <button className="primary" disabled={disabled} onClick={() => run(quote)}>
                Review in MetaMask
              </button>
            )}
            <button disabled={disabled} onClick={() => setPreview(undefined)}>
              {read ? "Edit call" : "Cancel preview"}
            </button>
          </div>
        </>
      ) : (
        <>
          <fieldset disabled={disabled}>
            {draft.kind === "send" ? (
              <>
                <label>
                  Recipient address
                  <input
                    value={draft.recipient}
                    placeholder="0x…"
                    onChange={(e) => setDraft({ ...draft, recipient: e.target.value.trim() })}
                  />
                </label>
                {session && (
                  <AddressBook
                    key={session.account}
                    account={session.account}
                    select={(recipient) => setDraft({ ...draft, recipient })}
                  />
                )}
                <label>
                  Asset or ERC-20 contract address
                  <input
                    value={draft.asset}
                    placeholder="AVAX, USDC or 0x…"
                    onChange={(e) => setDraft({ ...draft, asset: e.target.value.trim() })}
                  />
                </label>
                <div className="chips">
                  <button onClick={() => setDraft({ ...draft, asset: "AVAX" })}>AVAX</button>
                  {tokens.map(({ symbol, address }) => (
                    <button
                      key={address}
                      title={address}
                      onClick={() => setDraft({ ...draft, asset: symbol })}
                    >
                      <bdi>{symbol}</bdi>
                    </button>
                  ))}
                </div>
                <label>
                  Amount
                  <input
                    inputMode="decimal"
                    value={draft.amount}
                    placeholder="0.0"
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value.trim() })}
                  />
                </label>
              </>
            ) : draft.kind === "swap" || draft.kind === "stake" ? (
              <>
                <strong>
                  {draft.kind === "swap" ? "AVAX → USDC" : "AVAX → stAVAX · GoGoPool"}
                </strong>
                <label>
                  Amount in AVAX
                  <input
                    inputMode="decimal"
                    value={draft.amount}
                    placeholder="0.0"
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value.trim() })}
                  />
                </label>
                {draft.kind === "swap" && (
                  <>
                    <div className="chips">
                      {(["Best output", "LFJ", "Pangolin"] as const).map((venue) => (
                        <button
                          key={venue}
                          aria-pressed={draft.venue === venue}
                          onClick={() => setDraft({ ...draft, venue })}
                        >
                          {venue}
                        </button>
                      ))}
                    </div>
                    <p>Best output picks the higher USDC estimate before network fees.</p>
                  </>
                )}
                <details>
                  <summary>
                    See a sample {draft.kind === "swap" ? "swap" : "stake"} without a wallet
                  </summary>
                  <p>Practice numbers only · 0.01 test AVAX</p>
                  {draft.kind === "swap" ? (
                    <p>
                      Suppose LFJ offers 0.20 USDC and Pangolin offers 0.18 USDC. Best output picks
                      LFJ. With a 0.5% price limit, you must receive at least 0.199 USDC or the swap
                      fails. A failed swap can still cost a network fee.
                    </p>
                  ) : (
                    <p>
                      Suppose GoGoPool gives you 0.009 stAVAX. These shares represent your stake.
                      Their value in AVAX can change, and you may need to wait to withdraw.
                    </p>
                  )}
                  <p>
                    To try a live preview, connect a Fuji test account and keep some AVAX for fees.
                    You can stop at “Cancel preview” without spending anything.
                  </p>
                </details>
              </>
            ) : (
              <>
                <div className="chips">
                  <button aria-pressed={read} onClick={() => setDraft({ ...draft, kind: "read" })}>
                    Read only
                  </button>
                  <button aria-pressed={!read} onClick={() => setDraft({ ...draft, kind: "call" })}>
                    Write transaction
                  </button>
                </div>
                <label>
                  Contract address
                  <input
                    value={draft.contract}
                    placeholder="0x…"
                    onChange={(e) => setDraft({ ...draft, contract: e.target.value.trim() })}
                  />
                </label>
                <label>
                  Function signature
                  <input
                    value={draft.signature}
                    placeholder={read ? "total() returns (uint256)" : "set(uint256)"}
                    onChange={(e) => setDraft({ ...draft, signature: e.target.value })}
                  />
                </label>
                <label>
                  Arguments · JSON array
                  <input
                    value={draft.args}
                    placeholder={read ? "[]" : "[42]"}
                    onChange={(e) => setDraft({ ...draft, args: e.target.value })}
                  />
                </label>
              </>
            )}
          </fieldset>
          <p>
            Use a separate test account. The wallet’s RPC receives simulation inputs.
            {draft.kind === "stake" &&
              " If unavailable, the Lab retries the staking check on Avalanche’s public Fuji RPC."}
          </p>
          {!session ? (
            <button className="primary" disabled={disabled} onClick={wallet.connect}>
              Connect MetaMask
            </button>
          ) : session.chain !== fujiId ? (
            <button className="primary" disabled={disabled} onClick={wallet.switchNetwork}>
              Switch to Fuji
            </button>
          ) : (
            <button className="primary" disabled={disabled} onClick={() => run()}>
              {busy
                ? "Checking…"
                : read
                  ? "Read contract"
                  : draft.kind === "swap"
                    ? "Compare quotes & simulate"
                    : "Simulate transaction"}
            </button>
          )}
          {wallet.notice && (
            <p role="status">
              {wallet.notice === "missing" ? "MetaMask not detected." : wallet.notice}
            </p>
          )}
          {notice && <p role="alert">{notice}</p>}
        </>
      )}
    </div>
  );
}
