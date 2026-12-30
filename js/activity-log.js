"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const backend = new URLSearchParams(location.search).get("view") === "backend";
  const view = backend ? "backend" : "search-engine";
  const title = backend ? "Backend Log" : "Search Engine Log";
  document.body.dataset.activityView = view;
  $("#log-title").textContent = title;
  $("#log-crumb").textContent = backend ? "Backend" : "Search Engine";

  const form = $("#log-filters");
  const query = $("#log-query");
  const filter = $("#log-filter");
  const days = $("#log-days");
  const from = $("#log-from");
  const to = $("#log-to");
  const count = $("#log-count");
  const empty = $("#log-empty");
  const reset = $("#log-reset");
  const results = $("#log-results");
  const rows = $("#log-rows");
  const files = $("#log-files");
  const fileOrder = $("#log-file-order");
  const download = $("#log-download");
  const pageSize = $("#log-page-size");
  const pagination = $("#log-pages");
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const filterButton = $("#log-filter-picker");
  const daysButton = $("#log-days-picker");
  const choices = ["All levels", "Emergency", "Alert", "Critical", "Error", "Warning", "Notice", "Info", "Debug"];
  const headings = ["Severity", "Datetime", "Env", "Message", "#"];
  const dateKey = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" });
  const backendFileSizes = ["171.3 KB", "1.06 MB", "1.11 MB", "1.25 MB", "782.9 KB", "1.13 MB", "881.3 KB", "739.5 KB"];
  const searchFileSizes = [
    "1.27 MB", "4.95 MB", "3.28 MB", "3.94 MB", "3.28 MB", "950.8 KB", "2.68 MB", "5.35 MB",
    "2.96 MB", "2.61 MB", "1.73 MB", "1.30 MB", "1.43 MB", "1.65 MB", "694.31 MB", "2.61 MB",
    "3.46 MB", "2.94 MB", "4.01 MB", "2.09 MB", "1.99 MB", "2.88 MB",
  ];
  const fileSizes = new Map((backend ? backendFileSizes : searchFileSizes).map((size, index) =>
    [`2026-12-${String(30 - index).padStart(2, "0")}`, size]));
  const fileOrders = ["Newest first", "Oldest first"];
  const logDayLimit = 15;
  const sampleSearches = [
    [3859, "10:38:49", "Filter execution", 4],
    [3858, "10:38:47", "Filter execution", 4],
    [3857, "10:38:45", "Filter execution", 4],
    [3856, "10:38:44", "Filter execution", 4],
    [3855, "10:38:41", "Amadeus calendar timing", 5],
    [3854, "10:38:41", "Calendar fan-out settled", 5],
    [3853, "10:38:39", "Filter execution", 4],
    [3852, "10:38:37", "Provider response", 4],
    [3851, "10:38:37", "Fan-out settled", 11],
    [3850, "10:38:37", "Sorting started", 1],
    [3849, "10:38:37", "Sorting completed", 1],
    [3848, "10:38:37", "Search job completed", 16],
    [3847, "10:38:36", "Filter execution", 4],
    [3846, "10:38:34", "GDS exchanges archived", 7],
    [3845, "10:38:32", "Amadeus timing", 5],
    [3844, "10:38:32", "Provider response", 4],
    [3843, "10:38:32", "Fan-out settled", 11],
    [3842, "10:38:32", "Sorting started", 1],
    [3841, "10:38:32", "Sorting completed", 1],
    [3840, "10:38:32", "Search job completed", 16],
    [3839, "10:38:32", "GDS exchanges archived", 7],
  ].map(([number, time, message, fields]) => sampleLogEntry(number, time, "Info", message, fields));
  const tkTiming = {
    key: "tk-timing",
    at: Date.parse("2026-12-30T00:00:00"),
    timestamp: "2026-12-30",
    time: null,
    severity: "Info",
    env: "production",
    message: "TK timing",
    details: { provider: "TK", api_s: 1.202, parse_s: 0.0019 },
    extra: {
      requestId: "cebb2898-dbac-4057-a0f1-762e96ad9399",
      journeyId: "81b020d8-3a02-4bac-84bb-77dc0fda31fe",
    },
  };
  const idleTimeout = "[auth.idle_timeout] session ended after inactivity";
  const invoiceFailed = "invoice.ptt_v2.call_failed";
  const sampleBackend = [
    [327, "10:38:07", "Info", "ndc_offer_item_pax.cache_write", 5],
    [326, "10:38:07", "Info", "ndc_priced_pax.cache_write", 5],
    [325, "10:38:00", "Info", idleTimeout, 6],
    [324, "10:37:40", "Warning", "client.error", 6],
    [323, "10:37:26", "Info", "ndc_offer_item_pax.cache_write", 5],
    [322, "10:37:26", "Info", "ndc_priced_pax.cache_write", 5],
    [321, "10:37:08", "Warning", "auth.device.suspicious_detected", 25],
    [320, "10:37:08", "Warning", "auth.login.suspicious_device", 12],
    [319, "10:37:06", "Warning", "auth.device.suspicious_detected", 25],
    [318, "10:37:06", "Warning", "auth.login.suspicious_device", 12],
    [317, "10:36:18", "Info", idleTimeout, 6],
    [316, "10:35:12", "Warning", invoiceFailed, 9],
    [315, "10:34:24", "Warning", invoiceFailed, 8],
    [314, "10:34:07", "Info", "auth.device.registered", 3],
    [313, "10:32:44", "Info", idleTimeout, 6],
    [312, "10:32:29", "Info", idleTimeout, 6],
    [311, "10:31:37", "Warning", invoiceFailed, 8],
    [310, "10:31:36", "Info", idleTimeout, 6],
    [309, "10:30:42", "Info", "invoice.create.completed", 16],
    [308, "10:30:29", "Warning", invoiceFailed, 9],
    [307, "10:30:08", "Warning", "auth.login.failed", 14],
  ].map(([number, time, severity, message, fields]) => sampleLogEntry(number, time, severity, message, fields));
  const timeKey = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  let page = 1;
  let activeDay = "";
  let sortFiles = fileOrders[0];
  let applied = readFilters();
  let matches = [];
  let refreshTimer;
  let openDisclosure;

  for (const [index, label] of choices.entries()) {
    const option = flightElement("option", label);
    option.value = index ? label : "";
    option.setAttribute("data-i18n", "");
    filter.append(option);
  }
  for (const [index, heading] of headings.entries()) {
    const cell = flightElement("th", heading);
    cell.scope = "col";
    if (index === 1) cell.setAttribute("aria-sort", "descending");
    cell.setAttribute("data-i18n", "");
    $("#log-head").append(cell);
  }

  function updatePickerLabels() {
    filterButton.textContent = filter.selectedOptions[0].textContent;
    daysButton.textContent = days.selectedOptions[0].textContent;
    fileOrder.textContent = flightText(sortFiles);
    $("#log-from-value").textContent = from.value || flightText("Any time");
    $("#log-to-value").textContent = to.value || flightText("Any time");
  }

  function bindOptions(button, select, title) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      const options = Array.from(select.options, ({ value, textContent }) => ({ value, label: textContent }));
      picker.preferences(button, flightText(title), options, select.value, value => {
        select.value = value;
        updatePickerLabels();
        select.dispatchEvent(new Event("input", { bubbles: true }));
        picker.close(true);
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }

  bindOptions(filterButton, filter, "Filter activity");
  bindOptions(daysButton, days, "Days");
  fileOrder.addEventListener("click", () => {
    if (picker.anchor === fileOrder) {
      picker.close(true);
      return;
    }
    const options = fileOrders.map(value => ({ value, label: flightText(value) }));
    picker.preferences(fileOrder, flightText("Log file order"), options, sortFiles, value => {
      sortFiles = value;
      updatePickerLabels();
      picker.close(true);
      render();
    });
    picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });

  function timeOptions(name, label, limit, selected) {
    const field = flightElement("fieldset", "", "log-time-field");
    const list = flightElement("div", "", "log-time-options");
    field.append(flightElement("legend", flightText(label)), list);
    for (let index = 0; index < limit; index++) {
      const value = String(index).padStart(2, "0");
      const option = flightElement("label", "", "log-time-option");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = name;
      radio.value = value;
      radio.checked = value === selected;
      radio.className = "visually-hidden";
      option.append(radio, flightElement("span", value));
      list.append(option);
    }
    return field;
  }

  function bindTimePicker(button, input, title, initial) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      const [hour, minute] = (input.value || initial).split(":");
      const content = flightElement("form", "", "log-time-picker");
      const fields = flightElement("div", "", "log-time-fields");
      fields.append(timeOptions("hour", "Hour", 24, hour), timeOptions("minute", "Minute", 60, minute));
      const actions = flightElement("div", "", "log-time-actions");
      const clear = flightElement("button", flightText("Clear time"), "payment-export");
      clear.type = "button";
      clear.disabled = !input.value;
      const set = flightElement("button", flightText("Set time"), "yellow-action");
      set.type = "submit";
      actions.append(clear, set);
      content.append(fields, actions);

      function commit(value) {
        input.value = value;
        updatePickerLabels();
        input.dispatchEvent(new Event("input", { bubbles: true }));
        picker.close(true);
      }

      clear.addEventListener("click", () => commit(""));
      content.addEventListener("submit", event => {
        event.preventDefault();
        const selected = new FormData(content);
        commit(`${selected.get("hour")}:${selected.get("minute")}`);
      });
      picker.show(button, "log-time", flightText(title), content);
      for (const list of fields.querySelectorAll(".log-time-options")) {
        list.scrollTop = list.querySelector(":checked").parentElement.offsetTop;
      }
      content.querySelector(":checked").focus({ preventScroll: true });
    });
  }

  bindTimePicker($("#log-from-picker"), from, "From time", "00:00");
  bindTimePicker($("#log-to-picker"), to, "To time", "23:59");

  function readFilters() {
    return {
      terms: [...query.value.matchAll(/"([^"]+)"|[^\s"]+/g)].map(match => (match[1] ?? match[0]).toLocaleLowerCase()),
      category: filter.value,
      days: Number(days.value),
      from: from.value,
      to: to.value,
    };
  }

  function sampleLogEntry(number, time, severity, message, fields) {
    return {
      at: Date.parse(`2026-12-30T${time}`),
      timestamp: `2026-12-30 ${time}`,
      severity, env: "production", message, fields, number,
    };
  }

  function backendEntries() {
    const bookings = listBookings().flatMap(record => {
      const route = activityRoute(record.request);
      return bookingHistory(record).map(({ at, action }, index) => ({
        at, action, route, reference: record.reference, severity: "Info", env: "demo",
        key: `booking-${record.reference}-${index}`,
      }));
    });
    return [...sampleBackend, ...bookings];
  }

  function renderFiles(dayCounts, cutoff) {
    const dates = [...new Set([...fileSizes.keys(), ...dayCounts.keys()])].filter(day => day >= cutoff).sort();
    if (sortFiles === fileOrders[0]) dates.reverse();
    const format = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium" });
    const buttons = dates.map(day => {
      const size = fileSizes.get(day);
      const label = size ? `laravel-${day}.log` : format.format(new Date(`${day}T12:00:00`));
      const button = flightElement("button", "", "log-file");
      button.type = "button";
      button.dataset.day = day;
      if (day === activeDay) button.setAttribute("aria-current", "true");
      button.append(flightElement("span", label, "log-file-name"),
        flightElement("span", size ?? String(dayCounts.get(day)), "log-file-size"));
      return button;
    });
    const focusedDay = files.contains(document.activeElement) ? document.activeElement.dataset.day : undefined;
    files.replaceChildren(...buttons);
    if (focusedDay) buttons.find(button => button.dataset.day === focusedDay)?.focus({ preventScroll: true });
  }

  function firstDayOfRange(lastDay, length) {
    const firstDate = new Date(`${lastDay}T12:00:00`);
    firstDate.setDate(firstDate.getDate() - length + 1);
    return dateKey.format(firstDate);
  }

  function render() {
    const entries = [tkTiming, ...(backend ? backendEntries() : sampleSearches)]
      .filter(entry => Number.isFinite(entry.at))
      .sort((first, second) => {
        if (first.time === null || second.time === null) {
          const byDay = dateKey.format(second.at).localeCompare(dateKey.format(first.at));
          // Put date-only entries at the top of their day without assigning a time.
          return byDay || Number(second.time === null) - Number(first.time === null);
        }
        return second.at - first.at;
      });
    $("#log-scope").textContent = flightText(backend ? "Sample backend entries and reservation events from this tab."
      : "Sample search engine entries.");
    const dateTime = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "medium" });
    const newestFile = fileSizes.keys().next().value;
    const newestEntry = entries.length ? dateKey.format(entries[0].at) : newestFile;
    const latestDay = newestEntry > newestFile ? newestEntry : newestFile;
    const cutoff = firstDayOfRange(latestDay, logDayLimit);
    if (activeDay && activeDay < cutoff) activeDay = latestDay;
    const dayCounts = new Map();
    for (const entry of entries) {
      const day = dateKey.format(entry.at);
      if (day >= cutoff) dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
    }
    renderFiles(dayCounts, cutoff);
    const lastDay = activeDay || latestDay;
    const firstDay = applied.days ? firstDayOfRange(lastDay, applied.days) : cutoff;
    matches = [];
    for (const entry of entries) {
      const category = entry.severity;
      if (applied.category && applied.category !== category) continue;
      const day = dateKey.format(entry.at);
      if (day < cutoff || day < firstDay || day > lastDay) continue;
      if (applied.from || applied.to) {
        if (entry.time === null) continue;
        const time = timeKey.format(entry.at);
        if ((applied.from && time < applied.from) || (applied.to && time > applied.to)) continue;
      }
      const timestamp = entry.timestamp ?? dateTime.format(entry.at);
      const message = entry.message ?? [flightText(entry.action), entry.reference, entry.route].filter(Boolean).join(" · ");
      const fields = entry.details ? Object.keys(entry.details).length : entry.fields;
      const fieldCount = fields ? flightText(fields === 1 ? "{count} field" : "{count} fields", { count: fields }) : "";
      const cells = [flightText(category), timestamp, entry.env, [message, fieldCount].filter(Boolean).join(" · "), entry.number ?? "—"];
      const text = [...cells, ...Object.values(entry.details ?? {}), ...Object.values(entry.extra ?? {})].join(" ").toLocaleLowerCase();
      if (applied.terms.every(term => text.includes(term))) matches.push({ cells, category, entry, fieldCount });
    }

    empty.textContent = activeDay && fileSizes.has(activeDay) && !dayCounts.has(activeDay) && applied.days === 1
      ? flightText("No sample entries are available for this file.")
      : flightText(entries.length ? "No matching activity." : "No activity in this tab yet.");
    renderPage();
  }

  function logDetails(match, rawOpen) {
    const { entry, cells } = match;
    const message = entry.message ?? cells[3];
    const record = { severity: entry.severity, datetime: entry.timestamp ?? new Date(entry.at).toISOString(), env: entry.env, message };
    if (entry.number != null) record.number = entry.number;
    const primary = entry.details ?? record;
    const extra = entry.extra ?? (entry.reference
      ? { reference: entry.reference, route: entry.route }
      : { field_count: entry.fields });
    const rawText = JSON.stringify({ ...record, ...entry.details, ...extra }, null, 2);
    const panel = flightElement("div", "", "log-detail");
    const header = flightElement("header", "", "log-detail-heading");
    const title = flightElement("strong", message);
    const actions = flightElement("div", "", "log-detail-actions");
    const raw = flightElement("button", flightText("Raw"));
    const copy = flightElement("button", flightText("Copy"));
    raw.type = copy.type = "button";
    actions.append(raw, copy);
    header.append(title, actions);
    const description = flightElement("div", "", "log-detail-fields");

    for (const [group, fields] of [["", primary], ["Extra", extra]]) {
      if (group) description.append(flightElement("h3", flightText(group)));
      const list = flightElement("dl", "");
      for (const [key, value] of Object.entries(fields)) {
        if (value == null || value === "") continue;
        const field = flightElement("div", "", "log-detail-field");
        field.append(flightElement("dt", key), flightElement("dd", String(value)));
        list.append(field);
      }
      description.append(list);
    }
    const code = flightElement("pre", rawText, "log-detail-raw");
    code.tabIndex = 0;
    const status = flightElement("p", "", "log-copy-status");
    status.setAttribute("role", "status");
    panel.append(header, description, code, status);

    function showRaw(show) {
      raw.setAttribute("aria-pressed", String(show));
      code.hidden = !show;
      description.hidden = show;
      if (openDisclosure?.panel === panel) openDisclosure.raw = show;
    }

    showRaw(rawOpen);
    raw.addEventListener("click", () => showRaw(code.hidden));
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(rawText);
        status.textContent = flightText("Log entry copied.");
      } catch {
        showRaw(true);
        status.textContent = flightText("Copy unavailable. Select and copy the raw entry.");
      }
    });
    return panel;
  }

  function setLogDetails(disclosure, expanded) {
    disclosure.row.classList.toggle("is-expanded", expanded);
    disclosure.button.setAttribute("aria-expanded", String(expanded));
    disclosure.details.hidden = !expanded;
    if (expanded && !disclosure.panel) {
      disclosure.panel = logDetails(disclosure.match, disclosure.raw);
      disclosure.detailCell.append(disclosure.panel);
    }
  }

  function buildRows(match, previousDisclosure) {
    const { cells, category, entry, fieldCount } = match;
    const key = entry.key ?? `entry-${entry.number}`;
    const row = flightElement("tr", "", "log-item");
    const details = flightElement("tr", "", "log-detail-row");
    details.id = `log-details-${key}`;
    const detailCell = flightElement("td", "");
    detailCell.colSpan = headings.length;
    details.append(detailCell);
    const button = flightElement("button", cells[1], "log-detail-toggle");
    button.type = "button";
    button.setAttribute("aria-label", flightText("Log entry details, {datetime}", { datetime: cells[1] }));
    button.setAttribute("aria-controls", details.id);
    for (const [index, value] of cells.entries()) {
      const cell = flightElement("td", value);
      if (index === 1) cell.replaceChildren(button);
      if (index === 3) {
        if (entry.reference) {
          const link = flightElement("a", value);
          link.href = bookingUrl(entry.reference);
          cell.replaceChildren(link);
        } else if (fieldCount) {
          cell.textContent = entry.message;
          cell.append(flightElement("span", ` · ${fieldCount}`, "log-field-count"));
        }
      }
      if (index === 0) {
        const badge = flightElement("span", value, "log-badge");
        if (category === "Warning") badge.dataset.tone = "warning";
        cell.replaceChildren(badge);
      }
      row.append(cell);
    }
    const expanded = previousDisclosure?.key === key;
    const disclosure = { key, match, row, button, details, detailCell, raw: expanded && previousDisclosure.raw };
    if (expanded) openDisclosure = disclosure;
    setLogDetails(disclosure, expanded);
    button.addEventListener("click", () => {
      const opening = openDisclosure !== disclosure;
      if (openDisclosure) setLogDetails(openDisclosure, false);
      openDisclosure = opening ? disclosure : undefined;
      if (opening) setLogDetails(disclosure, true);
    });
    row.addEventListener("click", event => {
      if (!event.target.closest("a, button")) button.click();
    });
    return [row, details];
  }

  function renderPage() {
    const size = Number(pageSize.value);
    const totalPages = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, totalPages);
    const start = (page - 1) * size;
    const end = Math.min(start + size, matches.length);
    const previousDisclosure = openDisclosure;
    openDisclosure = undefined;
    rows.replaceChildren(...matches.slice(start, end).flatMap(match => buildRows(match, previousDisclosure)));
    results.hidden = !matches.length;
    empty.hidden = Boolean(matches.length);
    download.disabled = !matches.length;
    renderPaymentPages(pagination, page, totalPages, changePage);
    count.textContent = flightText("Showing {first}–{last} of {total}", { first: matches.length ? start + 1 : 0, last: end, total: matches.length });
    reset.disabled = !query.value && !filter.value && !Number(days.value) && !from.value && !to.value;
  }

  function applyFilters() {
    applied = readFilters();
    if (!applied.days) activeDay = "";
    page = 1;
    render();
    results.scrollTop = 0;
  }

  function changePage(target) {
    page = target;
    renderPage();
    results.scrollTop = 0;
  }

  function csvCell(value) {
    const text = String(value);
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }

  form.addEventListener("submit", event => { event.preventDefault(); applyFilters(); });
  form.addEventListener("input", () => {
    reset.disabled = !query.value && !filter.value && !Number(days.value) && !from.value && !to.value;
  });
  files.addEventListener("click", event => {
    const button = event.target.closest("[data-day]");
    if (!button) return;
    activeDay = button.dataset.day;
    days.value = "1";
    applied.days = 1;
    updatePickerLabels();
    page = 1;
    render();
    results.scrollTop = 0;
  });
  reset.addEventListener("click", () => {
    query.value = filter.value = from.value = to.value = "";
    days.value = "0";
    updatePickerLabels();
    applyFilters();
    query.focus({ preventScroll: true });
  });
  pageSize.addEventListener("change", () => changePage(1));
  $("#log-refresh").addEventListener("click", render);
  $("#log-auto-refresh").addEventListener("change", event => {
    clearInterval(refreshTimer);
    if (event.currentTarget.checked) refreshTimer = setInterval(render, 15_000);
  });
  download.addEventListener("click", () => {
    const csv = [headings.map(heading => flightText(heading)), ...matches.map(match => match.cells)]
      .map(row => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${view}-activity.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });

  setupFlightWorkspace(picker, {
    title: title + " | Popular Travels & Tours",
    onLanguageChange() {
      query.placeholder = flightText("Search by keyword or exact phrase…");
      updatePickerLabels();
      render();
    },
  });
})();
