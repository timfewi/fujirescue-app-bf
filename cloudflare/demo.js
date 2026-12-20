import { match } from "./matcher.js";

const input = document.querySelector("#question");
const message = document.querySelector("#status");
const choices = document.querySelectorAll("[data-example]");
const results = document.querySelectorAll("[data-result]");
function show(state) {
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
