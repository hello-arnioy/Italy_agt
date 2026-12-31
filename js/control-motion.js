"use strict";

// Motion for the site's switches and checkboxes.
// Switches: the knob stretches on the way and flattens against the end.
// Checkboxes: red liquid rises in a wave, the box wobbles and the tick is drawn. Unchecking drains it.
// Every control is compared before and after an action, so linked controls and redrawn rows move too.
(() => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const knobs = [
    [".permission-switch", "::before", ".83rem"],
    [".agency-permission-row input", "::before", "13px"],
    [".passport-toggle", "::after", "18px"],
    [".filter-switch", "::before", "1.03rem"],
    [".switch", "::after", "13px", "span"],
  ];
  const LIQUID = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 40" preserveAspectRatio="none"><path fill="#d42324" d="M0 4Q6-1 12 4T24 4T36 4T48 4V40H0Z"/></svg>')}")`;
  let before = null;

  const controls = () => document.querySelectorAll('[role="switch"], input[type="checkbox"]');
  const isSwitch = control => control.getAttribute("role") === "switch";

  function state(control) {
    if (control.indeterminate) return "mixed";
    return (control.checked ?? control.getAttribute("aria-checked") === "true") ? "on" : "off";
  }

  // Some lists redraw after each change, so a control is also known by what it stands for.
  function identity(control) {
    const { perm, id, permission, permissionCode, select } = control.dataset;
    return [control.id, control.name, perm, id, permission, permissionCode, select,
      control.getAttribute("aria-label"), control.value === "on" ? "" : control.value].join("|");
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
    ], { duration: 320, pseudoElement });
  }

  function pour(box, was, now) {
    const filling = now !== "off";
    if (filling !== (was !== "off")) {
      const liquid = { backgroundColor: "transparent", backgroundImage: LIQUID, backgroundSize: "220% 170%", backgroundRepeat: "no-repeat" };
      const empty = { ...liquid, backgroundPosition: "5% -145%" };
      const full = { ...liquid, backgroundPosition: "90% 85%" };
      box.animate(filling ? [empty, full] : [full, empty],
        { duration: filling ? 420 : 300, easing: "cubic-bezier(.4, 0, .3, 1)", pseudoElement: "::before" });
    }
    box.animate([
      { scale: "1 1" }, { scale: "1.14 .86", offset: .3 }, { scale: ".92 1.1", offset: .58 },
      { scale: "1.04 .97", offset: .8 }, { scale: "1 1" },
    ], { duration: 520, easing: "ease-out" });
    box.animate(filling
      ? [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }]
      : [{ opacity: 1, clipPath: "inset(0 0 0 0)" }, { opacity: 1, clipPath: "inset(0 0 0 100%)" }],
    { duration: filling ? 200 : 140, delay: filling && was === "off" ? 260 : 0, easing: "ease-out", fill: "backwards", pseudoElement: "::after" });
  }

  function watch(event) {
    if (before || reducedMotion.matches) return;
    before = new Map();
    for (const control of controls()) {
      // A checkbox has already changed by the time its own event arrives.
      const changed = control === event.target && control.type === "checkbox";
      const current = changed ? (control.checked ? "off" : "on") : state(control);
      before.set(control, current);
      before.set(identity(control), current);
    }
    requestAnimationFrame(() => {
      const previous = before;
      before = null;
      for (const control of controls()) {
        const was = previous.get(control) ?? previous.get(identity(control));
        const now = state(control);
        if (was === undefined || was === now || !control.getClientRects().length) continue;
        if (isSwitch(control)) squash(control, now === "on");
        else pour(control, was, now);
      }
    });
  }

  document.addEventListener("click", watch, true);
  document.addEventListener("change", watch, true);
})();
