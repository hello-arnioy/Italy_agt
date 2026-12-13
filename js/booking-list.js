"use strict";

function setupBookingList(unavailable, picker) {
  const $ = selector => document.querySelector(selector);
  const form = $("#booking-list-search");
  const query = $("#booking-query");
  const filters = {
    status: { anchor: $("#booking-status-filter"), title: "Flight Status", all: "Flight Status (All)", options: ["Booked", "Ticketed", "Cancelled"], value: "" },
    user: { anchor: $("#booking-user-filter"), title: "User Type", all: "User Type (All)", options: ["User", "Agent"], value: "" },
    gds: { anchor: $("#booking-gds-filter"), title: "GDS", all: "GDS (All)", options: [], value: "" },
    size: { anchor: $("#booking-page-size"), title: "Per page", options: ["10", "25", "50", "100"], value: "50" },
  };
  const rows = $("#booking-list-rows");
  const tableViewport = $("#booking-table-viewport");
  const horizontalScroll = $("#booking-horizontal-scroll");
  const pagination = $("#booking-list-pagination");
  const reset = $("#reset-booking-search");
  const missing = "—";
  const queryPlaceholder = query.placeholder;
  let page = 1;

  $("#list-crumb").hidden = $("#retrieve-chevron").hidden = true;
  $("#current-page").removeAttribute("data-i18n");
  $("#booking-unavailable").hidden = !unavailable;
  $("#booking-list").hidden = false;

  function syncHorizontalScroll() {
    const overflow = tableViewport.scrollWidth - tableViewport.clientWidth;
    horizontalScroll.parentElement.hidden = overflow <= 0;
    horizontalScroll.max = String(overflow);
    horizontalScroll.value = String(tableViewport.scrollLeft);
  }

  horizontalScroll.addEventListener("input", () => {
    tableViewport.scrollLeft = horizontalScroll.valueAsNumber;
  });
  tableViewport.addEventListener("scroll", syncHorizontalScroll, { passive: true });
  const tableResize = new ResizeObserver(syncHorizontalScroll);
  tableResize.observe(tableViewport);
  tableResize.observe(tableViewport.querySelector("table"));

  function filterOptions(filter) {
    const options = filter.options.map(value => ({ value, label: flightText(value) }));
    if (filter.all) options.unshift({ value: "", label: flightText(filter.all) });
    return options;
  }

  for (const filter of Object.values(filters)) {
    filter.anchor.addEventListener("click", () => {
      if (picker.anchor === filter.anchor) {
        picker.close(true);
        return;
      }
      picker.preferences(filter.anchor, flightText(filter.title), filterOptions(filter), filter.value, value => {
        filter.value = value;
        picker.close(true);
        search();
      });
    });
  }

  function summarize(record) {
    const { reference, passengers, segments, request, contact } = record;
    const route = [];
    for (const { from, to } of segments?.length ? segments : request.legs) {
      if (route.at(-1) !== from) route.push(from);
      route.push(to);
    }
    const names = passengers.map(person => [person.title, person.given, person.surname].filter(Boolean).join(" "));
    const tickets = passengers.map(person => person.ticket).filter(Boolean);
    const agency = record.agency || "Sky Air Travels";
    const fields = [reference, record.legacyReference, agency, record.office, record.username, contact?.email, contact?.phone, ...names, ...tickets, ...route];
    return {
      record, route: route.join("–"), names, agency, tickets,
      userType: record.userType || "Agent",
      gds: record.gds || "1F",
      fields: fields.filter(Boolean).map(value => String(value).toLowerCase()),
    };
  }

  function bookingRow(booking, date, time) {
    const { record, names, route, agency, tickets } = booking;
    const reference = flightElement("a", record.reference, "booking-reference");
    reference.href = bookingUrl(record.reference);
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
    const badge = flightElement("span", record.status === "Ticketed" ? "TKT" : "PNR", "booking-list-badge");
    badge.dataset.status = record.status;
    badge.title = flightText(record.status);
    badge.append(flightElement("span", " " + badge.title, "visually-hidden"));
    const deadline = flightElement("span", record.expires ? date.format(record.expires) : missing);
    if (record.expires) deadline.title = time.format(record.expires);
    const ticket = flightElement("span", tickets[0] || missing);
    if (tickets.length > 1) {
      ticket.append(flightElement("small", "+" + (tickets.length - 1), "booking-extra"));
      ticket.title = tickets.join(", ");
    }
    const total = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: record.pricing.currency });
    const departure = record.segments?.[0]?.departure.date || record.request.legs[0].date;
    const values = [date.format(record.created), agency, reference, badge, passenger, route, deadline,
      date.format(new Date(departure)), ticket, total.format(record.pricing.total / 100)];
    const row = document.createElement("tr");
    for (const value of values) row.insertCell().append(value);
    row.addEventListener("click", event => {
      if (event.defaultPrevented || event.target.closest("a")) return;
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
      rows.closest(".booking-list-card").scrollIntoView({ block: "start" });
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

  function render() {
    $("#current-page").textContent = flightText("Booking List");
    query.placeholder = flightText(queryPlaceholder);
    const bookings = listBookings().map(summarize);
    filters.gds.options = [...new Set(["1F", ...bookings.map(booking => booking.gds)])].sort();
    if (!filters.gds.options.includes(filters.gds.value)) filters.gds.value = "";
    for (const filter of Object.values(filters)) {
      const { label } = filterOptions(filter).find(option => option.value === filter.value);
      const title = flightText(filter.title);
      filter.anchor.textContent = label;
      filter.anchor.setAttribute("aria-label", filter.value ? title + " · " + label : label);
    }

    const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const compact = value => value.replace(/[^\p{L}\p{N}]/gu, "");
    const filtered = bookings.filter(booking =>
      (!filters.status.value || booking.record.status === filters.status.value) &&
      (!filters.user.value || booking.userType === filters.user.value) &&
      (!filters.gds.value || booking.gds === filters.gds.value) &&
      terms.every(term => booking.fields.some(field =>
        field.includes(term) || (compact(term) && compact(field).includes(compact(term))))));
    const perPage = Number(filters.size.value);
    const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
    page = Math.min(page, pageCount);
    const start = (page - 1) * perPage;
    const visible = filtered.slice(start, start + perPage);
    const date = new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
    const time = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "short" });
    rows.replaceChildren(...visible.map(booking => bookingRow(booking, date, time)));
    syncHorizontalScroll();

    $("#booking-list-empty").hidden = visible.length > 0;
    $("#booking-list-message").textContent = flightText(bookings.length ? "No bookings match your search." : "No reservations in this tab yet.");
    $("#start-booking-search").hidden = bookings.length > 0;
    reset.hidden = !bookings.length;
    $("#booking-list-count").textContent = visible.length ? flightText("Showing {first}–{last} of {total}", {
      first: start + 1, last: start + visible.length, total: filtered.length,
    }) : flightText("0 bookings");

    const buttons = [pageButton("", page - 1, { label: "Previous page", direction: "previous", disabled: page === 1 })];
    const first = Math.max(1, Math.min(page - 2, pageCount - 4));
    for (let number = first; number <= Math.min(first + 4, pageCount); number++) {
      buttons.push(pageButton(String(number), number, { current: number === page }));
    }
    buttons.push(pageButton("", page + 1, { label: "Next page", direction: "next", disabled: page === pageCount }));
    pagination.replaceChildren(...buttons);
    pagination.hidden = !visible.length;
  }

  function search() {
    page = 1;
    render();
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    search();
  });
  query.addEventListener("search", () => { if (!query.value) search(); });
  reset.addEventListener("click", () => {
    form.reset();
    for (const filter of Object.values(filters)) {
      if (filter.all) filter.value = "";
    }
    query.focus();
    search();
  });
  document.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      query.select();
      query.focus();
    }
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  return render;
}
