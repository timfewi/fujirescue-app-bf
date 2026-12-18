import {
  encodeFunctionData, erc20Abi, formatEther, formatUnits, getAddress,
  isAddress, maxUint256, toHex, zeroAddress, type Address,
} from "viem";
import { firstAccount, fujiId, type Session } from "./wallet";
import type { Token } from "./Funds";

export type Asset = Token & { decimals: number };
export const native: Asset = { address: "AVAX", symbol: "AVAX", decimals: 18 };

function address(input: string): Address {
  if (!isAddress(input) || input === zeroAddress) throw Error("Enter a valid nonzero C-Chain address.");
  return getAddress(input);
}

export function transferAmount(input: string, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255)
    throw Error("Unsupported token precision.");
  if (input.length > 260 || !/^\d+(\.\d+)?$/.test(input))
    throw Error("Enter a positive decimal amount.");
  const [whole, fraction = ""] = input.split(".");
  if (fraction.length > decimals) throw Error(`Use at most ${decimals} decimal places.`);
  const value = BigInt(whole + fraction.padEnd(decimals, "0"));
  if (!value || value > maxUint256) throw Error("Amount is outside the supported range.");
  return value;
}

async function checkWallet(session: Session, current: () => boolean) {
  const { provider, account, chain } = session;
  const [accounts, network] = await Promise.all([
    provider.request({ method: "eth_accounts" }),
    provider.request({ method: "eth_chainId" }),
  ]);
  if (chain !== fujiId || network !== toHex(fujiId) || !current() ||
      firstAccount(accounts)?.toLowerCase() !== account.toLowerCase())
    throw Error("Wallet changed. Reconnect on Fuji and preview again.");
}

export async function previewTransfer(session: Session, current: () => boolean,
  asset: Asset, recipient: string, input: string) {
  const from = address(session.account);
  const target = address(recipient.trim());
  const token = asset.address === "AVAX" ? undefined : address(asset.address);
  if (target === token || target === from) throw Error("Choose a different recipient wallet.");
  const value = transferAmount(input.trim().replace(",", "."), asset.decimals);
  const tx = token ? {
    from, to: token, value: "0x0",
    data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [target, value] }),
  } : { from, to: target, value: toHex(value) };
  await checkWallet(session, current);
  async function read(method: string, params: unknown[], word = false) {
    const result = await session.provider.request({ method, params });
    if (typeof result !== "string" || !/^0x[0-9a-f]+$/i.test(result) || (word && result.length !== 66))
      throw Error("Incomplete response from Fuji.");
    return BigInt(result);
  }
  const [gas, price, balance] = await Promise.all([
    read("eth_estimateGas", [tx]), read("eth_gasPrice", []),
    read("eth_getBalance", [from, "latest"]),
  ]);
  if (!gas || !price) throw Error("Fee estimate unavailable.");
  const fee = gas * price;
  if (balance < fee + (token ? 0n : value)) throw Error("Insufficient AVAX for amount and network fee.");
  let available = balance;
  if (token) {
    const call = (data: string) => read("eth_call", [{ from, to: token, data }, "latest"], true);
    const [precision, funds, success] = await Promise.all([
      call(encodeFunctionData({ abi: erc20Abi, functionName: "decimals" })),
      call(encodeFunctionData({ abi: erc20Abi, functionName: "balanceOf", args: [from] })),
      call(tx.data!),
    ]);
    if (precision !== BigInt(asset.decimals)) throw Error("Token decimals do not match the configuration.");
    if (funds < value) throw Error("Insufficient token balance.");
    if (success !== 1n) throw Error("The token refused this transfer.");
    available = funds;
  }
  if (!current()) throw Error("Wallet changed. Preview again.");
  return Object.freeze({
    session, tx: Object.freeze(tx), recipient: target, token, asset: asset.address,
    amount: formatUnits(value, asset.decimals), symbol: asset.symbol,
    balance: formatUnits(available, asset.decimals), fee: formatEther(fee),
    expires: Date.now() + 60000,
  });
}

export type Transfer = Awaited<ReturnType<typeof previewTransfer>>;
const consumed = new WeakSet<Transfer>();

export async function submitTransfer(review: Transfer, current: () => boolean) {
  if (consumed.has(review)) throw Error("Preview already used.");
  consumed.add(review);
  await checkWallet(review.session, current);
  if (!current() || Date.now() >= review.expires) throw Error("Preview expired. Preview again.");
  try {
    const hash = await review.session.provider.request({
      method: "eth_sendTransaction",
      params: [{ ...review.tx, chainId: toHex(fujiId) }],
    });
    if (typeof hash === "string" && /^0x[0-9a-f]{64}$/i.test(hash)) return hash;
  } catch (error) {
    if ((error as { code?: number })?.code === 4001) throw Error("Request declined in MetaMask.");
  }
  // An RPC error after prompting does not establish that the transaction failed.
  return null;
}
