import { CopyButton, CopyValue } from "./CopyValue";
import { ChevronDown, CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { labels, messages, type Result, type Step } from "./data";
import type { Health } from "./chat";
import { compact, numberText } from "./playback";
import { fujiId } from "./wallet";
import "./Investigation.css";

export function Steps({ steps }: { steps: Step[] }) {
  const actions = labels();
  const states = messages();
  return (
    <ol>
      {steps.map(({ action, status, detail }, index) => {
        const Icon = status === "ok" ? CircleCheck : status === "info" ? CircleDashed : CircleAlert;
        return (
          <li key={index} data-status={status}>
            <Icon size={15} aria-label={status} />
            {actions[action] || action}
            <span>{states[detail]?.[0] || detail.replaceAll("_", " ")}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function Investigation({ steps, agent }: { steps: Step[]; agent: Result["agent"] }) {
  if (!steps.length) return null;
  return (
    <details className="trace">
      <summary>
        <ChevronDown size={16} />
        Investigation · {steps.length} {steps.length === 1 ? "step" : "steps"}
        <span>
          {agent === "openrouter"
            ? "OpenRouter"
            : agent === "workers_ai"
              ? "Workers AI"
              : agent === "local"
                ? "Local"
                : "Local · AI unavailable"}
        </span>
      </summary>
      <Steps steps={steps} />
    </details>
  );
}

type Row = {
  name: string;
  expected: string;
  observed?: string;
  match?: boolean;
};

function addressRow(name: string, expected: string, observed: string | null): Row {
  return {
    name,
    expected,
    observed: observed ?? "Contract creation",
    match: expected.toLowerCase() === observed?.toLowerCase(),
  };
}

export function IntentComparison({ result }: { result: Result }) {
  if (result.original_state && result.original_receipt)
    return (
      <>
        <Comparison
          result={{ ...result, state: result.original_state, receipt: result.original_receipt }}
          source="Original receipt"
        />
        <Comparison result={result} source="Separate search" />
      </>
    );
  return (
    <Comparison result={result} source={result.original_state ? "Separate search" : undefined} />
  );
}

function ComparisonValue({ value }: { value?: string }) {
  if (value && /^0x[0-9a-f]{40}$/i.test(value)) return <CopyValue value={value} />;
  return <bdi>{value ?? "Not verified"}</bdi>;
}

function Comparison({ result, source }: { result: Result; source?: string }) {
  const { receipt, funds, expected_message, expected_contract, expected_signer } = result;
  const rows: Row[] = [];
  let verdict: string;
  let success: boolean;
  let match: boolean | undefined;
  let block: number | null;
  if (receipt) {
    success = receipt.success;
    block = receipt.block;
    if (expected_contract) rows.push(addressRow("Guestbook", expected_contract, receipt.target));
    if (expected_signer) rows.push(addressRow("Sender", expected_signer, receipt.sender));
    if (expected_message != null)
      rows.push({
        name: "Message",
        expected: JSON.stringify(expected_message),
        observed: receipt.message == null ? undefined : JSON.stringify(receipt.message),
        match: result.state === "wrong_code" ? false : receipt.signed ? true : undefined,
      });
    if (!rows.length) return null;
    // Text equality alone is not proof: the server verifies the original event bytes.
    if (result.state === "verified" && receipt.signed) {
      verdict = "Entry verified";
      match = true;
    } else if (result.state === "confirmed" && expected_signer) {
      verdict = "Sender matched";
      match = true;
    } else if (
      ["wrong_code", "wrong_signer", "wrong_contract", "reverted"].includes(result.state)
    ) {
      verdict = success ? "Intent mismatch" : "Execution reverted";
      match = false;
    } else verdict = "Entry unverified";
  } else if (funds?.kind === "transfer" && funds.success !== null) {
    success = funds.success;
    block = funds.block;
    match =
      funds.state === "matched"
        ? true
        : [
              "wrong_amount",
              "wrong_recipient",
              "wrong_asset",
              "review_mismatch",
              "reverted",
            ].includes(funds.state)
          ? false
          : undefined;
    verdict = match
      ? "Transfer verified"
      : match === false
        ? "Transfer mismatch"
        : "Transfer unverified";
    if (!success) verdict = "Execution reverted";
    if (expected_signer && funds.sender)
      rows.push(addressRow("Sender", expected_signer, funds.sender));
    // Never combine fields from different events to manufacture a match.
    if (funds.movements.length === 1 && (match !== undefined || funds.state === "observed")) {
      const move = funds.movements[0];
      rows.push(addressRow("Asset", funds.asset, move.asset));
      rows.push(addressRow("Recipient", funds.address, move.recipient));
      if (funds.amount != null && move.asset === funds.asset && move.recipient === funds.address)
        rows.push({
          name: "Amount",
          expected: funds.amount,
          observed: move.amount,
          match: funds.state === "review_mismatch" ? funds.amount === move.amount : match,
        });
    }
  } else return null;
  return (
    <section className="intent-card" aria-label="Intent vs. reality">
      <div className="case-heading">
        <strong>Intent vs. reality</strong>
        {block !== null && (
          <small>
            {source && `${source} · `}Block {numberText(block)}
          </small>
        )}
      </div>
      <div className="case-status">
        <span data-check={success}>
          {success ? <CircleCheck size={16} /> : <CircleAlert size={16} />}
          Transaction {success ? "succeeded" : "failed"}
        </span>
        <span data-check={match}>
          {match ? (
            <CircleCheck size={16} />
          ) : match === false ? (
            <CircleAlert size={16} />
          ) : (
            <CircleDashed size={16} />
          )}
          {verdict}
        </span>
      </div>
      {rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Check</th>
              <th>Expected</th>
              <th>Actual</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, expected, observed, match }) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td data-label="Expected">
                  <ComparisonValue value={expected} />
                </td>
                <td data-label="Actual" data-check={match}>
                  <ComparisonValue value={observed} />
                  {match !== undefined && <small>{match ? "Match" : "Mismatch"}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function WalletHealth({ health, address }: { health: Health; address: string }) {
  const { chain, balance, sample, latest, receipt } = health;
  const gas = balance?.assets.find((item) => item.asset === "AVAX" && item.state === "ok")?.amount;
  const offNetwork = chain !== undefined && chain !== fujiId;
  const sent = sample?.transactions.filter((t) => t.sender.toLowerCase() === address.toLowerCase());
  return (
    <section className="intent-card health-card">
      <div className="case-heading">
        <strong>Wallet health check</strong>
        <small>
          Fuji · {compact(address)} <CopyButton value={address} />
        </small>
      </div>
      <dl>
        {chain !== undefined && (
          <div>
            <dt>MetaMask at check</dt>
            <dd data-check={!offNetwork}>
              {offNetwork ? `Other network · ${chain}` : "Fuji · 43113"}
            </dd>
          </div>
        )}
        <div>
          <dt>Gas balance</dt>
          <dd data-check={gas === "0" ? false : undefined}>
            {gas != null ? `${gas} test AVAX` : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Sent in sample</dt>
          <dd>
            {sample?.state === "ok"
              ? `${sent?.length} of ${sample.transactions.length}`
              : "Incomplete index"}
          </dd>
        </div>
        {latest?.tx_hash && (
          <div>
            <dt>
              Newest sent · {compact(latest.tx_hash)} <CopyButton value={latest.tx_hash} />
            </dt>
            <dd>{receipt ? (messages()[receipt.state]?.[0] ?? "Unresolved") : "Unresolved"}</dd>
          </div>
        )}
      </dl>
      <p>
        {offNetwork && "Switch MetaMask to Fuji before a workshop transaction. "}
        {gas == null ? (
          "Recheck the balance before estimating fees."
        ) : gas === "0" ? (
          <>
            Get{" "}
            <a
              href="https://build.avax.network/console/primary-network/faucet"
              target="_blank"
              rel="noreferrer"
            >
              test AVAX at the Fuji faucet
            </a>{" "}
            before posting.
          </>
        ) : (
          "Compare the simulated fee with this balance before signing."
        )}
        {latest &&
          receipt?.state !== "confirmed" &&
          " Check the original receipt before trying again."}
        {!latest && sent?.length && sample?.state === "ok"
          ? " Multiple transactions share the newest block. Choose a hash in Recent activity."
          : null}
      </p>
      <details>
        <summary>Snapshot details · activity may be incomplete</summary>
        <CopyValue value={address} />
        {balance && (
          <div>
            Balances · {balance.state.replaceAll("_", " ")}
            {balance.block != null && ` · Block ${numberText(balance.block)}`}
          </div>
        )}
        {balance?.assets.map((item) => (
          <div key={item.asset}>
            <bdi>{item.symbol}</bdi> · {item.amount ?? "Unavailable"} ·{" "}
            {item.asset === "AVAX" ? "AVAX" : <CopyValue value={item.asset} />}
          </div>
        ))}
        {sample && (
          <div>
            Index · {sample.state} · {new Date(sample.fetched_at * 1000).toLocaleString()}
          </div>
        )}
        {latest?.tx_hash && <CopyValue value={latest.tx_hash} />}
      </details>
    </section>
  );
}
