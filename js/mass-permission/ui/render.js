"use strict";
function renderMenu() {
  let q = $("permissionSearch").value.trim().toLowerCase();
  const gs = groupsFor();
  $("systemWrap").hidden = false;
  document.querySelector('label[for="system"]').textContent =
    cat === "gds" ? "Booking system" : "Permission group";
  $("system").innerHTML = gs
    .map(
      (g) => `<option value="${g.id}" ${g.id === group ? "selected" : ""}>${esc(g.name)}</option>`,
    )
    .join("");
  $("menu").innerHTML =
    (q
      ? gs
          .map((g) => {
            const hits = pagesFor(g.id).filter((v) =>
              [
                v.name,
                ...v.items.flatMap((it) => [
                  it.desc,
                  ...it.perms.map((p) => p + " " + label(p).name),
                ]),
              ]
                .join(" ")
                .toLowerCase()
                .includes(q),
            );
            return hits.length
              ? '<p class="menu-group-label">' +
                  esc(g.name) +
                  "</p>" +
                  hits
                    .map(
                      (v) =>
                        `<button data-target-group="${g.id}" data-view="${esc(v.key)}" class="${g.id === group && v.key === view ? "active" : ""}">${esc(v.name)}</button>`,
                    )
                    .join("")
              : "";
          })
          .join("")
      : pagesFor(group)
          .map(
            (v) =>
              `<button data-view="${esc(v.key)}" class="${v.key === view ? "active" : ""}" ${v.key === view ? 'aria-current="page"' : ""}>${esc(v.name)}</button>`,
          )
          .join("")) || "<p>No matching permissions.</p>";
  $("unusedToggle").textContent = showUnused
    ? "Hide unused permissions"
    : "Show unused permissions";
  $("unusedToggle").hidden = !GROUPS.some((g) => g.sec === cat && g.hidden);
  document.querySelectorAll("[data-cat]").forEach((b) => {
    let on = b.dataset.cat === cat;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on);
  });
}

function render() {
  const focused = document.activeElement;
  let restore = null;
  if (focused?.dataset.flow)
    restore = `[data-flow="${focused.dataset.flow}"][data-id="${focused.dataset.id}"]`;
  else if (focused?.dataset.perm)
    restore = `[data-perm="${focused.dataset.perm}"][data-id="${focused.dataset.id}"]`;
  else if (focused?.dataset.select) restore = `[data-select="${focused.dataset.select}"]`;
  else if (focused?.id === "selectPage") restore = "#selectPage";
  renderMenu();
  const vp = currentPage(),
    cs = columns();
  $("permission-title").textContent = vp.name;
  $("permission-crumb").textContent = vp.name;
  $("description").textContent =
    group === "1A" && view === "stage:search"
      ? "Manage each person’s booking and fare access."
      : gName(group) +
        " · " +
        (vp.items.length === 1 ? vp.items[0].desc : "Set access for each person.");
  const flow = cs.find((c) => c.it.type === "flow");
  $("accessFilter").hidden = !flow;
  $("accessFilter").innerHTML =
    '<option value="all">' +
    (flow?.it.flow.id.endsWith("_book") ? "Booking access: All" : "Access: All") +
    "</option>" +
    (flow
      ? Array.from(
          { length: flow.it.flow.steps.length + 1 },
          (_, L) => `<option value="${L}">${esc(accessName(flow.it, L))}</option>`,
        ).join("")
      : "");
  if (currentAccessFilter !== "all" && !flow) currentAccessFilter = "all";
  $("accessFilter").value = currentAccessFilter;
  const list = audience(),
    size = +$("perPage").value,
    np = Math.max(1, Math.ceil(list.length / size));
  page = Math.min(page, np);
  const rows = list.slice((page - 1) * size, page * size);
  const compact = cs.length === 4 && flow?.it.flow.id.endsWith("_book");
  $("cols").innerHTML = compact
    ? '<col class="person"><col class="access">' +
      cs
        .slice(1)
        .map(() => '<col class="toggle">')
        .join("") +
      '<col class="status">'
    : '<col style="width:235px">' +
      cs.map((c) => `<col style="width:${c.it.type === "flow" ? 210 : 140}px">`).join("") +
      '<col style="width:145px">';
  $("rows").closest("table").style.minWidth =
    (compact ? 760 : 380 + cs.reduce((s, c) => s + (c.it.type === "flow" ? 210 : 140), 0)) + "px";
  $("tablehead").innerHTML =
    '<tr><th><div class="personhead"><input type="checkbox" class="check" id="selectPage" aria-label="Select this page"><span>Person / office</span></div></th>' +
    cs
      .map(
        (c) =>
          `<th class="${c.it.type === "flow" ? "" : "center"}"><button data-help="${esc(c.key)}" title="${esc(c.desc)}">${esc(c.name)}</button></th>`,
      )
      .join("") +
    "<th>Status / last saved</th></tr>";
  $("rows").innerHTML = rows
    .map(
      (p) =>
        `<tr class="${selected.has(p.id) ? "selected " : ""}${visibleBroken(p) ? "invalid" : ""}" data-row="${p.id}"><td><div class="identity"><input type="checkbox" class="check" data-select="${p.id}" aria-label="Select ${esc(p.name)}" ${selected.has(p.id) ? "checked" : ""}><div class="persontext"><span class="name">${esc(p.name)}</span><span class="office" title="${esc(p.office + " · " + p.username)}">${esc(p.office + " · " + p.username)}</span></div></div></td>${cs.map((c) => cell(p, c)).join("")}<td>${visibleBroken(p) ? `<button class="status statusbutton error" data-repair="${p.id}">Needs attention</button>` : changed(p) ? `<button class="status statusbutton unsaved" data-row-review="${p.id}">Unsaved</button>` : `<span class="status">${savedAt[p.id] ? "Saved just now" : "—"}</span>`}</td></tr>`,
    )
    .join("");
  $("empty").hidden = !!list.length;
  $("selectPage").checked = !!rows.length && rows.every((p) => selected.has(p.id));
  $("selectPage").indeterminate = rows.some((p) => selected.has(p.id)) && !$("selectPage").checked;
  $("selectPage").onchange = (e) => {
    rows.forEach((p) => (e.target.checked ? selected.add(p.id) : selected.delete(p.id)));
    render();
  };
  $("resultCount").textContent = list.length
    ? `Showing ${(page - 1) * size + 1}–${Math.min(page * size, list.length)} of ${list.length} people`
    : "0 people";
  $("pages").innerHTML =
    `<button data-page="${page - 1}" aria-label="Previous page" ${page === 1 ? "disabled" : ""}><img src="assets/mass-permission/previous.svg" alt=""></button>` +
    Array.from(
      { length: np },
      (_, i) =>
        `<button data-page="${i + 1}" ${page === i + 1 ? 'class="active" aria-current="page"' : ""}>${i + 1}</button>`,
    ).join("") +
    `<button class="next" data-page="${page + 1}" aria-label="Next page" ${page === np ? "disabled" : ""}><img src="assets/mass-permission/previous.svg" alt=""></button>`;
  $("bulkbar").hidden = !selected.size;
  $("selectionCount").textContent = selected.size + " people selected";
  const n = changedPeople().length,
    errors = changeErrors();
  $("changeCount").textContent = n
    ? `${n} ${n === 1 ? "person" : "people"} edited`
    : lastSaved
      ? "All changes saved"
      : "No pending changes";
  $("saveHint").textContent = errors.length
    ? "Resolve new access conflicts before reviewing."
    : n
      ? "Changes across all groups are included in review."
      : lastSaved
        ? "Permissions updated in this browser."
        : "Select access or use the switches to make changes.";
  $("saveHint").className = errors.length ? "issue" : lastSaved ? "success" : "";
  $("review").disabled = !n || !!errors.length;
  $("review").textContent = "Review changes" + (n ? " (" + n + ")" : "");
  $("discard").disabled = !n;
  if (restore) document.querySelector(restore)?.focus({ preventScroll: true });
}

let currentAccessFilter = "all";

function cell(p, c) {
  if (c.it.type === "flow") {
    const it = c.it,
      L = levelOf(DRAFT[p.id], it.flow),
      broken = flowBroken(DRAFT[p.id], it.flow),
      enabled = it.perms.some((x) => canHave(x, p));
    const missing = blockers(p, it.perms);
    return `<td><select class="field bookingselect" data-flow="${it.key}" data-id="${p.id}" aria-label="${esc(it.name + " for " + p.name)}" title="${esc(accessDescription(it, L))}" ${!enabled ? "disabled" : ""} ${broken ? 'aria-invalid="true"' : ""}>${options(it, p)}</select>${broken ? `<button class="warning" data-repair="${p.id}">Check required access</button>` : missing.length ? `<button class="warning" data-repair="${p.id}">Requires ${esc(label(missing[0]).name)}</button>` : ""}</td>`;
  }
  const allowed = canHave(c.perm, p),
    on = DRAFT[p.id].has(c.perm),
    missing = on ? [...closureOf(c.perm)].filter((x) => !DRAFT[p.id].has(x)) : [];
  return `<td class="center"><button class="switch" role="switch" aria-checked="${on}" data-perm="${c.perm}" data-id="${p.id}" aria-label="${esc(c.name + " for " + p.name)}" title="${esc(!allowed ? "Company office only" : c.desc)}" ${!allowed ? "disabled" : ""}><span aria-hidden="true"></span></button>${!allowed ? '<span class="restricted">Company only</span>' : missing.length ? `<button class="warning" data-repair="${p.id}">Requires ${esc(label(missing[0]).name)}</button>` : ""}</td>`;
}
