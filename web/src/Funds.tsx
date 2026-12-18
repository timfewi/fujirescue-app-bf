import { CopyValue } from "./CopyValue";
import { ArrowRight, ArrowUpRight, CircleAlert, CircleCheck } from "lucide-react";
import "./Funds.css";

type Snapshot = {
  state: string;
  address: string;
  chain_id: number;
  block: number | null;
  retry_after: number | null;
};
export type Token = { address: string; symbol: string; decimals?: number };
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
type Transaction = {
  tx_hash: string;
  block: number;
  timestamp: number;
  sender: string;
  target: string | null;
};
type Activity = Movement & Pick<Transaction, "tx_hash" | "block" | "timestamp">;
export type Discovery = {
  kind: "discovery";
  state: "ok" | "limited" | "unavailable";
  address: string;
  fetched_at: number;
  stale: boolean;
  truncated: boolean;
  pages: number;
  tokens: Token[];
  activity: Activity[];
  transactions: Transaction[];
};
export type FundsResult = BalanceResult | TransferResult;

const outcomes: Record<string, string> = {
  ok: "Here are the test balances I found on Fuji.",
  partial: "Some balances are unavailable. Try checking again later.",
  network_mismatch: "The network didn’t match Fuji, so I stopped the check.",
  rpc_error: "Fuji returned incomplete data. Wait and check again.",
  config_error: "Ask the workshop host to check the list of supported tokens.",
  limited: "Fuji is handling too many requests. Please try again later.",
  matched: "I found a transfer with the expected recipient, token and amount.",
  review_mismatch:
    "The transaction differs from your wallet preview. Check the sender, destination and token movements in Transfer details.",
  observed: "The recipient and token match. Choose Compare amount to check the amount too.",
  wrong_recipient:
    "This asset went to a different address. Ask the sender to check the destination.",
  wrong_asset: "I found a different token. Check which token the sender chose.",
  wrong_amount:
    "No single transfer to this address matches that amount. Compare the entries in Transfer details.",
  unsupported_asset:
    "This token is outside the list this lab checks. I can’t verify its name or amount.",
  invalid_amount: "The amount exceeds this asset’s precision or size. Check the digits.",
  reverted:
    "Execution failed. This transaction transferred no funds. A network fee can still apply.",
  pending: "Fuji is still processing the transfer. Check the same transaction ID again later.",
  unknown:
    "I couldn’t confirm this transfer. Check the network and transaction link with the sender.",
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
          {asset !== "AVAX" && (
            <details>
              <summary>Token address</summary>
              <CopyValue value={asset} />
            </details>
          )}
        </div>
      ))}
      {avax === "0" ? (
        <p className="disclaimer">
          You have no test AVAX to pay network fees. You may still have other tokens.{" "}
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
            ? "You have test AVAX for network fees. Check the fee before you approve."
            : "I couldn’t check how much test AVAX you have for fees."}
        </p>
      )}
      <p className="hint">
        This check covers test AVAX and the tokens supported by this lab. Other tokens may be
        missing.
      </p>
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
          Contract <CopyValue value={move.asset} />
        </div>
      )}
      <div>
        From <CopyValue value={move.sender} />
      </div>
      <div>
        To <CopyValue value={move.recipient} />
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
          Expected asset · {result.asset === "AVAX" ? "AVAX" : <CopyValue value={result.asset} />}
        </div>
      </div>
      <div className="funds-row">
        <strong>
          Transaction ·{" "}
          {result.success === null ? "Unconfirmed" : result.success ? "Succeeded" : "Failed"}
        </strong>
        {result.sender && (
          <>
            <div>
              Sender <CopyValue value={result.sender} />
            </div>
            <div>
              Destination{" "}
              {result.destination ? <CopyValue value={result.destination} /> : "Contract creation"}
            </div>
            <div>Transaction value · {result.value} AVAX</div>
          </>
        )}
        <CopyValue value={result.tx_hash} />
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={"https://explorer-test.avax.network/c-chain/tx/" + result.tx_hash}
        >
          Fuji Explorer <ArrowUpRight size={14} />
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
      <div className={"verdict " + (ok ? "success" : "caution")} role="status">
        {ok ? <CircleCheck size={19} /> : <CircleAlert size={19} />}
        <p>
          {outcomes[result.state] ?? outcomes.unknown}{" "}
          {result.retry_after && "Wait " + result.retry_after + " s."}
        </p>
      </div>
      {result.kind === "balance" && <Balances result={result} />}
      <details className="check-details">
        <summary>{result.kind === "balance" ? "Balance details" : "Transfer details"}</summary>
        <span className="origin">
          Fuji test network · {result.chain_id}
          {result.block !== null && " · Block " + result.block}
        </span>
        <div>
          {result.kind === "balance" ? "Address" : "Expected recipient"}{" "}
          <CopyValue value={result.address} />
        </div>
        {result.kind === "transfer" && <Transfer result={result} />}
      </details>
    </section>
  );
}

export function Indexed({
  data,
  inspect,
  sender,
  receipt,
}: {
  data: Discovery;
  inspect: (item: Activity) => void;
  sender?: string;
  receipt: (hash: string) => void;
}) {
  const date = (seconds: number) => new Date(seconds * 1000).toLocaleString();
  const rows = data.transactions.filter((tx) => !sender || sender.toLowerCase() === tx.sender);
  return (
    <section className="funds-report">
      <div className="activity-source">
        <CopyValue value={data.address} />
        <div>
          <span>Avalanche Data API · Fuji · {data.pages}/4 pages</span>
          <span>Checked {date(data.fetched_at)}</span>
        </div>
      </div>
      <p className="activity-note">
        This list may be delayed or incomplete.
        {(rows.length > 0 || (!sender && data.activity.length > 0)) &&
          (sender
            ? " Choose Check receipt to verify a transaction on Fuji."
            : " Check a receipt or transfer to confirm it on Fuji.")}
      </p>
      {data.state !== "ok" && (
        <p role="alert" className="disclaimer">
          {data.state === "limited" ? "Index rate limit reached." : "Index unavailable."} Results
          are incomplete. Use a manual check.
        </p>
      )}
      {data.truncated && <p className="disclaimer">More results may exist beyond this sample.</p>}
      {!rows.length && data.state === "ok" && (
        <div className="activity-empty">
          <strong>
            {sender ? "No sent transactions in this sample." : "No transactions in this sample."}
          </strong>
          <p>If you have a transaction hash, paste it in the chat to check its receipt.</p>
        </div>
      )}
      <details className="funds-row" hidden={!rows.length} open={!!sender || !data.activity.length}>
        <summary>
          {sender ? "Sent transactions" : "Recent transactions"} · {rows.length}
        </summary>
        {rows.map((tx) => (
          <div className="funds-row" key={tx.tx_hash}>
            <p>
              {date(tx.timestamp)} · Block {tx.block}
            </p>
            <p>
              {tx.sender === data.address ? "To" : "From"}{" "}
              {tx.sender === data.address && !tx.target ? (
                "Contract creation"
              ) : (
                <CopyValue value={tx.sender === data.address ? tx.target! : tx.sender} />
              )}
            </p>
            <CopyValue value={tx.tx_hash} />
            <button type="button" className="next-action" onClick={() => receipt(tx.tx_hash)}>
              Check receipt <ArrowRight size={15} />
            </button>
          </div>
        ))}
      </details>
      {!sender && (
        <>
          {data.tokens.length > 0 && (
            <details className="funds-row" open={!data.activity.length}>
              <summary>Token contracts · {data.tokens.length} leads</summary>
              {data.tokens.map((token) => (
                <div className="funds-row" key={token.address}>
                  <bdi>{token.symbol}</bdi> <CopyValue value={token.address} />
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
              <CopyValue value={item.tx_hash} />
              <button type="button" className="next-action" onClick={() => inspect(item)}>
                Check this transfer <ArrowRight size={15} />
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
