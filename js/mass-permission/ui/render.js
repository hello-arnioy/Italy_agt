"use strict";
function permissionChoices(groupId, views, heading = "") {
  return '<div class="navigation">' + (heading ? `<h2>${esc(heading)}</h2>` : "") + views.map((item) => {
    const current = groupId === group && item.key === view;
    return `<button type="button" class="role-list-choice" data-target-group="${esc(groupId)}" data-view="${esc(item.key)}"${current ? ' aria-current="true"' : ""}>${esc(item.name)}</button>`;
  }).join("") + "</div>";
}

function renderMenu() {
  const query = $("permissionSearch").value.trim().toLowerCase();
  document.querySelector('label[for="system"]').textContent =
    flightText(cat === "gds" ? "Booking system" : "Permission group");
  $("system").replaceChildren(...groupsFor().map((item) =>
    new Option(flightText(item.name), item.id, false, item.id === group),
  ));
  $("menu").innerHTML = query ? groupsFor(true).map((item) => {
    const hits = pagesFor(item.id).filter((page) =>
      [flightText(item.name), page.name, ...page.items.flatMap((permission) => [
        itemDesc(permission),
        ...permission.perms.map((code) => code + " " + label(code).name),
      ])].join(" ").toLowerCase().includes(query),
    );
    return hits.length ? permissionChoices(item.id, hits, flightText(item.name)) : "";
  }).join("") || `<p>${esc(flightText("No matching permissions."))}</p>` : permissionChoices(group, pagesFor(group));

  document.querySelectorAll("[data-cat]").forEach((button) => {
    const current = button.dataset.cat === cat;
    button.classList.toggle("active", current);
    button.setAttribute("aria-selected", current);
  });
}

function updatePermissionTableHint() {
  const table = $("permission-table");
  const hint = $("permission-table-hint");
  const overflow = !table.hidden && table.scrollWidth > table.clientWidth;
  hint.hidden = !overflow;
  if (overflow) table.setAttribute("aria-describedby", hint.id);
  else table.removeAttribute("aria-describedby");
}

function permissionOffice(person) {
  const text = esc(person.office + " · " + person.username);
  if (person.officeType !== "agency") return `<span class="office" title="${text}">${text}</span>`;
  const label = esc(flightText("Roles & Permissions for {agency}", { agency: person.office }));
  return `<a class="office office-link" href="${esc(agencyRolesUrl(person.office))}" aria-label="${label}" title="${label}">${text}</a>`;
}

function updatePermissionFilterLabels() {
  for (const button of document.querySelectorAll("[data-permission-select]")) {
    const selectedLabel = flightText($(button.dataset.permissionSelect).selectedOptions[0].textContent);
    button.firstElementChild.textContent = selectedLabel;
    if (button.dataset.filterLabel) {
      button.setAttribute("aria-label", `${flightText(button.dataset.filterLabel)}, ${selectedLabel}`);
    }
  }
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
      ? flightText("Manage each person’s booking and fare access.")
      : gName(group) +
        " · " +
        (vp.items.length === 1 ? itemDesc(vp.items[0]) : flightText("Set access for each person."));
  const flow = cs.find((c) => c.it.type === "flow");
  $("permission-access-filter").hidden = !flow;
  $("accessFilter").innerHTML =
    '<option value="all">' +
    esc(flightText(flow?.it.flow.id.endsWith("_book") ? "Booking access: All" : "Access: All")) +
    "</option>" +
    (flow
      ? Array.from(
          { length: flow.it.flow.steps.length + 1 },
          (_, L) => `<option value="${L}">${esc(accessName(flow.it, L))}</option>`,
        ).join("")
      : "");
  if (currentAccessFilter !== "all" && !flow) currentAccessFilter = "all";
  $("accessFilter").value = currentAccessFilter;
  updatePermissionFilterLabels();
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
    '<tr><th scope="col"><div class="personhead"><input type="checkbox" class="check" id="selectPage" aria-label="' + esc(flightText("Select this page")) + '"><span>' + esc(flightText("Person / agency")) + "</span></div></th>" +
    cs
      .map(
        (c) =>
          `<th scope="col" class="${c.it.type === "flow" ? "" : "center"}"><button data-help="${esc(c.key)}" title="${esc(c.desc)}">${esc(c.name)}</button></th>`,
      )
      .join("") +
    `<th scope="col">${esc(flightText("Status / last saved"))}</th></tr>`;
  $("rows").innerHTML = rows
    .map(
      (p) =>
        `<tr class="${selected.has(p.id) ? "selected " : ""}${visibleBroken(p) ? "invalid" : ""}" data-row="${p.id}"><td><div class="identity"><input type="checkbox" class="check" data-select="${p.id}" aria-label="${esc(flightText("Select {name}", p))}" ${selected.has(p.id) ? "checked" : ""}><div class="persontext"><span class="name">${esc(p.name)}</span>${permissionOffice(p)}</div></div></td>${cs.map((c) => cell(p, c)).join("")}<td>${visibleBroken(p) ? `<button class="status statusbutton error" data-repair="${p.id}">${esc(flightText("Needs attention"))}</button>` : changed(p) ? `<button class="status statusbutton unsaved" data-row-review="${p.id}">${esc(flightText("Unsaved"))}</button>` : `<span class="status">${savedAt[p.id] ? esc(flightText("Saved just now")) : "—"}</span>`}</td></tr>`,
    )
    .join("");
  $("empty").hidden = !!list.length;
  $("permission-table").hidden = !list.length;
  $("selectPage").checked = !!rows.length && rows.every((p) => selected.has(p.id));
  $("selectPage").indeterminate = rows.some((p) => selected.has(p.id)) && !$("selectPage").checked;
  $("selectPage").onchange = (e) => {
    rows.forEach((p) => (e.target.checked ? selected.add(p.id) : selected.delete(p.id)));
    render();
  };
  $("resultCount").textContent = list.length
    ? flightText("Showing {first}–{last} of {total} people", { first: (page - 1) * size + 1, last: Math.min(page * size, list.length), total: list.length })
    : flightText("0 people");
  const pages = $("permission-pages");
  pages.hidden = np < 2;
  pages.innerHTML =
    `<button type="button" data-page="${page - 1}" data-direction="previous" aria-label="${esc(flightText("Previous page"))}" ${page === 1 ? "disabled" : ""}></button>` +
    Array.from({ length: np }, (_, i) =>
      `<button type="button" data-page="${i + 1}" aria-label="${esc(flightText("Page {page}", { page: i + 1 }))}" ${page === i + 1 ? 'aria-current="page"' : ""}>${i + 1}</button>`,
    ).join("") +
    `<button type="button" data-page="${page + 1}" data-direction="next" aria-label="${esc(flightText("Next page"))}" ${page === np ? "disabled" : ""}></button>`;
  $("bulkbar").hidden = !selected.size;
  $("selectionCount").textContent = flightText(selected.size === 1 ? "1 person selected" : "{count} people selected", { count: selected.size });
  const n = changedPeople().length,
    errors = changeErrors();
  $("changeCount").textContent = n
    ? flightText(n === 1 ? "1 person edited" : "{count} people edited", { count: n })
    : lastSaved
      ? flightText("All changes saved")
      : flightText("No pending changes");
  $("saveHint").textContent = flightText(errors.length
    ? "Resolve new access conflicts before reviewing."
    : n
      ? "Changes across all groups are included in review."
      : lastSaved
        ? "Permissions updated in this browser."
        : "Select access or use the switches to make changes.");
  $("saveHint").className = errors.length ? "issue" : lastSaved ? "success" : "";
  $("review").disabled = !n || !!errors.length;
  $("review").textContent = flightText("Review changes") + (n ? " (" + n + ")" : "");
  $("discard").disabled = !n;
  updatePermissionTableHint();
  if (restore) document.querySelector(restore)?.focus({ preventScroll: true });
}

let currentAccessFilter = "all";

function cell(p, c) {
  if (c.it.type === "flow") {
    const it = c.it,
      L = levelOf(DRAFT[p.id], it.flow),
      broken = flowBroken(DRAFT[p.id], it.flow);
    const missing = blockers(p, it.perms);
    return `<td><select class="field bookingselect" data-flow="${it.key}" data-id="${p.id}" aria-label="${esc(flightText("{permission} for {name}", { permission: flightText(it.name), name: p.name }))}" title="${esc(accessDescription(it, L))}" ${broken ? 'aria-invalid="true"' : ""}>${options(it, p)}</select>${broken ? `<button class="warning" data-repair="${p.id}">${esc(flightText("Check required access"))}</button>` : missing.length ? `<button class="warning" data-repair="${p.id}">${esc(flightText("Requires {permission}", { permission: label(missing[0]).name }))}</button>` : ""}</td>`;
  }
  const on = DRAFT[p.id].has(c.perm),
    missing = on ? [...closureOf(c.perm)].filter((x) => !DRAFT[p.id].has(x)) : [];
  return `<td class="center"><button class="switch" role="switch" aria-checked="${on}" data-perm="${c.perm}" data-id="${p.id}" aria-label="${esc(flightText("{permission} for {name}", { permission: c.name, name: p.name }))}" title="${esc(c.desc)}"><span aria-hidden="true"></span></button>${missing.length ? `<button class="warning" data-repair="${p.id}">${esc(flightText("Requires {permission}", { permission: label(missing[0]).name }))}</button>` : ""}</td>`;
}
