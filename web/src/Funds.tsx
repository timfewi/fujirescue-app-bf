import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight, CircleAlert, CircleCheck, Search } from "lucide-react";
import "./Funds.css";

type Snapshot = {
  state: string;
  address: string;
  chain_id: number;
  block: number | null;
  retry_after: number | null;
};
type Token = { address: string; symbol: string };
type BalanceResult = Snapshot & {
  kind: "balance";
  assets: { asset: string; symbol: string; amount: string | null; state: string }[];
};
type Movement = {
  asset: string;
  sender: string;
  recipient: string;
  amount: string;
  symbol: string | null;
};
type TransferResult = Snapshot & {
  kind: "transfer";
  tx_hash: string;
  asset: string;
  amount: string | null;
  sender: string | null;
  destination: string | null;
  value: string | null;
  success: boolean | null;
  movements: Movement[];
};
type Activity = Movement & { tx_hash: string; block: number; timestamp: number };
type Discovery = {
  kind: "discovery";
  state: "ok" | "limited" | "unavailable";
  address: string;
  fetched_at: number;
  stale: boolean;
  truncated: boolean;
  pages: number;
  tokens: Token[];
  activity: Activity[];
};
export type FundsResult = BalanceResult | TransferResult;

const outcomes: Record<string, string> = {
  ok: "Balance snapshot",
  partial: "Some assets could not be read. Check the contract and try again later.",
  network_mismatch: "The RPC returned a different network. The check stopped.",
  rpc_error: "Fuji returned incomplete data. Wait and check again.",
  config_error: "Ask the facilitator to check FUJI_TOKENS.",
  limited: "The public RPC is rate limited.",
  matched: "A transfer matches the recipient, asset and amount.",
  observed: "Recipient and asset match. Enter an amount to compare it too.",
  wrong_recipient:
    "This asset went to a different address. Ask the sender to check the destination.",
  wrong_asset: "The visible movements involve a different asset. Check the contract address.",
  wrong_amount:
    "No single transfer to this address matches that amount. Compare the entries below.",
  unsupported_asset:
    "This contract is outside the configured token list. Its identity and units are unverified.",
  invalid_amount: "The amount exceeds this asset’s precision or size. Check the digits.",
  reverted:
    "Execution failed. This transaction transferred no funds. A network fee can still apply.",
  pending: "Awaiting a block. Check the same hash again later.",
  unknown: "No conclusive transfer evidence. Check the network and hash with the sender.",
};

function Balances({ result }: { result: BalanceResult }) {
  const avax = result.assets.find((item) => item.asset === "AVAX")?.amount;
  return (
    <>
      {result.assets.map(({ asset, amount, symbol, state }) => (
        <div className="funds-row" key={asset}>
          <strong>
            {amount ?? (state === "unsupported" ? "Unsupported" : "Unavailable")}{" "}
            <bdi>{symbol}</bdi>
          </strong>
          {asset !== "AVAX" && <code>{asset}</code>}
        </div>
      ))}
      {avax === "0" ? (
        <p className="disclaimer">
          No test AVAX for gas. Tokens can be present even when you cannot pay network fees.{" "}
          <a
            target="_blank"
            rel="noopener noreferrer"
            href="https://build.avax.network/console/primary-network/faucet"
          >
            Get test AVAX at the Fuji faucet ↗
          </a>
        </p>
      ) : (
        <p className="hint">
          {avax
            ? "Some gas funds are available. Compare the fee estimate before signing."
            : "Gas funds are unknown."}
        </p>
      )}
      <p className="hint">Only native AVAX and configured ERC-20 contracts are checked.</p>
    </>
  );
}

function MovementRow({ move }: { move: Movement }) {
  return (
    <>
      <strong>
        {move.amount} <bdi>{move.symbol ?? "raw token units"}</bdi>
      </strong>
      {move.asset !== "AVAX" && (
        <div>
          Contract <code>{move.asset}</code>
        </div>
      )}
      <div>
        From <code>{move.sender}</code>
      </div>
      <div>
        To <code>{move.recipient}</code>
      </div>
    </>
  );
}

function Transfer({ result }: { result: TransferResult }) {
  return (
    <>
      <div className="funds-row">
        <div>
          Expected amount · <strong>{result.amount ?? "Unspecified"}</strong>
        </div>
        <div>
          Expected asset · <code>{result.asset}</code>
        </div>
      </div>
      <div className="funds-row">
        <strong>
          Execution ·{" "}
          {result.success === null ? "Unresolved" : result.success ? "Succeeded" : "Reverted"}
        </strong>
        {result.sender && (
          <>
            <div>
              Sender <code>{result.sender}</code>
            </div>
            <div>
              Destination <code>{result.destination ?? "Contract creation"}</code>
            </div>
            <div>Transaction value · {result.value} AVAX</div>
          </>
        )}
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={"https://explorer-test.avax.network/c-chain/tx/" + result.tx_hash}
        >
          <code>{result.tx_hash}</code> · Fuji Explorer <ArrowUpRight size={14} />
        </a>
      </div>
      {result.movements.map((move, index) => (
        <div className="funds-row" key={index}>
          <span className="eyebrow">
            {move.asset === "AVAX" ? "Direct transfer" : "Transfer event"}
          </span>
          <MovementRow move={move} />
        </div>
      ))}
      <p className="hint">
        This checks one historical transaction. Current balances may differ. Internal AVAX transfers
        are outside this check.
      </p>
    </>
  );
}

export function FundsReport({ result }: { result: FundsResult }) {
  const ok = result.state === "matched" || result.state === "ok";
  return (
    <section className="funds-report">
      <span className="origin">
        Fuji RPC · {result.chain_id}
        {result.block !== null && " · Block " + result.block}
      </span>
      <div>
        {result.kind === "balance" ? "Address" : "Expected recipient"} <code>{result.address}</code>
      </div>
      <div className={"verdict " + (ok ? "success" : "caution")} role="status">
        {ok ? <CircleCheck size={19} /> : <CircleAlert size={19} />}
        <p>
          {outcomes[result.state] ?? outcomes.unknown}{" "}
          {result.retry_after && "Wait " + result.retry_after + " s."}
        </p>
      </div>
      {result.kind === "balance" ? <Balances result={result} /> : <Transfer result={result} />}
    </section>
  );
}

function Indexed({ data, inspect }: { data: Discovery; inspect: (item: Activity) => void }) {
  const date = (seconds: number) => new Date(seconds * 1000).toLocaleString();
  return (
    <section className="funds-report">
      <span className="eyebrow">Avalanche Data API · Fuji · {data.pages}/4 pages</span>
      <code>{data.address}</code>
      <p>
        Queried {date(data.fetched_at)}. Indexed leads may lag or omit assets. Verify transfers
        using Fuji RPC.
      </p>
      {data.state !== "ok" && (
        <p role="alert" className="disclaimer">
          {data.state === "limited" ? "Index rate limit reached." : "Index unavailable."} Results
          are incomplete. Use a manual check.
        </p>
      )}
      {data.truncated && <p className="disclaimer">More results may exist beyond this sample.</p>}
      {data.tokens.length > 0 && (
        <details className="funds-row" open={!data.activity.length}>
          <summary>Token contracts · {data.tokens.length} leads</summary>
          {data.tokens.map((token) => (
            <div className="funds-row" key={token.address}>
              <bdi>{token.symbol}</bdi> <code>{token.address}</code>
            </div>
          ))}
        </details>
      )}
      {data.state === "ok" && !data.tokens.length && <p>No token contracts in this sample.</p>}
      {(data.state === "ok" || data.activity.length > 0) && <h3>Recent transfers</h3>}
      {data.stale && <p className="disclaimer">The newest transfer shown is over a day old.</p>}
      {data.state === "ok" && !data.activity.length && (
        <p>No direct AVAX or ERC-20 transfers in this sample.</p>
      )}
      {data.activity.map((item, index) => (
        <div className="funds-row" key={index}>
          <p>
            {date(item.timestamp)} · Block {item.block}
          </p>
          <MovementRow move={item} />
          <code>{item.tx_hash}</code>
          <button type="button" className="next-action" onClick={() => inspect(item)}>
            Open in transfer checker <ArrowRight size={15} />
          </button>
        </div>
      ))}
    </section>
  );
}

const modes = {
  balances: [
    "Balances",
    "Check balances",
    "See test AVAX for gas and balances of known tokens at the same block.",
  ],
  transfer: [
    "Transfer",
    "Trace transfer",
    "Compare a hash with the expected recipient, asset and amount. Enter the token contract if the sender used an ERC-20.",
  ],
  discover: [
    "Discover",
    "Find activity",
    "No hash? Look for token contracts and transfers in up to 20 indexed transactions. Then verify a candidate on Fuji.",
  ],
};
type Mode = keyof typeof modes;
type Props = { account?: string | null; initialAddress?: string };

export function Funds({ account, initialAddress = "" }: Props) {
  const [address, setAddress] = useState(initialAddress);
  const [mode, setMode] = useState<Mode>("balances");
  const [tx, setTx] = useState("");
  const [asset, setAsset] = useState("AVAX");
  const [amount, setAmount] = useState("");
  const [tokens, setTokens] = useState<Token[]>([]);
  const [result, setResult] = useState<FundsResult | Discovery>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const recipient = useRef<HTMLInputElement>(null);

  function reset() {
    request.current?.abort();
    setResult(undefined);
    setBusy(false);
    setError("");
  }
  useEffect(() => {
    reset();
    setAddress(initialAddress);
    return () => request.current?.abort();
  }, [initialAddress]);
  useEffect(() => {
    fetch("/api/tokens")
      .then(async (r) => {
        if (r.ok) setTokens(await r.json());
      })
      .catch(() => setTokens([]));
  }, []);

  function inspect(item: Activity) {
    reset();
    setMode("transfer");
    // For outgoing activity the searched address is the sender. Ask for the intended recipient.
    if (item.recipient !== address.trim().toLowerCase()) setAddress("");
    setTx(item.tx_hash);
    setAsset(item.asset);
    setAmount("");
    recipient.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    reset();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const body =
        mode === "transfer"
          ? { address, tx_hash: tx, asset, amount: amount.trim() || null }
          : { address };
      const response = await fetch("/api/" + mode, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 422) {
        setError(
          mode === "transfer"
            ? "Check the recipient and hash. Enter AVAX or a contract address, and use decimal digits for the amount."
            : "Use a public address beginning with 0x followed by 40 hexadecimal digits.",
        );
        return;
      }
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!controller.signal.aborted) setResult(data);
    } catch {
      if (!controller.signal.aborted) setError("The local API is unavailable. Try again later.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="funds stage-shell">
      <form className="inquiry" onSubmit={submit} onChange={reset}>
        <span className="eyebrow">
          <i className="live-dot" /> Fuji · 43113 · Read only
        </span>
        <h1>Find your funds</h1>
        <div className="switch">
          {(Object.keys(modes) as Mode[]).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={mode === key}
              onClick={() => {
                reset();
                setMode(key);
              }}
            >
              {modes[key][0]}
            </button>
          ))}
        </div>
        <label>
          {mode === "transfer" ? "Expected recipient" : "Public wallet address"}
          <input
            required
            ref={recipient}
            placeholder="0x…"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        {account && (
          <button
            type="button"
            className="extra-toggle"
            onClick={() => {
              reset();
              setAddress(account);
            }}
          >
            Use connected account <code>{account}</code>
          </button>
        )}
        {mode === "transfer" && (
          <>
            <label>
              Transaction hash
              <input
                required
                placeholder="0x…"
                value={tx}
                onChange={(e) => setTx(e.target.value)}
              />
            </label>
            <label>
              Expected asset
              <input
                required
                placeholder="AVAX or token contract"
                value={asset}
                onChange={(e) => setAsset(e.target.value)}
              />
            </label>
            {tokens.length > 0 && (
              <div className="funds-options">
                {[{ address: "AVAX", symbol: "AVAX" }, ...tokens].map((item) => (
                  <button
                    type="button"
                    key={item.address}
                    title={item.address}
                    aria-pressed={asset.toLowerCase() === item.address.toLowerCase()}
                    onClick={() => {
                      reset();
                      setAsset(item.address);
                    }}
                  >
                    <bdi>{item.symbol}</bdi>
                  </button>
                ))}
              </div>
            )}
            <label>
              Expected amount <small>Optional</small>
              <input
                inputMode="decimal"
                placeholder="e.g. 0.25"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          </>
        )}
        <p className="hint">
          {mode === "discover"
            ? "Discovery shares this address with data-api.avax.network."
            : mode === "transfer"
              ? "The public Fuji RPC at api.avax-test.network receives the hash. Check the expected values before comparing."
              : "The public Fuji RPC at api.avax-test.network receives this address."}
        </p>
        <div className="submit-row">
          <button className="primary" disabled={busy}>
            {busy ? "Checking…" : modes[mode][1]} <Search size={16} />
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
      <div className="funds-output" aria-live="polite">
        {result ? (
          result.kind === "discovery" ? (
            <Indexed data={result} inspect={inspect} />
          ) : (
            <>
              <FundsReport result={result} />
              {result.kind === "transfer" && (
                <button
                  className="next-action"
                  onClick={() => {
                    reset();
                    setMode("balances");
                  }}
                >
                  Check current balances <ArrowRight size={16} />
                </button>
              )}
            </>
          )
        ) : (
          <div>
            <span className="eyebrow">{busy ? "Checking Fuji…" : "What this checks"}</span>
            <p>{modes[mode][2]}</p>
            <p className="hint">
              A public lookup cannot establish ownership or reverse a transfer. Never paste private
              keys or recovery phrases.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
