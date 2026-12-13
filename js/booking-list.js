"use strict";

function setupBookingList(unavailable) {
  const $ = selector => document.querySelector(selector);
  const form = $("#booking-list-search");
  const query = $("#booking-query");
  const status = $("#booking-status-filter");
  const userType = $("#booking-user-filter");
  const gds = $("#booking-gds-filter");
  const size = $("#booking-page-size");
  const rows = $("#booking-list-rows");
  const pagination = $("#booking-list-pagination");
  const reset = $("#reset-booking-search");
  const missing = "—";
  const queryPlaceholder = query.placeholder;
  let page = 1;

  $("#list-crumb").hidden = $("#retrieve-chevron").hidden = true;
  $("#current-page").removeAttribute("data-i18n");
  $("#booking-unavailable").hidden = !unavailable;
  $("#booking-list").hidden = false;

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
    const fields = [reference, agency, record.office, record.username, contact?.email, contact?.phone, ...names, ...tickets, ...route];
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
      passenger.append(flightElement("small", "+" + (names.length - 1), "booking-extra"));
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
    const values = [date.format(record.created), agency, reference, passenger, route, deadline,
      date.format(new Date(departure)), ticket, total.format(record.pricing.total / 100), badge];
    const row = document.createElement("tr");
    for (const value of values) row.insertCell().append(value);
    return row;
  }

  function pageButton(label, target, options = {}) {
    const button = flightElement("button", label);
    button.type = "button";
    button.setAttribute("aria-label", flightText(options.label ?? "Page {page}", { page: target }));
    button.disabled = Boolean(options.disabled);
    if (options.current) button.setAttribute("aria-current", "page");
    button.addEventListener("click", () => {
      page = target;
      render();
      rows.closest(".booking-list-card").scrollIntoView({ block: "nearest" });
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

  function render() {
    $("#current-page").textContent = flightText("Booking List");
    query.placeholder = flightText(queryPlaceholder);
    const bookings = listBookings().map(summarize);
    const selectedGds = gds.value;
    const sources = [...new Set(["1F", ...bookings.map(booking => booking.gds)])].sort();
    gds.replaceChildren(new Option(flightText("GDS (All)"), ""), ...sources.map(source => new Option(source, source)));
    if (sources.includes(selectedGds)) gds.value = selectedGds;

    const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const compact = value => value.replace(/[^\p{L}\p{N}]/gu, "");
    const filtered = bookings.filter(booking =>
      (!status.value || booking.record.status === status.value) &&
      (!userType.value || booking.userType === userType.value) &&
      (!gds.value || booking.gds === gds.value) &&
      terms.every(term => booking.fields.some(field =>
        field.includes(term) || (compact(term) && compact(field).includes(compact(term))))));
    const perPage = Number(size.value);
    const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
    page = Math.min(page, pageCount);
    const start = (page - 1) * perPage;
    const visible = filtered.slice(start, start + perPage);
    const date = new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
    const time = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "short" });
    rows.replaceChildren(...visible.map(booking => bookingRow(booking, date, time)));

    $("#booking-list-empty").hidden = visible.length > 0;
    $("#booking-list-message").textContent = flightText(bookings.length ? "No bookings match your search." : "No reservations in this tab yet.");
    $("#start-booking-search").hidden = bookings.length > 0;
    reset.hidden = !bookings.length;
    $("#booking-list-count").textContent = visible.length ? flightText("Showing {first}–{last} of {total}", {
      first: start + 1, last: start + visible.length, total: filtered.length,
    }) : flightText("0 bookings");

    const buttons = [pageButton("‹", page - 1, { label: "Previous page", disabled: page === 1 })];
    const first = Math.max(1, Math.min(page - 2, pageCount - 4));
    for (let number = first; number <= Math.min(first + 4, pageCount); number++) {
      buttons.push(pageButton(String(number), number, { current: number === page }));
    }
    buttons.push(pageButton("›", page + 1, { label: "Next page", disabled: page === pageCount }));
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
  form.addEventListener("change", event => {
    if (event.target instanceof HTMLSelectElement) search();
  });
  query.addEventListener("search", () => { if (!query.value) search(); });
  size.addEventListener("change", search);
  reset.addEventListener("click", () => {
    form.reset();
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
