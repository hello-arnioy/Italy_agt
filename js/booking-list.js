"use strict";

// Returns a map of each duplicated booking to the number of its group: same passengers, route and dates.
function findDuplicateBookings(records) {
  const groups = new Map();
  for (const record of records) {
    if (["Cancelled", "Voided", "Refunded"].includes(record.status)) continue;
    const travelers = record.passengers.map(({ given, surname }) =>
      [given, surname].map(name => (name ?? "").normalize().trim().replace(/\s+/g, " ").toLowerCase()).join(" ").trim()
    ).sort();
    if (!travelers.length || travelers.includes("")) continue;
    const { trip, legs, returnDate } = record.request;
    const key = JSON.stringify([travelers, trip, legs.map(({ from, to, date }) => [from, to, date]), returnDate || ""]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  return new Map([...groups.values()].filter(group => group.length > 1)
    .flatMap((group, index) => group.map(record => [record, index])));
}

function setupBookingList(unavailable, picker, duplicates) {
  const $ = selector => document.querySelector(selector);
  const form = $("#booking-list-search");
  const query = $("#booking-query");
  const params = new URLSearchParams(location.search);
  const scopeLabel = $("#booking-dashboard-filter");
  const clearScope = $("#clear-booking-dashboard-filter");
  let scope = params.get("scope");
  if (!Object.hasOwn(BOOKING_DASHBOARD_FILTERS, scope) && (scope !== "duplicates" || duplicates)) scope = "";
  let duplicateGroups = new Map();
  query.value = params.get("q") ?? "";
  const gdsOptions = ["Amadeus", "Farelogix", "TKConnect", "Flydubai", "AirArabia"];
  const gdsByCode = new Map(gdsOptions.map(name => [name.toLowerCase(), name]));
  gdsByCode.set("1a", "Amadeus");
  function bookingGds(record) {
    return gdsByCode.get(String(record.gds ?? "").toLowerCase().replace(/\s+/g, ""));
  }
  const filters = {
    status: { anchor: $("#booking-status-filter"), title: "Flight Status", all: "Flight status (all)", options: ["Booked", "Ticketed", "Cancelled", "Voided", "Refunded", "Reissued"], selected: new Set() },
    gds: { anchor: $("#booking-gds-filter"), title: "GDS", all: "GDS (all)", options: gdsOptions, selected: new Set() },
    size: { anchor: $("#booking-page-size"), title: "Per page", options: ["10", "25", "50", "100"], value: "10" },
  };
  const rows = $("#booking-list-rows");
  const tableViewport = $("#booking-table-viewport");
  const tableHint = $("#booking-table-hint");
  const pagination = $("#booking-list-pagination");
  const reset = $("#reset-booking-search");
  const exportButton = $("#export-booking-list");
  const isoDate = value => Number.isFinite(value) ? new Date(value).toISOString().slice(0, 10) : "";
  let submittedQuery = query.value;
  const dateControl = picker.dateFilter($("#booking-date"), $("#clear-booking-date"), "Booking Date", showFirstPage);
  const sortHeaders = [...document.querySelectorAll("[data-booking-sort]")];
  const sortFields = {
    created: record => record.created,
    deadline: record => record.expires,
    departure: record => Date.parse(bookingDeparture(record)),
    // Keeps the bookings of one trip next to each other.
    duplicates: record => duplicateGroups.get(record),
  };
  // These columns look ahead: today comes first, then later dates, with past dates at the end.
  const upcomingDays = {
    deadline: record => bookingCalendarDay(record.expires),
    departure: bookingDeparture,
  };
  const quickFilters = $("#booking-quick-filters");
  const quickButtons = [...quickFilters.querySelectorAll("[data-quick-scope]")];
  quickFilters.querySelector('[data-quick-scope="duplicates"]').hidden = duplicates;
  const quickSorts = { deadlines: "deadline", departures: "departure", duplicates: "duplicates" };
  let sort = quickSorts[scope] ?? "created";
  let direction = quickSorts[scope] ? "ascending" : "descending";
  let exportRows = [];
  const missing = "—";
  const queryPlaceholder = query.placeholder;
  const compactLayout = matchMedia("(max-width: 700px), (min-width: 801px) and (max-width: 900px)");
  const title = duplicates ? "Duplicate Booking List" : "Bookings";
  let page = 1;

  $("#list-crumb").hidden = $("#retrieve-chevron").hidden = true;
  $(".breadcrumb .booking-crumb").textContent = "Workspace";
  $("#current-page").removeAttribute("data-i18n");
  $("#booking-list-title").removeAttribute("data-i18n");
  $("#booking-unavailable").hidden = !unavailable;
  $("#booking-list").hidden = false;

  function updatePlaceholder() {
    query.placeholder = flightText(compactLayout.matches ? "Search bookings" : queryPlaceholder);
  }
  compactLayout.addEventListener("change", updatePlaceholder);

  const tableObserver = new ResizeObserver(() => {
    const actionWidth = tableViewport.querySelector("th.booking-action-column").getBoundingClientRect().width;
    tableViewport.style.setProperty("--booking-action-width", actionWidth + "px");
    const horizontalOverflow = rows.childElementCount > 0 && tableViewport.scrollWidth > tableViewport.clientWidth;
    tableHint.hidden = !horizontalOverflow;
    if (horizontalOverflow) tableViewport.setAttribute("aria-describedby", tableHint.id);
    else tableViewport.removeAttribute("aria-describedby");
  });
  tableObserver.observe(tableViewport);
  tableObserver.observe(tableViewport.querySelector("table"));
  tableObserver.observe(tableViewport.querySelector("th.booking-action-column"));

  function filterOptions(filter) {
    const options = filter.options.map(value => ({ value, label: flightText(value) }));
    if (filter.all) options.unshift({ value: "", label: flightText(filter.all) });
    return options;
  }

  function openBookingFilter(filter) {
    const options = filterOptions(filter);
    const list = flightElement("div", "", "booking-filter-options");
    if (filter.selected) {
      const controls = options.map(({ value, label }) => {
        const row = flightElement("label", "", "booking-filter-option");
        const check = flightElement("input", "", "selection-box");
        check.type = "checkbox";
        row.append(check, flightElement("span", label));
        list.append(row);
        check.addEventListener("change", () => {
          if (!value) filter.selected.clear();
          else if (check.checked) filter.selected.add(value);
          else filter.selected.delete(value);
          sync();
          showFirstPage();
          picker.position();
        });
        return { check, value };
      });
      function sync() {
        for (const { check, value } of controls) {
          check.checked = value ? filter.selected.has(value) : !filter.selected.size;
        }
      }
      sync();
    } else {
      for (const { value, label } of options) {
        const row = flightElement("button", label, "booking-filter-option");
        row.type = "button";
        row.setAttribute("aria-pressed", String(filter.value === value));
        row.addEventListener("click", () => {
          picker.close(true);
          filter.value = value;
          showFirstPage();
        });
        list.append(row);
      }
    }
    picker.show(filter.anchor, "booking-filter", flightText(filter.title), list);
    (list.querySelector('input:checked, [aria-pressed="true"]') ?? list.firstElementChild).focus({ preventScroll: true });
  }

  for (const filter of Object.values(filters)) {
    filter.anchor.addEventListener("click", () => {
      if (picker.anchor === filter.anchor) {
        picker.close(true);
        return;
      }
      openBookingFilter(filter);
    });
  }

  function summarize(record) {
    const { reference, passengers, segments, request, contact } = record;
    const route = [];
    for (const { from, to } of segments?.length ? segments : request.legs) {
      if (route.at(-1) !== from) route.push(from);
      route.push(to);
    }
    const names = passengers.map(bookingPassengerName);
    const originalNames = passengers.map(person => [person.title, person.given, person.surname].filter(Boolean).join(" "));
    const tickets = passengers.flatMap(person => bookingTickets(record, person).map(ticket => ticket.number));
    const agency = record.agency || "Sky Air Travels";
    const fields = [reference, record.legacyReference, agency, record.office, record.username, contact?.email, contact?.phone, ...names, ...originalNames, ...tickets, ...route];
    return {
      record, route: route.join("–"), names, tickets,
      gds: bookingGds(record),
      fields: fields.filter(Boolean).map(value => String(value).toLowerCase()),
    };
  }

  function todayLabel(suffix, urgent) {
    const label = flightElement("span", [flightText("Today"), suffix].filter(Boolean).join(" "), "booking-today");
    label.toggleAttribute("data-urgent", urgent);
    return label;
  }

  function currentBookingPrefix() {
    return duplicates || scope === "duplicates" ? BOOKING_REGULAR_PREFIX : BOOKING_RECORD_PREFIX;
  }

  function detailsUrl(reference) {
    if (duplicates) return bookingListUrl({ view: "duplicates", ref: reference }, false);
    if (scope === "duplicates") return bookingListUrl({ scope, ref: reference }, false);
    return bookingUrl(reference);
  }

  function bookingRow(booking, date, time, today) {
    const { record, names, route, tickets } = booking;
    const reference = flightElement("a", record.reference, "booking-reference");
    reference.href = detailsUrl(record.reference);
    const passenger = flightElement("span", names[0] || missing);
    if (names.length > 1) {
      const count = names.length - 1;
      const extra = flightElement("span", "", "booking-passenger-extra");
      extra.setAttribute("aria-hidden", "true");
      extra.append(flightElement("sup", "+" + count));
      const label = flightText(count === 1 ? "{count} additional passenger" : "{count} additional passengers", { count });
      passenger.append(extra, flightElement("span", ", " + label, "visually-hidden"));
      passenger.title = names.join(", ");
    }
    const status = flightText(record.status);
    const badge = flightElement("span", record.status === "Ticketed" ? "TKT" : status, "booking-status-badge");
    badge.dataset.status = record.status;
    if (record.status === "Ticketed") {
      badge.title = status;
      badge.append(flightElement("span", " " + status, "visually-hidden"));
    }
    const localDate = new Intl.DateTimeFormat(flightLocale(), { day: "2-digit", month: "short", year: "numeric" });
    const hour = new Intl.DateTimeFormat(flightLocale(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const deadline = !record.expires ? flightElement("span", flightText("N/A"), "booking-missing")
      : bookingCalendarDay(record.expires) === today
        ? todayLabel(hour.format(record.expires), matchesDashboardFilter(record, "deadlines", today))
        : flightElement("span", localDate.format(record.expires));
    if (record.expires) deadline.title = time.format(record.expires);
    const ticket = tickets.length
      ? flightElement("span", tickets[0])
      : flightElement("span", flightText("N/A"), "booking-missing");
    if (tickets.length > 1) {
      ticket.append(flightElement("small", "+" + (tickets.length - 1), "booking-extra"));
      ticket.title = tickets.join(", ");
    }
    const total = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: record.pricing.currency });
    const departure = bookingDeparture(record);
    const departureDate = date.format(new Date(departure));
    const departureLabel = departure === today ? todayLabel("", matchesDashboardFilter(record, "departures", today))
      : flightElement("span", departureDate);
    if (departure === today) departureLabel.title = departureDate;
    const values = [date.format(record.created), reference, passenger, route, deadline,
      departureLabel, ticket, badge, total.format(record.pricing.total / 100)];
    const row = document.createElement("tr");
    for (const value of values) row.insertCell().append(value);
    const actions = row.insertCell();
    actions.className = "booking-action-column";
    const issueUrl = new URL(reference.href);
    issueUrl.searchParams.set("action", "issue");
    actions.append(bookingActionControls(record, {
      issueUrl,
      prefix: currentBookingPrefix(),
      refresh() {
        render();
        [...rows.querySelectorAll(".booking-reference")].find(link => link.textContent === record.reference)
          ?.focus({ preventScroll: true });
      },
      report(message) { $("#booking-action-feedback").textContent = flightText(message); },
    }));
    row.addEventListener("click", event => {
      if (event.defaultPrevented || event.target.closest("a, button")) return;
      const selection = window.getSelection();
      if (selection?.type === "Range" && row.contains(selection.anchorNode)) return;
      reference.click();
    });
    return row;
  }

  function pageButton(label, target, options = {}) {
    const button = flightElement("button", label);
    button.type = "button";
    button.setAttribute("aria-label", flightText(options.label ?? "Page {page}", { page: target }));
    if (options.direction) button.dataset.direction = options.direction;
    button.disabled = Boolean(options.disabled);
    if (options.current) button.setAttribute("aria-current", "page");
    button.addEventListener("click", () => {
      page = target;
      render();
      tableViewport.scrollTop = 0;
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

  function updateFilterLabels() {
    for (const filter of Object.values(filters)) {
      const title = flightText(filter.title);
      const selected = filter.selected ? [...filter.selected].map(value => flightText(value)) : [];
      const value = filter.selected ? selected.length : filter.value;
      const label = selected.length > 1
        ? title + " (" + selected.length + ")"
        : selected[0] ?? filterOptions(filter).find(option => option.value === (filter.value ?? "")).label;
      filter.anchor.textContent = label;
      filter.anchor.setAttribute("aria-label", value ? title + " · " + (selected.join(", ") || label) : label);
    }
    scopeLabel.hidden = !scope || Object.hasOwn(quickSorts, scope);
    clearScope.textContent = BOOKING_DASHBOARD_FILTERS[scope] ? flightText("Clear {filter}", { filter: flightText(BOOKING_DASHBOARD_FILTERS[scope]) }) : "";
  }

  function render() {
    $("#current-page").textContent = flightText(title);
    $("#booking-list-title").textContent = flightText(duplicates ? title : "Manage Bookings");
    dateControl.translate();
    for (const button of sortHeaders) {
      if (button.dataset.bookingSort === sort) button.closest("th").setAttribute("aria-sort", direction);
      else button.closest("th").removeAttribute("aria-sort");
    }
    tableViewport.setAttribute("aria-label", flightText(title));
    updatePlaceholder();
    const records = listBookings();
    const regularRecords = BOOKING_DEMO_PREVIEW ? listBookings(BOOKING_REGULAR_PREFIX) : records;
    duplicateGroups = findDuplicateBookings(regularRecords);
    const bookings = (duplicates ? [...duplicateGroups.keys()] : records).map(summarize);
    updateFilterLabels();

    const terms = submittedQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const compact = value => value.replace(/[^\p{L}\p{N}]/gu, "");
    const today = bookingCalendarDay(Date.now());

    const matchesFilters = booking =>
      (!dateControl.value || isoDate(booking.record.created) === dateControl.value) &&
      (!filters.status.selected.size || filters.status.selected.has(booking.record.status)) &&
      (!filters.gds.selected.size || filters.gds.selected.has(booking.gds)) &&
      terms.every(term => booking.fields.some(field =>
        field.includes(term) || (compact(term) && compact(field).includes(compact(term)))));
    const matching = bookings.filter(matchesFilters);
    const matchingDuplicates = BOOKING_DEMO_PREVIEW && !duplicates
      ? [...duplicateGroups.keys()].map(summarize).filter(matchesFilters)
      : matching.filter(({ record }) => duplicateGroups.has(record));
    const inScope = value => value === "duplicates" ? matchingDuplicates
      : matching.filter(({ record }) => matchesDashboardFilter(record, value, today));
    quickFilters.hidden = !bookings.length && !duplicateGroups.size;
    for (const button of quickButtons) {
      const { quickScope } = button.dataset;
      button.setAttribute("aria-pressed", String(quickScope === scope));
      button.querySelector(".booking-quick-count").textContent = `(${inScope(quickScope).length})`;
    }
    const filtered = inScope(scope);
    filtered.sort((a, b) => {
      const read = sortFields[sort];
      const first = read(a.record);
      const second = read(b.record);
      const hasFirst = Number.isFinite(first);
      const hasSecond = Number.isFinite(second);
      if (!hasFirst || !hasSecond) return Number(hasSecond) - Number(hasFirst);
      if (direction === "descending") return second - first;
      const day = upcomingDays[sort];
      if (!day) return first - second;
      const firstPast = day(a.record) < today;
      const secondPast = day(b.record) < today;
      if (firstPast !== secondPast) return Number(firstPast) - Number(secondPast);
      return firstPast ? second - first : first - second;
    });
    exportRows = filtered;
    exportButton.disabled = !exportRows.length;
    const perPage = Number(filters.size.value);
    const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
    page = Math.min(page, pageCount);
    const start = (page - 1) * perPage;
    const visible = filtered.slice(start, start + perPage);
    const date = new Intl.DateTimeFormat(flightLocale(), { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
    const time = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "short" });
    rows.replaceChildren(...visible.map(booking => bookingRow(booking, date, time, today)));

    $("#booking-list-empty").hidden = visible.length > 0;
    tableViewport.hidden = !visible.length;
    const duplicateView = duplicates || scope === "duplicates";
    const noBookings = !duplicateView && !bookings.length;
    $("#booking-empty-preview").hidden = $("#booking-empty-description").hidden = !noBookings;
    const emptyMessage = duplicateView && !duplicateGroups.size ? "No duplicate bookings found."
      : noBookings ? "No bookings available yet" : "No bookings match your search.";
    $("#booking-list-message").textContent = flightText(emptyMessage);
    reset.hidden = !bookings.length && !duplicateGroups.size;
    $("#booking-list-count").textContent = visible.length ? flightText("Showing {first}–{last} of {total}", {
      first: start + 1, last: start + visible.length, total: filtered.length,
    }) : flightText("0 bookings");

    pagination.hidden = pageCount < 2;
    if (pagination.hidden) {
      pagination.replaceChildren();
      return;
    }
    const buttons = [pageButton("", page - 1, { label: "Previous page", direction: "previous", disabled: page === 1 })];
    const first = Math.max(1, Math.min(page - 2, pageCount - 4));
    for (let number = first; number <= Math.min(first + 4, pageCount); number++) {
      buttons.push(pageButton(String(number), number, { current: number === page }));
    }
    buttons.push(pageButton("", page + 1, { label: "Next page", direction: "next", disabled: page === pageCount }));
    pagination.replaceChildren(...buttons);
  }

  function showFirstPage() {
    page = 1;
    render();
    tableViewport.scrollTop = 0;
  }

  function applyScope(value) {
    const wasQuick = Object.hasOwn(quickSorts, scope);
    scope = value;
    if (quickSorts[scope]) {
      sort = quickSorts[scope];
      direction = "ascending";
    } else if (wasQuick) {
      sort = "created";
      direction = "descending";
    }
    // Keep the choice when a booking is opened and the agent comes back.
    const url = new URL(location.href);
    if (scope) url.searchParams.set("scope", scope);
    else url.searchParams.delete("scope");
    history.replaceState(history.state, "", url);
    showFirstPage();
  }

  for (const button of quickButtons) {
    button.addEventListener("click", () => {
      const { quickScope } = button.dataset;
      picker.close();
      applyScope(quickScope === scope ? "" : quickScope);
    });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    submittedQuery = query.value;
    picker.close();
    showFirstPage();
  });
  const retrievalDialog = $("#pnr-retrieval");
  const retrievalForm = $("#pnr-retrieval-form");
  const retrievalInput = $("#pnr-retrieval-input");
  const retrievalGds = $("#pnr-retrieval-gds");
  const retrievalFeedback = $("#pnr-retrieval-feedback");
  retrievalGds.replaceChildren(...gdsOptions.map(name => new Option(name, name)));
  function clearRetrievalFeedback() {
    retrievalInput.removeAttribute("aria-invalid");
    retrievalGds.removeAttribute("aria-invalid");
    retrievalFeedback.textContent = "";
  }
  const retrievalButton = $("#open-pnr-retrieval");
  retrievalButton.addEventListener("click", () => {
    picker.close();
    retrievalForm.reset();
    clearRetrievalFeedback();
    retrievalInput.placeholder = flightText("Enter your PNR");
    retrievalButton.focus({ preventScroll: true });
    retrievalDialog.showModal();
  });
  retrievalForm.addEventListener("input", clearRetrievalFeedback);
  retrievalForm.addEventListener("submit", event => {
    event.preventDefault();
    const record = readBooking(retrievalInput.value, currentBookingPrefix());
    const wrongGds = Boolean(record?.gds && bookingGds(record) !== retrievalGds.value);
    if (record && !wrongGds) {
      retrievalDialog.close();
      location.assign(detailsUrl(record.reference));
      return;
    }
    const invalidField = wrongGds ? retrievalGds : retrievalInput;
    invalidField.setAttribute("aria-invalid", "true");
    retrievalFeedback.textContent = flightText(wrongGds ? "No booking found for this PNR and GDS." : "No booking found for this PNR.");
    invalidField.focus();
  });
  for (const button of sortHeaders) {
    button.addEventListener("click", () => {
      const field = button.dataset.bookingSort;
      const initial = Object.hasOwn(upcomingDays, field) ? "ascending" : "descending";
      if (sort !== field) direction = initial;
      else direction = direction === "descending" ? "ascending" : "descending";
      sort = field;
      showFirstPage();
    });
  }
  exportButton.addEventListener("click", () => {
    const headers = ["Date", "PNR", "Passenger Name", "Route", "Time Limit", "Departure", "Ticket Number", "Status", "Total"];
    const values = exportRows.map(({ record, names, route, tickets }) => [
      isoDate(record.created), record.reference, names.join(", "), route, bookingCalendarDay(record.expires),
      bookingDeparture(record), tickets.join(", "), flightText(record.status),
      `${record.pricing.currency} ${(record.pricing.total / 100).toFixed(2)}`,
    ]);
    downloadWorkspaceCsv("bookings.csv", [headers.map(label => flightText(label)), ...values]);
  });
  clearScope.addEventListener("click", () => {
    applyScope("");
    query.focus();
  });
  reset.addEventListener("click", () => {
    form.reset();
    dateControl.clear();
    for (const filter of Object.values(filters)) {
      if (filter.selected) filter.selected.clear();
      else if (filter.all) filter.value = "";
    }
    submittedQuery = query.value = "";
    applyScope("");
    query.focus();
  });
  window.addEventListener("storage", event => {
    if (event.storageArea === localStorage && (event.key === null || event.key.startsWith(BOOKING_REGULAR_PREFIX))) render();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  return render;
}
