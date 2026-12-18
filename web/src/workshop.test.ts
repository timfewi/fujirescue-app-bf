import { expect, test } from "bun:test";
import { issues } from "./useWorkshop";
import { monitor } from "./monitor";

test("diagnoses count affected seats once per problem, not successful checks", () => {
  expect(
    issues([
      { setup: "ready", post: "confirmed", deploy: "idle" },
      { setup: "gas", post: "submitted", deploy: "pending" },
      { setup: "gas", post: "reverted", deploy: "reverted" },
      { setup: "checking", post: "idle", deploy: "idle" },
    ]),
  ).toEqual({ gas: 2, pending: 1, reverted: 1 });
});

test("cancelled monitors discard late reads and stop scheduled reads", async () => {
  const controller = new AbortController();
  const late = Promise.withResolvers<string>();
  const updates: string[] = [];
  const job = monitor(
    controller.signal,
    () => late.promise,
    (state) => !!updates.push(state),
  );
  controller.abort();
  late.resolve("confirmed");
  await job;
  const waiting = new AbortController();
  const scheduled = monitor(
    waiting.signal,
    async () => updates.push("started"),
    () => true,
    60000,
  );
  waiting.abort();
  await scheduled;
  expect(updates).toEqual([]);
});

test("receipt monitors stop at the first final result", async () => {
  let reads = 0;
  await monitor(
    new AbortController().signal,
    async () => ++reads,
    () => false,
  );
  expect(reads).toBe(1);
});
