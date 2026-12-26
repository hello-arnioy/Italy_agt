"use strict";
/* ===== Permission logic (works on any set, so we can preview before applying) ===== */
function levelOf(S, f) {
  let L = 0;
  for (const x of f.steps) {
    if (S.has(x)) L++;
    else break;
  }
  return L;
}
function flowBroken(S, f) {
  const L = levelOf(S, f);
  return (
    f.steps.slice(L).some((x) => S.has(x) && !isShared(x)) ||
    (L > 0 && f.needs.some((n) => !S.has(n)))
  );
}
function applyLevel(S, T, f, L) {
  f.steps.slice(0, L).forEach((x) => {
    addAll(S, x);
    T.add(x);
  });
  for (let k = f.steps.length - 1; k >= L; k--) {
    const x = f.steps[k];
    if (!S.has(x)) continue;
    const otherFlowNeeds = [...dependentsIn(S, x)].some(
      (d) => !f.steps.includes(d) && flowCount[d],
    );
    if (isShared(x) && otherFlowNeeds) continue; // still used by another multi-step permission
    S.delete(x);
    T.add(x);
    dependentsIn(S, x).forEach((d) => S.delete(d));
  }
}
function applySingle(S, T, p, on) {
  T.add(p);
  if (on) addAll(S, p);
  else {
    S.delete(p);
    dependentsIn(new Set([...S, p]), p).forEach((d) => S.delete(d));
  }
}
/* Run an action on a copy and tell what it would change outside the current permission */
function simulate(person, fn) {
  const S = new Set(DRAFT[person.id]),
    T = new Set(TOUCHED[person.id]);
  fn(S, T);
  const it = cur();
  const before = DRAFT[person.id];
  const removedOutside = [...before].filter((x) => !S.has(x) && !it.perms.includes(x));
  return { S, T, removedOutside };
}
function commit(person, sim) {
  DRAFT[person.id] = sim.S;
  TOUCHED[person.id] = sim.T;
}
function diffOf(id) {
  const b = BASE[id],
    d = DRAFT[id];
  return { add: [...d].filter((x) => !b.has(x)), rem: [...b].filter((x) => !d.has(x)) };
}
const changedPeople = () =>
  PEOPLE.filter((p) => {
    const d = diffOf(p.id);
    return d.add.length || d.rem.length;
  });
