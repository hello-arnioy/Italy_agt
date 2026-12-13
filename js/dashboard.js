"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const t = (label, values) => flightText(label, values);
  const make = flightElement;
  const lookup = $("#dashboard-lookup");
  const input = $("#dashboard-pnr");
  const list = $("#dashboard-bookings");
  const attention = $("#dashboard-attention");
  const searches = $("#dashboard-searches");
  const preview = $("#dashboard-preview");
  preview.hidden = !BOOKING_DEMO_PREVIEW;
  $("#dashboard-booking-list").href = bookingListUrl();
  lookup.action = bookingListUrl();

  function reservationLink(record) {
    const link = make("a", record.reference, "dashboard-pnr");
    link.href = bookingUrl(record.reference);
    return link;
  }

  function reservationRow(record, details) {
    const row = document.createElement("tr");
    const link = reservationLink(record);
    const person = record.passengers[0];
    const lead = person ? [person.given, person.surname].filter(Boolean).join(" ") : "—";
    for (const value of [link, lead, activityRoute(record.request), ...details]) row.insertCell().append(value);
    row.addEventListener("click", event => {
      if (!event.target.closest("a") && window.getSelection()?.type !== "Range") link.click();
    });
    return row;
  }

  function badge(status) {
    const label = make("span", status === "Ticketed" ? "TKT" : "PNR", "dashboard-status");
    label.dataset.status = status;
    label.title = t(status);
    label.append(make("span", " " + t(status), "visually-hidden"));
    return label;
  }

  function updateTimeLeft() {
    const now = Date.now();
    for (const time of $$("[data-ticketing-deadline]")) {
      const minutes = Math.ceil((Number(time.dataset.ticketingDeadline) - now) / 60_000);
      time.dataset.overdue = String(minutes <= 0);
      time.textContent = minutes <= 0 ? t("Overdue") : minutes < 60
        ? t("{minutes} min", { minutes })
        : t("{hours}h {minutes}m", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
    }
  }

  function showRows(body, rows) {
    const region = body.closest(".dashboard-table");
    region.hidden = !rows.length;
    region.nextElementSibling.hidden = Boolean(rows.length);
    body.replaceChildren(...rows);
  }

  function render() {
    const now = Date.now();
    const today = bookingCalendarDay(now);
    const records = listBookings();
    const shortDate = new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", timeZone: "UTC" });
    const deadline = new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const dateLabel = date => date ? shortDate.format(new Date(date)) : "—";
    const number = new Intl.NumberFormat(flightLocale());
    for (const card of $$("[data-booking-scope]")) {
      const scope = card.dataset.bookingScope;
      card.href = bookingListUrl({ scope });
      card.querySelector("strong").textContent = number.format(records.filter(record => matchesDashboardFilter(record, scope, today)).length);
    }

    const upcoming = records.filter(record => record.status === "Booked" && Number.isFinite(record.expires) && record.expires > 0)
      .sort((first, second) => first.expires - second.expires);
    showRows(attention, upcoming.slice(0, 5).map(record => {
      const time = make("span", "", "dashboard-time-left");
      time.dataset.ticketingDeadline = record.expires;
      return reservationRow(record, [deadline.format(record.expires), time]);
    }));
    updateTimeLeft();
    showRows(list, records.slice(0, 5).map(record => reservationRow(record, [dateLabel(bookingDeparture(record)), badge(record.status)])));

    const history = BOOKING_DEMO_PREVIEW ? INITIAL_HISTORY : readFlightHistory([]);
    searches.replaceChildren(...history.map(request => {
      const link = make("a", "", "dashboard-search");
      link.href = flightSearchUrl("flight-search.html", request);
      link.append(
        make("strong", activityRoute(request)),
        make("small", dateLabel(request.legs[0].date)),
        flightIcon("open", "ink-icon"),
      );
      return link;
    }));
    $("#dashboard-search-empty").hidden = Boolean(history.length);
  }

  lookup.addEventListener("submit", event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) { input.focus(); return; }
    const match = readBooking(value);
    location.assign(match ? bookingUrl(match.reference) : bookingListUrl({ q: value }));
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: "Dashboard | Popular Travels & Tours",
    onLanguageChange: render,
  });
  setInterval(updateTimeLeft, 30_000);
})();
