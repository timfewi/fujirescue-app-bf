import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { Visual } from "./Visual";
import { framesFor, groupsFor } from "./playback";
import type { Result } from "./data";
import "./Replay.css";

export function Replay({
  dark,
  result,
  input,
  inspect,
}: {
  dark: boolean;
  result: Result;
  input: string;
  inspect: (hash: string) => void;
}) {
  const frames = framesFor(result);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const last = frames.length - 1;
  const [step, setStep] = useState(reduced ? last : 0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [graph, setGraph] = useState(result.state === "ambiguous");
  const frame = frames[step];
  const playing = !paused && step < last;
  function seek(index: number) {
    setStep(Math.max(0, Math.min(last, index)));
    setPaused(true);
  }
  function toggle() {
    if (step === last) setStep(0);
    setPaused(playing);
  }
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setStep(step + 1), frame.duration / speed);
    return () => clearTimeout(timer);
  }, [step, playing, speed, frame.duration]);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        seek(step + (event.key === "ArrowRight" ? 1 : -1));
      }
      if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <section className={playing ? "" : "still"}>
      <h3>{frame.title}</h3>
      <p>{frame.body}</p>
      <Visual
        dark={dark}
        result={result}
        input={input}
        pending={false}
        frame={frame}
        playing={playing}
        reduced={reduced}
        graph={graph}
        setGraph={setGraph}
        inspect={inspect}
      />
      <div className="chips">
        {groupsFor(frames).map((item) => (
          <button
            key={item.index}
            aria-current={frame.phase === item.phase ? "step" : undefined}
            onClick={() => seek(item.index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="chips">
        <button aria-label="Previous step" onClick={() => seek(step - 1)} disabled={!step}>
          <ChevronLeft size={17} />
        </button>
        <button onClick={toggle}>
          {playing ? (
            <>
              <Pause size={15} />
              Pause
            </>
          ) : step === last ? (
            <>
              <RotateCcw size={15} />
              Replay
            </>
          ) : (
            <>
              <Play size={15} />
              Play
            </>
          )}
        </button>
        <button aria-label="Next step" onClick={() => seek(step + 1)} disabled={step === last}>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}>{speed}×</button>
        <button aria-label="Skip ahead" onClick={() => seek(last)}>
          <SkipForward size={15} />
        </button>
      </div>
    </section>
  );
}
