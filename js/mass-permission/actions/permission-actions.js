"use strict";
function update() {
  lastSaved = false;
  persist();
  render();
}

function simulateAction(p, fn, directPerms = cur().perms) {
  const S = new Set(DRAFT[p.id]),
    T = new Set(TOUCHED[p.id]);
  fn(S, T);
  return {
    S,
    T,
    removedOutside: [...DRAFT[p.id]].filter((x) => !S.has(x) && !directPerms.includes(x)),
  };
}

function commitSim(p, sim) {
  commit(p, sim);
  update();
}

function simDiff(p, sim) {
  return {
    add: [...sim.S].filter((x) => !DRAFT[p.id].has(x)),
    rem: [...DRAFT[p.id]].filter((x) => !sim.S.has(x)),
  };
}

function showChangeList(add, rem) {
  return (
    add
      .map((x) => `<div class="diff"><span>${esc(permName(x))}</span><b>${esc(flightText("Added"))}</b></div>`)
      .join("") +
    rem
      .map((x) => `<div class="diff"><span>${esc(permName(x))}</span><b>${esc(flightText("Removed"))}</b></div>`)
      .join("")
  );
}

function act(p, fn, directPerms) {
  const sim = simulateAction(p, fn, directPerms),
    diff = simDiff(p, sim);
  if (!diff.add.length && !diff.rem.length) {
    render();
    return;
  }
  if (sim.removedOutside.length) {
    render();
    openModal(
      flightText("Remove linked access?"),
      p.name,
      `<p>${esc(flightText("Removing this also removes permissions that depend on it."))}</p><div class="notice">${showChangeList([], sim.removedOutside)}</div>`,
      [
        { label: flightText("Keep access"), action: close },
        {
          label: flightText("Remove linked access"),
          primary: true,
          action: () => {
            close();
            commitSim(p, sim);
          },
        },
      ],
    );
  } else {
    commitSim(p, sim);
    const autos = diff.add.filter((x) => !sim.T.has(x));
    if (autos.length)
      toast(flightText("Required access added: {permissions}.", { permissions: autos.map((x) => label(x).name).join(", ") }));
  }
}

function changeFlow(id, key, L) {
  const p = person(id),
    it = ITEMS.find((i) => i.key === key);
  if (!p || !it?.flow || !Number.isInteger(L) || L < 0 || L > it.flow.steps.length) return;
  act(p, (S, T) => applyLevel(S, T, it.flow, L), it.perms);
}

function changeSingle(id, perm) {
  const p = person(id);
  if (!p || !cur().perms.includes(perm)) return;
  act(p, (S, T) => applySingle(S, T, perm, !S.has(perm)), [perm]);
}
