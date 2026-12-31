"use strict";

const BOOKING_DEMO_PREVIEW = new URLSearchParams(location.search).get("demo") === "1";
const BOOKING_RECORD_PREFIX = BOOKING_DEMO_PREVIEW ? BOOKING_PREVIEW_PREFIX : BOOKING_REGULAR_PREFIX;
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

const BOOKING_REQUEST_LINKS = { "Request date change": "change", "Request refund": "refund" };

function pendingBookingRequest(record) {
  const latest = record.events?.at(-1);
  return Object.values(BOOKING_ACTION_REQUESTS).includes(latest?.action) ? latest : null;
}

function bookingActionControls(record, { refresh, report, issueUrl, prefix = BOOKING_RECORD_PREFIX }) {
  const latest = record.events?.at(-1)?.action;
  const group = flightElement("div", "", "booking-actions");
  if (pendingBookingRequest(record)) {
    const badge = flightElement("span", flightText(latest), "booking-status-badge");
    badge.dataset.status = latest;
    group.append(badge);
    return group;
  }

  const booked = record.status === "Booked";
  if (!booked && !["Ticketed", "Reissued"].includes(record.status)) return "—";
  const expired = bookingFareExpired(record);
  function actionUrl(action) {
    const target = new URL(issueUrl ?? bookingListUrl({ ref: record.reference }), location.href);
    target.searchParams.set("action", action);
    return target;
  }
  if (booked) {
    const issue = flightElement("a", flightText(expired ? "Requote" : "Issue Ticket"), "booking-action booking-action-primary");
    issue.href = actionUrl(expired ? "requote" : "issue");
    group.append(issue);
  }

  const actions = expired ? [] : booked ? ["Request issue"] : ["Request date change", "Request refund"];
  for (const label of actions) {
    if (BOOKING_REQUEST_LINKS[label]) {
      const link = flightElement("a", flightText(label), "booking-action");
      link.href = actionUrl(BOOKING_REQUEST_LINKS[label]);
      group.append(link);
      continue;
    }
    const button = flightElement("button", flightText(label), "booking-action");
    button.type = "button";
    button.addEventListener("click", () => {
      const current = readBooking(record.reference, prefix);
      if (!current || current.status !== record.status || current.events?.at(-1)?.action !== latest) {
        refresh();
        return;
      }
      const action = BOOKING_ACTION_REQUESTS[label];
      try {
        saveBooking({ ...current, events: [...(current.events ?? []), { action, at: Date.now() }] }, prefix);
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

function saveBooking(record, prefix = BOOKING_RECORD_PREFIX) {
  const { legacyReference, ...details } = record;
  if (!BOOKING_REFERENCE.test(details.reference)) throw new Error("Invalid booking reference");
  const key = prefix + (legacyReference ?? details.reference);
  if (prefix === BOOKING_PREVIEW_PREFIX) {
    sessionStorage.setItem(key, JSON.stringify(details));
    return;
  }
  const current = savedBookingRecord(key, true);
  if (current && current.bookingRevision !== details.bookingRevision) throw new Error("Reservation changed in another tab");
  details.bookingRevision = crypto.randomUUID();
  shareBooking(key, details);
  record.bookingRevision = details.bookingRevision;
  try { sessionStorage.setItem(key, JSON.stringify(details)); } catch { /* The shared reservation has already been saved. */ }
}

function removeBooking(record, prefix = BOOKING_RECORD_PREFIX) {
  const key = prefix + (record.legacyReference ?? record.reference);
  if (prefix === BOOKING_REGULAR_PREFIX) {
    if (savedBookingRecord(key, true)?.bookingRevision !== record.bookingRevision) return;
    localStorage.removeItem(key);
  }
  sessionStorage.removeItem(key);
}

function storedBooking(key, prefix = BOOKING_RECORD_PREFIX) {
  const storageKey = prefix + key;
  const own = savedBookingRecord(storageKey);
  if (prefix !== BOOKING_REGULAR_PREFIX) return own;
  const shared = savedBookingRecord(storageKey, true);
  if (!shared) {
    shareTabBooking(storageKey, own);
    return own;
  }
  if (!own || own.created !== shared.created) return shared;
  if (own.request.childDetailsId) shared.request.childDetailsId = own.request.childDetailsId;
  // Only restore tab-local details when the passenger still occupies the same place in the booking.
  if (own.passengers.length === shared.passengers.length) shared.passengers.forEach((person, index) => {
    const previous = own.passengers[index];
    if (previous.given === person.given && previous.surname === person.surname && previous.type === person.type) {
      for (const key of TAB_ONLY_PASSENGER_FIELDS) if (Object.hasOwn(previous, key)) person[key] = previous[key];
    }
  });
  return shared;
}

function formatBookingReference(value) {
  return value.toString(36).toUpperCase().padStart(6, "0");
}

function storedBookings(prefix = BOOKING_RECORD_PREFIX, currentTabOnly = false) {
  const bookings = [];
  const legacy = [];
  const tabKeys = bookingStorageKeys(prefix);
  const sharedKeys = prefix === BOOKING_REGULAR_PREFIX && !currentTabOnly ? bookingStorageKeys(prefix, true) : [];
  const keys = [...new Set([...tabKeys, ...sharedKeys])].sort();
  for (const key of keys) {
    const reference = key.slice(prefix.length);
    if (!BOOKING_REFERENCE.test(reference) && !LEGACY_BOOKING_REFERENCE.test(reference)) continue;
    const record = currentTabOnly ? savedBookingRecord(key) : storedBooking(reference, prefix);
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
    if (currentTabOnly && prefix === BOOKING_REGULAR_PREFIX) {
      sessionStorage.setItem(prefix + record.legacyReference, JSON.stringify(record));
    } else saveBooking(record, prefix);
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

function readBooking(reference, prefix = BOOKING_RECORD_PREFIX) {
  const key = reference?.trim().toUpperCase();
  if (!BOOKING_REFERENCE.test(key) && !LEGACY_BOOKING_REFERENCE.test(key)) return null;
  try {
    if (BOOKING_REFERENCE.test(key)) {
      const record = storedBooking(key, prefix);
      if (record?.reference === key) return record;
    }
    return storedBookings(prefix).find(record => record.reference === key || record.legacyReference === key) ?? null;
  } catch {
    return null;
  }
}

function listBookings(prefix = BOOKING_RECORD_PREFIX, { currentTabOnly = false } = {}) {
  try {
    return storedBookings(prefix, currentTabOnly).sort((a, b) => b.created - a.created);
  } catch {
    return [];
  }
}

// Publish reservations from older tabs as soon as they load the updated workspace.
if (bookingStorageKeys(BOOKING_REGULAR_PREFIX).length) listBookings(BOOKING_REGULAR_PREFIX);

const REQUOTE_HOLD = 15 * 60_000;

function bookingFareExpired(record) {
  return record.status === "Booked" && record.expires <= Date.now();
}

function bookingDeparted(record) {
  return bookingDeparture(record) < flightToday();
}

// Demo repricing: an expired fare moves by up to 6%, always the same amount for the same booking and deadline.
function requotedBooking(record) {
  if (!bookingFareExpired(record)) return { fare: record.fare, pricing: record.pricing };
  const seed = [...record.reference + record.expires].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7);
  const rate = 1 + (seed % 9 - 2) / 100;
  const groups = record.pricing.groups.map(group => {
    const subtotal = Math.round(group.subtotal * rate);
    const each = Math.round(subtotal / group.count);
    const tax = Math.round(each * .20);
    return { ...group, subtotal, each, tax, base: each - tax };
  });
  return {
    fare: record.fare.price ? { ...record.fare, price: Math.round(record.fare.price * rate * 100) / 100 } : record.fare,
    pricing: { ...record.pricing, groups, total: groups.reduce((sum, group) => sum + group.subtotal, 0) },
  };
}

function bookingListUrl(filters = {}, preview = BOOKING_DEMO_PREVIEW) {
  const params = new URLSearchParams(filters);
  if (preview) params.set("demo", "1");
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
