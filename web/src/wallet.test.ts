import { expect, test } from "bun:test";
import {
  connectAccount,
  discoverMetaMask,
  firstAccount,
  switchToFuji,
  watchWallet,
  type Provider,
  type WalletSnapshot,
} from "./wallet";

const address = "0x" + "Ab".repeat(20);

function provider(request: Provider["request"]): Provider {
  return { request, on() {}, removeListener() {} };
}

test("discovery prefers MetaMask's announcement without prompting any wallet", () => {
  const requests: string[] = [];
  const record: Provider["request"] = async ({ method }) => requests.push(method);
  const other = provider(record);
  const legacy = { ...provider(record), isMetaMask: true };
  const metamask = provider(record);
  const host = Object.assign(new EventTarget(), {
    ethereum: { ...other, providers: [other, legacy] },
  });
  const wallets = discoverMetaMask(host);
  expect(wallets.find()).toBe(legacy);
  const announce = (rdns: string, wallet: Provider) =>
    host.dispatchEvent(
      new CustomEvent("eip6963:announceProvider", {
        detail: { info: { rdns }, provider: wallet },
      }),
    );
  announce("io.metamask", metamask);
  announce("example.wallet", other);
  expect(wallets.find()).toBe(metamask);
  wallets.stop();
  announce("io.metamask", other);
  expect(wallets.find()).toBe(metamask);
  expect(requests).toEqual([]);
});

test("connecting only asks for accounts and reads the active chain", async () => {
  const methods: string[] = [];
  const wallet = provider(async ({ method }) => {
    methods.push(method);
    return method === "eth_requestAccounts" ? [address] : "0x1";
  });
  const { account, chain } = await connectAccount(wallet);
  expect({ account, chain }).toEqual({ account: address, chain: 1 });
  expect(methods).toEqual(["eth_requestAccounts", "eth_chainId"]);
  expect(firstAccount([])).toBeNull();
  expect(firstAccount([address + "00"])).toBeNull();
  await expect(connectAccount(provider(async () => []))).rejects.toThrow();
});

test("a declined network switch never triggers an add request", async () => {
  const calls: string[] = [];
  const wallet = provider(async ({ method }) => {
    calls.push(method);
    throw { code: 4001 };
  });
  await expect(switchToFuji(wallet)).rejects.toEqual({ code: 4001 });
  expect(calls).toEqual(["wallet_switchEthereumChain"]);
});

test("an unknown Fuji chain prompts to add the testnet and rechecks the actual network", async () => {
  const calls: Parameters<Provider["request"]>[0][] = [];
  const wallet = provider(async (request) => {
    calls.push(request);
    if (request.method === "wallet_switchEthereumChain") throw { code: 4902 };
    if (request.method === "eth_chainId") return "0x1";
  });
  expect(await switchToFuji(wallet)).toBe(1);
  expect(calls[0].params).toEqual([{ chainId: "0xa869" }]);
  expect(calls[1].method).toBe("wallet_addEthereumChain");
  expect(calls[1].params?.[0]).toMatchObject({
    chainId: "0xa869",
    rpcUrls: ["https://api.avax-test.network/ext/bc/C/rpc"],
  });
});

function mockWallet(request: Provider["request"]) {
  const events = new Map<string, (value?: unknown) => void>();
  const metamask: Provider = {
    request,
    isMetaMask: true,
    on(name, listener) {
      events.set(name, listener);
    },
    removeListener(name) {
      events.delete(name);
    },
  };
  const host = Object.assign(new EventTarget(), { ethereum: metamask });
  let state: WalletSnapshot = { pending: false, notice: "" };
  const wallet = watchWallet(host, (next) => (state = next));
  return {
    host,
    wallet,
    state: () => state,
    emit: (name: string, value?: unknown) => events.get(name)?.(value),
  };
}

test("wallet events and disconnect invalidate previews even after returning to the same account", async () => {
  const methods: string[] = [];
  const { wallet, emit, state } = mockWallet(async ({ method }) => {
    methods.push(method);
    if (method === "eth_requestAccounts") return [address];
    if (method === "eth_chainId") return "0xa869";
  });
  await wallet.connect();
  const first = state().session!;
  expect(wallet.isCurrent(first)).toBe(true);
  emit("accountsChanged", ["0x" + "12".repeat(20)]);
  expect(wallet.isCurrent(first)).toBe(false);
  emit("accountsChanged", [address]);
  expect(wallet.isCurrent(first)).toBe(false);
  const second = state().session!;
  emit("chainChanged", "0x1");
  expect(wallet.isCurrent(second)).toBe(false);
  expect(state().session?.chain).toBe(1);
  await wallet.switchNetwork();
  expect(state().session?.chain).toBe(43113);
  const third = state().session!;
  await wallet.disconnect();
  expect(wallet.isCurrent(third)).toBe(false);
  expect(state().session).toBeUndefined();
  expect(methods).toEqual([
    "eth_requestAccounts",
    "eth_chainId",
    "wallet_switchEthereumChain",
    "eth_chainId",
    "wallet_revokePermissions",
  ]);
  wallet.stop();
});

test("replaced provider and late connection results cannot repopulate state", async () => {
  const delayed = Promise.withResolvers<string>();
  const { wallet, host, state } = mockWallet(async ({ method }) =>
    method === "eth_requestAccounts" ? [address] : delayed.promise,
  );
  const connecting = wallet.connect();
  await Promise.resolve();
  const replacement = provider(async ({ method }) =>
    method === "eth_requestAccounts" ? [address] : "0x1",
  );
  host.dispatchEvent(
    new CustomEvent("eip6963:announceProvider", {
      detail: { info: { rdns: "io.metamask" }, provider: replacement },
    }),
  );
  expect(state().session).toBeUndefined();
  await wallet.connect();
  delayed.resolve("0xa869");
  await connecting;
  expect(state().session?.provider).toBe(replacement);
  expect(state().session?.chain).toBe(1);
  wallet.stop();
});

test("disconnect, lost permission, or replacement of window.ethereum invalidates a switch in flight", async () => {
  for (const change of ["disconnect", "accountsChanged", "replace"]) {
    const delayed = Promise.withResolvers<void>();
    const { wallet, emit, state, host } = mockWallet(async ({ method }) => {
      if (method === "eth_requestAccounts") return [address];
      if (method === "wallet_switchEthereumChain") return delayed.promise;
      return "0x1";
    });
    await wallet.connect();
    const first = state().session!;
    const switching = wallet.switchNetwork();
    if (change === "replace") host.ethereum = provider(async () => null);
    else emit(change, []);
    delayed.resolve();
    await switching;
    expect(wallet.isCurrent(first)).toBe(false);
    expect(state().session).toBeUndefined();
    expect(state().pending).toBe(false);
    wallet.stop();
  }
});

test("missing wallet or declined access leaves the account empty", async () => {
  const { wallet, state } = mockWallet(async () => {
    throw { code: 4001 };
  });
  await wallet.connect();
  expect(state().session).toBeUndefined();
  expect(state().notice).toContain("declined");
  wallet.stop();
  let notice = "";
  const missing = watchWallet(new EventTarget(), (next) => {
    notice = next.notice;
  });
  await missing.connect();
  expect(notice).toBe("missing");
  missing.stop();
});

test("late unknown-network response cannot open an add prompt after disconnect", async () => {
  const calls: string[] = [];
  const delayed = Promise.withResolvers<void>();
  const { wallet, emit, state } = mockWallet(async ({ method }) => {
    calls.push(method);
    if (method === "eth_requestAccounts") return [address];
    if (method === "wallet_switchEthereumChain") return delayed.promise;
    return "0x1";
  });
  await wallet.connect();
  const switching = wallet.switchNetwork();
  emit("disconnect");
  delayed.reject({ code: 4902 });
  await switching;
  expect(calls).not.toContain("wallet_addEthereumChain");
  expect(state().session).toBeUndefined();
  wallet.stop();
});
