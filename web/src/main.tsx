import { allows } from "./privacy";
import { createRoot } from "react-dom/client";
import { loadChats } from "./chatHistory";
import { App } from "./App";
import "./style.css";

async function start() {
  const savedChats = allows("history") ? await loadChats() : { threads: [] };
  if (location.hash === "#demo") savedChats.active = undefined;
  createRoot(document.getElementById("root")!).render(<App savedChats={savedChats} />);
}

void start();
