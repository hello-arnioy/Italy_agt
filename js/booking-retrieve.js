"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const t = (label, values) => flightText(label, values);
  const params = new URLSearchParams(location.search);
  const reference = params.get("ref");
  const duplicates = params.get("view") === "duplicates";
  const listTitle = duplicates ? "Duplicate Booking List" : "Booking List";
  $("#list-crumb").href = bookingListUrl(duplicates ? { view: "duplicates" } : {});
  $("#list-crumb").textContent = listTitle;
  const record = readBooking(reference ?? (duplicates ? null : params.get("q")));
  if (record && reference !== record.reference) history.replaceState(history.state, "", bookingUrl(record.reference));
  const dialog = $("#info-dialog");
  const confirmation = $("#booking-confirmation");
  let formatDate, formatTime, money;
  const na = "—";
  const date = value => value ? formatDate.format(new Date(value)) : na;
  const time = value => value ? formatTime.format(new Date(value)) : na;
  const itinerary = ({ request }) => request.legs.map(({ from, to }) =>
    from + (request.trip === "round" ? " ↔ " : " → ") + to).join(" · ");

  function details(target, fields) {
    target.replaceChildren(...fields.map(([label, value]) => {
      const row = document.createElement("div");
      row.append(flightElement("dt", t(label)), flightElement("dd", value || na));
      return row;
    }));
  }

  function table(target, label, headers, rows) {
    const area = flightElement("div", "", "segment-scroll");
    area.tabIndex = 0;
    area.setAttribute("role", "region");
    area.setAttribute("aria-label", t(label));
    const grid = document.createElement("table");
    const heading = grid.createTHead().insertRow();
    for (const value of headers) {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.append(value);
      heading.append(cell);
    }
    const body = grid.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().append(value);
    }
    area.append(grid);
    target.replaceChildren(area);
    return body;
  }

  function linkTo(reservation) {
    const link = flightElement("a", reservation.reference);
    link.href = bookingUrl(reservation.reference);
    return link;
  }

  function renderPassengers() {
    const rows = record.passengers.map((person, index) => {
      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "selection-box";
      check.value = String(index);
      check.disabled = record.status !== "Booked" || person.type === "Infant";
      check.setAttribute("aria-label", t("Select {name}", { name: bookingPassengerName(person) || na }));
      return [check, bookingPassengerName(person) || na, t(person.type), date(person.birth),
        person.ticket || t("N/A"), record.ticketed ? time(record.ticketed) : t("N/A")];
    });
    table($("#passenger-table"), "Passenger Details", ["", "Passenger Name", "Type", "Date Of Birth", "Ticket Number", "Ticketing Date"].map(label => t(label)), rows);

    const regions = new Intl.DisplayNames([flightLocale()], { type: "region" });
    table($("#documents"), "Document Information",
      ["Passenger Name", "Passport Number", "P. Expiry Date", "Issue country", "Nationality", "Gender", "Date of birth"].map(label => t(label)),
      record.passengers.map(person => [bookingPassengerName(person) || na, person.number, date(person.expiry), regions.of(person.issuing).toLocaleUpperCase(flightLocale()),
        regions.of(person.nationality).toLocaleUpperCase(flightLocale()), t(person.gender === "X" ? "Unspecified" : person.gender), date(person.birth)]));
  }

  function renderSegments() {
    table($("#segments"), "Flight Segment",
      ["Airline", "Flight", "Class", "Baggage", "F. Type", "DEP", "DEP Date", "DEP Time", "ARR", "ARR Time", "Duration", "A. PNR", "Status"].map(label => t(label)),
      record.segments.map(segment => {
        const fare = record.fare.legs?.[segment.journeyIndex] ?? record.fare;
        return [
          AIRLINES[segment.code], segment.number || na, t(fare.category), fare.baggage + " kg", segment.aircraft || na,
          segment.from, date(segment.departure.date), segment.departure.time, segment.to, segment.arrival.time,
          Math.floor(segment.duration / 60) + "h " + segment.duration % 60 + "m", na, t(record.status),
        ];
      }));
  }

  function renderPreferences() {
    const types = [
      ["baggage", "Baggage", "No baggage selected", ["Included allowance", "Request extra baggage"]],
      ["meal", "Meal Preferences", "No meal selected", ["Standard", "Vegetarian", "Vegan"]],
      ["seat", "Seat Preferences", "No seat selected", ["Window", "Aisle", "Middle"]],
    ];
    const rows = types.map(([key, label, placeholder, options]) => [t(label), ...record.passengers.map(person => {
      const select = document.createElement("select");
      select.setAttribute("aria-label", t(label) + " · " + (bookingPassengerName(person) || na));
      select.disabled = record.status === "Cancelled";
      select.append(new Option(t(placeholder), ""), ...options.map(option => new Option(t(option), option)));
      select.value = person.preferences[key] ?? "";
      select.addEventListener("change", () => {
        const previous = person.preferences[key] ?? "";
        person.preferences[key] = select.value;
        if (!persist()) {
          select.value = previous;
          person.preferences[key] = previous;
        }
      });
      return select;
    })]);
    table($("#preferences"), "Additional Preferences", [t("Items | Name"), ...record.passengers.map(person => bookingPassengerName(person) || na)], rows);
  }

  function renderRecap() {
    const rows = record.pricing.groups.map(group => [t(group.label), money(group.base), money(group.tax), money(group.each),
      String(group.count), money(group.subtotal)]);
    const body = table($("#recap"), "Reservation Recap",
      ["PAX", "Base Fare", "Tax", "Subtotal", "Count", "Total", "Grand Total"].map(label => t(label)), rows);
    const grandTotal = body.rows[0].insertCell();
    grandTotal.rowSpan = rows.length;
    grandTotal.className = "grand-total";
    grandTotal.textContent = money(record.pricing.total);
  }

  function render() {
    formatDate = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeZone: "UTC" });
    formatTime = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "short" });
    if (!record) return;

    const prices = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: record.pricing.currency });
    money = cents => prices.format(cents / 100);
    $("#reservation").hidden = false;
    $("#pnr").textContent = record.reference;
    $("#status").textContent = t(record.status);
    $("#status").dataset.status = record.status;
    $("#rebook").href = flightSearchUrl("flight-loading.html", record.request);
    details($("#metadata"), [["Creation Date", time(record.created)], ["Booking Time Limit", na], ["Fare Time Limit", time(record.expires)],
      ["Username", "Sky Air Travels"], ["Contact No.", na], ["Email", na]]);
    details($("#contact"), [["Email", record.contact.email], ["Contact No.", record.contact.phone]]);
    renderPassengers();
    renderSegments();
    renderPreferences();
    renderRecap();

    const booked = record.status === "Booked";
    $('[data-action="split"]').disabled = !booked || record.passengers.length < 2;
    for (const action of ["cancel", "requote", "issue"]) $("[data-action=" + action + "]").disabled = !booked;
    $('[data-action="ticket"]').disabled = record.status !== "Ticketed";
    $('[data-action="invoice"]').disabled = record.status === "Cancelled";
  }

  function show(title, ...content) {
    $("#info-title").textContent = t(title);
    $("#info-body").replaceChildren(...content);
    if (!dialog.open) dialog.showModal();
  }

  function confirm(title, caption, action, { dismiss = "Cancel", proceed = "Confirm" } = {}) {
    $("#booking-confirmation-title").textContent = t(title);
    $("#booking-confirmation-message").textContent = t(caption);
    $("#booking-confirmation-dismiss").textContent = t(dismiss);
    $("#booking-confirmation-proceed").textContent = t(proceed);
    $("form", confirmation).onsubmit = event => {
      event.preventDefault();
      confirmation.close();
      action();
    };
    confirmation.showModal();
  }

  function persist() {
    try { saveBooking(record); return true; } catch {
      show("Reservation Information", flightElement("p", t("Could not save the reservation in this tab. Your form is still available.")));
      return false;
    }
  }

  function update(changes, action) {
    const event = { action, at: Date.now() };
    const next = { ...record, ...changes, events: [...(record.events ?? []), event] };
    try { saveBooking(next); } catch {
      show("Reservation Information", flightElement("p", t("Could not save changes in this tab.")));
      return;
    }
    Object.assign(record, next);
    render();
  }

  function download(title, extra = []) {
    const text = [
      title + " (DEMO)", record.reference, itinerary(record), "Total: " + money(record.pricing.total),
      ...record.passengers.map(person => [person.given, person.surname].filter(Boolean).join(" ")
        + (person.ticket && title === "Ticket" ? " · " + person.ticket : "")),
      ...extra,
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = record.reference + "-" + title.toLowerCase().replaceAll(" ", "-") + ".txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function split() {
    const indexes = new Set([...$("#passenger-table").querySelectorAll("input:checked")].map(input => Number(input.value)));
    const keep = record.passengers.filter((_, index) => !indexes.has(index));
    const move = record.passengers.filter((_, index) => indexes.has(index));
    const adultCount = passengers => passengers.filter(person => person.type === "Adult").length;
    if (!move.length || !adultCount(move) || adultCount(keep) < keep.filter(person => person.type === "Infant").length || !adultCount(keep)) {
      show("Split", flightElement("p", t("Select passengers so each reservation has an adult and infants can stay with an adult.")));
      return;
    }

    function subset(passengers, selected) {
      const travelers = { ...record.request.travelers };
      const groups = record.pricing.groups.flatMap(group => {
        const count = passengers.filter(person => person.type === group.label).length;
        const moved = Math.round(group.subtotal * (selected ? count : group.count - count) / group.count);
        return count ? [{ ...group, count, subtotal: selected ? moved : group.subtotal - moved }] : [];
      });
      for (const [key, label] of BOOKING_TRAVELER_GROUPS) travelers[key] = passengers.filter(person => person.type === label).length;
      return { ...record, passengers, request: { ...record.request, travelers }, pricing: {
        ...record.pricing, groups, total: groups.reduce((sum, group) => sum + group.subtotal, 0),
      } };
    }

    confirm("Split", "Create a separate demo reservation for the selected passengers?", () => {
      const child = { ...subset(move, true), created: Date.now(), events: [] };
      delete child.legacyReference;
      const original = subset(keep, false);
      original.events = [...(record.events ?? []), { action: "Split", at: Date.now() }];
      try {
        child.reference = createBookingReference();
        saveBooking(child);
        saveBooking(original);
      } catch {
        if (child.reference) {
          try { sessionStorage.removeItem(BOOKING_RECORD_PREFIX + child.reference); } catch { /* Storage may be unavailable. */ }
        }
        show("Split", flightElement("p", t("Could not save changes in this tab.")));
        return;
      }
      Object.assign(record, original);
      render();
      show("Split", linkTo(child));
    });
  }

  // Fare rules open in the same panel as flight results, limited to the fare that was booked.
  const showFareRules = record && mountFareRulesPanel();
  function bookedItinerary() {
    const { trip, legs, returnDate } = record.request;
    const journeys = trip === "round" ? [legs[0], { from: legs[0].to, to: legs[0].from, date: returnDate }] : legs;
    const segments = record.segments ?? [];
    return journeys.map((leg, index) => {
      const first = segments.find(segment => (segment.journeyIndex ?? 0) === index)
        ?? segments.find(segment => segment.from === leg.from);
      return { from: leg.from, to: leg.to, airline: first?.code ?? segments[0]?.code, departureDate: first?.departure.date ?? leg.date };
    });
  }
  function bookedFareTerms(index) {
    const plan = record.fare.legs?.[index] ?? record.fare;
    const terms = plan.seatIncluded !== undefined ? emiratesFareTerms(plan) : renderFareTermList([
      ["Checked baggage", flightText("{weight} kg", { weight: plan.baggage })],
      ...fareTerms(plan, amount => money(Math.round(amount * SAMPLE_CURRENCY_RATES[record.pricing.currency] * 100))),
    ]);
    const content = document.createDocumentFragment();
    content.append(flightElement("h4", fareName(plan)), terms);
    return content;
  }

  const actions = {
    ledger: () => show("Booking Ledger", flightElement("p", t("Reservation total") + " · " + money(record.pricing.total)),
      flightElement("p", t("Demo booking. No payment was collected."))),
    history: () => show("Booking History", ...bookingHistory(record)
      .map(event => flightElement("p", time(event.at) + " · " + t(event.action)))),
    lifecycle: () => show("PNR Lifecycle", flightElement("p", t(record.status)), flightElement("p", t("Fare Time Limit") + " · " + time(record.expires))),
    rules: trigger => showFareRules(bookedItinerary(), record.request.trip, trigger, bookedFareTerms),
    pnr: () => download("Booking PNR"),
    ticket: () => download("Ticket"),
    invoice: () => download("Invoice", ["Demo booking. No payment was collected."]),
    cancel: () => confirm("Cancel PNR", "Cancel this demo reservation?", () => update({ status: "Cancelled" }, "Cancelled"),
      { dismiss: "Keep booking", proceed: "Cancel booking" }),
    issue: () => confirm("Issue Ticket", "Generate sample ticket numbers for this demo reservation?", () => update({
      status: "Ticketed", ticketed: Date.now(),
      passengers: record.passengers.map((person, index) => ({ ...person, ticket: record.reference + "-" + (index + 1) })),
    }, "Ticketed")),
    requote: () => show("Requote PNR", flightElement("p", t("Current demo fare") + " · " + money(record.pricing.total))),
    split,
  };

  const picker = new FlightSearchPicker($("#search-picker"), {});
  const renderList = record ? null : setupBookingList(Boolean(reference), picker, duplicates);
  if (record) {
    $("#reservation").addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (button && !button.disabled) actions[button.dataset.action](button);
    });
  }
  setupFlightWorkspace(picker, {
    title: record ? "Retrieve | Popular Travels & Tours" : listTitle + " | Popular Travels & Tours",
    onLanguageChange: renderList ?? render,
  });
  const requestedAction = params.get("action");
  if (requestedAction === "issue" && record?.status === "Booked") {
    const target = new URL(location.href);
    target.searchParams.delete("action");
    history.replaceState(history.state, "", target);
    actions.issue();
  }
})();
