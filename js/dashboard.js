"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const t = (label, values) => flightText(label, values);
  const make = flightElement;
  const list = $("#dashboard-bookings");
  const attention = $("#dashboard-attention");
  const searches = $("#dashboard-searches");
  const rangeSelect = $("#chart-date-range");
  const customFields = $("#dashboard-custom-range");
  const startInput = $("#chart-start-date");
  const endInput = $("#chart-end-date");
  const millisecondsPerDay = 86_400_000;
  let presetDays = Number(rangeSelect.value) || 7;
  let customRange;
  const preview = $("#dashboard-preview");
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
      if (!event.target.closest("a") && window.getSelection()?.type !== "Range") link.click();
    });
    return row;
  }

  function badge(status) {
    const label = make("span", status === "Ticketed" ? "TKT" : "PNR", "booking-status-badge");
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

  const dayNumber = date => Date.parse(date + "T00:00:00Z") / millisecondsPerDay;
  const dateFromDay = day => new Date(day * millisecondsPerDay);

  function selectedRange(now) {
    if (rangeSelect.value === "custom" && customRange) return customRange;
    const end = dayNumber(bookingCalendarDay(now));
    return { start: end - presetDays + 1, end };
  }

  function renderDailyBookings(bars, range, bucketSize, number) {
    const length = range.end - range.start + 1;
    const peak = Math.max(0, ...bars.flat());
    $("#dashboard-daily-chart").hidden = peak === 0;
    $("#dashboard-daily-empty").hidden = peak > 0;
    $("#daily-current-total").textContent = number.format(bars.reduce((sum, pair) => sum + pair[0], 0));
    $("#daily-previous-total").textContent = number.format(bars.reduce((sum, pair) => sum + pair[1], 0));
    $("#daily-bookings-title").textContent = t(bucketSize === 1 ? "Daily bookings" : "Booking trend");

    const labelFormat = new Intl.DateTimeFormat(flightLocale(), length <= 7
      ? { weekday: "short", timeZone: "UTC" }
      : { day: "numeric", timeZone: "UTC" });
    const dateFormat = new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    $("#daily-current-dates").textContent = dateFormat.formatRange(dateFromDay(range.start), dateFromDay(range.end));
    $("#daily-previous-dates").textContent = dateFormat.formatRange(dateFromDay(range.start - length), dateFromDay(range.start - 1));
    const plot = $("#daily-booking-bars");
    plot.style.setProperty("--bar-count", bars.length);
    plot.toggleAttribute("data-extended", bars.length > 7);
    plot.replaceChildren(...bars.map((counts, index) => {
      const row = make("li", "");
      const pair = make("div", "", "daily-bar-pair");
      pair.setAttribute("aria-hidden", "true");
      const offset = index * bucketSize;
      const span = Math.min(bucketSize, length - offset) - 1;
      const labels = counts.map((count, series) => {
        const start = range.start + offset - (series ? length : 0);
        const dateLabel = dateFormat.formatRange(dateFromDay(start), dateFromDay(start + span));
        const bar = make("div", "", "daily-booking-bar");
        bar.dataset.period = series ? "previous" : "current";
        bar.style.setProperty("--bar-height", (peak ? count / peak * 100 : 0) + "%");
        bar.append(make("span", number.format(count)));
        pair.append(bar);
        return t(count === 1 ? "{date}: {count} booking" : "{date}: {count} bookings", {
          date: dateLabel, count: number.format(count),
        });
      });
      const date = make("span", labelFormat.format(dateFromDay(range.start + offset)), "daily-booking-day");
      date.setAttribute("aria-hidden", "true");
      row.title = labels.join(" · ");
      row.append(pair, date, make("span", row.title, "visually-hidden"));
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

  function renderCharts(records = listBookings(), now = Date.now(), number = new Intl.NumberFormat(flightLocale())) {
    const range = selectedRange(now);
    const length = range.end - range.start + 1;
    const bucketSize = Math.ceil(length / 30);
    const bars = Array.from({ length: Math.ceil(length / bucketSize) }, () => [0, 0]);
    const current = [];
    const priorStart = range.start - length;
    for (const record of records) {
      const day = dayNumber(bookingCalendarDay(record.created));
      if (!Number.isFinite(day) || day < priorStart || day > range.end) continue;
      if (day >= range.start) {
        current.push(record);
        bars[Math.floor((day - range.start) / bucketSize)][0]++;
      } else {
        bars[Math.floor((day - priorStart) / bucketSize)][1]++;
      }
    }
    renderDailyBookings(bars, range, bucketSize, number);
    renderBookingStatus(current, number);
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
    renderCharts(records, now, number);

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

  rangeSelect.addEventListener("change", () => {
    const custom = rangeSelect.value === "custom";
    customFields.hidden = customFields.disabled = !custom;
    if (custom) {
      const { start, end } = selectedRange(Date.now());
      startInput.value = dateFromDay(start).toISOString().split("T")[0];
      endInput.value = dateFromDay(end).toISOString().split("T")[0];
      endInput.setCustomValidity("");
    } else {
      presetDays = Number(rangeSelect.value);
    }
    renderCharts();
  });
  customFields.addEventListener("input", () => endInput.setCustomValidity(""));
  $("#dashboard-chart-range").addEventListener("submit", event => {
    event.preventDefault();
    if (rangeSelect.value !== "custom") return;
    const start = dayNumber(startInput.value);
    const end = dayNumber(endInput.value);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) {
      endInput.setCustomValidity(t(start > end ? "End date must be on or after the start date." : "Enter a valid date range."));
      endInput.reportValidity();
      return;
    }
    customRange = { start, end };
    renderCharts();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: "Dashboard | Popular Travels & Tours",
    onLanguageChange: render,
  });
  setInterval(updateTimeLeft, 30_000);
})();
