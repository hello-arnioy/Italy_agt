"use strict";
function repair(id) {
  const p = person(id),
    items = currentPage().items;
  let misses = blockers(p);
  openModal(
    flightText("Check required access"),
    p.name,
    `<p>${esc(flightText("Some saved permissions are missing earlier steps or required access in the supplied file."))}</p><div class="notice">${misses.map((x) => `<div>${esc(permName(x))}</div>`).join("") || esc(flightText("Complete or remove the incomplete permission flow."))}</div>`,
    [
      { label: flightText("Keep as is"), action: close },
      {
        label: flightText("Remove incomplete access"),
        action: () => {
          close();
          act(p, (S, T) => {
            items.forEach((it) => {
              if (it.type === "flow" && flowBroken(S, it.flow))
                applyLevel(S, T, it.flow, levelOf(S, it.flow));
            });
            [...S].forEach((x) => {
              if (relevant(p).includes(x) && [...closureOf(x)].some((d) => !S.has(d)))
                applySingle(S, T, x, false);
            });
          });
        },
      },
      {
        label: flightText("Add required access"),
        primary: true,
        action: () => {
          close();
          act(p, (S, T) => {
            items
              .flatMap((it) => it.perms)
              .filter((x) => S.has(x))
              .forEach((x) => applySingle(S, T, x, true));
            items
              .filter((it) => it.type === "flow" && flowBroken(S, it.flow))
              .forEach((it) => {
                let highest = Math.max(0, ...it.flow.steps.map((x, k) => (S.has(x) ? k + 1 : 0)));
                applyLevel(S, T, it.flow, highest);
              });
          });
        },
      },
    ],
  );
}
