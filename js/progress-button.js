"use strict";

const PROGRESS_BUTTON_TIME = 1200;

// Fills the button and counts to 100%, then runs onDone. Return false from onDone to get the button back.
// A real request can replace the fixed time.
function runWithProgress(button, label, onDone) {
  if (document.querySelector(".is-filling")) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    onDone();
    return;
  }
  const originalLabel = button.getAttribute("aria-label");
  const content = [...button.childNodes];
  const percent = new Intl.NumberFormat(flightLocale(), { style: "percent" });
  const started = performance.now();
  const showProgress = () => {
    if (!button.classList.contains("is-filling")) return;
    // Finishing slightly early leaves 100% on screen briefly.
    const progress = Math.min(1, Math.max(0, performance.now() - started) / (PROGRESS_BUTTON_TIME - 150));
    button.style.setProperty("--button-progress", progress);
    button.textContent = percent.format(progress);
    if (progress < 1) requestAnimationFrame(showProgress);
  };
  const reset = () => {
    button.classList.remove("is-filling");
    button.replaceChildren(...content);
    button.style.removeProperty("width");
    button.style.removeProperty("--button-progress");
    button.removeAttribute("aria-busy");
    if (originalLabel === null) button.removeAttribute("aria-label");
    else button.setAttribute("aria-label", originalLabel);
  };
  button.style.width = `${button.getBoundingClientRect().width}px`; // Keep the size while the text changes.
  button.classList.add("is-filling");
  button.setAttribute("aria-busy", "true");
  button.setAttribute("aria-label", label);
  showProgress();
  setTimeout(() => {
    // A button that was closed or filtered out while filling cancels the action.
    if (!button.getClientRects().length || onDone() === false) reset();
  }, PROGRESS_BUTTON_TIME);
  window.addEventListener("pageshow", event => { if (event.persisted) reset(); }, { once: true });
}
