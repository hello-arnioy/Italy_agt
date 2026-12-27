"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const dialog = $("#agency-setup");
  const form = $("#agency-form");
  const steps = [...form.querySelectorAll("[data-agency-step]")];
  const progress = [...dialog.querySelectorAll(".agency-progress li")];
  const fields = [...form.querySelectorAll("[name]")];
  const create = $("#catalog-record");
  const back = $("#agency-back");
  const next = $("#agency-next");
  const system = $("#agency-system");
  const categories = [...form.querySelectorAll("[data-scope]")];
  const groups = $("#agency-permission-groups");
  const query = $("#catalog-query");
  const validity = $("#agency-validity");
  const clearValidity = $("#clear-agency-validity");
  const viewport = $("#catalog-table");
  const table = viewport.querySelector("table");
  const pagination = $("#catalog-pages");
  const exportButton = $("#export-catalog");
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const headers = [...table.querySelectorAll("[data-field]")];
  const catalogCodes = new Set(ROLE_PERMISSION_CATALOG.flatMap(entry =>
    Object.values(entry.groups).flatMap(rows => rows.flatMap(row => row.steps?.map(([code]) => code) ?? [row.code]))));
  const sampleDates = ["2026-12-15", "2026-11-21", "2027-02-10"];
  const agencyStatuses = ["Active", "Inactive", "Pending"];
  const legacyStatuses = new Map([["Approved", "Active"], ["Rejected", "Inactive"]]);
  const seedAgencies = new Map();
  for (const person of MASS_PERMISSION_PEOPLE) {
    if (person.officeType === "agency" && !seedAgencies.has(person.office)) {
      seedAgencies.set(person.office, { name: person.office, owner: person.name, username: person.username, roles: true });
    }
  }
  const sampleAgencies = [
    ["Islam Service Center", "Phillip Schleifer"],
    ["Adriatic Travel Services", "Amelia Costa"],
    ["Roma Travel Partners", "Andrea Riva"],
    ["Milano Travel Office", "Arianna Greco"],
    ["Sky Air Travels", "Bruno Marino", true],
  ];
  const samples = [...seedAgencies.values(), ...sampleAgencies.map(([name, owner, roles]) =>
    ({ name, owner, roles, username: owner.toLowerCase().replace(" ", ".") }))].map((record, index) => ({
    ...record,
    email: record.username.toLowerCase() + "@example.com",
    validity: sampleDates[index % sampleDates.length],
    verification: "No Submission",
    status: ["Active", "Pending", "Active", "Inactive"][index % 4],
  }));
  let step = 0;
  let scope = "gds";
  let allowed = new Set();
  let status = "";
  let date = "";
  let sorting = "ascending";
  let page = 1;
  let size = 10;
  let filtered = [];

  const normalize = value => value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  const allRecords = () => [...samples, ...readCreatedAgencies().map(record => ({
    ...record,
    status: agencyStatuses.includes(record.status) ? record.status : legacyStatuses.get(record.status) ?? "Pending",
  }))];
  const countryCodes = [...new Set(Object.values(AIRPORTS).map(([, , , code]) => code).filter(Boolean))];

  function renderCountries() {
    const countries = new Intl.DisplayNames(flightLocale(), { type: "region" });
    const items = countryCodes.map(code => [code, countries.of(code)])
      .sort((a, b) => a[1].localeCompare(b[1], flightLocale()));
    const select = form.elements.country;
    const value = select.value;
    select.replaceChildren(new Option(flightText("Select Country"), ""), ...items.map(([code, label]) => new Option(label, code)));
    select.value = value;
  }

  function displayValue(record, field) {
    if (field === "validity") {
      return record.validity ? new Intl.DateTimeFormat(flightLocale(), { day: "2-digit", month: "short", year: "numeric" })
        .format(FlightSearchPicker.dateObject(record.validity)) : "—";
    }
    return ["verification", "status"].includes(field) ? flightText(record[field]) : record[field];
  }

  function makeRow(record) {
    const row = document.createElement("tr");
    for (const { dataset: { field } } of headers) {
      const cell = row.insertCell();
      const text = displayValue(record, field);
      if (field === "status") {
        const badge = flightElement("span", text, "user-status");
        badge.dataset.status = record.status;
        cell.append(badge);
      } else if (field === "name" && (record.roles || record.permissions)) {
        const link = flightElement("a", text);
        link.href = agencyRolesUrl(record.name);
        link.title = flightText("Roles & Permissions");
        cell.append(link);
      } else {
        cell.textContent = text;
      }
    }
    return row;
  }

  function paginationButton(target, count, direction) {
    const button = flightElement("button", direction ? "" : String(target));
    button.type = "button";
    button.disabled = target < 1 || target > count;
    if (direction) {
      button.dataset.direction = direction;
      button.setAttribute("aria-label", flightText(direction === "previous" ? "Previous page" : "Next page"));
    } else if (page === target) {
      button.setAttribute("aria-current", "page");
    }
    button.onclick = () => {
      page = target;
      render();
      const focused = direction && pagination.querySelector(`[data-direction="${direction}"]:not(:disabled)`);
      (focused || pagination.querySelector('[aria-current="page"]'))?.focus();
    };
    return button;
  }

  function render() {
    const search = normalize(query.value);
    const collator = new Intl.Collator(flightLocale(), { sensitivity: "base", numeric: true });
    filtered = allRecords()
      .filter(record => (!status || record.status === status) && (!date || record.validity === date))
      .filter(record => [record.name, record.owner, record.username, record.email].some(value => normalize(value).includes(search)))
      .sort((a, b) => (sorting === "ascending" ? 1 : -1) * collator.compare(a.name, b.name));
    const count = Math.ceil(filtered.length / size);
    page = Math.min(page, Math.max(1, count));
    const start = (page - 1) * size;
    const visible = filtered.slice(start, start + size);
    $("#catalog-rows").replaceChildren(...visible.map(makeRow));
    $("#catalog-count").textContent = visible.length
      ? flightText("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total: filtered.length })
      : flightText("0 records");
    viewport.hidden = exportButton.disabled = !visible.length;
    $("#catalog-empty").hidden = Boolean(visible.length);
    pagination.replaceChildren();
    pagination.hidden = count < 2;
    if (!pagination.hidden) {
      const first = Math.max(1, Math.min(page - 1, count - 3));
      pagination.append(paginationButton(page - 1, count, "previous"));
      for (let number = first; number <= Math.min(count, first + 3); number++) {
        pagination.append(paginationButton(number, count));
      }
      pagination.append(paginationButton(page + 1, count, "next"));
    }
    headers[0].setAttribute("aria-sort", sorting);
    $("#agency-status").textContent = flightText(status || "Agency status (all)");
    $("#catalog-sort").textContent = flightText(sorting === "ascending" ? "Sort by Name (A–Z)" : "Sort by Name (Z–A)");
    $("#catalog-page-size").textContent = size;
    query.placeholder = flightText("Search by agency or email…");
    clearValidity.hidden = !validity.value;
    updateScrollHint();
  }

  function updateScrollHint() {
    $("#catalog-table-hint").hidden = viewport.hidden || viewport.scrollWidth <= viewport.clientWidth;
  }

  function filter() {
    page = 1;
    render();
  }

  function bindOptions(button, title, options, getValue, setValue) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      picker.preferences(button, flightText(title), options.map(([value, label]) =>
        ({ value, label: flightText(label) })), String(getValue()), value => {
        picker.close(true);
        setValue(value);
        filter();
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }

  bindOptions($("#agency-status"), "Agency status", [
    ["", "Agency status (all)"], ...agencyStatuses.map(label => [label, label]),
  ], () => status, value => { status = value; });
  bindOptions($("#catalog-sort"), "Sort by name", [
    ["ascending", "Sort by Name (A–Z)"], ["descending", "Sort by Name (Z–A)"],
  ], () => sorting, value => { sorting = value; });
  bindOptions($("#catalog-page-size"), "Per page", ["10", "25", "50", "100"].map(value => [value, value]),
    () => size, value => { size = Number(value); });
  const dateField = picker.dateField(validity, validity.parentElement, {
    title: "Validity Date",
    feedbackAnchor: validity.closest(".filter-date"),
    onDate(value) {
      date = value;
      filter();
    },
  });

  query.addEventListener("input", filter);
  $("#catalog-filters").addEventListener("submit", event => event.preventDefault());
  validity.addEventListener("input", () => { clearValidity.hidden = !validity.value; });
  clearValidity.addEventListener("click", () => {
    dateField.write("");
    date = "";
    filter();
    validity.focus();
  });
  $("#reset-catalog-filters").addEventListener("click", () => {
    query.value = date = status = "";
    dateField.write("");
    sorting = "ascending";
    filter();
    query.focus();
  });
  exportButton.addEventListener("click", () => downloadWorkspaceCsv("agencies.csv", [
    headers.map(header => header.textContent),
    ...filtered.map(record => headers.map(header => displayValue(record, header.dataset.field))),
  ]));

  function setPermission(code, enabled) {
    if (enabled) {
      if (allowed.has(code)) return;
      allowed.add(code);
      for (const required of ROLE_PERMISSION_REQUIREMENTS[code] ?? []) setPermission(required, true);
    } else {
      if (!allowed.delete(code)) return;
      for (const [dependent, requirements] of Object.entries(ROLE_PERMISSION_REQUIREMENTS)) {
        if (requirements.includes(code)) setPermission(dependent, false);
      }
    }
  }

  function permissionControl(row) {
    const label = flightElement("label", "", "agency-permission-row");
    const text = flightElement("span", flightText(row.name));
    const control = document.createElement(row.steps ? "select" : "input");
    const code = row.code ?? row.steps[0][0];
    control.dataset.permission = code;
    if (row.steps) {
      control.className = "user-select";
      control.append(new Option(flightText("No access"), "0"));
      row.steps.forEach(([, name], index) => {
        control.append(new Option(flightText(name), String(index + 1)));
      });
      control.value = row.steps.filter(([key]) => allowed.has(key)).length;
      control.onchange = () => {
        const level = Number(control.value);
        row.steps.forEach(([key], index) => setPermission(key, index < level));
        renderPermissions(code);
      };
    } else {
      control.type = "checkbox";
      control.setAttribute("role", "switch");
      control.checked = allowed.has(code);
      control.onchange = () => {
        setPermission(code, control.checked);
        renderPermissions(code);
      };
    }
    label.append(text, control);
    return label;
  }

  function renderPermissions(focusCode) {
    system.hidden = scope !== "gds";
    for (const button of categories) button.setAttribute("aria-pressed", String(button.dataset.scope === scope));
    const definitions = ROLE_PERMISSION_CATALOG.filter(entry => entry.scope === scope && (scope !== "gds" || entry.id === system.value));
    groups.replaceChildren();
    for (const definition of definitions) {
      for (const [name, rows] of Object.entries(definition.groups)) {
        const group = flightElement("section", "", "agency-permission-group");
        group.append(flightElement("h4", flightText(name)), ...rows.map(permissionControl));
        groups.append(group);
      }
    }
    if (focusCode) groups.querySelector(`[data-permission="${CSS.escape(focusCode)}"]`)?.focus({ preventScroll: true });
  }

  function showStep(index, focus = true) {
    step = index;
    steps.forEach((section, position) => {
      section.hidden = position !== step;
      for (const field of section.querySelectorAll("[name]")) field.disabled = position !== step;
    });
    progress.forEach((item, position) => {
      item.toggleAttribute("data-reached", position <= step);
      if (position === step) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    back.hidden = step === 0;
    next.textContent = step === steps.length - 1 ? "Complete" : "Next →";
    $("#agency-setup-error").textContent = "";
    if (step === steps.length - 1) renderPermissions();
    dialog.scrollTop = 0;
    if (focus) steps[step].querySelector("h3").focus({ preventScroll: true });
  }

  for (const button of categories) button.onclick = () => {
    scope = button.dataset.scope;
    renderPermissions();
  };
  system.onchange = () => renderPermissions();
  back.onclick = () => showStep(step - 1);
  $("#agency-close").onclick = () => dialog.close();
  create.onclick = () => {
    form.reset();
    for (const field of fields) field.setCustomValidity("");
    allowed = new Set();
    scope = "gds";
    system.value = "1A";
    const amadeus = ROLE_PERMISSION_CATALOG.find(entry => entry.id === system.value);
    for (const [name, rows] of Object.entries(amadeus.groups)) {
      if (!["Search & book", "Manage the booking"].includes(name)) continue;
      for (const row of rows) {
        if (row.code === "1A_BOOKING_CANCEL") continue;
        for (const code of row.steps?.slice(0, name === "Search & book" ? 1 : undefined).map(([key]) => key) ?? [row.code]) {
          setPermission(code, true);
        }
      }
    }
    showStep(0, false);
    dialog.showModal();
    $("#agency-company-title").focus({ preventScroll: true });
  };

  for (const field of fields) {
    field.addEventListener("input", () => field.setCustomValidity(""));
  }

  function validateUnique(field, message) {
    const input = form.elements[field];
    if (!allRecords().some(record => normalize(record[field]) === normalize(input.value))) return true;
    input.setCustomValidity(message);
    input.reportValidity();
    return false;
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    for (const field of fields.filter(input => !input.disabled && input.required)) {
      if (!field.value.trim()) {
        field.setCustomValidity("Complete this field.");
        field.reportValidity();
        return;
      }
    }
    if (step === 0 && !validateUnique("name", "An agency with this name already exists.")) return;
    if (step === 1 && !validateUnique("username", "This username is already in use.")) return;
    if (step < steps.length - 1) {
      showStep(step + 1);
      return;
    }
    // Recheck names after setup in case another tab saved the same record.
    for (const [index, field, message] of [
      [0, "name", "An agency with this name already exists."], [1, "username", "This username is already in use."],
    ]) {
      if (!allRecords().some(record => normalize(record[field]) === normalize(form.elements[field].value))) continue;
      showStep(index);
      validateUnique(field, message);
      return;
    }
    const details = Object.fromEntries(fields.map(field => [field.name, field.value.trim()]));
    const record = {
      ...details,
      owner: `${details.firstName} ${details.lastName}`,
      validity: "",
      verification: "No Submission",
      status: "Pending",
      permissions: Object.fromEntries([...catalogCodes].map(code => [code, allowed.has(code)])),
    };
    try {
      localStorage.setItem(AGENCY_DIRECTORY_KEY, JSON.stringify([...readCreatedAgencies(), record]));
    } catch {
      $("#agency-setup-error").textContent = "Could not save this agency in this browser.";
      return;
    }
    dialog.close();
    query.value = record.name;
    dateField.write("");
    date = status = "";
    filter();
    $("#agency-feedback").textContent = `${record.name} was created.`;
  });

  const observer = new ResizeObserver(updateScrollHint);
  observer.observe(viewport);
  observer.observe(table);
  window.addEventListener("storage", event => { if (event.key === AGENCY_DIRECTORY_KEY || event.key === null) render(); });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  system.append(...ROLE_PERMISSION_CATALOG.filter(entry => entry.scope === "gds").map(entry => new Option(entry.name, entry.id)));
  setupFlightWorkspace(picker, {
    title: "Agency | Popular Travels & Tours",
    onLanguageChange() {
      renderCountries();
      dateField.translate();
      render();
    },
  });
})();
