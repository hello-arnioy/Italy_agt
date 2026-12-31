"use strict";
const $ = (id) => document.getElementById(id),
  esc = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );

const MASS_PERMISSION_PREVIEW = {
  ...POPULAR_TRAVELS_ACCOUNT,
  office: MY_OFFICE,
  permissions: new Set(ALLSET),
};

function hasMassPermission(code, actor = MASS_PERMISSION_PREVIEW) {
  return actor.officeType === "company" && [...closureOf(code)].every((required) => actor.permissions.has(required));
}

let cat = "gds",
  group = "1A",
  view = "stage:search",
  page = 1,
  lastSaved = false,
  selected = new Set(),
  savedAt = {};

const cur = () => ({ perms: currentPage().items.flatMap((it) => it.perms) });

const person = (id) => PEOPLE.find((p) => p.id === +id);

const seqOf = (it) => {
  const key =
    it.seqKey ||
    (it.perm
      ? it.perm === "NEXI_PAY_AND_ISSUE_TICKET"
        ? "PAY_AND_ISSUE_TICKET"
        : it.perm.split("_").slice(1).join("_")
      : "");
  const n = CANON.indexOf(key);
  return n < 0 ? 99 : n;
};

function pagesFor(g) {
  const its = ITEMS.filter((it) => it.g === g);
  if (secOf(g).id === "gds") {
    return STAGES.map(([s, n]) => ({
      key: "stage:" + s,
      name: flightText(n),
      items: its.filter((it) => it.stage === s).sort((a, b) => seqOf(a) - seqOf(b)),
    })).filter((x) => x.items.length);
  }
  return its.map((it) => ({ key: it.key, name: flightText(it.name), items: [it] }));
}

function currentPage() {
  return pagesFor(group).find((v) => v.key === view) || pagesFor(group)[0];
}

function columns() {
  return currentPage().items.flatMap((it) =>
    it.type === "multi"
      ? it.perms.map((p) => ({
          key: "p:" + p,
          name: label(p).name,
          desc: label(p).desc,
          perm: p,
          it,
        }))
      : [{ key: it.key, name: flightText(it.name), desc: itemDesc(it), perm: it.perm, it }],
  );
}

function relevant(p) {
  return currentPage().items.flatMap((it) => it.perms);
}

function blockers(p, perms = relevant(p)) {
  const S = DRAFT[p.id];
  return [
    ...new Set(
      perms.filter((x) => S.has(x)).flatMap((x) => [...closureOf(x)].filter((d) => !S.has(d))),
    ),
  ];
}

function visibleBroken(p) {
  return (
    blockers(p).length > 0 ||
    currentPage().items.some((it) => it.type === "flow" && flowBroken(DRAFT[p.id], it.flow))
  );
}

function changed(p) {
  let d = diffOf(p.id);
  return !!(d.add.length || d.rem.length);
}

function viewChanged(p) {
  const d = diffOf(p.id),
    r = relevant(p);
  return d.add.concat(d.rem).some((x) => r.includes(x));
}

function changeErrors() {
  return changedPeople().filter((p) => {
    let d = diffOf(p.id);
    return d.add.some((x) => [...closureOf(x)].some((n) => !DRAFT[p.id].has(n)));
  });
}

function agencyChangesFor(ids) {
  const changes = new Map();
  for (const id of ids) {
    const target = person(id);
    if (target.officeType !== "agency") continue;
    if (!changes.has(target.office)) changes.set(target.office, new Map());
    const permissions = changes.get(target.office);
    const { add, rem } = diffOf(id);
    // A removal takes precedence if two people at the same agency changed in opposite directions.
    for (const code of add) if (!permissions.has(code)) permissions.set(code, true);
    for (const code of rem) permissions.set(code, false);
  }
  return changes;
}

function persist({ base = BASE, draft = DRAFT, touched = TOUCHED, timestamps = savedAt, agencyChanges = new Map() } = {}) {
  const agencyAvailability = readAgencyPermissionPolicies();
  for (const [agency, changes] of agencyChanges) {
    const policy = { ...agencyAvailability[agency] };
    for (const [code, available] of changes) {
      if (available) delete policy[code];
      else policy[code] = false;
    }
    if (Object.keys(policy).length) agencyAvailability[agency] = policy;
    else delete agencyAvailability[agency];
  }
  try {
    localStorage.setItem(
      MASS_PERMISSION_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        base: Object.fromEntries(PEOPLE.map((p) => [p.id, [...base[p.id]]])),
        draft: Object.fromEntries(PEOPLE.map((p) => [p.id, [...draft[p.id]]])),
        touched: Object.fromEntries(PEOPLE.map((p) => [p.id, [...touched[p.id]]])),
        savedAt: timestamps,
        agencyAvailability,
      }),
    );
  } catch (e) {
    toast(flightText("Storage unavailable. Keep this tab open to retain edits."));
    return false;
  }
  return true;
}

try {
  const data = JSON.parse(localStorage.getItem(MASS_PERMISSION_STORAGE_KEY));
  if (
    data?.version === 1 &&
    PEOPLE.every(
      (p) =>
        Array.isArray(data.base?.[p.id]) &&
        Array.isArray(data.draft?.[p.id]) &&
        data.base[p.id].concat(data.draft[p.id]).every((x) => ALLSET.has(x)),
    )
  ) {
    PEOPLE.forEach((p) => {
      BASE[p.id] = new Set(data.base[p.id]);
      DRAFT[p.id] = new Set(data.draft[p.id]);
      TOUCHED[p.id] = new Set((data.touched?.[p.id] || []).filter((x) => ALLSET.has(x)));
    });
    savedAt = data.savedAt || {};
  }
} catch (e) {}

function accessName(it, L) {
  if (!L) return flightText("No access");
  if (it.flow.id.endsWith("_book"))
    return flightText(["No access", "Search flights", "Search & confirm", "Full booking"][L]);
  return L === it.flow.steps.length
    ? flightText("All steps")
    : L === 1
      ? label(it.flow.steps[0]).name
      : flightText("Steps 1–{level}", { level: L });
}

function accessDescription(it, L) {
  return L
    ? it.flow.steps
        .slice(0, L)
        .map((x) => label(x).name)
        .join(" → ")
    : flightText("No access");
}

function options(it, p, keepExisting = false) {
  const flow = it.flow;
  const level = keepExisting ? -1 : levelOf(DRAFT[p.id], flow);
  return (
    (keepExisting ? '<option value="keep">' + esc(flightText("Keep existing")) + "</option>" : "") +
    Array.from(
      { length: flow.steps.length + 1 },
      (_, index) =>
        `<option value="${index}"${index === level ? " selected" : ""}>${esc(accessName(it, index))}</option>`,
    ).join("")
  );
}

let submittedPeopleQuery = "";

function audience() {
  const q = submittedPeopleQuery;
  const filter = $("peopleFilter").value;
  const af = currentAccessFilter;
  const cs = columns(),
    flow = cs.find((c) => c.it.type === "flow");
  return PEOPLE.filter(
    (p) =>
      (!q || [p.name, p.office, p.username].some((x) => x.toLowerCase().includes(q))) &&
      (filter === "all" ||
        (filter === "edited" && changed(p)) ||
        (filter === "attention" && visibleBroken(p)) ||
        (filter === "office" && p.office === MY_OFFICE) ||
        filter === p.officeType) &&
      (af === "all" || (flow && levelOf(DRAFT[p.id], flow.it.flow) === +af)),
  ).sort((a, b) =>
    $("sort").value === "za"
      ? b.name.localeCompare(a.name)
      : $("sort").value === "office"
        ? a.office.localeCompare(b.office) || a.name.localeCompare(b.name)
        : $("sort").value === "attention"
          ? Number(visibleBroken(b)) - Number(visibleBroken(a)) || a.name.localeCompare(b.name)
          : a.name.localeCompare(b.name),
  );
}

function groupsFor(includeUnused = false) {
  return GROUPS.filter((g) => g.sec === cat && (!g.hidden || g.id === group || includeUnused));
}
