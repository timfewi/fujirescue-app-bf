import { useEffect, useRef, useState } from "react";
import type { ProgressHandler } from "./LessonReceipt";
import { fujiId, type Session } from "./wallet";

export type Room = { code: string; key: string; number?: number };
type Tx = "idle" | Parameters<ProgressHandler>[1];
type Check = {
  setup: "contract" | "gas" | "unavailable" | "ready";
  fee?: string;
  block?: number;
};
export type Progress = {
  setup: Check["setup"] | "wallet" | "network" | "unchecked" | "checking";
  post: Tx;
  deploy: Tx;
};
export type Row = Progress & { number: number; age: number };

export async function request<T>(path: string, data: object, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(path === "contracts/preflight" ? 20000 : 15000);
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export function issues(rows: Progress[]) {
  const counts: Record<string, number> = {};
  for (const { setup, post, deploy } of rows) {
    for (const value of new Set([setup, post, deploy].map((v) => (v === "submitted" ? "pending" : v)))) {
      if (["ready", "checking", "unchecked", "idle", "confirmed"].includes(value)) continue;
      counts[value] = (counts[value] ?? 0) + 1;
    }
  }
  return counts;
}

const idle = { post: "idle", deploy: "idle" } as const;

export function useWorkshop(session?: Session) {
  const [room, setRoom] = useState<Room>();
  const [notice, setNotice] = useState("");
  const [approved, setApproved] = useState<Session>();
  const [check, setCheck] = useState<Check>();
  const [refresh, setRefresh] = useState(0);
  const [transactions, setTransactions] = useState<{ session: Session; post: Tx; deploy: Tx }>();
  const sequence = useRef(0);
  const sharing = !!room?.number;
  const active = session?.chain === fujiId && approved === session;
  const setup: Progress["setup"] = !session
    ? "wallet"
    : session.chain !== fujiId
      ? "network"
      : !active
        ? "unchecked"
        : (check?.setup ?? "checking");
  const { post, deploy } = transactions && transactions.session === session ? transactions : idle;
  const onProgress: ProgressHandler = (attempt, state) => {
    if (!session || session.account.toLowerCase() !== attempt.sender.toLowerCase()) return;
    setTransactions((prev) => ({
      ...(prev?.session === session ? prev : idle),
      session,
      [attempt.kind === "sign" ? "post" : "deploy"]: state,
    }));
  };

  function runCheck() {
    setApproved(session);
    setCheck(undefined);
    setRefresh((n) => n + 1);
  }

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function read(sender: string) {
      setCheck(undefined);
      const result = await request<Check>("contracts/preflight", { sender }, signal).catch(() => ({
        setup: "unavailable" as const,
      }));
      if (signal.aborted) return;
      const valid =
        result?.setup === "ready"
          ? typeof result.fee === "string" &&
            /^[1-9][0-9]{0,80}$/.test(result.fee) &&
            Number.isSafeInteger(result.block) &&
            result.block! >= 0
          : ["contract", "gas", "unavailable"].includes(result?.setup);
      setCheck(valid ? result : { setup: "unavailable" });
      timer = setTimeout(() => {
        if (sharing) void read(sender);
        else setApproved(undefined);
      }, 60000);
    }
    void read(session.account);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [session, active, sharing, refresh]);

  useEffect(() => {
    if (!room?.number) return;
    const { key, code } = room;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function publish() {
      try {
        await request(
          "workshop/update",
          {
            key,
            code,
            progress: { setup, post, deploy },
            sequence: ++sequence.current,
          },
          signal,
        );
        if (!signal.aborted) setNotice("");
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof Error && ["403", "404"].includes(error.message)) {
          setRoom(undefined);
          setApproved(undefined);
          setNotice("Workshop ended or seat expired. Sharing stopped.");
          return;
        }
        setNotice("Connection interrupted. Retrying…");
      }
      if (!signal.aborted) timer = setTimeout(publish, 15000);
    }
    void publish();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [room, setup, post, deploy]);

  function leave() {
    if (!room) return;
    const { code, key } = room;
    setRoom(undefined);
    setApproved(undefined);
    setNotice("");
    void request("workshop/leave", { code, key }).catch((error) => {
      if (error instanceof Error && error.message === "404") return;
      setNotice(
        room.number
          ? "Sharing stopped here. The workshop server could not confirm that your seat was removed."
          : "Dashboard closed. The server could not confirm that the workshop ended.",
      );
    });
  }

  return {
    room,
    setRoom,
    progress: { setup, post, deploy },
    check: active ? check : undefined,
    runCheck,
    onProgress,
    leave,
    notice,
    setNotice,
  };
}
