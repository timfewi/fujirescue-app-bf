import { allows } from "./privacy";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CirclePlay } from "lucide-react";
import { WelcomeBlocks } from "./Visual";
import "./Guide.css";

const steps = [
  {
    target: "tasks",
    title: "Choose a task",
    text: "I’m Pico, your Fuji guide. Use the shortcuts below to check a transaction, look up a balance or try a demo on Avalanche’s test network.",
  },
  {
    target: "chat",
    title: "Ask in your own words",
    text: "Type a question or paste a public address or transaction ID. The clipboard pastes it, the wand edits your wording and the arrow sends it.",
  },
  {
    target: "wallet",
    title: "Connect only when needed",
    text: "Lookups and demos work without a wallet. To post or send test tokens, connect a test account on Fuji. Review the recipient and fee in MetaMask.",
  },
  {
    target: "demo",
    title: "Read a sample receipt",
    text: "Try a demo to find the guestbook entry ALP-42. Open the report and compare the message, sender and guestbook. No wallet or payment needed.",
  },
];

const storageKey = "fuji-rescue.tour-seen";

function hasSeenTour() {
  try {
    return allows("preferences") && localStorage.getItem(storageKey) === "yes";
  } catch {
    return false;
  }
}

export function Guide({ dark, title, demo }: { dark: boolean; title: string; demo: () => void }) {
  const launcher = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(hasSeenTour);
  const [index, setIndex] = useState(-1);
  const step = steps[index];
  const last = index === steps.length - 1;

  function close() {
    requestAnimationFrame(() => launcher.current?.focus());
    setIndex(-1);
    setSeen(true);
    try {
      if (allows("preferences")) localStorage.setItem(storageKey, "yes");
    } catch {
      // The guide remains available if browser storage is disabled.
    }
  }

  if (!step)
    return (
      <div className="introduction">
        <WelcomeBlocks dark={dark} />
        <h1>{title}</h1>
        <button ref={launcher} className="guide-start" onClick={() => setIndex(0)}>
          <img src="/fuji-guide.webp" alt="" width="50" height="50" />
          {seen ? "Replay tour" : "New here? Take a tour"}
          <ArrowRight size={15} />
        </button>
      </div>
    );

  return (
    <section
      className="guide"
      data-target={step.target}
      aria-label="Fuji Rescue tour"
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <img src="/fuji-guide.webp" alt="Pico, the mountain goat" width="154" height="154" />
      <div>
        <div aria-live="polite" aria-atomic="true">
          <div className="guide-progress">
            Step {index + 1} of {steps.length}
            {steps.map((item, i) => (
              <span key={item.target} data-active={i <= index} />
            ))}
          </div>
          <h1>{step.title}</h1>
          <p>{step.text}</p>
        </div>
        <div className="guide-controls">
          <button onClick={close}>{last ? "Finish" : "Skip tour"}</button>
          <button
            className="outline"
            aria-label="Back"
            disabled={!index}
            onClick={() => setIndex(index - 1)}
          >
            <ArrowLeft size={16} />
          </button>
          <button
            autoFocus
            className="primary"
            onClick={() => {
              if (!last) return setIndex(index + 1);
              close();
              demo();
            }}
          >
            {last ? (
              <>
                Try demo <CirclePlay size={16} />
              </>
            ) : (
              <>
                Next <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
