"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const t = (label, values) => flightText(label, values);
  const make = flightElement;
  const list = $("#dashboard-bookings");
  const attention = $("#dashboard-attention");
  const preview = $("#dashboard-preview");
  let renderedDay;
  preview.hidden = !BOOKING_DEMO_PREVIEW;
  $("#dashboard-sample-link").hidden = BOOKING_DEMO_PREVIEW;
  $("#dashboard-booking-list").href = bookingListUrl();
  $("#dashboard-awaiting").href = bookingListUrl({ scope: "awaiting" });

  function reservationLink(record) {
    const link = make("a", record.reference, "dashboard-pnr");
    link.href = bookingUrl(record.reference);
    return link;
  }

  function reservationRow(record, details) {
    const row = document.createElement("tr");
    const link = reservationLink(record);
    const person = record.passengers[0];
    const lead = person ? [person.surname, person.given].filter(Boolean).join("/") : "—";
    for (const value of [link, lead, activityRoute(record.request), ...details]) row.insertCell().append(value);
    row.addEventListener("click", event => {
      const selection = window.getSelection();
      if (event.defaultPrevented || event.target.closest("a, button")) return;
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

  function bookingStatus(record) {
    const group = make("div", "", "dashboard-booking-status");
    group.append(badge(record.status));
    if (record.scheduleChanged) group.append(badge("Schedule change"));
    return group;
  }

  const requestLabels = {
    "Request issue": "Issue requested",
    "Request date change": "Date change requested",
    "Request refund": "Refund requested",
  };

  function bookingActions(record) {
    const group = make("div", "", "dashboard-actions");
    const latest = record.events?.at(-1)?.action;
    if (Object.values(requestLabels).includes(latest)) {
      group.append(badge(latest));
      return group;
    }
    const booked = record.status === "Booked";
    if (!booked && !["Ticketed", "Reissued"].includes(record.status)) return "—";
    if (booked) {
      const issue = make("a", t("Issue Ticket"), "dashboard-action primary");
      issue.href = bookingListUrl({ ref: record.reference, action: "issue" });
      group.append(issue);
    }
    const labels = booked ? ["Request issue"] : ["Request date change", "Request refund"];
    for (const label of labels) {
      const button = make("button", t(label), "dashboard-action");
      button.type = "button";
      button.addEventListener("click", () => {
        const current = readBooking(record.reference);
        if (!current || current.status !== record.status || current.events?.at(-1)?.action !== latest) {
          render();
          return;
        }
        try {
          saveBooking({ ...current, events: [...(current.events ?? []), { action: requestLabels[label], at: Date.now() }] });
          render();
          $$("a.dashboard-pnr").find(link => link.textContent === record.reference)?.focus({ preventScroll: true });
          $("#dashboard-action-feedback").textContent = t(requestLabels[label]);
        } catch {
          $("#dashboard-action-feedback").textContent = t("Could not save changes in this tab.");
        }
      });
      group.append(button);
    }
    return group;
  }

  function renderSearches(entries, dateLabel, number) {
    const time = new Intl.DateTimeFormat(flightLocale(), { hour: "2-digit", minute: "2-digit" });
    const recent = entries.filter(entry => entry.search).slice(0, 5);
    const searches = recent.length ? recent : readFlightHistory([]).map(search => ({
      search, route: activityRoute(search), departure: search.legs[0].date,
    }));
    $("#dashboard-search-empty").hidden = searches.length > 0;
    $("#dashboard-searches").replaceChildren(...searches.map(entry => {
      const row = make("li", "");
      const link = make("a", "", "dashboard-search-card");
      link.href = flightSearchUrl("flight-loading.html", entry.search);
      const count = travelerCount(entry.search.travelers);
      const travelers = t(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
      const meta = [
        entry.at && time.format(entry.at),
        entry.search.airlines.map(code => AIRLINES[code]).filter(Boolean).join(", "),
        Number.isFinite(entry.results) && t(entry.results === 1 ? "{count} offer" : "{count} offers", { count: number.format(entry.results) }),
      ].filter(Boolean);
      link.append(make("strong", `${entry.route} · ${dateLabel(entry.departure)} · ${travelers}`), flightIcon("open", "ink-icon"));
      if (meta.length) link.append(make("small", meta.join(" · ")));
      row.append(link);
      return row;
    }));
  }

  function reportRow(label, values) {
    const row = make("tr", "");
    const heading = make("th", label);
    heading.scope = "row";
    row.append(heading, ...values.map(value => make("td", value)));
    return row;
  }

  function renderSearchReport(entries, records, now, number) {
    const periods = [["Today", 1], ["Last 7 days", 7], ["Last 30 days", 30]];
    const converted = new Set(records.map(record => record.searchActivityId).filter(Boolean));
    const percent = new Intl.NumberFormat(flightLocale(), { style: "percent", maximumFractionDigits: 1 });
    const start = days => {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - days + 1);
      return date.getTime();
    };
    $("#dashboard-search-periods").replaceChildren(...periods.map(([label, days]) => {
      const since = start(days);
      const period = entries.filter(entry => entry.at >= since && entry.at <= now);
      const bookedSearches = period.filter(entry => converted.has(entry.id)).length;
      const bookings = records.filter(record => record.created >= since && record.created <= now).length;
      return reportRow(t(label), [
        number.format(period.length), number.format(bookings),
        period.length ? percent.format(bookedSearches / period.length) : "—",
        number.format(period.filter(entry => entry.results === 0).length),
      ]);
    }));

    const routes = new Map();
    const routeStart = start(30);
    for (const entry of entries) {
      if (entry.at < routeStart || entry.at > now) continue;
      const route = routes.get(entry.route) ?? { searches: 0, bookings: 0 };
      route.searches++;
      routes.set(entry.route, route);
    }
    for (const record of records) {
      if (record.created < routeStart || record.created > now) continue;
      const route = routes.get(activityRoute(record.request));
      if (route) route.bookings++;
    }
    const rows = [...routes].sort((a, b) => b[1].searches - a[1].searches || a[0].localeCompare(b[0])).slice(0, 5)
      .map(([route, counts]) => reportRow(route, [number.format(counts.searches), number.format(counts.bookings)]));
    if (!rows.length) {
      const empty = make("tr", "");
      const cell = make("td", t("No searches in the last 30 days."));
      cell.colSpan = 3;
      empty.append(cell);
      rows.push(empty);
    }
    $("#dashboard-search-routes").replaceChildren(...rows);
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
    const statuses = [...new Set(["Booked", "Ticketed", "Cancelled", ...records.map(record => record.status)])];
    container.replaceChildren(...statuses.map(status => {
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
    const deadline = new Intl.DateTimeFormat(flightLocale(), { hour: "2-digit", minute: "2-digit" });
    const dateLabel = date => date ? shortDate.format(new Date(date)) : "—";
    const number = new Intl.NumberFormat(flightLocale());
    for (const card of $$("[data-booking-scope]")) {
      const scope = card.dataset.bookingScope;
      card.href = bookingListUrl({ scope });
      card.querySelector("strong").textContent = number.format(records.filter(record => matchesDashboardFilter(record, scope, today)).length);
    }

    const upcoming = records.filter(record => matchesDashboardFilter(record, "deadlines", today))
      .sort((first, second) => first.expires - second.expires);
    showRows(attention, upcoming.map(record => {
      const time = make("span", "", "dashboard-time-left");
      time.dataset.ticketingDeadline = record.expires;
      return reservationRow(record, [`${t("Today")} ${deadline.format(record.expires)}`, time, bookingActions(record)]);
    }));
    updateTimeLeft();
    showRows(list, records.slice(0, 10).map(record => reservationRow(record, [
      dateLabel(bookingDeparture(record)), bookingStatus(record), bookingActions(record),
    ])));
    renderDailyBookings(records, now, number);
    renderBookingStatus(records, number);

    const searches = BOOKING_DEMO_PREVIEW ? dashboardSampleSearches(records) : readSearchActivity();
    renderSearches(searches, dateLabel, number);
    renderSearchReport(searches, records, now, number);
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
