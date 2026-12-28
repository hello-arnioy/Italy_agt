"use strict";

const BOOKING_DEMO_PREVIEW = new URLSearchParams(location.search).get("demo") === "1";
const BOOKING_RECORD_PREFIX = BOOKING_DEMO_PREVIEW ? "popular.dashboardSample.reservation." : "popular.reservation.";
const BOOKING_REFERENCE = /^[A-Z0-9]{6}$/;
const LEGACY_BOOKING_REFERENCE = /^DEMO-[A-F0-9]{8}$/;
const BOOKING_REFERENCE_SPACE = 36 ** 6;
const BOOKING_TRAVELER_GROUPS = [["adults", "Adult", 1], ["children", "Child", .75], ["infants", "Infant", .1]];

function bookingPassengerName(passenger) {
  return [passenger?.surname, passenger?.given].map(part => part?.trim()).filter(Boolean).join("/");
}

const BOOKING_ACTION_REQUESTS = {
  "Request issue": "Issue requested",
  "Request date change": "Date change requested",
  "Request refund": "Refund requested",
};

function bookingActionControls(record, { refresh, report, issueUrl }) {
  const latest = record.events?.at(-1)?.action;
  const group = flightElement("div", "", "booking-actions");
  if (Object.values(BOOKING_ACTION_REQUESTS).includes(latest)) {
    const badge = flightElement("span", flightText(latest), "booking-status-badge");
    badge.dataset.status = latest;
    group.append(badge);
    return group;
  }

  const booked = record.status === "Booked";
  if (!booked && !["Ticketed", "Reissued"].includes(record.status)) return "—";
  if (booked) {
    const issue = flightElement("a", flightText("Issue Ticket"), "booking-action booking-action-primary");
    issue.href = issueUrl ?? bookingListUrl({ ref: record.reference, action: "issue" });
    group.append(issue);
  }

  const actions = booked ? ["Request issue"] : ["Request date change", "Request refund"];
  for (const label of actions) {
    const button = flightElement("button", flightText(label), "booking-action");
    button.type = "button";
    button.addEventListener("click", () => {
      const current = readBooking(record.reference);
      if (!current || current.status !== record.status || current.events?.at(-1)?.action !== latest) {
        refresh();
        return;
      }
      const action = BOOKING_ACTION_REQUESTS[label];
      try {
        saveBooking({ ...current, events: [...(current.events ?? []), { action, at: Date.now() }] });
      } catch {
        report("Could not save changes in this tab.");
        return;
      }
      refresh();
      report(action);
    });
    group.append(button);
  }
  return group;
}

function bookingPricing(travelers, price, currency) {
  const total = Math.round(price * SAMPLE_CURRENCY_RATES[currency] * 100);
  const active = BOOKING_TRAVELER_GROUPS.filter(([key]) => travelers[key]);
  const weights = active.reduce((sum, [key, , weight]) => sum + weight * travelers[key], 0);
  let remaining = total;
  const groups = active.map(([key, label, weight], index) => {
    const count = travelers[key];
    const subtotal = index === active.length - 1 ? remaining : Math.round(total * weight * count / weights);
    remaining -= subtotal;
    const each = Math.round(subtotal / count);
    const tax = Math.round(each * .20); // Sample taxes are included in the demo fare.
    return { label, count, subtotal, each, base: each - tax, tax };
  });
  return { total, groups, currency };
}

function saveBooking(record) {
  const { legacyReference, ...details } = record;
  if (!BOOKING_REFERENCE.test(details.reference)) throw new Error("Invalid booking reference");
  sessionStorage.setItem(BOOKING_RECORD_PREFIX + (legacyReference ?? details.reference), JSON.stringify(details));
}

function storedBooking(key) {
  try {
    return JSON.parse(sessionStorage.getItem(BOOKING_RECORD_PREFIX + key));
  } catch {
    return null;
  }
}

function formatBookingReference(value) {
  return value.toString(36).toUpperCase().padStart(6, "0");
}

function storedBookings() {
  const bookings = [];
  const legacy = [];
  const keys = Object.keys(sessionStorage).filter(key => key.startsWith(BOOKING_RECORD_PREFIX)).sort();
  for (const key of keys) {
    const reference = key.slice(BOOKING_RECORD_PREFIX.length);
    if (!BOOKING_REFERENCE.test(reference) && !LEGACY_BOOKING_REFERENCE.test(reference)) continue;
    const record = storedBooking(reference);
    if (!record) continue;
    if (LEGACY_BOOKING_REFERENCE.test(reference)) record.legacyReference = reference;
    if (BOOKING_REFERENCE.test(record.reference)) bookings.push(record);
    else if (record.legacyReference && record.legacyReference === record.reference) legacy.push(record);
  }
  const used = new Set(bookings.map(record => record.reference));
  for (const record of legacy) {
    let value = Number.parseInt(record.legacyReference.slice(5), 16) % BOOKING_REFERENCE_SPACE;
    while (used.has(formatBookingReference(value))) value = (value + 1) % BOOKING_REFERENCE_SPACE;
    record.reference = formatBookingReference(value);
    // Keep the original storage key so old links and booking receipts still resolve.
    saveBooking(record);
    used.add(record.reference);
    bookings.push(record);
  }
  return bookings;
}

function createBookingReference() {
  const used = new Set(storedBookings().map(record => record.reference));
  const random = new Uint32Array(1);
  let reference;
  do {
    reference = formatBookingReference(crypto.getRandomValues(random)[0] % BOOKING_REFERENCE_SPACE);
  } while (used.has(reference));
  return reference;
}

function readBooking(reference) {
  const key = reference?.trim().toUpperCase();
  if (!BOOKING_REFERENCE.test(key) && !LEGACY_BOOKING_REFERENCE.test(key)) return null;
  try {
    if (BOOKING_REFERENCE.test(key)) {
      const record = storedBooking(key);
      if (record?.reference === key) return record;
    }
    return storedBookings().find(record => record.reference === key || record.legacyReference === key) ?? null;
  } catch {
    return null;
  }
}

function listBookings() {
  try {
    return storedBookings().sort((a, b) => b.created - a.created);
  } catch {
    return [];
  }
}

function bookingListUrl(filters = {}) {
  const params = new URLSearchParams(filters);
  if (BOOKING_DEMO_PREVIEW) params.set("demo", "1");
  return "booking-retrieve.html" + (params.size ? "?" + params : "");
}

function bookingUrl(reference) {
  return bookingListUrl({ ref: reference });
}

const BOOKING_DASHBOARD_FILTERS = {
  awaiting: "Awaiting Ticketing",
  created: "PNRs created",
  deadlines: "Time Limits Today",
  departures: "Departures Today",
  ticketed: "Ticketed Today",
  cancelled: "Cancelled Today",
  voided: "Voided Today",
};

function bookingDeparture(record) {
  return record.segments?.[0]?.departure.date || record.request.legs[0].date;
}

function bookingCalendarDay(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function matchesDashboardFilter(record, filter, today) {
  switch (filter) {
    case "awaiting": return record.status === "Booked";
    case "created": return bookingCalendarDay(record.created) === today;
    case "deadlines": return record.status === "Booked" && bookingCalendarDay(record.expires) === today;
    case "departures": return !["Cancelled", "Voided", "Refunded"].includes(record.status) && bookingDeparture(record) === today;
    case "cancelled":
    case "voided": {
      const status = filter === "cancelled" ? "Cancelled" : "Voided";
      const event = record.events?.findLast(entry => entry.action === status);
      return bookingCalendarDay(event?.at) === today;
    }
    case "ticketed": {
      const issued = record.ticketed ?? record.events?.findLast(event => event.action === "Ticketed")?.at;
      return record.status === "Ticketed" && bookingCalendarDay(issued) === today;
    }
    default: return true;
  }
}

function bookingHistory(record) {
  return [{ action: "Booked", at: record.created }, ...(record.events ?? [])];
}

function bookingFareRules(fare, money) {
  return [
    ["Baggage", fare.baggage + " kg"],
    ["Refund", flightText(fare.refundable ? "Partially refundable" : "Non-refundable")],
    ["Flight changes", fare.changes ? flightText("From {amount}", { amount: money(fare.changes) }) : flightText("No change fee")],
    ["Cancellation", fare.cancellation === 0 ? flightText("Complimentary") : flightText("From {amount}", { amount: money(fare.cancellation) })],
  ];
}

function bookingFareRuleElements(fare, money, { showName = false } = {}) {
  const lines = (plan, format) => bookingFareRules(plan, format)
    .map(([label, value]) => flightElement("p", flightText(label) + " · " + value));
  if (!fare.legs) {
    const title = flightText("{cabin} " + fare.detail, { cabin: flightText(fare.category) });
    return [...(showName ? [flightElement("h3", title)] : []), ...lines(fare, money)];
  }
  const fees = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "USD", currencyDisplay: "code" });
  return fare.legs.map((plan, index) => {
    const section = document.createElement("section");
    const direction = flightText(index ? "Return" : "Outbound");
    section.append(flightElement("h3", `${direction} · ${flightText(plan.detail)}`), ...lines(plan, fees.format));
    return section;
  });
}
