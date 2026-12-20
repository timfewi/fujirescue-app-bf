import { drawTerrain } from "../web/src/terrain";
import { previewRanges } from "../web/src/playback";

import { match } from "./matcher.js";

const input = document.querySelector("#question");
const message = document.querySelector("#status");
const choices = document.querySelectorAll("[data-example]");
const results = document.querySelectorAll("[data-result]");
function show(state) {
  document.querySelector("#receipt").hidden = !state;
  for (const choice of choices)
    choice.setAttribute("aria-pressed", String(choice.dataset.example === state));
  for (const result of results) result.hidden = result.dataset.result !== state;
  message.textContent = state ? "" : "No clear match. Choose one of the six examples instead.";
  input.value = "";
  if (state) document.querySelector("#receipt").focus({ preventScroll: false });
}
for (const choice of choices) choice.addEventListener("click", () => show(choice.dataset.example));
document.querySelector("#find").addEventListener("click", () => show(match(input.value)));
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) show(match(input.value));
});
window.addEventListener("pagehide", () => {
  input.value = "";
});
document.querySelector("#interactive").hidden = false;

const theme = document.querySelector("#theme");
const pause = document.querySelector("#pause");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const state = {
  ranges: previewRanges,
  hits: [],
  gap: null,
  preview: true,
  moving: true,
  reduced: motion.matches,
  hover: null,
  lightBackground: false,
};
function update() {
  document.documentElement.classList.toggle("light", state.lightBackground);
  theme.setAttribute(
    "aria-label",
    state.lightBackground ? "Switch to dark mode" : "Switch to light mode",
  );
  pause.hidden = state.reduced;
  pause.setAttribute("aria-label", state.moving ? "Pause block animation" : "Play block animation");
  view.set(state);
}
const view = drawTerrain(document.querySelector("canvas"), state, (hover) => {
  state.hover = hover;
  view.set(state);
});
motion.addEventListener("change", () => {
  state.reduced = motion.matches;
  update();
});
theme.addEventListener("click", () => {
  state.lightBackground = !state.lightBackground;
  update();
});
pause.addEventListener("click", () => {
  state.moving = !state.moving;
  update();
});
update();

document.querySelector("#reset").addEventListener("click", () => {
  show(undefined);
  message.textContent = "";
  input.focus();
});
