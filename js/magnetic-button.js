"use strict";

// The Search flights button leans towards a nearby mouse and springs back when it leaves.
(() => {
  const REACH = 40;
  const PULL = 0.28;
  const LIMIT = { x: 12, y: 8 };
  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = document.querySelectorAll(".search-submit");
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

  function release(button) {
    button.classList.remove("is-attracted");
    button.style.removeProperty("translate");
  }

  // Measured without the current lean, so the button never chases itself.
  function restingBox(button) {
    const box = button.getBoundingClientRect();
    const [x = 0, y = 0] = (getComputedStyle(button).translate.match(/-?[\d.]+/g) ?? []).map(Number);
    return { left: box.left - x, top: box.top - y, width: box.width, height: box.height };
  }

  function attract(button, event) {
    const layer = event.target.closest?.("dialog, [popover]");
    const box = restingBox(button);
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const near = Math.abs(x) < box.width / 2 + REACH && Math.abs(y) < box.height / 2 + REACH;
    if (!box.width || !near || layer && !layer.contains(button)) {
      release(button);
      return;
    }
    button.classList.add("is-attracted");
    button.style.translate = `${clamp(x * PULL, LIMIT.x).toFixed(1)}px ${clamp(y * PULL, LIMIT.y).toFixed(1)}px`;
  }

  const releaseAll = () => buttons.forEach(release);
  document.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || !mouse.matches || reducedMotion.matches) return;
    buttons.forEach(button => attract(button, event));
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", releaseAll);
  window.addEventListener("scroll", releaseAll, { passive: true });
  window.addEventListener("blur", releaseAll);
})();
