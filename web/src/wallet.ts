export type Provider = {
  isMetaMask?: boolean;
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on(event: string, handler: (value: unknown) => void): void;
  removeListener(event: string, handler: (value: unknown) => void): void;
};

type WalletWindow = EventTarget & { ethereum?: Provider & { providers?: Provider[] } };

// Prefer MetaMask's own EIP-6963 announcement when several wallets are installed.
export function discoverMetaMask(host: WalletWindow, changed?: (provider: Provider) => void) {
  let announced: Provider | undefined;
  function announce(event: Event) {
    const detail = (event as CustomEvent).detail;
    if (
      detail?.info?.rdns === "io.metamask" &&
      typeof detail.provider?.request === "function" &&
      announced !== detail.provider
    ) {
      announced = detail.provider;
      changed?.(detail.provider);
    }
  }
  host.addEventListener("eip6963:announceProvider", announce);
  host.dispatchEvent(new Event("eip6963:requestProvider"));
  return {
    find() {
      const injected = host.ethereum;
      return (
        announced ??
        injected?.providers?.find((p) => p.isMetaMask) ??
        (injected?.isMetaMask ? injected : undefined)
      );
    },
    stop: () => host.removeEventListener("eip6963:announceProvider", announce),
  };
}

export const fujiId = 43113;
export const fujiRpc = "https://api.avax-test.network/ext/bc/C/rpc";
const chainId = "0x" + fujiId.toString(16);

export function firstAccount(accounts: unknown) {
  const value = Array.isArray(accounts) && accounts[0];
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value) ? value : null;
}

export async function connectAccount(provider: Provider, silent = false) {
  const method = silent ? "eth_accounts" : "eth_requestAccounts";
  const account = firstAccount(await provider.request({ method }));
  if (!account) throw Error("No account");
  const chain = Number(await provider.request({ method: "eth_chainId" }));
  return { provider, account, chain };
}

export async function switchToFuji(provider: Provider, current = () => true) {
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    if ((error as { code?: number })?.code !== 4902 || !current()) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: "Avalanche Fuji C-Chain",
          nativeCurrency: { name: "Avalanche", symbol: "AVAX", decimals: 18 },
          rpcUrls: [fujiRpc],
          blockExplorerUrls: ["https://explorer-test.avax.network/c-chain"],
        },
      ],
    });
  }
  // Adding a network does not necessarily select it.
  return Number(await provider.request({ method: "eth_chainId" }));
}

export function walletError(error: unknown) {
  switch ((error as { code?: number })?.code) {
    case 4001:
      return "Request declined in MetaMask.";
    case -32002:
      return "Open MetaMask to finish the pending request, then retry.";
    default:
      return "Could not complete the request. Check MetaMask and try again.";
  }
}

export type Session = Awaited<ReturnType<typeof connectAccount>>;
export type WalletSnapshot = { session?: Session; pending: boolean; notice: string };

// Each provider event creates a new session identity. A preview stays invalid
// even if the user switches accounts or networks and then switches back.
export function watchWallet(host: WalletWindow, render: (snapshot: WalletSnapshot) => void) {
  let state: WalletSnapshot = { pending: false, notice: "" };
  let provider: Provider | undefined;
  let generation = 0;
  let detach: (() => void) | undefined;
  const discovery = discoverMetaMask(host, (next) => {
    if (provider && next !== provider) clear("MetaMask changed. Connect again.");
  });

  function update(snapshot: WalletSnapshot) {
    state = snapshot;
    render(snapshot);
  }
  function release() {
    generation++;
    detach?.();
    detach = undefined;
    provider = undefined;
  }
  function clear(notice: string) {
    release();
    update({ pending: false, notice });
  }
  function refresh() {
    if (provider && discovery.find() !== provider) clear("MetaMask changed. Connect again.");
  }
  function isCurrent(session: Session) {
    return (
      state.session === session &&
      !state.pending &&
      provider === session.provider &&
      discovery.find() === provider
    );
  }

  async function connect(silent = false) {
    if (state.pending || provider) return;
    const wallet = discovery.find();
    if (!wallet) return silent ? undefined : clear("missing");
    const current = ++generation;
    provider = wallet;
    update({ pending: true, notice: "" });

    // Permission prompts can emit events before their request resolves.
    let account: string | null = null;
    let chain: number | undefined;
    function accountsChanged(accounts: unknown) {
      if (current !== generation) return;
      account = firstAccount(accounts);
      if (!account) return clear("MetaMask disconnected.");
      if (state.session) update({ ...state, session: { ...state.session, account }, notice: "" });
    }
    function chainChanged(id: unknown) {
      if (current !== generation) return;
      chain = Number(id);
      if (state.session) update({ ...state, session: { ...state.session, chain }, notice: "" });
    }
    function disconnected() {
      if (current === generation) clear("MetaMask disconnected.");
    }
    try {
      wallet.on("accountsChanged", accountsChanged);
      wallet.on("chainChanged", chainChanged);
      wallet.on("disconnect", disconnected);
      detach = () => {
        wallet.removeListener("accountsChanged", accountsChanged);
        wallet.removeListener("chainChanged", chainChanged);
        wallet.removeListener("disconnect", disconnected);
      };
      const session = await connectAccount(wallet, silent);
      refresh();
      if (current !== generation) return;
      update({
        session: {
          provider: wallet,
          account: account ?? session.account,
          chain: chain ?? session.chain,
        },
        pending: false,
        notice: "",
      });
      return true;
    } catch (error) {
      if (current === generation) clear(silent ? "" : walletError(error));
    }
  }

  async function switchNetwork() {
    refresh();
    if (state.pending || !state.session) return;
    const current = generation;
    const session = state.session;
    update({ session, pending: true, notice: "" });
    try {
      const chain = await switchToFuji(
        session.provider,
        () =>
          current === generation &&
          session === state.session &&
          discovery.find() === session.provider,
      );
      refresh();
      if (generation !== current) return;
      // Events received while waiting take precedence over a stale chain read.
      const next = state.session === session ? { ...session, chain } : state.session;
      update({
        session: next,
        pending: false,
        notice: next.chain === fujiId ? "" : "Select Fuji in MetaMask.",
      });
    } catch (error) {
      refresh();
      if (generation === current) update({ ...state, pending: false, notice: walletError(error) });
    }
  }

  async function disconnect() {
    refresh();
    if (!provider) return;
    const wallet = provider;
    release();
    const current = generation;
    update({ pending: true, notice: "" });
    try {
      await wallet.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
      if (current === generation) clear("Disconnected from MetaMask.");
    } catch {
      if (current === generation)
        clear("Disconnected locally. Remove site access in MetaMask to revoke permission.");
    }
  }

  return {
    connect: () => connect(),
    restore: () => connect(true),
    forget: () => clear("Disconnected in another tab."),
    switchNetwork,
    disconnect,
    isCurrent,
    refresh,
    stop() {
      release();
      discovery.stop();
    },
  };
}
