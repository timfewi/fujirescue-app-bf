import { allows } from "./privacy";
import { importRecipients } from "./recipients";
import { useLayoutEffect, useRef, useState } from "react";
import type { Thread } from "./ChatView";

const storeName = "threads";
const activeKey = "fuji-rescue.active-chat";
type ChatRecord = { thread: Thread; updated: number };

export type ChatHistory = { db?: IDBDatabase; threads: Thread[]; active?: Thread };

// A restored chat is a record of what happened, never a new wallet request.
function restore({ thread }: ChatRecord): Thread[] {
  if (
    !Number.isSafeInteger(thread?.id) ||
    !["auto", "receipt", "funds", "post", "deploy"].includes(thread.agent) ||
    !Array.isArray(thread.turns) ||
    !thread.turns.length ||
    !thread.turns.every(
      (turn) =>
        typeof turn?.message === "string" &&
        typeof turn.answer?.text === "string" &&
        typeof turn.answer.query?.task === "string",
    )
  )
    return [];

  for (const turn of thread.turns) {
    const { answer, submission } = turn;
    if (submission?.state === "prompt") turn.submission = { state: "uncertain" };
    const attempted = !!answer.sent;
    if (answer.sent) {
      // A stored status is not a fresh verification.
      if (answer.sent.hash) answer.sent.status = "saved";
      else {
        answer.text =
          "No transaction ID was returned. Check MetaMask activity before sending again.";
        delete answer.sent;
      }
    }
    if (!submission && (answer.outgoing || answer.draft)) {
      if (!attempted) answer.text = "Draft closed. Start a new draft to continue.";
      delete answer.outgoing;
      delete answer.draft;
    }
  }
  return [thread];
}

export async function loadChats(): Promise<ChatHistory> {
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("fuji-rescue.chats", 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.onversionchange = () => db.close();
    const records = await new Promise<ChatRecord[]>((resolve, reject) => {
      const read = db.transaction(storeName).objectStore(storeName).getAll();
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    records.sort((a, b) => b.updated - a.updated);
    importRecipients(
      records.flatMap(({ thread }) =>
        Array.isArray(thread?.turns)
          ? thread.turns
              .slice()
              .reverse()
              .flatMap((turn) => turn?.answer?.sent ?? [])
          : [],
      ),
    );
    const threads = records.flatMap(restore);
    let active: Thread | undefined;
    try {
      const id = Number(sessionStorage.getItem(activeKey));
      active = threads.find((thread) => thread.id === id);
    } catch {
      // The sidebar still lists saved chats when tab storage is unavailable.
    }
    return { db, threads, active };
  } catch {
    return { threads: [] };
  }
}

export function useChatHistory(initial: ChatHistory, threads: Thread[], activeId: number) {
  const [unavailable, setUnavailable] = useState(!initial.db);
  const previous = useRef(initial.threads);

  useLayoutEffect(() => {
    try {
      if (!allows("history")) return;
      if (activeId) sessionStorage.setItem(activeKey, String(activeId));
      else sessionStorage.removeItem(activeKey);
    } catch {
      // Tab selection is independent of the history database.
    }
  }, [activeId]);

  useLayoutEffect(() => {
    if (!allows("history") || !initial.db || previous.current === threads) return;
    const before = new Map(previous.current.map((thread) => [thread.id, thread]));
    const changed = threads.filter((thread) => before.get(thread.id) !== thread);
    for (const thread of threads) before.delete(thread.id);
    previous.current = threads;
    if (!changed.length && !before.size) return;

    try {
      const tx = initial.db.transaction(storeName, "readwrite");
      tx.onabort = () => setUnavailable(true);
      const store = tx.objectStore(storeName);
      for (const id of before.keys()) store.delete(id);
      // IndexedDB preserves the reference from followUp to the last answer.
      for (const thread of changed) store.put({ thread, updated: Date.now() }, thread.id);
      // Start the commit immediately, even when the user closes the tab right after deleting.
      tx.commit?.();
    } catch {
      setUnavailable(true);
    }
  }, [initial.db, threads]);

  return unavailable;
}
