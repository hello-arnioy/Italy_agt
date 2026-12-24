"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const kind = document.body.dataset.catalog;
  const isAirlines = kind === "airlines";
  const title = isAirlines ? "Airlines" : "Airports";
  const addLabel = isAirlines ? "Add Airline" : "Add Airport";
  const editLabel = isAirlines ? "Edit Airline" : "Edit Airport";
  const storageKey = "popular.configuration." + kind;
  const query = $("#catalog-query");
  const placeholder = query.placeholder;
  const sortButton = $("#catalog-sort");
  const cappingButton = $("#catalog-capping");
  const sizeButton = $("#catalog-page-size");
  const viewport = $("#catalog-table");
  const table = viewport.querySelector("table");
  const headers = [...table.querySelectorAll("[data-field]")];
  const labels = headers.map(header => header.textContent);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const entryDialog = $("#catalog-record-dialog");
  const entryForm = $("#catalog-record-form");
  const saveButton = entryForm.querySelector('[type="submit"]');
  const logoInput = $("#catalog-logo-file");
  const logoUpload = $("#catalog-logo-upload");
  const logoFeedback = $("#catalog-logo-feedback");
  const deleteDialog = $("#catalog-delete-dialog");
  const pagination = $("#catalog-pages");
  const exportButton = $("#export-catalog");
  const feedback = $("#catalog-form-feedback");
  const entryDescription = $("#catalog-record-description");
  const addDescription = entryDescription.textContent;
  const sortOptions = { ascending: "Sort by Name (A–Z)", descending: "Sort by Name (Z–A)" };
  const cappingOptions = { "": "Capping (all)", true: "True", false: "False" };
  const airlines = { ...AIRLINES, SQ: "Singapore Airlines", JL: "Japan Airlines", QF: "Qantas",
    LH: "Lufthansa", UA: "United Airlines", DL: "Delta Air Lines", AC: "Air Canada" };
  const defaultRecords = new Map(isAirlines
    ? Object.entries(airlines).map(([code, name]) => [code, {
      code, name, capping: code !== "BA" ? "true" : "false",
      logo: AIRLINE_LOGOS[code] ? "assets/airlines/" + AIRLINE_LOGOS[code] : "",
    }])
    : Object.entries(AIRPORTS).map(([code, [city, country, name, countryCode]]) =>
      [code, { code, name, city, country, countryCode }]));
  let sorting = "ascending";
  let capping = "";
  let pageSize = 10;
  let page = 1;
  let filtered = [];
  let editing = null;
  let logoFile = null;
  let entryRevision = 0;
  let deleting = null;

  function catalogRecords(overrides = readPreference(storageKey, {})) {
    const records = new Map(defaultRecords);
    for (const [code, record] of Object.entries(overrides)) {
      if (record) records.set(code, record);
      else records.delete(code);
    }
    return records;
  }

  function displayValue(record, key) {
    if (key === "capping") return flightText(cappingOptions[record.capping]);
    if (key === "country") return flightCountry(record.country, record.countryCode);
    if (key === "city") return flightText(record.city);
    return record[key];
  }

  function searchable(value) {
    return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  }

  function render() {
    const terms = searchable(query.value).trim().split(/\s+/).filter(Boolean);
    const collator = new Intl.Collator(flightLocale(), { sensitivity: "base", numeric: true });
    const direction = sorting === "ascending" ? 1 : -1;
    filtered = [...catalogRecords().values()].filter(record => (!capping || record.capping === capping)
      && terms.every(term => [record.code, record.name, record.city, record.country,
        isAirlines ? "" : displayValue(record, "city"), isAirlines ? "" : displayValue(record, "country")]
        .some(value => searchable(value).includes(term))))
      .sort((a, b) => direction * collator.compare(a.name, b.name) || collator.compare(a.code, b.code));

    const pageCount = Math.ceil(filtered.length / pageSize);
    page = Math.min(page, Math.max(1, pageCount));
    const start = (page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);
    $("#catalog-rows").replaceChildren(...visible.map(makeRow));
    viewport.hidden = exportButton.disabled = !visible.length;
    $("#catalog-empty").hidden = Boolean(visible.length);
    $("#catalog-count").textContent = visible.length
      ? flightText("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total: filtered.length })
      : flightText("0 records");
    query.placeholder = flightText(placeholder);
    if (cappingButton) cappingButton.textContent = flightText(cappingOptions[capping]);
    sortButton.textContent = flightText(sortOptions[sorting]);
    headers[1].setAttribute("aria-sort", sorting);
    sizeButton.textContent = String(pageSize);
    pagination.replaceChildren();
    pagination.hidden = pageCount < 2;
    if (pageCount > 1) {
      const first = Math.max(1, Math.min(page - 1, pageCount - 3));
      pagination.append(pageButton(page - 1, pageCount, "previous"));
      for (let number = first; number <= Math.min(first + 3, pageCount); number++) pagination.append(pageButton(number, pageCount));
      pagination.append(pageButton(page + 1, pageCount, "next"));
    }
    updateScrollHint();
  }

  function pageButton(target, pageCount, direction) {
    const button = flightElement("button", direction ? "" : String(target));
    button.type = "button";
    button.setAttribute("aria-label", flightText(direction === "previous" ? "Previous page"
      : direction === "next" ? "Next page" : "Page {page}", { page: target }));
    if (direction) button.dataset.direction = direction;
    else if (target === page) button.setAttribute("aria-current", "page");
    button.disabled = target < 1 || target > pageCount;
    button.addEventListener("click", () => {
      page = target;
      viewport.scrollTop = 0;
      render();
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

  function makeRow(record) {
    const row = document.createElement("tr");
    row.dataset.code = record.code;
    for (const { dataset } of headers) row.insertCell().textContent = displayValue(record, dataset.field) || "—";
    const label = flightText("Actions for {name}", { name: record.name });
    const button = flightElement("button", "", "catalog-row-action");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "search-picker");
    button.append(flightIcon("more-vert", "ink-icon"));
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      picker.preferences(button, label, ["Edit", "Delete"].map(value => ({ value, label: flightText(value) })), "", value => {
        picker.close(true);
        if (value === "Edit") openEntry(record);
        else {
          deleting = record;
          $("#catalog-delete-message").textContent = flightText("Delete {name} ({code}) from this catalog?", record);
          deleteDialog.showModal();
        }
      });
    });
    row.insertCell().append(button);
    return row;
  }

  function updateScrollHint() {
    const hint = $("#catalog-table-hint");
    hint.hidden = viewport.hidden || viewport.scrollWidth <= viewport.clientWidth;
    if (hint.hidden) viewport.removeAttribute("aria-describedby");
    else viewport.setAttribute("aria-describedby", hint.id);
  }

  function applyFilters() {
    page = 1;
    viewport.scrollTop = 0;
    render();
  }

  function bindOptions(button, title, options, selected, choose) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      picker.preferences(button, flightText(title), Object.entries(options)
        .map(([value, label]) => ({ value, label: flightText(label) })), String(selected()), value => {
        picker.close(true);
        choose(value);
        applyFilters();
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  if (cappingButton) bindOptions(cappingButton, "Capping", cappingOptions, () => capping, value => { capping = value; });
  bindOptions(sortButton, "Sort by name", sortOptions, () => sorting, value => { sorting = value; });
  bindOptions(sizeButton, "Per page", { 10: "10", 25: "25", 50: "50", 100: "100" }, () => pageSize, value => { pageSize = Number(value); });

  function openEntry(record) {
    entryRevision++;
    editing = record;
    logoFile = null;
    entryForm.reset();
    saveButton.disabled = false;
    feedback.textContent = "";
    $("#catalog-record-title").textContent = flightText(record ? editLabel : addLabel);
    entryDescription.textContent = flightText(record ? "Update the details for this catalog entry." : addDescription);
    if (record) {
      for (const { dataset } of headers) {
        const field = entryForm.elements.namedItem(dataset.field);
        if (field) field.value = record[dataset.field] ?? "";
      }
    }
    if (isAirlines) {
      logoUpload.classList.remove("is-dragging");
      logoFeedback.textContent = "";
      showLogoFilename(record?.logo);
    } else $("#catalog-station").checked = record?.trainStation === true;
    entryDialog.showModal();
  }

  function showLogoFilename(name) {
    const filename = $("#catalog-logo-filename");
    filename.textContent = name ?? "";
    filename.hidden = !name;
  }

  function selectLogo(files) {
    if (!files.length || saveButton.disabled) return;
    const [file] = files;
    if (files.length !== 1 || !["image/png", "image/jpeg"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      logoFeedback.textContent = flightText("Choose one PNG or JPEG logo no larger than 2 MB.");
      return;
    }
    logoFeedback.textContent = "";
    logoFile = file;
    showLogoFilename(file.name);
  }

  if (logoUpload) {
    logoUpload.addEventListener("click", () => { if (!saveButton.disabled) logoInput.click(); });
    logoInput.addEventListener("change", () => {
      selectLogo(logoInput.files);
      logoInput.value = "";
    });
    logoUpload.addEventListener("dragover", event => {
      event.preventDefault();
      if (!saveButton.disabled) logoUpload.classList.add("is-dragging");
    });
    logoUpload.addEventListener("dragleave", () => logoUpload.classList.remove("is-dragging"));
    logoUpload.addEventListener("drop", event => {
      event.preventDefault();
      logoUpload.classList.remove("is-dragging");
      selectLogo(event.dataTransfer.files);
    });
  }

  async function readLogo(file) {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => resolve(reader.result), { once: true });
      reader.addEventListener("error", reject, { once: true });
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = data;
    await image.decode();
    return data;
  }

  function focusRecord(code) {
    const control = $("#catalog-rows").querySelector(`[data-code="${CSS.escape(code)}"] button`);
    (control ?? $("#catalog-record")).focus({ preventScroll: true });
  }

  entryForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const record = Object.fromEntries([...new FormData(entryForm)].map(([key, value]) => [key, value.trim()]));
    record.code = record.code.toUpperCase();
    if (!record.name || (!isAirlines && (!record.city || !record.country))) {
      feedback.textContent = flightText("Fill in all required fields.");
      return;
    }
    if (isAirlines) {
      record.logo = logoFile?.name ?? editing?.logo ?? "";
      if (logoFile) {
        const revision = entryRevision;
        saveButton.disabled = true;
        try {
          record.logoData = await readLogo(logoFile);
        } catch {
          if (revision === entryRevision && entryDialog.open) {
            logoFeedback.textContent = flightText("Could not read the logo. Choose a valid PNG or JPEG image.");
          }
          return;
        } finally {
          if (revision === entryRevision) saveButton.disabled = false;
        }
        if (revision !== entryRevision || !entryDialog.open) return;
      } else if (editing?.logoData) record.logoData = editing.logoData;
    } else record.trainStation = $("#catalog-station").checked;
    const overrides = readPreference(storageKey, {});
    if (record.code !== editing?.code && catalogRecords(overrides).has(record.code)) {
      feedback.textContent = flightText("This code is already in use.");
      entryForm.elements.namedItem("code").focus();
      return;
    }
    if (editing && editing.code !== record.code) overrides[editing.code] = null;
    if (!isAirlines && editing?.country === record.country) record.countryCode = editing.countryCode;
    overrides[record.code] = record;
    try {
      localStorage.setItem(storageKey, JSON.stringify(overrides));
    } catch {
      feedback.textContent = flightText("Could not save changes in this browser.");
      return;
    }
    entryDialog.close();
    query.value = capping = "";
    render();
    page = Math.floor(filtered.findIndex(item => item.code === record.code) / pageSize) + 1;
    viewport.scrollTop = 0;
    render();
    focusRecord(record.code);
  });

  deleteDialog.querySelector("form").addEventListener("submit", event => {
    if (event.submitter?.value !== "delete" || !deleting) return;
    const overrides = readPreference(storageKey, {});
    overrides[deleting.code] = null;
    try {
      localStorage.setItem(storageKey, JSON.stringify(overrides));
    } catch {
      event.preventDefault();
      $("#catalog-delete-message").textContent = flightText("Could not save changes in this browser.");
      return;
    }
    const index = filtered.findIndex(item => item.code === deleting.code);
    deleting = null;
    event.preventDefault();
    render();
    deleteDialog.close();
    focusRecord(filtered[Math.min(index, filtered.length - 1)]?.code ?? "");
  });

  $("#catalog-record").addEventListener("click", () => openEntry(null));
  $("#catalog-filters").addEventListener("submit", event => { event.preventDefault(); applyFilters(); });
  query.addEventListener("input", applyFilters);
  $("#reset-catalog-filters").addEventListener("click", () => { query.value = capping = ""; applyFilters(); query.focus(); });
  exportButton.addEventListener("click", () => downloadWorkspaceCsv(kind + ".csv", [
    labels.map(label => flightText(label)),
    ...filtered.map(record => headers.map(header => displayValue(record, header.dataset.field))),
  ]));
  const resizeObserver = new ResizeObserver(updateScrollHint);
  resizeObserver.observe(viewport);
  resizeObserver.observe(table);
  window.addEventListener("storage", event => { if (event.key === storageKey) render(); });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  setupFlightWorkspace(picker, { title: title + " | Popular Travels & Tours", onLanguageChange: render });
})();
