import { useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { native, previewTransfer, submitTransfer, type Asset, type Transfer } from "./transfer";
import type { WalletState } from "./MetaMask";
import type { Query } from "./chat";

// Keep pending requests and their outcome visible when the wallet dialog reopens.
export function useTransfer() {
  const [result, setResult] = useState<{ review: Transfer; hash: string | null }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function submit(review: Transfer, wallet: WalletState) {
    if (lock.current || result) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const hash = await submitTransfer(review, () => wallet.isCurrent(review.session));
      setResult({ review, hash });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify the wallet.");
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return { result, pending, submit, error, setError, clear: () => setResult(undefined) };
}

export function SendFunds({ wallet, tokens, transfer, track }: {
  wallet: WalletState;
  tokens: Asset[];
  transfer: ReturnType<typeof useTransfer>;
  track: (query: Query) => void;
}) {
  const [open, setOpen] = useState(false);
  const [assetId, setAssetId] = useState(native.address);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState<Transfer>();
  const { result, pending, error, setError } = transfer;
  const assets = [native, ...tokens];
  const asset = assets.find(a => a.address === assetId);
  const session = wallet.session;
  const review = preview && preview.session === session ? preview : undefined;
  async function check() {
    if (!session || !asset || checking) return;
    setError("");
    setChecking(true);
    try {
      setPreview(await previewTransfer(session, () => wallet.isCurrent(session), asset, recipient, amount));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Simulation failed. Check balances and the network.");
    } finally {
      setChecking(false);
    }
  }

  if (pending) return <p role="status">Check MetaMask for the transfer request…</p>;
  if (result) {
    const { hash, review: sent } = result;
    return <div className="wallet-details transfer">
      <strong>{hash ? "Submitted · Check confirmation" : "Submission uncertain"}</strong>
      <span>{sent.amount} {sent.symbol} to <code>{sent.recipient}</code></span>
      {hash ? <>
        <code>{hash}</code>
        <button className="primary" onClick={() => track({
          task: "transfer", address: sent.recipient, asset: sent.asset,
          amount: sent.amount, tx_hash: hash,
        })}>Track transfer</button>
      </> : <p role="alert">Check MetaMask activity before continuing. Do not send again if pending.</p>}
      <button className="ghost" onClick={() => {
        setAmount(""); setRecipient(""); setOpen(false); transfer.clear();
      }}>{hash ? "Done" : "I checked wallet activity"}</button>
    </div>;
  }
  if (!open) return <>
    <button className="primary" onClick={() => { setOpen(true); setError(""); }}>
      Send AVAX or tokens <ArrowUpRight size={17} />
    </button>
    {error && <p role="alert">{error}</p>}
  </>;
  return <section className="wallet-details transfer">
    <strong>{review ? "Review transfer" : "Send on Fuji"} · Testnet only</strong>
    {review ? <>
      <strong>{review.amount} {review.symbol}</strong>
      <span>From <code>{review.tx.from}</code></span>
      <span>To <code>{review.recipient}</code></span>
      {review.token && <span>Token contract <code>{review.token}</code></span>}
      <span>Balance · {review.balance} {review.symbol}</span>
      <span>Estimated fee · {review.fee} AVAX</span>
      <p>Verify the address and final fee in MetaMask. Transfers cannot be reversed.</p>
      <button className="primary" onClick={() => {
        setPreview(undefined);
        void transfer.submit(review, wallet);
      }}>Review in MetaMask</button>
      <button className="ghost" onClick={() => setPreview(undefined)}>Edit transfer</button>
    </> : <>
      <label>Asset
        <select value={assetId} disabled={checking} onChange={e => setAssetId(e.target.value)}>
          {assets.map(a => <option key={a.address} value={a.address}>{a.symbol}</option>)}
        </select>
      </label>
      {asset && asset !== native && <code>{asset.address}</code>}
      <label>Recipient address
        <input placeholder="0x…" autoComplete="off" spellCheck={false} disabled={checking}
          value={recipient} onChange={e => setRecipient(e.target.value)} />
      </label>
      <label>Amount in {asset?.symbol}
        <input inputMode="decimal" placeholder="0.00" disabled={checking} maxLength={260}
          value={amount} onChange={e => setAmount(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={!asset || !recipient || !amount || checking}
        onClick={check}>{checking ? "Checking Fuji…" : "Preview transfer"}</button>
      <button className="ghost" disabled={checking} onClick={() => {
        setOpen(false); setError("");
      }}>Cancel</button>
    </>}
  </section>;
}
