import { createRoot } from "react-dom/client";
import { loadChats } from "./chatHistory";
import { App } from "./App";
import "./style.css";

async function start() {
  const savedChats = await loadChats();
  createRoot(document.getElementById("root")!).render(<App savedChats={savedChats} />);
}

void start();
