import { messages, type Probe, type Result } from "./data";

export function normalizeLookup(value: string) {
  const clean = value.trim();
  if (/^https?:\/\//i.test(clean)) {
    const matches = clean.match(/0x[0-9a-f]{64}(?![a-f\d])/gi);
    if (matches?.length === 1) return matches[0];
  }
  return clean;
}

export type Phase = "network" | "index" | "split" | "logs" | "receipt" | "done";
export type Frame = {
  phase: Phase;
  title: string;
  body: string;
  label: string;
  duration: number;
  probe?: Probe;
  active?: number[];
};

export const previewRanges: [number, number][] = Array.from({ length: 20 }, (_, i) => [
  6001 + i * 100,
  6100 + i * 100,
]);
export const compact = (value: string) =>
  value.startsWith("0x") ? value.slice(0, 7) + "…" + value.slice(-5) : value;
export const numberText = (n: number) => new Intl.NumberFormat("en-US").format(n);

function split(p: Probe, result: Result): Frame {
  const ranges = result.path!.ranges;
  const [lo] = ranges[p.left];
  const [, hi] = ranges[p.right];
  const n = hi - lo + 1;
  const pivot = numberText(ranges[p.pivot][1]);
  const later = p.target > p.timestamp;
  const body = later
    ? "The entry came after block #" + pivot + ". Discard older blocks."
    : "The entry is no later than block #" + pivot + ". Check this window and earlier ones.";
  return {
    phase: "split",
    duration: 780,
    probe: p,
    active: ranges.map((_, i) => i).filter((i) => i >= p.left && i <= p.right),
    title: numberText(n) + " blocks",
    label: "Time search",
    body,
  };
}

export function framesFor(result: Result): Frame[] {
  const path = result.path;
  const frames: Frame[] = [];
  if (result.trace.some((step) => step.action === "network" && step.status === "ok")) {
    frames.push({
      phase: "network",
      title: "Fuji detected",
      label: "Network",
      duration: 700,
      body: "Chain ID 43113 matches the Avalanche testnet.",
    });
  }
  if (path) {
    const hits = result.trace.find((item) => item.action === "matches")?.detail;
    const blocks = path.ranges.at(-1)![1] - path.ranges[0][0] + 1;
    frames.push({
      phase: "index",
      title: numberText(blocks) + " blocks",
      label: "Guestbook",
      duration: 900,
      body:
        hits && Number(hits) > 0
          ? hits === "1"
            ? "One entry matches. Use its timestamp to narrow the search."
            : hits + " entries match. Compare their timestamps to narrow the search."
          : "Look for the exact entry in the guestbook.",
    });
    for (const probe of path.probes) frames.push(split(probe, result));
    if (path.selected.length) {
      frames.push({
        phase: "logs",
        title:
          path.gap !== null
            ? "Missing data"
            : path.blocks.length + " " + (path.blocks.length === 1 ? "match" : "matches"),
        label: "Event lookup",
        duration: 1000,
        active: path.selected,
        body:
          path.gap !== null
            ? "The highlighted window did not return a complete response."
            : "Only selected windows are checked for Signed events. Each query covers at most 100 blocks.",
      });
    }
  }
  if (result.receipt) {
    frames.push({
      phase: "receipt",
      title: "#" + numberText(result.receipt.block),
      label: "Receipt",
      duration: 950,
      body: "Compare the block hash, sender and receipt destination.",
      active: path?.selected,
    });
  }
  const [title, body] = messages()[result.state];
  frames.push({ phase: "done", title, body, label: "Result", duration: 0, active: path?.selected });
  return frames;
}

export function groupsFor(frames: Frame[]) {
  return frames.flatMap((f, i) =>
    i === 0 || frames[i - 1].phase !== f.phase ? [{ ...f, index: i }] : [],
  );
}
