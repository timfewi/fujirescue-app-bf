import { useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, LoaderCircle, Unplug, Wallet } from "lucide-react";
import { compact } from "./playback";
import { fujiId, watchWallet, type Session, type WalletSnapshot } from "./wallet";

export function useMetaMask() {
  const controller = useRef<ReturnType<typeof watchWallet> | null>(null);
  const [snapshot, setSnapshot] = useState<WalletSnapshot>({ pending: false, notice: "" });

  useEffect(() => {
    const wallet = watchWallet(window, setSnapshot);
    controller.current = wallet;
    // Legacy window.ethereum replacements do not have a standard change event.
    const timer = setInterval(wallet.refresh, 1500);
    return () => {
      controller.current = null;
      clearInterval(timer);
      wallet.stop();
    };
  }, []);

  return {
    ...snapshot,
    account: snapshot.session?.account,
    chain: snapshot.session?.chain,
    isCurrent: (session: Session) => controller.current?.isCurrent(session) ?? false,
    connect: () => controller.current?.connect(),
    switchNetwork: () => controller.current?.switchNetwork(),
    disconnect: () => controller.current?.disconnect(),
  };
}

export type WalletState = ReturnType<typeof useMetaMask>;

export function WalletButton({ wallet, open }: { wallet: WalletState; open: () => void }) {
  const { account, chain, pending } = wallet;
  return (
    <button
      className="wallet-button"
      aria-haspopup="dialog"
      aria-label={account ? `MetaMask account ${account}` : "Wallet options"}
      onClick={open}
    >
      {pending ? <LoaderCircle className="animate-spin" size={17} /> : <Wallet size={17} />}
      {account ? (
        <>
          <span className="mono">{compact(account)}</span>
          <span className={chain === fujiId ? "live-dot" : "demo-dot"} />
        </>
      ) : (
        <span>Wallet</span>
      )}
    </button>
  );
}

export function WalletPanel({
  wallet,
  search,
  health,
  busy,
}: {
  wallet: WalletState;
  search: () => void;
  health: () => void;
  busy: boolean;
}) {
  const { account, chain, pending, notice } = wallet;
  return (
    <div className="wallet-panel">
      {account && (
        <>
          <div className="wallet-details">
            <div className="eyebrow">
              <span className={chain === fujiId ? "live-dot" : "demo-dot"} />
              {chain === fujiId ? "Avalanche Fuji" : "Other network"} · Chain {chain}
            </div>
            <code>{account}</code>
          </div>
          {chain !== fujiId && (
            <div>
              <p>
                Searches always use Fuji. Switch only if you want to post or create a guestbook.
                MetaMask may ask you to add the test network.
              </p>
              <button className="next-action" disabled={pending} onClick={wallet.switchNetwork}>
                Switch to Fuji <ArrowRight size={15} />
              </button>
            </div>
          )}
        </>
      )}
      <p>
        {account
          ? "Search shares this address with the Avalanche Data API. Wallet health also checks balances and the newest sent transaction in the sample on Fuji RPC. No signature needed."
          : "You can try a demo or check any public address without connecting. To publish a message or create a guestbook, use a separate test account in the MetaMask wallet app."}
      </p>
      {!account && (
        <p>
          Connecting lets this page see your public address. It sends nothing to the server.
          You’ll review each transaction separately in MetaMask.
        </p>
      )}
      {pending ? (
        <p role="status">
          <LoaderCircle className="animate-spin" size={16} /> Check MetaMask…
        </p>
      ) : (
        <>
          {notice === "missing" ? (
            <p role="alert">
              MetaMask not detected. Open the Lab in a browser with MetaMask enabled.{" "}
              <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
                Get MetaMask <ExternalLink size={13} />
              </a>
            </p>
          ) : (
            notice && <p role="status">{notice}</p>
          )}
          {account ? (
            <>
              <button className="primary" onClick={health} disabled={busy}>
                Wallet health check <ArrowRight size={17} />
              </button>
              <button className="outline" onClick={search} disabled={busy}>
                Search with this account <ArrowRight size={17} />
              </button>
              <button className="ghost" onClick={wallet.disconnect}>
                <Unplug size={15} /> Disconnect
              </button>
            </>
          ) : (
            <button className="primary" onClick={wallet.connect}>
              <Wallet size={17} /> Connect MetaMask
            </button>
          )}
        </>
      )}
    </div>
  );
}
