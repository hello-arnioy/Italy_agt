"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const t = (label, values) => flightText(label, values);
  const params = new URLSearchParams(location.search);
  const reference = params.get("ref");
  const justBooked = params.get("done") === "booked";
  const duplicates = params.get("view") === "duplicates";
  const duplicateScope = params.get("scope") === "duplicates";
  const duplicateView = duplicates || duplicateScope;
  const listFilters = duplicates ? { view: "duplicates" } : duplicateScope ? { scope: "duplicates" } : {};
  if (duplicateView && reference && BOOKING_DEMO_PREVIEW) {
    params.delete("demo");
    location.replace("booking-retrieve.html?" + params);
    return;
  }
  const listTitle = duplicates ? "Duplicate Booking List" : "Booking List";
  $("#list-crumb").href = bookingListUrl(listFilters, !duplicateView && BOOKING_DEMO_PREVIEW);
  $("#list-crumb").textContent = listTitle;
  let record = readBooking(reference ?? (duplicateView ? null : params.get("q")));
  if (record && reference !== record.reference) {
    history.replaceState(history.state, "", bookingListUrl({ ...listFilters, ref: record.reference }));
  }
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

  function ticketNumbers(person) {
    const tickets = bookingTickets(record, person);
    if (!tickets.length) return t("N/A");
    if (tickets.length === 1) return tickets[0].number;
    const list = flightElement("ul", "", "ticket-numbers");
    for (const { number, segment } of tickets) {
      const item = document.createElement("li");
      item.append(flightElement("span", number), flightElement("small", segment.from + " → " + segment.to));
      list.append(item);
    }
    return list;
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
        ticketNumbers(person), record.ticketed ? time(record.ticketed) : t("N/A")];
    });
    table($("#passenger-table"), "Passenger Details", ["", "Passenger Name", "Type", "Date Of Birth", "Ticket Number", "Ticketing Date"].map(label => t(label)), rows);

    const regions = new Intl.DisplayNames([flightLocale()], { type: "region" });
    const region = code => code ? regions.of(code).toLocaleUpperCase(flightLocale()) : na;
    table($("#documents"), "Document Information",
      ["Passenger Name", "Passport Number", "P. Expiry Date", "Issue country", "Nationality", "Gender", "Date of birth"].map(label => t(label)),
      record.passengers.map(person => [bookingPassengerName(person) || na, person.number || na, date(person.expiry), region(person.issuing),
        region(person.nationality), person.gender ? t(person.gender === "X" ? "Unspecified" : person.gender) : na, date(person.birth)]));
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
    const others = record.passengers.length - 1;
    const leadName = bookingPassengerName(record.passengers[0]);
    details($("#contact"), [["Passenger Name", leadName && leadName + (others ? " +" + others : "")], ["Email", record.contact.email], ["Contact No.", record.contact.phone]]);
    renderPassengers();
    renderSegments();
    renderPreferences();
    renderRecap();

    const booked = record.status === "Booked";
    $('[data-action="split"]').disabled = !booked || record.passengers.length < 2;
    for (const action of ["cancel", "requote"]) $("[data-action=" + action + "]").hidden = !booked;
    $('[data-action="ticket"]').disabled = record.status !== "Ticketed";
    $('[data-action="invoice"]').hidden = record.status === "Cancelled";
    for (const action of ["change", "refund"]) $("[data-action=" + action + "]").hidden = !canRequest();
    renderActionBar();
    renderNotice();
  }

  function show(title, ...content) {
    $("#info-title").textContent = t(title);
    $("#info-body").replaceChildren(...content);
    if (!dialog.open) dialog.showModal();
  }

  function canRequest() {
    return ["Ticketed", "Reissued"].includes(record.status) && !pendingBookingRequest(record);
  }

  // The bar keeps the deadline, the price and one next step in view.
  let shownExpiry;
  function renderActionBar() {
    const expired = bookingFareExpired(record);
    const departed = record.status === "Booked" && bookingDeparted(record);
    shownExpiry = expired;
    const next = $("#booking-next-step");
    const steps = {
      Booked: departed ? null : expired ? ["Requote", "requote"] : ["Issue Ticket", "issue"],
      Ticketed: ["Download Ticket", "ticket"],
    };
    const step = steps[record.status];
    $('[data-action="requote"]').hidden = record.status !== "Booked" || departed;
    next.hidden = !step;
    if (step) {
      next.textContent = t(step[0]);
      next.dataset.action = step[1];
    }
    $("#booking-action-bar").dataset.state = expired || departed ? "expired" : record.status;
    $("#booking-action-title").textContent = t(departed ? "This flight has departed"
      : expired ? "Fare expired" : record.status === "Booked" ? "Ready to ticket" : record.status);
    $("#booking-action-total").textContent = money(record.pricing.total);
    $(".booking-more").hidden = ![...document.querySelectorAll(".booking-more button")].some(button => !button.hidden);
    updateDeadline();
  }
  function updateDeadline() {
    const expired = bookingFareExpired(record);
    if (expired !== shownExpiry) { render(); return; }
    const pending = pendingBookingRequest(record);
    let detail = pending ? t(pending.action) + " · " + time(pending.at)
      : record.ticketed ? t("Issued {time}", { time: time(record.ticketed) }) : "";
    if (record.status === "Booked") {
      const seconds = Math.max(0, Math.ceil((record.expires - Date.now()) / 1000));
      const clock = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
      detail = bookingDeparted(record) ? t("Create a new search to rebook this trip.")
        : expired ? t("Requote to get the current price before ticketing.")
          : seconds < 3600 ? t("Fare held for {time}", { time: clock }) : t("Fare held until {time}", { time: time(record.expires) });
      $("#booking-action-bar").toggleAttribute("data-urgent", !expired && seconds < 120);
    }
    if ($("#booking-action-detail").textContent !== detail) $("#booking-action-detail").textContent = detail;
  }

  let notice;
  let noticeTimeout;
  function dismissNotice() {
    clearTimeout(noticeTimeout);
    notice = null;
    renderNotice();
  }

  function renderNotice() {
    const target = $("#booking-notice");
    if (!notice) { target.replaceChildren(); return; }
    const { title, detail, links = [] } = notice();
    const copy = flightElement("div", "");
    copy.append(flightElement("strong", title), flightElement("p", detail));
    target.replaceChildren(copy, ...links.map(([label, href]) => {
      const link = flightElement("a", t(label));
      link.href = href;
      return link;
    }));
    if (!links.length) return;
    const close = flightElement("button", "", "symbol-action booking-notice-close");
    close.type = "button";
    close.setAttribute("aria-label", t("Close"));
    close.append(flightIcon("close", "ink-icon"));
    close.addEventListener("click", dismissNotice);
    target.append(close);
  }
  // A notice with a link stays until it is closed, so the link is never lost.
  function announce(build) {
    clearTimeout(noticeTimeout);
    notice = build;
    renderNotice();
    scrollTo({ top: 0 });
    if (!build().links) noticeTimeout = setTimeout(dismissNotice, 30_000);
  }

  const balanceCents = euros => Math.round(euros * SAMPLE_CURRENCY_RATES[record.pricing.currency] * 100);
  function issueTicket() {
    if (record.status !== "Booked") return;
    if (bookingFareExpired(record)) { requote(); return; }
    const { available, spendable } = workspaceBalance();
    const total = record.pricing.total;
    const left = balanceCents(available) - total;
    const affordable = total <= balanceCents(spendable);
    const count = record.passengers.length;
    confirm("Issue Ticket", affordable ? "Check the details. The total is charged to your agency balance."
      : "Your balance and credit limit don’t cover this ticket. Top up before issuing.", () => {
      if (bookingFareExpired(record)) { render(); requote(); return; }
      if (record.pricing.total > balanceCents(workspaceBalance().spendable)) { issueTicket(); return; }
      const passengers = record.passengers.map((person, index) => ({ ...person, ticket: record.reference + "-" + (index + 1) }));
      const issued = passengers.reduce((total, person) => total + bookingTickets(record, person).length, 0);
      const saved = update({
        status: "Ticketed", ticketed: Date.now(),
        charge: { amount: Math.round(total / SAMPLE_CURRENCY_RATES[record.pricing.currency]), at: Date.now() },
        passengers,
      }, "Ticketed", { ticketCount: issued });
      if (!saved) return;
      workspace.refreshBalance();
      announce(() => ({
        title: t(issued === 1 ? "Ticket issued" : "{count} tickets issued", { count: issued }),
        detail: t("{amount} was charged. Available balance: {balance}.", {
          amount: money(total), balance: money(balanceCents(workspaceBalance().available)),
        }),
        links: [["View in ledger", "ledger-statements.html?" + new URLSearchParams({ pnr: record.reference, ...(BOOKING_DEMO_PREVIEW ? { demo: "1" } : {}) })]],
      }));
    }, {
      dismiss: "Not now",
      proceed: affordable ? t("Issue ticket · {amount}", { amount: money(total) }) : "Issue Ticket",
      allowed: affordable,
      summary: [
        ["PNR", record.reference], ["Route", itinerary(record)],
        [count === 1 ? "Passenger" : "Passengers", record.passengers.map(bookingPassengerName).join(", ")],
        ["Total", money(total)], ["Available balance", money(balanceCents(available))],
        ...(affordable ? [["Balance after issuing", money(Math.max(0, left))]] : []),
        ...(affordable && left < 0 ? [["Taken from credit", money(-left)]] : []),
      ],
    });
  }
  function requote() {
    if (record.status !== "Booked" || bookingDeparted(record)) return;
    const quote = requotedBooking(record);
    const before = record.pricing.total;
    const after = quote.pricing.total;
    const change = after - before;
    confirm("Requote PNR", change > 0 ? "The fare has gone up. Accept the new price to continue."
      : change < 0 ? "The fare has gone down. Accept the new price to continue." : "The price hasn’t changed. You can hold it and continue.", () => {
      if (!update({ ...quote, expires: Math.max(record.expires, Date.now() + REQUOTE_HOLD) }, "Requoted")) return;
      announce(() => ({
        title: t("New fare held"),
        detail: t("{amount} is held until {time}. Issue the ticket before then.", { amount: money(record.pricing.total), time: time(record.expires) }),
      }));
    }, {
      dismiss: "Not now", proceed: change ? "Accept new price" : "Hold this fare",
      summary: [["Previous price", money(before)], ["New price", money(after)],
        ["Difference", (change > 0 ? "+" : "") + money(change)]],
    });
  }

  function requestAfterTicketing(kind) {
    if (!canRequest()) return;
    const refund = kind === "refund";
    const label = refund ? "Request refund" : "Request date change";
    const fees = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "USD", currencyDisplay: "code" });
    const plans = record.fare.legs ?? [record.fare];
    const terms = plans.flatMap((plan, index) => {
      const amount = value => flightText("From {amount}", { amount: plan.seatIncluded !== undefined ? fees.format(value) : money(balanceCents(value)) });
      const prefix = record.fare.legs ? t(index ? "Return" : "Outbound") + " · " : "";
      return refund ? [
        [prefix + t("Refund"), t(plan.refundable ? "Partially refundable" : "Non-refundable")],
        [prefix + t("Cancellation fee"), plan.cancellation ? amount(plan.cancellation) : t("No fee")],
      ] : [[prefix + t("Change fee"), plan.changes ? amount(plan.changes) : t("No fee")]];
    });
    const refundable = plans.some(plan => plan.refundable);
    confirm(label, !refund ? "Any fare difference is added to the fee. The ticket stays valid until the change is approved."
      : refundable ? "The ticket stays valid until the refund is approved."
        : "This fare is non-refundable, so the airline may decline. The ticket stays valid until then.", () => {
      const requested = BOOKING_ACTION_REQUESTS[label];
      if (!canRequest() || !update({}, requested)) return;
      announce(() => ({ title: t(requested), detail: t("Saved to the booking history. The ticket stays valid until the request is approved.") }));
    }, {
      dismiss: "Not now", proceed: label,
      summary: [["PNR", record.reference], ["Route", itinerary(record)], ["Total", money(record.pricing.total)], ...terms],
    });
  }

  function confirm(title, caption, action, { dismiss = "Cancel", proceed = "Confirm", summary = [], allowed = true } = {}) {
    details($("#booking-confirmation-summary"), summary);
    $("#booking-confirmation-summary").hidden = !summary.length;
    $("#booking-confirmation-proceed").disabled = !allowed;
    $("#booking-confirmation-title").textContent = t(title);
    $("#booking-confirmation-message").textContent = t(caption);
    $("#booking-confirmation-dismiss").textContent = t(dismiss);
    $("#booking-confirmation-proceed").textContent = t(proceed);
    $("form", confirmation).onsubmit = event => {
      event.preventDefault();
      confirmation.close();
      if (!BOOKING_DEMO_PREVIEW) {
        const latest = readBooking(record.reference);
        if (!latest) {
          show("Reservation Information", flightElement("p", t("Reservation unavailable in this tab.")));
          return;
        }
        if (latest.bookingRevision !== record.bookingRevision) {
          record = latest;
          render();
          show("Reservation Information", flightElement("p", t("This reservation changed in another tab. Review the updated details before trying again.")));
          return;
        }
      }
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

  function update(changes, action, details = {}) {
    const event = { action, at: Date.now(), actor: POPULAR_TRAVELS_ACCOUNT.username, ...details };
    const next = { ...record, ...changes, events: [...(record.events ?? []), event] };
    try { saveBooking(next); } catch {
      show("Reservation Information", flightElement("p", t("Could not save changes in this tab.")));
      return false;
    }
    Object.assign(record, next);
    render();
    return true;
  }

  function download(title, extra = []) {
    const text = [
      title + " (DEMO)", record.reference, itinerary(record), "Total: " + money(record.pricing.total),
      ...record.passengers.map(person => [person.given, person.surname].filter(Boolean).join(" ")
        + (title === "Ticket" ? bookingTickets(record, person)
          .map(({ number, segment }) => "\n  " + number + (segment ? " · " + segment.from + " → " + segment.to : "")).join("") : "")),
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
      const child = { ...subset(move, true), created: Date.now(), createdBy: POPULAR_TRAVELS_ACCOUNT.username, events: [] };
      delete child.legacyReference;
      delete child.bookingRevision;
      const original = subset(keep, false);
      original.events = [...(record.events ?? []), { action: "Split", at: Date.now() }];
      let childSaved = false;
      try {
        child.reference = createBookingReference();
        saveBooking(child);
        childSaved = true;
        saveBooking(original);
      } catch {
        if (childSaved) {
          try { removeBooking(child); } catch { /* Storage may be unavailable. */ }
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
      flightElement("p", record.charge ? t("Charged to your agency balance on {time}.", { time: time(record.charge.at) }) : t("Demo booking. No payment was collected."))),
    history: () => show("Booking History", ...bookingHistory(record)
      .map(event => flightElement("p", time(event.at) + " · " + t(event.action)))),
    lifecycle: () => show("PNR Lifecycle", flightElement("p", t(record.status)), flightElement("p", t("Fare Time Limit") + " · " + time(record.expires))),
    rules: trigger => showFareRules(bookedItinerary(), record.request.trip, trigger, bookedFareTerms),
    pnr: () => download("Booking PNR"),
    ticket: () => download("Ticket"),
    invoice: () => download("Invoice", ["Demo booking. No payment was collected."]),
    cancel: () => confirm("Cancel PNR", "Cancel this demo reservation?", () => {
      if (!update({ status: "Cancelled" }, "Cancelled")) return;
      announce(() => ({ title: t("Booking cancelled"), detail: t("PNR {reference} is cancelled. Nothing was charged.", { reference: record.reference }) }));
    },
      { dismiss: "Keep booking", proceed: "Cancel booking" }),
    issue: issueTicket,
    requote,
    change: () => requestAfterTicketing("change"),
    refund: () => requestAfterTicketing("refund"),
    split,
  };

  const picker = new FlightSearchPicker($("#search-picker"), {});
  const renderList = record ? null : setupBookingList(Boolean(reference), picker, duplicates);
  if (record) {
    $("#reservation").addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (!button || button.disabled) return;
      const more = button.closest(".booking-more");
      if (more) more.open = false;
      actions[button.dataset.action](button);
    });
    const more = $(".booking-more");
    document.addEventListener("click", event => { if (!more.contains(event.target)) more.open = false; });
    more.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !more.open) return;
      more.open = false;
      $("summary", more).focus();
    });
    setInterval(updateDeadline, 1000);
  }
  const workspace = setupFlightWorkspace(picker, {
    title: record ? "Retrieve | Popular Travels & Tours" : listTitle + " | Popular Travels & Tours",
    onLanguageChange: renderList ?? render,
  });
  if (record && !BOOKING_DEMO_PREVIEW) {
    const storageKey = BOOKING_REGULAR_PREFIX + (record.legacyReference ?? record.reference);
    window.addEventListener("storage", event => {
      if (event.storageArea !== localStorage || event.key !== storageKey || confirmation.open) return;
      const latest = readBooking(record.reference);
      if (!latest || latest.bookingRevision === record.bookingRevision) return;
      record = latest;
      render();
    });
    window.addEventListener("pageshow", event => {
      if (!event.persisted || confirmation.open) return;
      const latest = readBooking(record.reference);
      if (latest) {
        record = latest;
        render();
      }
    });
  }
  const requestedAction = params.get("action");
  if (record && (requestedAction || justBooked)) {
    const target = new URL(location.href);
    target.searchParams.delete("action");
    target.searchParams.delete("done");
    history.replaceState(history.state, "", target);
  }
  if (record && justBooked) {
    announce(() => ({
      title: t("Booking confirmed · PNR {reference}", { reference: record.reference }),
      detail: t("Issue the ticket by {time} to keep this fare.", { time: time(record.expires) }),
    }));
  }
  if (record?.status === "Booked" && ["issue", "requote"].includes(requestedAction)) actions[requestedAction]();
  if (record && ["change", "refund"].includes(requestedAction)) actions[requestedAction]();
})();
