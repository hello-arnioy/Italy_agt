"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const t = (label, values) => flightText(label, values);
  const make = flightElement;
  const list = $("#dashboard-bookings");
  const attention = $("#dashboard-attention");
  const searches = $("#dashboard-searches");
  const preview = $("#dashboard-preview");
  let renderedDay;
  preview.hidden = !BOOKING_DEMO_PREVIEW;
  $("#dashboard-booking-list").href = bookingListUrl();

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
      const selection = window.getSelection();
      if (event.defaultPrevented || event.target.closest("a")) return;
      if (selection?.type === "Range" && row.contains(selection.anchorNode)) return;
      link.click();
    });
    return row;
  }

  function badge(status) {
    const label = make("span", t(status), "booking-status-badge");
    label.dataset.status = status;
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

  const tableObserver = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const region = target.closest(".dashboard-table");
      const hint = region.previousElementSibling;
      const scrollable = region.scrollWidth > region.clientWidth;
      region.tabIndex = scrollable ? 0 : -1;
      hint.hidden = !scrollable;
      if (scrollable) region.setAttribute("aria-describedby", hint.id);
      else region.removeAttribute("aria-describedby");
    }
  });
  for (const table of $$(".dashboard-table table")) {
    tableObserver.observe(table);
    tableObserver.observe(table.parentElement);
  }

  function renderDailyBookings(records, now, number) {
    const counts = new Map();
    for (const { created } of records) {
      const day = bookingCalendarDay(created);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    const dates = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(now);
      date.setDate(date.getDate() - 13 + index);
      return { date, count: counts.get(bookingCalendarDay(date)) ?? 0 };
    });
    const previous = dates.slice(0, 7);
    const current = dates.slice(7);
    const total = days => days.reduce((sum, { count }) => sum + count, 0);
    const peak = Math.max(0, ...dates.map(day => day.count));
    $("#dashboard-daily-chart").hidden = peak === 0;
    $("#dashboard-daily-empty").hidden = peak > 0;
    $("#daily-current-total").textContent = number.format(total(current));
    $("#daily-previous-total").textContent = number.format(total(previous));

    const dayName = new Intl.DateTimeFormat(flightLocale(), { weekday: "short" });
    const dateName = new Intl.DateTimeFormat(flightLocale(), { weekday: "long", day: "numeric", month: "short" });
    $("#daily-booking-bars").replaceChildren(...current.map((day, index) => {
      const row = make("li", "");
      const pair = make("div", "", "daily-bar-pair");
      pair.setAttribute("aria-hidden", "true");
      const labels = [day, previous[index]].map(({ date, count }, series) => {
        const bar = make("div", "", "daily-booking-bar");
        bar.dataset.period = series ? "previous" : "current";
        bar.style.setProperty("--bar-height", (peak ? count / peak * 100 : 0) + "%");
        bar.append(make("span", number.format(count)));
        pair.append(bar);
        return t(count === 1 ? "{date}: {count} booking" : "{date}: {count} bookings", {
          date: dateName.format(date), count: number.format(count),
        });
      });
      const weekday = make("span", dayName.format(day.date), "daily-booking-day");
      weekday.setAttribute("aria-hidden", "true");
      row.title = labels.join(" · ");
      row.append(pair, weekday, make("span", row.title, "visually-hidden"));
      return row;
    }));
  }

  function renderBookingStatus(records, number) {
    const container = $("#booking-status-bars");
    container.hidden = !records.length;
    $("#dashboard-status-empty").hidden = Boolean(records.length);
    container.replaceChildren(...["Booked", "Ticketed", "Cancelled"].map(status => {
      const count = records.filter(record => record.status === status).length;
      const row = make("li", "");
      row.dataset.status = status;
      const label = make("div", "", "status-chart-label");
      label.append(make("span", t(status)), make("strong", number.format(count)));
      const track = make("div", "", "status-chart-track");
      track.setAttribute("aria-hidden", "true");
      track.style.setProperty("--status-share", (records.length ? count / records.length * 100 : 0) + "%");
      track.append(make("span", ""));
      row.append(label, track);
      return row;
    }));
  }

  function render() {
    const now = Date.now();
    const today = renderedDay = bookingCalendarDay(now);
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
    renderDailyBookings(records, now, number);
    renderBookingStatus(records, number);

    const history = readFlightHistory(BOOKING_DEMO_PREVIEW ? INITIAL_HISTORY : []);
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

  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: "Dashboard | Popular Travels & Tours",
    onLanguageChange: render,
  });
  setInterval(() => {
    if (bookingCalendarDay(Date.now()) === renderedDay) updateTimeLeft();
    else render();
  }, 30_000);
})();
