export type Provider = {
  isMetaMask?: boolean;
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on(event: string, handler: (value: unknown) => void): void;
  removeListener(event: string, handler: (value: unknown) => void): void;
};

type WalletWindow = EventTarget & { ethereum?: Provider & { providers?: Provider[] } };

// Prefer MetaMask's own EIP-6963 announcement when several wallets are installed.
export function discoverMetaMask(host: WalletWindow) {
  let announced: Provider | undefined;
  function announce(event: Event) {
    const detail = (event as CustomEvent).detail;
    if (detail?.info?.rdns === "io.metamask" && typeof detail.provider?.request === "function") {
      announced = detail.provider;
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
const chainId = "0x" + fujiId.toString(16);

export function firstAccount(accounts: unknown) {
  const value = Array.isArray(accounts) && accounts[0];
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value) ? value : null;
}

export async function connectAccount(provider: Provider) {
  const account = firstAccount(await provider.request({ method: "eth_requestAccounts" }));
  if (!account) throw Error("No account");
  const chain = Number(await provider.request({ method: "eth_chainId" }));
  return { provider, account, chain };
}

export async function switchToFuji(provider: Provider) {
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    if ((error as { code?: number })?.code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: "Avalanche Fuji C-Chain",
          nativeCurrency: { name: "Avalanche", symbol: "AVAX", decimals: 18 },
          rpcUrls: ["https://api.avax-test.network/ext/bc/C/rpc"],
          blockExplorerUrls: ["https://testnet.snowtrace.io/"],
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
