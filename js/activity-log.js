"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const backend = new URLSearchParams(location.search).get("view") === "backend";
  const view = backend ? "backend" : "search-engine";
  const title = backend ? "Backend" : "Search Engine";
  document.body.dataset.activityView = view;
  $("#log-title").textContent = $("#log-crumb").textContent = title;
  $("#log-scope").textContent = backend
    ? "Demo reservation events in this tab."
    : "Flight searches run in this tab.";

  const query = $("#log-query");
  const filter = $("#log-filter");
  const form = $("#log-filters");
  const count = $("#log-count");
  const empty = $("#log-empty");
  const reset = $("#log-reset");
  const results = $("#log-results");
  const rows = $("#log-rows");
  const tripLabels = { one: "One way", round: "Round trip", multi: "Multi-city" };
  const choices = backend
    ? ["All actions", "Booked", "Ticketed", "Cancelled", "Split"]
    : ["All results", "Flights found", "No flights found"];
  for (const [index, label] of choices.entries()) {
    const option = flightElement("option", label);
    option.value = index ? label : "";
    option.setAttribute("data-i18n", "");
    filter.append(option);
  }
  const headings = backend
    ? ["Date and time", "Action", "PNR", "Route"]
    : ["Date and time", "Route", "Trip type", "Departure", "Results"];
  for (const [index, heading] of headings.entries()) {
    const cell = flightElement("th", heading);
    cell.scope = "col";
    if (index === 0) cell.setAttribute("aria-sort", "descending");
    cell.setAttribute("data-i18n", "");
    $("#log-head").append(cell);
  }

  function backendEntries() {
    return listBookings().flatMap(record => {
      const route = activityRoute(record.request);
      return bookingHistory(record).map(({ at, action }) => ({ at, action, route, reference: record.reference }));
    });
  }

  function render() {
    const entries = (backend ? backendEntries() : readSearchActivity()).sort((first, second) => second.at - first.at);
    const dateTime = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "short" });
    const date = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeZone: "UTC" });
    const terms = query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const matches = [];

    for (const entry of entries) {
      const category = backend ? entry.action : entry.results ? "Flights found" : "No flights found";
      if (filter.value && filter.value !== category) continue;
      const timestamp = dateTime.format(entry.at);
      const cells = backend
        ? [timestamp, flightText(category), entry.reference, entry.route]
        : [timestamp, entry.route, flightText(tripLabels[entry.trip]), date.format(new Date(entry.departure)), String(entry.results)];
      const searchable = [...cells, flightText(category)].join(" ").toLocaleLowerCase();
      if (!terms.every(term => searchable.includes(term))) continue;

      const row = document.createElement("tr");
      for (const [index, value] of cells.entries()) {
        const cell = flightElement("td", value);
        if (backend && index === 2) {
          const link = flightElement("a", value);
          link.href = bookingUrl(entry.reference);
          cell.replaceChildren(link);
        }
        row.append(cell);
      }
      matches.push(row);
    }
    rows.replaceChildren(...matches);
    results.hidden = !matches.length;
    empty.hidden = Boolean(matches.length);
    empty.textContent = entries.length ? flightText("No matching activity.") : flightText("No activity in this tab yet.");
    count.textContent = flightText(matches.length === 1 ? "{count} entry" : "{count} entries", { count: matches.length });
    reset.disabled = !query.value && !filter.value;
  }

  form.addEventListener("submit", event => event.preventDefault());
  query.addEventListener("input", render);
  filter.addEventListener("change", render);
  reset.addEventListener("click", () => { form.reset(); render(); query.focus(); });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });

  setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: title + " | Popular Travels & Tours",
    onLanguageChange: render,
  });
})();
