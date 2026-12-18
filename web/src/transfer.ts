import { formatEther, formatUnits, getAddress } from "viem";
import type { Session } from "./wallet";
import { previewAction, submitAction, transferAmount } from "./walletActions";
import type { Token } from "./Funds";

export { transferAmount, lowGas } from "./walletActions";
export type Asset = Token & { decimals: number };
export const native: Asset = { address: "AVAX", symbol: "AVAX", decimals: 18 };

// The wallet menu selects a configured asset by address. It uses the same
// simulation, one-use approval and final checks as a chat command.
export async function previewTransfer(session: Session, current: () => boolean,
  asset: Asset, recipient: string, input: string) {
  const value = transferAmount(input.trim().replace(",", "."), asset.decimals);
  const amount = formatUnits(value, asset.decimals);
  const quote = await previewAction({
    kind: "send", recipient: recipient.trim(), asset: asset.address, amount,
  }, [asset], session, current);
  const review = Object.freeze({
    quote, session, tx: quote.tx, recipient: getAddress(recipient.trim()),
    token: asset.address === "AVAX" ? undefined : quote.tx.to,
    asset: asset.address, amount, symbol: asset.symbol, decimals: asset.decimals,
    balance: quote.balance, fee: formatEther(quote.fee), expires: quote.expires,
  });
  previews.add(review);
  return review;
}

export type Transfer = Awaited<ReturnType<typeof previewTransfer>>;

const previews = new WeakSet<Transfer>();

export async function submitTransfer(review: Transfer, current: () => boolean, onPrompt = () => {}) {
  if (!previews.delete(review) || !current() || Date.now() >= review.expires)
    throw Error("Preview expired or already used. Preview again.");
  const asset = { address: review.asset, symbol: review.symbol, decimals: review.decimals };
  const status = await submitAction(review.quote, [asset], current, onPrompt);
  if (!status) throw Error("Request declined in MetaMask.");
  return status.state === "submitted" ? status.hash : null;
}
