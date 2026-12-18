import {
  decodeFunctionResult,
  encodeFunctionData,
  erc20Abi,
  formatEther,
  formatUnits,
  getAddress,
  isAddress,
  keccak256,
  maxUint256,
  parseAbiItem,
  toHex,
  type Address,
  type Hex,
} from "viem";
import type { Token } from "./Funds";
import { depositData, findSwap, stakingVault, swapOutput, type Swap, type SwapDraft } from "./defi";
import { firstAccount, fujiId, fujiRpc, type Session } from "./wallet";

export type Draft =
  | SwapDraft
  | { kind: "stake"; amount: string }
  | { kind: "send"; recipient: string; asset: string; amount: string }
  | { kind: "read" | "call"; contract: string; signature: string; args: string };

// Only a user-authored command or the dedicated action buttons can open an editor.
// In particular, never infer a destination from history or a model response.
export function parseDraft(text: string): Draft | undefined {
  const command = text.replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  const swap = command.match(
    /^(?:swap|exchange|convert|trade)\s+(?:(\d+(?:\.\d+)?)\s*)?(?:native )?avax(?: \(evm value\))?(?:\s+(?:to|for|into)\s+usdc)?(?:\s+(?:on|via|using)\s+(lfj|trader joe|pangolin))?[?.!]?$/i,
  );
  if (swap)
    return {
      kind: "swap",
      amount: swap[1] ?? "",
      venue: !swap[2] ? "Best output" : /^pangolin$/i.test(swap[2]) ? "Pangolin" : "LFJ",
    };
  const stake = command.match(
    /^(?:liquid )?stake(?:\s+(?:(\d+(?:\.\d+)?)\s*)?(?:native )?avax|\s+it)?(?:\s+(?:on|via|with)\s+gogopool)?[?.!]?$/i,
  );
  if (stake) return { kind: "stake", amount: stake[1] ?? "" };
  const send = command.match(
    /^(?:send|transfer)\s+(\d+(?:\.\d+)?)\s+(0x[\da-f]{40}|[a-z][a-z0-9._-]*)(?:\s+to\s+(0x[\da-f]{40}))?[?.!]?$/i,
  );
  if (send) return { kind: "send", amount: send[1], asset: send[2], recipient: send[3] ?? "" };
  if (/^send(?: (?:tokens?|avax|erc-?20 tokens?))?$/i.test(command))
    return {
      kind: "send",
      amount: "",
      asset: /^send avax$/i.test(command) ? "AVAX" : "",
      recipient: "",
    };
  if (/^(read|call|write|interact with) (?:a )?(?:smart )?contract$/i.test(command))
    return {
      kind: /^(?:read|interact)/i.test(command) ? "read" : "call",
      contract: "",
      signature: "",
      args: "[]",
    };
  const call = command.match(
    /^(read|call|write)\s+(?:contract\s+)?(0x[\da-f]{40})\s+([a-z_]\w*\([^()]*\)(?:\s+returns\s+\([^()]*\))?)(?:\s+(\[[\s\S]*\]))?$/i,
  );
  if (call)
    return {
      kind: call[1].toLowerCase() === "read" ? "read" : "call",
      contract: call[2],
      signature: call[3],
      args: call[4] ?? "[]",
    };
}

function address(value: string): Address {
  if (!isAddress(value, { strict: true }) || BigInt(value) === 0n)
    throw Error("Enter a nonzero address with a valid checksum or use lowercase.");
  return getAddress(value);
}

export function transferAmount(input: string, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255)
    throw Error("Unsupported token precision.");
  if (input.length > 260 || !/^\d+(\.\d+)?$/.test(input))
    throw Error("Enter a positive decimal amount.");
  const [whole, fraction = ""] = input.split(".");
  if (fraction.length > decimals) throw Error(`Use at most ${decimals} fractional digits.`);
  const value = BigInt(whole + fraction.padEnd(decimals, "0"));
  if (!value || value > maxUint256) throw Error("Amount is outside the supported range.");
  return value;
}

function contractData(signature: string, args: string) {
  try {
    if (!/^[A-Za-z_]\w*\([\w, ]*\)(?: returns \([\w, ]+\))?$/.test(signature)) throw Error();
    const fn = parseAbiItem(`function ${signature}`);
    if (fn.type !== "function") throw Error();
    const values: unknown[] = JSON.parse(args);
    if (!Array.isArray(values) || values.length !== fn.inputs.length) throw Error();
    const parsed = fn.inputs.map(({ type }, i) => {
      const value = values[i];
      if (type === "bool" && typeof value === "boolean") return value;
      if (type === "string" && typeof value === "string") return value;
      if (type === "address" && typeof value === "string") return address(value);
      if (
        /^bytes\d*$/.test(type) &&
        typeof value === "string" &&
        /^0x(?:[\da-f]{2})*$/i.test(value)
      )
        return value;
      if (
        /^u?int\d*$/.test(type) &&
        (Number.isSafeInteger(value) || (typeof value === "string" && /^-?\d+$/.test(value)))
      )
        return BigInt(value as string | number);
      throw Error();
    });
    const data = encodeFunctionData({ abi: [fn], functionName: fn.name, args: parsed });
    return { fn, data };
  } catch {
    throw Error(
      "Check the signature and JSON arguments, e.g. set(uint256) with [42]. Quote large integers.",
    );
  }
}

function hex(value: unknown): Hex {
  if (typeof value !== "string" || !/^0x(?:[a-fA-F0-9]{2})*$/.test(value))
    throw Error("Invalid response from the wallet network.");
  return value as Hex;
}

function quantity(value: unknown) {
  if (typeof value !== "string" || !/^0x[\da-f]+$/i.test(value))
    throw Error("The wallet didn’t return a valid network quantity.");
  return BigInt(value);
}

export const lowGas = "You need more test AVAX for the network fee.";

// Bound reads only. A signing request can still be approved after a timeout.
async function walletRead(session: Session, method: string, ...params: unknown[]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      session.provider.request({ method, params }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(reject, 15000);
      }),
    ]);
  } catch (cause) {
    throw Error(
      method === "eth_estimateGas" || method === "eth_call"
        ? "Fuji couldn’t simulate this action. Check the asset, destination and network."
        : "Couldn’t read the wallet on Fuji. Check the connection and preview again.",
      { cause },
    );
  } finally {
    clearTimeout(timer);
  }
}

async function checkSession(session: Session, current: () => boolean) {
  const { account, chain } = session;
  if (chain !== fujiId || !current()) throw Error("Connect your Fuji test account.");
  const [accounts, network] = await Promise.all([
    walletRead(session, "eth_accounts"),
    walletRead(session, "eth_chainId"),
  ]);
  if (
    !current() ||
    firstAccount(accounts)?.toLowerCase() !== account.toLowerCase() ||
    quantity(network) !== BigInt(fujiId)
  )
    throw Error("MetaMask changed. Review the action again on Fuji.");
}

type Tx = Readonly<{ from: Address; to: Address; value: Hex; data: Hex }>;

function checkStakeError(error: unknown) {
  const failure = error as { code?: number; message?: string } | undefined;
  if (failure?.code === 4001) throw Error("Wallet request declined. Nothing was submitted.");
  if (failure?.code === 3 || /revert/i.test(failure?.message ?? ""))
    throw Error(
      "GoGoPool rejected the deposit on Fuji. Check the stake amount or try again later.",
    );
}

// Only retry reads of the exact deposit. Signing always stays with the connected wallet.
async function publicStakeRead(method: "eth_call" | "eth_estimateGas", params: unknown[]) {
  const unavailable =
    method === "eth_call"
      ? "Couldn’t simulate the GoGoPool deposit on Fuji. Try again in a moment."
      : "Couldn’t estimate the staking fee on Fuji. Try again in a moment.";
  const response = await fetch(fujiRpc, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    referrerPolicy: "no-referrer",
  }).catch(() => undefined);
  const reply = response?.ok && (await response.json().catch(() => undefined));
  if (reply?.error) checkStakeError(reply.error);
  if (reply?.jsonrpc !== "2.0" || reply.id !== 1 || reply.error || typeof reply.result !== "string")
    throw Error(unavailable);
  return reply.result;
}

export type Quote = Readonly<{
  session: Session;
  draft: Readonly<Draft>;
  tx: Tx;
  codeHash: Hex;
  balance?: string;
  fee: bigint;
  expires: number;
  output: string;
  swap?: Swap;
}>;
const available = new WeakSet<Quote>();

export async function previewAction(
  input: Draft,
  tokens: Token[],
  session: Session,
  current: () => boolean,
): Promise<Quote> {
  const quote = await simulate(input, tokens, session, current, Date.now() + 60000);
  if (quote.draft.kind !== "read") available.add(quote);
  return quote;
}

async function simulate(
  input: Draft,
  tokens: Token[],
  session: Session,
  current: () => boolean,
  expires: number,
): Promise<Quote> {
  const draft = Object.freeze({ ...input });
  const from = address(session.account);
  const rpc = (method: string, ...params: unknown[]) => walletRead(session, method, ...params);
  await checkSession(session, current);
  let tx: Tx;
  let assetBalance: string | undefined;
  let code: Hex = "0x";
  let swap: Swap | undefined;
  let method: ReturnType<typeof contractData> | undefined;
  const codeAt = async (target: Address) => {
    const bytes = hex(await rpc("eth_getCode", target, "latest"));
    if (bytes === "0x") throw Error("No contract code at that address on Fuji.");
    return bytes;
  };
  if (draft.kind === "swap") {
    const amount = transferAmount(draft.amount, 18);
    // Five minutes from the original preview, including on revalidation.
    const deadline = BigInt(Math.floor(expires / 1000) + 240);
    swap = await findSwap(draft.venue, amount, from, deadline, async (to, data) =>
      hex(await rpc("eth_call", { to, data }, "latest")),
    );
    tx = { from, to: swap.to, value: toHex(amount), data: swap.data };
    code = await codeAt(tx.to);
  } else if (draft.kind === "stake") {
    tx = {
      from,
      to: stakingVault,
      value: toHex(transferAmount(draft.amount, 18)),
      data: depositData,
    };
    code = await codeAt(tx.to);
  } else if (draft.kind === "send") {
    const recipient = address(draft.recipient);
    if (recipient === from) throw Error("Choose a different recipient wallet.");
    if (draft.asset.toUpperCase() === "AVAX") {
      tx = { from, to: recipient, value: toHex(transferAmount(draft.amount, 18)), data: "0x" };
      code = hex(await rpc("eth_getCode", recipient, "latest"));
    } else {
      const token = draft.asset;
      const matches = tokens.filter((t) => t.symbol.toLowerCase() === token.toLowerCase());
      if (!token.startsWith("0x") && matches.length !== 1)
        throw Error("Choose a configured token or enter its full ERC-20 contract address.");
      const to = address(token.startsWith("0x") ? token : matches[0].address);
      if (recipient === to) throw Error("Choose a recipient other than the token contract.");
      code = await codeAt(to);
      const decimalsData = encodeFunctionData({ abi: erc20Abi, functionName: "decimals" });
      const raw = hex(await rpc("eth_call", { from, to, data: decimalsData }, "latest"));
      if (raw.length !== 66 || BigInt(raw) > 255n) throw Error("Unknown token precision.");
      const decimals = Number(BigInt(raw));
      const known = tokens.find((t) => t.address.toLowerCase() === to.toLowerCase());
      if (known?.decimals !== undefined && decimals !== known.decimals)
        throw Error("On-chain token precision differs from the configured token.");
      const amount = transferAmount(draft.amount, decimals);
      const balanceData = encodeFunctionData({
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [from],
      });
      const balance = hex(await rpc("eth_call", { from, to, data: balanceData }, "latest"));
      if (balance.length !== 66) throw Error("Could not verify the ERC-20 balance.");
      assetBalance = formatUnits(BigInt(balance), decimals);
      if (BigInt(balance) < amount)
        throw Error(
          `Insufficient ${known?.symbol ?? "token balance"}. Your balance is ${assetBalance}.`,
        );
      const data = encodeFunctionData({
        abi: erc20Abi,
        functionName: "transfer",
        args: [recipient, amount],
      });
      tx = { from, to, data, value: "0x0" };
    }
  } else {
    const to = address(draft.contract);
    method = contractData(draft.signature, draft.args);
    code = await codeAt(to);
    tx = { from, to, value: "0x0", data: method.data };
  }
  // Check funding before simulation. Some providers revert immediately on low balances.
  const [price, balance] =
    draft.kind === "read"
      ? [0n, 0n]
      : (await Promise.all([rpc("eth_gasPrice"), rpc("eth_getBalance", from, "latest")])).map(
          quantity,
        );
  if (draft.kind === "send" || draft.kind === "stake") {
    if (balance < BigInt(tx.value))
      throw Error(`Insufficient AVAX. Your balance is ${formatEther(balance)}.`);
    if (balance < BigInt(tx.value) + 21000n * price)
      throw Error(
        draft.kind === "stake"
          ? "Insufficient AVAX. Reduce the stake to leave room for the network fee."
          : lowGas,
      );
  }
  const simulateRead = async (method: "eth_call" | "eth_estimateGas") => {
    const params = method === "eth_call" ? [tx, "latest"] : [tx];
    try {
      return await rpc(method, ...params);
    } catch (error) {
      if (draft.kind !== "stake" || !current() || Date.now() >= expires) throw error;
      checkStakeError(error instanceof Error ? error.cause : error);
      return publicStakeRead(method, params);
    }
  };
  const response = hex(await simulateRead("eth_call"));
  if (
    draft.kind === "send" &&
    tx.data !== "0x" &&
    (response.length !== 66 || BigInt(response) !== 1n)
  )
    throw Error("The ERC-20 transfer simulation did not return success.");
  let output: string = response;
  if (swap) {
    output = swapOutput(swap, BigInt(tx.value), response);
  } else if (draft.kind === "stake") {
    if (response.length !== 66 || !BigInt(response))
      throw Error("No stAVAX shares returned by GoGoPool.");
    output = formatEther(BigInt(response));
  } else if (method?.fn.outputs.length) {
    const decoded = decodeFunctionResult({
      abi: [method.fn],
      functionName: method.fn.name,
      data: response,
    });
    output = JSON.stringify(decoded, (_, value) =>
      typeof value === "bigint" ? String(value) : value,
    );
  }
  let fee = 0n;
  if (draft.kind !== "read") {
    const gas = quantity(await simulateRead("eth_estimateGas"));
    if (gas < 21000n || price === 0n) throw Error("Fee estimate unavailable.");
    fee = gas * price;
    if (balance < fee + BigInt(tx.value)) {
      if (draft.kind === "send") throw Error(lowGas);
      throw Error(
        `Insufficient test AVAX for the amount and ${formatEther(fee)} AVAX estimated fee.`,
      );
    }
    if (tx.value !== "0x0") assetBalance = formatEther(balance);
  }
  if (!current() || Date.now() >= expires) throw Error("Session or preview expired.");
  return Object.freeze({
    session,
    draft,
    tx: Object.freeze(tx),
    codeHash: keccak256(code),
    fee,
    expires,
    output,
    balance: assetBalance,
    swap,
  });
}

export type Submission =
  | { state: "prompt" | "uncertain" }
  | {
      state: "submitted";
      hash: string;
      sender: string;
      draft: Draft;
      target: string;
    };

export async function submitAction(
  quote: Quote,
  tokens: Token[],
  current: () => boolean,
  prompting: () => void,
): Promise<Submission | undefined> {
  const stale = "Preview changed or expired. Simulate again.";
  if (!available.delete(quote) || Date.now() >= quote.expires) throw Error(stale);
  const { session, draft, tx } = quote;
  const fresh = await simulate(draft, tokens, session, current, quote.expires);
  if (
    fresh.tx.from !== tx.from ||
    fresh.tx.to !== tx.to ||
    fresh.tx.value !== tx.value ||
    fresh.tx.data !== tx.data ||
    fresh.codeHash !== quote.codeHash ||
    fresh.fee > quote.fee ||
    fresh.output !== quote.output
  )
    throw Error(stale);
  await checkSession(session, current);
  if (!current() || Date.now() >= quote.expires) throw Error(stale);
  prompting();
  try {
    const hash = await session.provider.request({
      method: "eth_sendTransaction",
      params: [{ ...tx, chainId: toHex(fujiId) }],
    });
    if (typeof hash === "string" && /^0x[0-9a-f]{64}$/i.test(hash))
      return { state: "submitted", hash, sender: tx.from, draft, target: tx.to };
  } catch (error) {
    if ((error as { code?: number })?.code === 4001) return;
  }
  return { state: "uncertain" };
}
