import { modelFields, type AIModel } from "./data";
import { CopyButton, CopyValue } from "./CopyValue";
import { useEffect, useRef, useState } from "react";
import { formatEther } from "viem";
import { Radio, Users } from "lucide-react";
import type { WalletState } from "./MetaMask";
import { compact } from "./playback";
import {
  issues,
  request,
  type Progress,
  type Room,
  type Row,
  type useWorkshop,
} from "./useWorkshop";
import "./Workshop.css";

const labels = {
  wallet: "Connect wallet",
  network: "Wrong network",
  unchecked: "Not checked",
  checking: "Checking…",
  gas: "Low gas",
  contract: "Check contract",
  unavailable: "Unavailable",
  ready: "Ready",
  submitted: "Submitted",
  idle: "—",
  pending: "Pending",
  reverted: "Reverted",
  unresolved: "Unresolved",
  confirmed: "Confirmed",
};

type Advice = { agent: "local" | "fallback" | AIModel["agent"]; issue: string; advice: string };

function Diagnosis({ rows, model }: { rows: Progress[]; model?: AIModel }) {
  const [shareCounts, setShareCounts] = useState(false);
  const counts = issues(rows);
  const signature = JSON.stringify(counts, Object.keys(counts).sort());
  const [result, setResult] = useState<Advice>();
  const [error, setError] = useState(false);
  useEffect(() => {
    setResult(undefined);
    setError(false);
    if (signature === "{}") return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        try {
          const advice = await request<Advice>(
            "workshop/diagnose",
            {
              issues: JSON.parse(signature),
              ...modelFields(shareCounts ? model : undefined),
            },
            signal,
          );
          if (!signal.aborted) setResult(advice);
        } catch {
          if (!signal.aborted) setError(true);
        }
      },
      shareCounts && model ? 1200 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [signature, model?.id, shareCounts]);
  if (signature === "{}") return null;
  return (
    <div className="workshop-tip" role="status">
      {model && (
        <label>
          <input
            type="checkbox"
            checked={shareCounts}
            onChange={(e) => setShareCounts(e.target.checked)}
          />{" "}
          Share issue counts with {model.label} for advice
        </label>
      )}
      <strong>
        {result?.agent === "openrouter"
          ? "OpenRouter"
          : result?.agent === "workers_ai"
            ? "Workers AI"
            : result?.agent === "fallback"
              ? "AI unavailable · Local check"
              : "Next step"}
      </strong>
      {result && rows.length > 1 && <span> · {counts[result.issue]} affected</span>}
      <p>{result?.advice ?? (error ? "Advice unavailable. Ask your host." : "Checking issues…")}</p>
    </div>
  );
}

function Board({ room, model, leave }: { room: Room; model?: AIModel; leave: () => void }) {
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const data = await request<Row[]>("workshop/board", room, signal);
        if (signal.aborted) return;
        setRows(data);
        setError("");
      } catch (e) {
        if (signal.aborted) return;
        setRows(undefined);
        if (e instanceof Error && ["403", "404"].includes(e.message)) {
          setError("Workshop closed or expired.");
          return;
        }
        setError("Live data unavailable. Reconnecting…");
      }
      timer = setTimeout(read, 4000);
    }
    void read();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [room]);

  const live = rows?.filter((row) => row.age < 45) ?? [];
  const ready = live.filter((row) => row.setup === "ready").length;
  return (
    <>
      <div className="room-actions">
        <strong>Instructor dashboard</strong>
        <CopyButton value={room.code} label="join code" className="outline">
          Join code <code>{room.code}</code>
        </CopyButton>
      </div>
      <p>
        Share the code with people using this Lab server. Keep this tab open. Reloading loses
        instructor access.
      </p>
      {error && <p role="alert">{error}</p>}
      {rows && (
        <>
          <div className="workshop-summary">
            <strong>
              <Users size={18} /> {ready} of {live.length} ready
            </strong>
            <span>
              <Radio size={16} /> Updates every 4s
            </span>
          </div>
          <Diagnosis rows={live} model={model} />
          {rows.length ? (
            <table>
              <thead>
                <tr>
                  <th>Seat</th>
                  <th>Setup</th>
                  <th>Post</th>
                  <th>Deploy</th>
                  <th>Seen</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ number, setup, post, deploy, age }) => (
                  <tr key={number}>
                    <th>#{number}</th>
                    {([setup, post, deploy] as const).map((value, i) => (
                      <td key={i} data-state={age < 45 ? value : "idle"}>
                        {age < 45 ? labels[value] : i === 0 ? "Offline" : "—"}
                      </td>
                    ))}
                    <td>{age}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>Waiting for participants to join…</p>
          )}
          <p>
            Participants share status only. Ready means the wallet is on Fuji and a sample post
            simulation passed. Check original receipts for proof.
          </p>
        </>
      )}
      <button
        className="outline"
        onClick={() => {
          if (window.confirm("End this workshop for everyone and remove all seats?")) leave();
        }}
      >
        End workshop
      </button>
    </>
  );
}

type Props = { workshop: ReturnType<typeof useWorkshop>; wallet: WalletState; model?: AIModel };

export function Workshop({ workshop, wallet, model }: Props) {
  const { room, setRoom, check, progress, runCheck, leave, notice, setNotice } = workshop;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const entering = useRef<AbortController | null>(null);
  useEffect(() => () => entering.current?.abort(), []);
  async function enter(create: boolean) {
    if (entering.current) return;
    const controller = new AbortController();
    entering.current = controller;
    setBusy(true);
    setNotice("");
    try {
      const next = await request<Room>(
        create ? "workshop/create" : "workshop/join",
        create ? {} : { code },
        controller.signal,
      );
      if (!controller.signal.aborted) setRoom(next);
    } catch (error) {
      if (controller.signal.aborted) return;
      setNotice(
        error instanceof Error && error.message === "409"
          ? "This workshop is full."
          : create
            ? "Could not start the workshop."
            : "Could not join. Check your code and server.",
      );
    } finally {
      entering.current = null;
      setBusy(false);
    }
  }

  if (room && !room.number) return <Board room={room} leave={leave} model={model} />;
  return (
    <>
      {notice && <p role="alert">{notice}</p>}
      <div className="room-actions">
        <strong>{room ? `Sharing as #${room.number}` : "My readiness"}</strong>
        <span data-state={progress.setup}>{labels[progress.setup]}</span>
      </div>
      <p>
        Check Fuji, the shared guestbook and gas for a sample message. This sends your public
        address to the Lab and Fuji. No signature needed.
      </p>
      {wallet.account && (
        <p>
          Test account · <CopyValue value={wallet.account}>{compact(wallet.account)}</CopyValue>
        </p>
      )}
      {progress.setup === "wallet" ? (
        <button className="primary" disabled={wallet.pending} onClick={wallet.connect}>
          Connect MetaMask
        </button>
      ) : progress.setup === "network" ? (
        <button className="primary" disabled={wallet.pending} onClick={wallet.switchNetwork}>
          Switch to Fuji
        </button>
      ) : (
        <button
          className="primary"
          disabled={progress.setup === "checking" || wallet.pending}
          onClick={runCheck}
        >
          {progress.setup === "checking" ? "Checking…" : "Check readiness"}
        </button>
      )}
      {wallet.notice && (
        <p role="status">
          {wallet.notice === "missing" ? "MetaMask not detected." : wallet.notice}
        </p>
      )}
      {check?.setup === "ready" && check.fee && (
        <p>
          Sample fee · {formatEther(BigInt(check.fee))} test AVAX at block {check.block}. Preview
          your actual message separately.
        </p>
      )}
      {progress.setup === "gas" && (
        <a
          href="https://build.avax.network/console/primary-network/faucet"
          target="_blank"
          rel="noreferrer"
        >
          Get test AVAX
        </a>
      )}
      <Diagnosis rows={[progress]} model={model} />
      {room ? (
        <>
          <p>
            Post · {labels[progress.post]} &nbsp; Deploy · {labels[progress.deploy]}
          </p>
          <p>
            Sharing continues when this panel closes. Readiness refreshes every minute after you
            check this account.
          </p>
          <button className="outline" onClick={leave}>
            Stop sharing
          </button>
        </>
      ) : (
        <>
          <h3>Join a workshop</h3>
          <p>
            Share setup and lesson statuses until you leave or reload. A checked account refreshes
            every minute. The instructor sees no addresses, hashes or messages and can ask the
            selected AI to prioritize anonymous issue counts.
          </p>
          <form
            className="room-actions"
            onSubmit={(e) => {
              e.preventDefault();
              void enter(false);
            }}
          >
            <input
              aria-label="Workshop code"
              autoComplete="off"
              placeholder="12-character code"
              value={code}
              onChange={(e) => setCode(e.target.value.trim().toLowerCase())}
            />
            <button className="outline" disabled={busy || !/^[0-9a-f]{12}$/.test(code)}>
              Join & share
            </button>
          </form>
          <button className="ghost" disabled={busy} onClick={() => enter(true)}>
            <Users size={17} /> Start instructor dashboard
          </button>
        </>
      )}
    </>
  );
}
