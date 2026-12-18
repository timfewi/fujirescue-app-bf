import { expect, test } from "bun:test";
import {
  connectAccount,
  discoverMetaMask,
  firstAccount,
  switchToFuji,
  type Provider,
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
  const host = Object.assign(new EventTarget(), { ethereum: { ...other, providers: [other, legacy] } });
  const wallets = discoverMetaMask(host);
  expect(wallets.find()).toBe(legacy);
  const announce = (rdns: string, wallet: Provider) =>
    host.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
      detail: { info: { rdns }, provider: wallet },
    }));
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
