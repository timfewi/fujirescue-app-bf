import { useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, LoaderCircle, Unplug, Wallet } from "lucide-react";
import { compact } from "./playback";
import {
  connectAccount,
  discoverMetaMask,
  firstAccount,
  fujiId,
  switchToFuji,
  walletError,
} from "./wallet";

export function useMetaMask() {
  const discovery = useRef<ReturnType<typeof discoverMetaMask> | null>(null);
  const [session, setSession] = useState<Awaited<ReturnType<typeof connectAccount>>>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const provider = session?.provider;

  useEffect(() => {
    const wallets = discoverMetaMask(window);
    discovery.current = wallets;
    return wallets.stop;
  }, []);

  useEffect(() => {
    if (!provider) return;
    function accountsChanged(accounts: unknown) {
      const account = firstAccount(accounts);
      setSession((current) => (current && account ? { ...current, account } : undefined));
      setNotice("");
    }
    function chainChanged(id: unknown) {
      setSession((current) => current && { ...current, chain: Number(id) });
      setNotice("");
    }
    function disconnect() {
      setSession(undefined);
      setNotice("MetaMask disconnected.");
    }
    provider.on("accountsChanged", accountsChanged);
    provider.on("chainChanged", chainChanged);
    provider.on("disconnect", disconnect);
    return () => {
      provider.removeListener("accountsChanged", accountsChanged);
      provider.removeListener("chainChanged", chainChanged);
      provider.removeListener("disconnect", disconnect);
    };
  }, [provider]);

  async function connect() {
    const wallet = discovery.current?.find();
    if (!wallet) return setNotice("missing");
    setNotice("");
    setPending(true);
    try {
      setSession(await connectAccount(wallet));
    } catch (error) {
      setNotice(walletError(error));
    } finally {
      setPending(false);
    }
  }

  async function switchNetwork() {
    if (!provider) return;
    setNotice("");
    setPending(true);
    try {
      const chain = await switchToFuji(provider);
      setSession((current) => current && { ...current, chain });
    } catch (error) {
      setNotice(walletError(error));
    } finally {
      setPending(false);
    }
  }

  async function disconnect() {
    if (!provider) return;
    setPending(true);
    try {
      await provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
      setNotice("Disconnected from MetaMask.");
    } catch {
      setNotice("Disconnected locally. Remove site access in MetaMask to revoke permission.");
    } finally {
      setSession(undefined);
      setPending(false);
    }
  }

  return {
    account: session?.account,
    chain: session?.chain,
    pending,
    notice,
    connect,
    switchNetwork,
    disconnect,
  };
}

type WalletState = ReturnType<typeof useMetaMask>;

export function WalletButton({ wallet, open }: { wallet: WalletState; open: () => void }) {
  const { account, chain, pending } = wallet;
  return (
    <button
      className="wallet-button"
      aria-haspopup="dialog"
      aria-label={account ? `MetaMask account ${account}` : "Connect MetaMask"}
      onClick={() => {
        open();
        if (!account && !pending) void wallet.connect();
      }}
    >
      {pending ? <LoaderCircle className="animate-spin" size={17} /> : <Wallet size={17} />}
      {account ? (
        <>
          <span className="mono">{compact(account)}</span>
          <span className={chain === fujiId ? "live-dot" : "demo-dot"} />
        </>
      ) : (
        <span>
          <span className="connect-label">Connect </span>MetaMask
        </span>
      )}
    </button>
  );
}

export function WalletPanel({ wallet, search }: { wallet: WalletState; search: () => void }) {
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
                Searches always use Fuji. Switching is optional and may prompt you to add the testnet.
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
          ? "Use this public address to filter a live receipt search."
          : "Connect to share your public address with the Lab."}{" "}
        No signatures or transactions.
      </p>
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
              <button className="primary" onClick={search}>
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
