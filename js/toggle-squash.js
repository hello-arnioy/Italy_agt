"use strict";

// Switches slide with a squash: the knob stretches on the way and flattens against the end.
// It compares every switch before and after an action, so linked switches and redrawn rows move too.
(() => {
  const DURATION = 320;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const knobs = [
    [".permission-switch", "::before", ".83rem"],
    [".agency-permission-row input", "::before", "13px"],
    [".passport-toggle", "::after", "18px"],
    [".filter-switch", "::before", "1.03rem"],
    [".switch", "::after", "13px", "span"],
  ];
  let before = null;

  const switches = () => document.querySelectorAll('[role="switch"]');
  const isOn = control => control.checked ?? control.getAttribute("aria-checked") === "true";

  // Some tables redraw after each change, so a switch is matched by its permission instead of its element.
  function identity(control) {
    const { perm, id, permission, permissionCode } = control.dataset;
    if (perm) return `${id}:${perm}`;
    return permission ?? permissionCode ?? control;
  }

  function squash(control, on) {
    const [, pseudoElement, travel, inner] = knobs.find(([selector]) => control.matches(selector)) ?? [];
    if (!travel) return;
    const knob = inner ? control.querySelector(inner) : control;
    const start = on ? `-${travel}` : travel;
    knob.animate([
      { translate: start, scale: "1 1", easing: "ease-in" },
      { translate: `calc(${start} * .45)`, scale: "1.4 .78", offset: .4, easing: "ease-out" },
      { translate: "0px", scale: ".78 1.12", offset: .7, easing: "ease-out" },
      { translate: "0px", scale: "1 1" },
    ], { duration: DURATION, pseudoElement });
  }

  function watch(event) {
    if (before || reducedMotion.matches) return;
    before = new Map();
    for (const control of switches()) {
      // A checkbox has already changed by the time its own event arrives.
      const changed = control === event.target && control.type === "checkbox";
      before.set(identity(control), changed ? !control.checked : isOn(control));
    }
    requestAnimationFrame(() => {
      const previous = before;
      before = null;
      for (const control of switches()) {
        const was = previous.get(identity(control));
        if (was !== undefined && was !== isOn(control)) squash(control, !was);
      }
    });
  }

  document.addEventListener("click", watch, true);
  document.addEventListener("change", watch, true);
})();
