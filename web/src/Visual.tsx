import { memo, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  CircleCheck,
  CircleHelp,
  FileSearch,
  FolderX,
  Network,
  Pause,
  Play,
  Radio,
  ReceiptText,
  ScanSearch,
  TriangleAlert,
  Waypoints,
} from "lucide-react";
import { type Result } from "./data";
import { compact, type Frame, numberText, previewRanges } from "./playback";
import { drawTerrain, type FieldState } from "./terrain";

type Props = {
  dark: boolean;
  result: Result | null;
  frame?: Frame;
  input: string;
  playing: boolean;
  pending: boolean;
  reduced: boolean;
  graph: boolean;
  inspect: (value: string) => void;
  setGraph: (value: boolean) => void;
};

function Landscape({
  state,
  onHover,
  label,
}: {
  state: FieldState;
  onHover: (i: number | null) => void;
  label: string;
}) {
  const element = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof drawTerrain> | null>(null);
  useEffect(() => {
    scene.current = drawTerrain(element.current!, state, onHover);
    return () => scene.current?.stop();
  }, []);
  useEffect(() => scene.current?.set(state), [state]);
  return <canvas aria-label={label} role="img" ref={element} />;
}

export const WelcomeBlocks = memo(function WelcomeBlocks({ dark }: { dark: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    change();
    return () => query.removeEventListener("change", change);
  }, []);
  const label = paused ? "Play block animation" : "Pause block animation";
  return (
    <div className="welcome-blocks">
      <Landscape
        label="Mount Fuji made of 2,000 simulated blocks"
        onHover={setHover}
        state={{
          ranges: previewRanges,
          hits: [],
          gap: null,
          preview: true,
          moving: !paused,
          reduced,
          hover,
          lightBackground: !dark,
        }}
      />
      {!reduced && (
        <button
          className="icon-btn"
          aria-label={label}
          title={label}
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      )}
    </div>
  );
});

function PathGraph({ result, frame, inspect, input, pending }: Props) {
  const path = result?.path;
  const direct = pending || (!!result && !path);
  const done = frame?.phase === "done";
  const stage = !frame
    ? 0
    : done
      ? 4
      : frame.phase === "receipt"
        ? 3
        : frame.phase === "logs"
          ? 2
          : frame.phase === "split"
            ? 1
            : 0;
  const values = path?.blocks ?? [];
  const known = done && result?.state === "ambiguous";
  const variant =
    done && result && ["verified", "confirmed"].includes(result.state) ? "pass" : "fail";
  const visible = !!path && stage >= 2;
  const candidates = visible && values.length > 1 ? values.slice(0, 4) : [];
  const positions = candidates.length
    ? candidates.map(
        (_, i) => 50 + (i - (candidates.length - 1) / 2) * (candidates.length > 2 ? 21 : 34),
      )
    : [50];
  const status = done
    ? variant === "pass"
      ? result?.state === "verified"
        ? "Verified"
        : "Executed"
      : known
        ? "Choose one"
        : "Review"
    : "Result";
  const middle = direct
    ? result?.receipt
      ? stage >= 3
        ? "#" + result.receipt.block
        : "Block"
      : "Request"
    : frame?.phase === "split"
      ? (frame.active?.length ?? 0) + (frame.active?.length === 1 ? " window" : " windows")
      : visible
        ? path.selected.length + (path.selected.length === 1 ? " window" : " windows")
        : "Time search";
  const hasReceipt = stage >= 3 && !!result?.receipt;
  const failed = done && variant === "fail";
  const base = (n: number) => (!result ? "preview" : stage >= n ? "lit" : "unlit");
  const branchLabel =
    visible && path.gap !== null
      ? "Gap"
      : visible && values.length === 1
        ? "#" + values[0]
        : direct
          ? "Receipt"
          : "Event";
  return (
    <div className="network-plot">
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
        {[
          [117, 150, 365, 150, 1],
          ...positions.flatMap((p) => [
            [365, 150, 623, p * 3, 2],
            [623, p * 3, 882, 150, 3],
          ]),
        ].map(([x, y, x2, y2, step], i) => {
          const d =
            "M" +
            x +
            " " +
            y +
            " C" +
            (x + 118) +
            " " +
            y +
            " " +
            (x2 - 118) +
            " " +
            y2 +
            " " +
            x2 +
            " " +
            y2;
          return (
            <g key={i} className={failed && step === 3 ? "danger" : base(step)}>
              <path d={d} className="route-back" />
              <path d={d} className="route-flow" />
            </g>
          );
        })}
      </svg>
      <div className={"vertex " + base(0)} style={{ left: "11.7%" }}>
        <span>{direct ? <FileSearch /> : <BookOpen />}</span>
        <b>{compact(input || (result || pending ? "Question" : "ALP-42"))}</b>
      </div>
      <div className={"vertex " + base(1)} style={{ left: "36.5%" }}>
        <span>{direct ? <Boxes /> : <ScanSearch />}</span>
        <b>{middle}</b>
      </div>
      {positions.map((top, i) => (
        <div
          key={i}
          style={{ top: top + "%", left: "62.3%" }}
          className={"vertex mid " + (visible && path.gap !== null ? "danger" : base(2))}
        >
          {candidates.length && known && result?.candidates[i] ? (
            <button type="button" onClick={() => inspect(result.candidates[i])}>
              #{candidates[i]}
              <ArrowRight size={13} />
            </button>
          ) : (
            <>
              <span>
                {visible && path.gap !== null ? <FolderX /> : direct ? <ReceiptText /> : <Radio />}
              </span>
              <b>{candidates.length ? "#" + candidates[i] : branchLabel}</b>
            </>
          )}
        </div>
      ))}
      <div className={"vertex " + (failed ? "danger" : base(4))} style={{ left: "88.2%" }}>
        <span>
          {done && hasReceipt && variant === "pass" ? (
            <CircleCheck />
          ) : failed ? (
            <TriangleAlert />
          ) : (
            <CircleHelp />
          )}
        </span>
        <b>{status}</b>
      </div>
    </div>
  );
}

export function Visual(props: Props) {
  const { result, frame, playing, reduced, graph, setGraph } = props;
  const [canvasHover, setCanvasHover] = useState<number | null>(null);
  const [barHover, setBarHover] = useState<number | null>(null);
  const hover = barHover ?? canvasHover;
  const path = result?.path;
  const direct = props.pending || (!!result && !path);
  const showGraph = graph || direct;
  const ranges = path?.ranges ?? previewRanges;
  const lastSteps = frame && ["logs", "receipt", "done"].includes(frame.phase);
  const hits = lastSteps && path ? path.blocks : [];
  const gap = lastSteps && path ? path.gap : null;
  const selected = frame?.active;
  const focus = frame?.probe?.pivot;
  const state: FieldState = {
    ranges,
    active: selected,
    focus,
    hits,
    gap,
    preview: !result,
    moving: playing,
    reduced,
    hover,
    lightBackground: !props.dark,
  };
  const bgLabel = "Block terrain. Height is decorative. " + (frame?.title || "");
  const hoverRange = hover !== null ? ranges[hover] : undefined;
  const rangeLabel = hoverRange
    ? "#" + numberText(hoverRange[0]) + " – #" + numberText(hoverRange[1])
    : "";
  return (
    <div className="visual">
      {!direct ? (
        <div className="view-tabs">
          <button aria-pressed={!graph} onClick={() => setGraph(false)}>
            <Boxes size={15} />
            Blocks
          </button>
          <button aria-pressed={graph} onClick={() => setGraph(true)}>
            <Waypoints size={15} />
            Graph
          </button>
        </div>
      ) : (
        <div className="direct">
          <Network size={15} /> Verification path
        </div>
      )}
      {showGraph ? (
        <PathGraph {...props} />
      ) : (
        <Landscape state={state} onHover={setCanvasHover} label={bgLabel} />
      )}
      {!showGraph && (
        <div className="windows">
          <div className="segments" onMouseLeave={() => setBarHover(null)}>
            {ranges.map(([a, b], i) => {
              const flag =
                gap === i
                  ? "gap"
                  : hits.some((hit) => hit >= a && hit <= b)
                    ? "hit"
                    : focus === i
                      ? "pivot"
                      : selected && !selected.includes(i)
                        ? "excluded"
                        : "included";
              return (
                <span
                  key={i}
                  className={flag + (i === hover ? " over" : "")}
                  onMouseEnter={() => setBarHover(i)}
                  title={"#" + a + " – #" + b}
                />
              );
            })}
          </div>
          <div className="axis">
            <span>#{numberText(ranges[0][0])}</span>
            <span>
              {rangeLabel ||
                (ranges[0][1] - ranges[0][0] === 99
                  ? ranges.length + " × 100 blocks"
                  : numberText(ranges.at(-1)![1] - ranges[0][0] + 1) + " blocks")}
            </span>
            <span>#{numberText(ranges.at(-1)![1])}</span>
          </div>
        </div>
      )}
    </div>
  );
}
