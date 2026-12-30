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
  const dates = $("#log-dates");
  const download = $("#log-download");
  const pageSize = $("#log-page-size");
  const previous = $("#log-prev");
  const next = $("#log-next");
  const tripLabels = { one: "One way", round: "Round trip", multi: "Multi-city" };
  const choices = backend
    ? ["All levels", "Info", "Warning"]
    : ["All results", "Flights found", "No flights found"];
  const headings = backend
    ? ["Severity", "Datetime", "Env", "Message", "#"]
    : ["Date and time", "Route", "Trip type", "Departure", "Results"];
  const dateKey = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" });
  const sampleSearches = ["15:36:22", "15:20:43", "12:54:44", "12:38:34"].map(time => ({
    at: Date.parse(`2026-12-30T${time}`),
    route: "FCO → DAC → FCO",
    trip: "round",
    departure: "2026-12-31",
    results: 40,
  }));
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
  ].map(([number, time, severity, message, fields]) => ({
    at: Date.parse(`2026-12-30T${time}`),
    timestamp: `2026-12-30 ${time}`,
    severity, env: "production", message, fields, number,
  }));
  const timeKey = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  let page = 1;
  let activeDay = "";
  let applied = readFilters();
  let matches = [];
  let refreshTimer;

  for (const [index, label] of choices.entries()) {
    const option = flightElement("option", label);
    option.value = index ? label : "";
    option.setAttribute("data-i18n", "");
    filter.append(option);
  }
  for (const [index, heading] of headings.entries()) {
    const cell = flightElement("th", heading);
    cell.scope = "col";
    if (index === (backend ? 1 : 0)) cell.setAttribute("aria-sort", "descending");
    cell.setAttribute("data-i18n", "");
    $("#log-head").append(cell);
  }

  function readFilters() {
    return {
      terms: [...query.value.matchAll(/"([^"]+)"|[^\s"]+/g)].map(match => (match[1] ?? match[0]).toLocaleLowerCase()),
      category: filter.value,
      days: Number(days.value),
      from: from.value,
      to: to.value,
    };
  }

  function backendEntries() {
    const bookings = listBookings().flatMap(record => {
      const route = activityRoute(record.request);
      return bookingHistory(record).map(({ at, action }) => ({
        at, action, route, reference: record.reference, severity: "Info", env: "demo",
      }));
    });
    return [...sampleBackend, ...bookings];
  }

  function backendMessage(entry) {
    return entry.message ?? [flightText(entry.action), entry.reference, entry.route].filter(Boolean).join(" · ");
  }

  function renderDates(dayCounts, format) {
    const total = [...dayCounts.values()].reduce((sum, value) => sum + value, 0);
    const buttons = ["", ...dayCounts.keys()].map(day => {
      const button = flightElement("button", "", "role-list-choice");
      const label = day ? format.format(new Date(`${day}T12:00:00`)) : flightText("All dates");
      button.type = "button";
      button.dataset.day = day;
      if (day ? day === activeDay : !applied.days) button.setAttribute("aria-current", "true");
      button.append(flightElement("span", label),
        flightElement("span", String(day ? dayCounts.get(day) : total), "role-count"));
      return button;
    });
    const focusedDay = dates.contains(document.activeElement) ? document.activeElement.dataset.day : undefined;
    dates.replaceChildren(...buttons);
    buttons.find(button => focusedDay !== undefined && button.dataset.day === focusedDay)?.focus({ preventScroll: true });
  }

  function dateWindow(latestDay) {
    if (!applied.days || !latestDay) return null;
    const firstDate = new Date(`${latestDay}T12:00:00`);
    firstDate.setDate(firstDate.getDate() - applied.days + 1);
    return { first: dateKey.format(firstDate), last: latestDay };
  }

  function render() {
    const recorded = (backend ? backendEntries() : readSearchActivity()).filter(entry => Number.isFinite(entry?.at));
    const showSample = !backend && !recorded.length;
    const entries = (showSample ? sampleSearches : recorded).sort((first, second) => second.at - first.at);
    $("#log-scope").textContent = flightText(backend ? "Sample backend entries and reservation events from this tab."
      : showSample ? "Sample flight search activity." : "Flight searches run in this tab.");
    const dateTime = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "medium" });
    const date = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeZone: "UTC" });
    const dayCounts = new Map();
    for (const entry of entries) {
      const key = dateKey.format(entry.at);
      dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }
    renderDates(dayCounts, new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium" }));
    const range = dateWindow(activeDay || dayCounts.keys().next().value);
    matches = [];
    for (const entry of entries) {
      const category = backend ? entry.severity : entry.results ? "Flights found" : "No flights found";
      if (applied.category && applied.category !== category) continue;
      const day = dateKey.format(entry.at);
      if (range && (day < range.first || day > range.last)) continue;
      const time = timeKey.format(entry.at);
      if ((applied.from && time < applied.from) || (applied.to && time > applied.to)) continue;
      const timestamp = entry.timestamp ?? dateTime.format(entry.at);
      const fieldCount = entry.fields ? flightText("{count} fields", { count: entry.fields }) : "";
      const cells = backend
        ? [flightText(category), timestamp, entry.env, [backendMessage(entry), fieldCount].filter(Boolean).join(" · "), entry.number ?? "—"]
        : [timestamp, entry.route, flightText(tripLabels[entry.trip]), date.format(new Date(entry.departure)), String(entry.results)];
      const text = [...cells, flightText(category)].join(" ").toLocaleLowerCase();
      if (applied.terms.every(term => text.includes(term))) matches.push({ cells, category, entry, fieldCount });
    }

    empty.textContent = entries.length ? flightText("No matching activity.") : flightText("No activity in this tab yet.");
    renderPage();
  }

  function buildRow({ cells, category, entry, fieldCount }) {
    const row = document.createElement("tr");
    for (const [index, value] of cells.entries()) {
      const cell = flightElement("td", value);
      if (backend && index === 3) {
        if (entry.reference) {
          const link = flightElement("a", value);
          link.href = bookingUrl(entry.reference);
          cell.replaceChildren(link);
        } else if (fieldCount) {
          cell.textContent = entry.message;
          cell.append(flightElement("span", ` · ${fieldCount}`, "log-field-count"));
        }
      }
      if (index === (backend ? 0 : 4)) {
        const badge = flightElement("span", value, "log-badge");
        if (category === "Flights found") badge.dataset.tone = "positive";
        if (category === "No flights found") badge.dataset.tone = "negative";
        if (category === "Warning") badge.dataset.tone = "warning";
        cell.replaceChildren(badge);
      }
      row.append(cell);
    }
    return row;
  }

  function renderPage() {
    const size = Number(pageSize.value);
    const totalPages = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, totalPages);
    const start = (page - 1) * size;
    const end = Math.min(start + size, matches.length);
    rows.replaceChildren(...matches.slice(start, end).map(buildRow));
    results.hidden = !matches.length;
    empty.hidden = Boolean(matches.length);
    download.disabled = !matches.length;
    $("#log-pages").hidden = totalPages <= 1;
    previous.disabled = page === 1;
    next.disabled = page === totalPages;
    $("#log-page").textContent = flightText("Page {page} of {total}", { page, total: totalPages });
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

  function changePage(offset) {
    page += offset;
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
  dates.addEventListener("click", event => {
    const button = event.target.closest("[data-day]");
    if (!button) return;
    activeDay = button.dataset.day;
    days.value = activeDay ? "1" : "0";
    applied.days = Number(days.value);
    page = 1;
    render();
    results.scrollTop = 0;
  });
  reset.addEventListener("click", () => {
    query.value = filter.value = from.value = to.value = "";
    days.value = "0";
    applyFilters();
    query.focus({ preventScroll: true });
  });
  previous.addEventListener("click", () => changePage(-1));
  next.addEventListener("click", () => changePage(1));
  pageSize.addEventListener("change", () => { page = 1; changePage(0); });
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

  setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: title + " | Popular Travels & Tours",
    onLanguageChange() {
      query.placeholder = flightText("Search by keyword or exact phrase…");
      render();
    },
  });
})();
