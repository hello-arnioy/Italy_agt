"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const kind = document.body.dataset.catalog;
  const isAirlines = kind === "airlines";
  const isBanners = kind === "banners";
  const { title, addLabel, editLabel } = {
    airlines: { title: "Airlines", addLabel: "Add Airline", editLabel: "Edit Airline" },
    airports: { title: "Airports", addLabel: "Add Airport", editLabel: "Edit Airport" },
    banners: { title: "Banners", addLabel: "Add Banner", editLabel: "Edit Banner" },
  }[kind];
  const storageKey = "popular.configuration." + kind;
  const query = $("#catalog-query");
  const placeholder = query.placeholder;
  const sortButton = $("#catalog-sort");
  const expirySort = $("#banner-expiry-sort");
  const expirationInput = $("#catalog-expiration");
  const clearExpiration = $("#clear-catalog-expiration");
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
  const logoFeedback = $("#catalog-logo-feedback");
  const logoUpload = isAirlines ? setupRecordImageUpload({
    input: $("#catalog-logo-file"),
    trigger: $("#catalog-logo-upload"),
    filename: $("#catalog-logo-filename"),
    feedback: logoFeedback,
    saveButton,
    invalidMessage: "Choose one PNG or JPEG logo no larger than 2 MB.",
  }) : null;
  const bannerExpiry = $("#banner-expiration");
  const bannerImage = $("#banner-image-upload");
  const bannerTrigger = bannerImage?.querySelector(".record-image-trigger");
  const bannerFeedback = bannerImage?.querySelector(".record-image-feedback");
  const bannerUpload = bannerImage ? setupRecordImageUpload({
    input: bannerImage.querySelector("input"),
    filename: bannerImage.querySelector(".record-image-filename"),
    trigger: bannerTrigger,
    feedback: bannerFeedback,
    saveButton,
    invalidMessage: "Choose one PNG or JPEG image no larger than 2 MB.",
  }) : null;
  const deleteDialog = $("#catalog-delete-dialog");
  const pagination = $("#catalog-pages");
  const exportButton = $("#export-catalog");
  const feedback = $("#catalog-form-feedback");
  const entryDescription = $("#catalog-record-description");
  const addDescription = entryDescription.textContent;
  const sortOptions = {
    ascending: "Sort by Name (A–Z)",
    descending: "Sort by Name (Z–A)",
  };
  const cappingOptions = { "": "Capping (all)", true: "True", false: "False" };
  const airlines = { ...AIRLINES, SQ: "Singapore Airlines", JL: "Japan Airlines", QF: "Qantas",
    LH: "Lufthansa", UA: "United Airlines", DL: "Delta Air Lines", AC: "Air Canada" };
  const defaultRecords = new Map(isBanners ? DEFAULT_BANNERS : isAirlines
    ? Object.entries(airlines).map(([code, name]) => [code, {
      code, name, capping: code !== "BA" ? "true" : "false",
      logo: AIRLINE_LOGOS[code] ? "assets/airlines/" + AIRLINE_LOGOS[code] : "",
    }])
    : Object.entries(AIRPORTS).map(([code, [city, country, name, countryCode]]) =>
      [code, { code, name, city, country, countryCode }]));
  let sorting = isBanners ? "expiration" : "ascending";
  let capping = "";
  let expiration = "";
  let applied = { query: "", capping: "", expiration: "" };
  let expiryDirection = "descending";
  let savedBanners = {};
  let pageSize = 10;
  let page = 1;
  let filtered = [];
  let editing = null;
  let entryRevision = 0;
  let deleting = null;

  function catalogRecords(overrides = isBanners ? savedBanners : readPreference(storageKey, {})) {
    const records = new Map(defaultRecords);
    for (const [code, record] of Object.entries(overrides)) {
      if (record) records.set(code, record);
      else records.delete(code);
    }
    return records;
  }

  function displayDate(value) {
    return new Intl.DateTimeFormat(flightLocale(), { day: "2-digit", month: "short", year: "numeric" })
      .format(FlightSearchPicker.dateObject(value));
  }

  function bannerImageField(record) {
    return record.image ? "image" : record.web ? "web" : "mobile";
  }

  function displayValue(record, key) {
    if (key === "expiration") return record.expiration ? displayDate(record.expiration) : "";
    if (key === "capping") return flightText(cappingOptions[record.capping]);
    if (key === "country") return flightCountry(record.country, record.countryCode);
    if (key === "city") return flightText(record.city);
    return record[isBanners && key === "image" ? bannerImageField(record) : key];
  }

  function searchable(value) {
    return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  }

  function render() {
    const terms = searchable(applied.query).trim().split(/\s+/).filter(Boolean);
    const collator = new Intl.Collator(flightLocale(), { sensitivity: "base", numeric: true });
    const direction = sorting === "descending" ? -1 : 1;
    const byExpiry = sorting === "expiration";
    filtered = [...catalogRecords().values()]
      .filter(record => (!applied.capping || record.capping === applied.capping)
        && (!applied.expiration || record.expiration === applied.expiration))
      .filter(record => {
        const values = isBanners ? [record.name] : [record.code, record.name, record.city, record.country,
          isAirlines ? "" : displayValue(record, "city"), isAirlines ? "" : displayValue(record, "country")];
        const text = values.map(searchable);
        return terms.every(term => text.some(value => value.includes(term)));
      })
      .sort((a, b) => {
        if (byExpiry && a.expiration !== b.expiration) {
          if (!a.expiration || !b.expiration) return a.expiration ? -1 : 1;
          return (expiryDirection === "ascending" ? 1 : -1) * a.expiration.localeCompare(b.expiration);
        }
        return direction * collator.compare(a.name, b.name) || collator.compare(a.code, b.code);
      });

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
    sortButton.textContent = flightText(sortOptions[sorting] ?? "Sort by name");
    for (const header of headers) {
      if (header.dataset.field === (byExpiry ? "expiration" : "name")) {
        header.setAttribute("aria-sort", byExpiry ? expiryDirection : sorting);
      } else {
        header.removeAttribute("aria-sort");
      }
    }
    if (expirationInput) {
      expirationControl.translate();
      clearExpiration.hidden = !expirationInput.value;
    }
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
    for (const { dataset: { field } } of headers) {
      const cell = row.insertCell();
      const text = displayValue(record, field) || "—";
      const image = isBanners && field === "image" ? record[bannerImageField(record) + "Data"] : null;
      if (image) {
        const link = flightElement("a", text);
        link.href = image;
        link.download = text;
        cell.append(link);
      } else cell.textContent = text;
    }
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
          $("#catalog-delete-message").textContent = flightText(
            isBanners ? "Delete the banner “{name}”?" : "Delete {name} ({code}) from this catalog?", record);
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

  function showFirstPage() {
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
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  if (cappingButton) bindOptions(cappingButton, "Capping", cappingOptions, () => capping, value => {
    capping = value;
    cappingButton.textContent = flightText(cappingOptions[capping]);
  });
  bindOptions(sortButton, "Sort by name", sortOptions, () => sorting, value => {
    sorting = value;
    showFirstPage();
  });
  bindOptions(sizeButton, "Per page", { 10: "10", 25: "25", 50: "50", 100: "100" }, () => pageSize, value => {
    pageSize = Number(value);
    showFirstPage();
  });
  expirySort?.addEventListener("click", () => {
    expiryDirection = sorting === "expiration" && expiryDirection === "descending" ? "ascending" : "descending";
    sorting = "expiration";
    showFirstPage();
  });

  const expirationControl = expirationInput && picker.dateField(expirationInput, expirationInput.parentElement, {
    title: "Expire Date",
    feedbackAnchor: expirationInput.closest(".banner-date-filter"),
    onDate(value) {
      expiration = value;
    },
  });
  expirationInput?.addEventListener("input", () => { clearExpiration.hidden = !expirationInput.value; });
  clearExpiration?.addEventListener("click", () => {
    expirationControl.write("");
    expiration = "";
    clearExpiration.hidden = true;
    expirationInput.focus();
  });
  const bannerDate = bannerExpiry && picker.dateField(bannerExpiry, bannerExpiry.parentElement, {
    title: "Expiry Date",
  });
  entryDialog.addEventListener("close", () => bannerDate?.close());

  function openEntry(record) {
    entryRevision++;
    editing = record;
    bannerDate?.close();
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
    if (isBanners) {
      entryForm.elements.namedItem("description").value = record?.description ?? "";
      bannerDate.write(record?.expiration);
      const savedNames = [...new Set([record?.web, record?.mobile].filter(Boolean))];
      const imageUrl = record?.imageData ?? (savedNames.length === 1 ? record?.webData ?? record?.mobileData : undefined);
      bannerUpload.reset(record?.image ?? savedNames.join(" · "), imageUrl);
    } else if (isAirlines) {
      const logoUrl = record?.logoData ?? (record?.logo?.startsWith("assets/") ? record.logo : undefined);
      logoUpload.reset(record?.logo, logoUrl);
    } else $("#catalog-station").checked = record?.trainStation === true;
    openWorkspaceRecord(entryDialog);
  }

  function focusRecord(code) {
    const control = $("#catalog-rows").querySelector(`[data-code="${CSS.escape(code)}"] button`);
    (control ?? $("#catalog-record")).focus({ preventScroll: true });
  }

  async function writeBanner(record) {
    const file = bannerUpload.file;
    if (!file && !(editing?.image || editing?.web || editing?.mobile)) {
      bannerFeedback.textContent = flightText("Choose a banner image.");
      bannerTrigger.focus();
      return;
    }

    const revision = entryRevision;
    saveButton.disabled = true;
    try {
      if (file) {
        try {
          record.image = file.name;
          record.imageData = await readRecordImage(file);
        } catch {
          if (revision === entryRevision && entryDialog.open) {
            bannerFeedback.textContent = flightText("Could not read the image. Choose a valid PNG or JPEG image.");
            bannerTrigger.focus();
          }
          return;
        }
        if (revision !== entryRevision || !entryDialog.open) return;
      } else {
        for (const key of ["image", "imageData", "web", "webData", "mobile", "mobileData"]) {
          if (Object.hasOwn(editing, key)) record[key] = editing[key];
        }
      }
      savedBanners = await bannerOverrides({ code: record.code, record });
      render();
      return revision === entryRevision && entryDialog.open;
    } catch {
      if (revision === entryRevision && entryDialog.open) {
        feedback.textContent = flightText("Could not save changes in this browser.");
      }
    } finally {
      if (revision === entryRevision) saveButton.disabled = false;
    }
  }

  function finishEntry(record) {
    entryDialog.close();
    query.value = capping = expiration = "";
    applied = { query: "", capping: "", expiration: "" };
    expirationControl?.write("");
    render();
    page = Math.floor(filtered.findIndex(item => item.code === record.code) / pageSize) + 1;
    viewport.scrollTop = 0;
    render();
    focusRecord(record.code);
  }

  entryForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const record = Object.fromEntries([...new FormData(entryForm)].map(([key, value]) => [key, value.trim()]));
    if (isBanners) {
      if (!record.name) {
        feedback.textContent = flightText("Fill in all required fields.");
        entryForm.elements.namedItem("name").focus();
        return;
      }
      record.expiration = FlightSearchPicker.parseTypedDate(record.expiration);
      record.code = editing?.code ?? crypto.randomUUID();
      if (await writeBanner(record)) finishEntry(record);
      return;
    }
    record.code = record.code.toUpperCase();
    if (!record.name || (!isAirlines && (!record.city || !record.country))) {
      feedback.textContent = flightText("Fill in all required fields.");
      return;
    }
    if (isAirlines) {
      const logoFile = logoUpload.file;
      record.logo = logoFile?.name ?? editing?.logo ?? "";
      if (logoFile) {
        const revision = entryRevision;
        saveButton.disabled = true;
        try {
          record.logoData = await readRecordImage(logoFile);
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
    finishEntry(record);
  });

  deleteDialog.querySelector("form").addEventListener("submit", async event => {
    if (event.submitter?.value !== "delete" || !deleting) return;
    event.preventDefault();
    const record = deleting;
    try {
      if (isBanners) {
        event.submitter.disabled = true;
        savedBanners = await bannerOverrides({ code: record.code, record: null });
      } else {
        const overrides = readPreference(storageKey, {});
        overrides[record.code] = null;
        localStorage.setItem(storageKey, JSON.stringify(overrides));
      }
    } catch {
      if (deleting === record) {
        $("#catalog-delete-message").textContent = flightText("Could not save changes in this browser.");
      }
      return;
    } finally {
      event.submitter.disabled = false;
    }
    const index = filtered.findIndex(item => item.code === record.code);
    render();
    if (deleting !== record || !deleteDialog.open) return;
    deleting = null;
    deleteDialog.close();
    focusRecord(filtered[Math.min(index, filtered.length - 1)]?.code ?? "");
  });

  $("#catalog-record").addEventListener("click", () => openEntry(null));
  $("#catalog-filters").addEventListener("submit", event => {
    event.preventDefault();
    applied = { query: query.value, capping, expiration };
    picker.close();
    showFirstPage();
  });
  $("#reset-catalog-filters").addEventListener("click", () => {
    query.value = capping = expiration = "";
    expirationControl?.write("");
    if (clearExpiration) clearExpiration.hidden = true;
    if (cappingButton) cappingButton.textContent = flightText(cappingOptions[capping]);
    query.focus();
  });
  exportButton.addEventListener("click", () => downloadWorkspaceCsv(kind + ".csv", [
    labels.map(label => flightText(label)),
    ...filtered.map(record => headers.map(header => displayValue(record, header.dataset.field))),
  ]));
  const resizeObserver = new ResizeObserver(updateScrollHint);
  resizeObserver.observe(viewport);
  resizeObserver.observe(table);
  window.addEventListener("storage", event => { if (event.key === storageKey) render(); });
  async function loadBanners() {
    const error = $("#banner-storage-error");
    try {
      savedBanners = await bannerOverrides();
      error.hidden = true;
      $("#catalog-record").disabled = false;
      render();
    } catch {
      error.hidden = false;
    }
  }
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      if (isBanners) loadBanners();
      else render();
    }
  });
  setupFlightWorkspace(picker, {
    title: title + " | Popular Travels & Tours",
    onLanguageChange() {
      bannerDate?.translate();
      render();
    },
  });
  if (isBanners) loadBanners();
})();
