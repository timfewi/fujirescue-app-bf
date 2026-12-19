import { allows } from "./privacy";
import { getAddress, isAddress } from "viem";
import type { Answer } from "./chat";
import { transferStatus, type SentTransfer } from "./transferReceipt";

export type Contact = { address: string; name: string };
const memory = new Map<string, Contact[]>();
const key = (account: string) => "fuji-rescue.recipients." + account.toLowerCase();

function valid(address: unknown): address is string {
  return typeof address === "string" && isAddress(address);
}

function read(account: string): Contact[] | undefined {
  const id = key(account);
  if (!allows("contacts") || memory.has(id)) return memory.get(id);
  try {
    const data = JSON.parse(localStorage.getItem(id) ?? "null");
    if (Array.isArray(data))
      return data.filter((c) => valid(c?.address) && typeof c.name === "string");
  } catch {
    // Storage may be blocked or malformed.
  }
}

export function contacts(account: string) {
  return read(account) ?? [];
}

export function saveContacts(account: string, entries: Contact[]) {
  const id = key(account);
  try {
    if (allows("contacts")) {
      localStorage.setItem(id, JSON.stringify(entries));
      memory.delete(id);
    } else memory.set(id, entries);
  } catch {
    memory.set(id, entries);
  }
  window.dispatchEvent(new Event("recipientsChanged"));
}

function remember(from: string, recipient: string) {
  if (!valid(from) || !valid(recipient)) return;
  const address = getAddress(recipient);
  const list = contacts(from);
  const contact = list.find((c) => c.address === address) ?? { address, name: "" };
  saveContacts(from, [contact, ...list.filter((c) => c.address !== address)]);
}

// Import earlier confirmed chats only for accounts without a book. An empty
// saved list means the user removed their contacts.
export function importRecipients(sent: SentTransfer[]) {
  const groups = new Map<string, Set<string>>();
  for (const item of sent) {
    if (item?.status !== "confirmed" || !item.hash || !valid(item.from) || !valid(item.recipient))
      continue;
    const account = item.from.toLowerCase();
    const addresses = groups.get(account) ?? new Set<string>();
    addresses.add(getAddress(item.recipient));
    groups.set(account, addresses);
  }
  for (const [account, addresses] of groups) {
    if (!read(account))
      saveContacts(
        account,
        Array.from(addresses, (address) => ({ address, name: "" })),
      );
  }
}

export function rememberTransfer(sent: SentTransfer) {
  if (sent.status === "confirmed" && sent.hash) remember(sent.from, sent.recipient);
}

export function rememberVerification({ query, result }: Answer) {
  const { signer: from, address: recipient, asset, amount, tx_hash: hash } = query;
  if (query.mode === "demo" || !from || !recipient || !asset || !amount || !hash || !result?.funds)
    return;
  if (transferStatus({ from, recipient, asset, amount, hash }, result.funds) === "confirmed")
    remember(from, recipient);
}
