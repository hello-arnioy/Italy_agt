"use strict";

const BOOKING_RECORD_PREFIX = "popular.reservation.";
const BOOKING_TRAVELER_GROUPS = [["adults", "Adult", 1], ["children", "Child", .75], ["infants", "Infant", .1]];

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
  sessionStorage.setItem(BOOKING_RECORD_PREFIX + record.reference, JSON.stringify(record));
}

function readBooking(reference) {
  if (!/^DEMO-[A-F0-9]{8}$/.test(reference ?? "")) return null;
  try {
    const record = JSON.parse(sessionStorage.getItem(BOOKING_RECORD_PREFIX + reference));
    return record?.reference === reference ? record : null;
  } catch {
    return null;
  }
}

function listBookings() {
  try {
    return Object.keys(sessionStorage).filter(key => key.startsWith(BOOKING_RECORD_PREFIX))
      .map(key => readBooking(key.slice(BOOKING_RECORD_PREFIX.length))).filter(Boolean)
      .sort((a, b) => b.created - a.created);
  } catch {
    return [];
  }
}

function bookingUrl(reference) {
  return "booking-retrieve.html?ref=" + encodeURIComponent(reference);
}

function bookingFareRules(fare, money) {
  return [
    ["Baggage", fare.baggage + " kg"],
    ["Refund", flightText(fare.refundable ? "Partially refundable" : "Non-refundable")],
    ["Flight changes", fare.changes ? flightText("From {amount}", { amount: money(fare.changes) }) : flightText("No change fee")],
    ["Cancellation", flightText("From {amount}", { amount: money(fare.cancellation) })],
  ];
}
