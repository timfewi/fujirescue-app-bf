import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";

async function start() {
  const invite = /^#jury=([a-f0-9]{64})$/.exec(location.hash);
  if (invite) {
    // Remove the fragment before rendering and load model availability after redemption.
    history.replaceState(null, "", location.pathname + location.search);
    const response = await fetch("/api/jury", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Jury-Invite": invite[1] },
      body: "{}",
    }).catch(() => null);
    if (!response?.ok) {
      window.alert("The jury link could not be activated. Local checks are still available.");
    }
  }
  createRoot(document.getElementById("root")!).render(<App />);
}

void start();
