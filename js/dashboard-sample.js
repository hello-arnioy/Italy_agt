"use strict";

function dashboardSampleSearches(records) {
  const booked = records.map(record => ({
    id: "sample-" + record.reference,
    at: record.created - 300_000,
    route: activityRoute(record.request),
    departure: bookingDeparture(record),
    results: 18 + record.reference.charCodeAt(2) % 15,
    search: record.request,
  }));
  const now = Date.now();
  const routes = [["DAC", "EK"], ["DAC", "QR"], ["DXB", "EK"], ["IST", "TK"], ["DOH", "QR"]];
  const browsing = Array.from({ length: 80 }, (_, index) => {
    const [to, airline] = routes[index % routes.length];
    const day = new Date(now);
    day.setDate(day.getDate() + 1 + index % 8);
    const departure = bookingCalendarDay(day);
    return {
      at: now - (index * 350 + 5) * 60_000,
      route: "FCO → " + to,
      departure,
      results: index % 11 === 10 ? 0 : 21 + index % 13,
      search: {
        trip: "one", legs: [{ from: "FCO", to, date: departure }], returnDate: "",
        travelers: { adults: 1 + index % 2, children: 0, infants: 0, cabin: "Economy Standard" },
        airlines: [airline], flexible: false, directOnly: false,
      },
    };
  });
  return [...booked, ...browsing].sort((a, b) => b.at - a.at);
}

(() => {
  if (!BOOKING_DEMO_PREVIEW) return;
  const seedKey = "popular.dashboardSample.v4";

  try {
    if (sessionStorage.getItem(seedKey)) return;
    const now = Date.now();
    const lastHourToday = new Date(now);
    lastHourToday.setHours(23, 59, 59, 999);
    const day = offset => {
      const date = new Date(now);
      date.setDate(date.getDate() + offset);
      return bookingCalendarDay(date);
    };
    const recentToday = Math.max(new Date(now).setHours(0, 0, 0, 0), now - 45 * 60_000);
    const examples = [
      ["SK4P2Q", "Elena", "Rossi", "Booked", "FCO", "DAC", "EK", 4, 21, 985],
      ["SK8N6M", "Arif", "Rahman", "Booked", "MXP", "DOH", "QR", 5, 68, 740],
      ["SK2F9A", "Sofia", "Conti", "Ticketed", "FCO", "LHR", "BA", 0, 0, 325],
      ["SK7W3C", "Maya", "Khan", "Ticketed", "FCO", "CDG", "AF", 2, 0, 285],
      ["SK5G8L", "Nora", "Costa", "Cancelled", "FCO", "JFK", "AZ", 0, 0, 865],
      ["SK6D1V", "Luca", "Marin", "Booked", "FCO", "IST", "TK", 6, 1800, 460],
      ["SK3H9B", "Sara", "Ahmed", "Booked", "DAC", "DXB", "EK", 0, 34, 390],
      ["SK9R4T", "Omar", "Ricci", "Ticketed", "FCO", "DXB", "EK", 0, 0, 715],
      ["SK2V7D", "Mina", "Roy", "Voided", "FCO", "DAC", "EK", 4, 0, 420, 0],
      ["SK3F7L", "Lea", "Riva", "Refunded", "FCO", "CDG", "AF", 3, 0, 275, 0],
      ["SK5R2L", "Ali", "Khan", "Reissued", "FCO", "IST", "TK", 5, 0, 470, 0],
      ["SK7A2L", "Nila", "Saha", "Booked", "FCO", "DAC", "EK", 6, 40, 645, 0],
    ];
    const archivedCounts = [3, 2, 4, 2, 3, 1, 2, 0, 2, 1, 3, 1];
    // The first two bookings share a passenger, which gives the Duplicate Bookings filter an example.
    const archivedTravelers = ["Giulia Ferri", "Giulia Ferri", "Hasan Mahmud", "Paolo Greco", "Nadia Islam", "Marco Villa",
      "Rina Akter", "Chiara Longo", "Tariq Aziz", "Anna Serra", "Imran Hossain", "Davide Rizzo",
      "Farah Chowdhury", "Laura Bruno", "Sami Haddad", "Elisa Gatti", "Rafiq Uddin", "Pietro Leone",
      "Tania Sultana", "Bruno Galli", "Yasmin Ali", "Carla Fontana", "Kamal Hasan", "Irene Testa"];
    let archiveNumber = 0;
    for (const [index, count] of archivedCounts.entries()) {
      const age = index + 2;
      for (let booking = 0; booking < count; booking++) {
        const reference = "HS" + String(++archiveNumber).padStart(4, "0");
        examples.push([
          reference, ...archivedTravelers[archiveNumber - 1].split(" "), archiveNumber % 6 === 0 ? "Cancelled" : "Ticketed",
          "FCO", "CDG", "AF", 1 - age, 0, 285, age,
        ]);
      }
    }

    const providers = ["Amadeus", "Farelogix", "Amadeus", "Farelogix", "Amadeus", "TKConnect", "Flydubai", "Flydubai"];
    for (const [index, [reference, given, surname, status, from, to, code, departureOffset, limit, farePrice, age]] of examples.entries()) {
      const gds = providers[index] ?? "Amadeus";
      const searchActivityId = "sample-" + reference;
      const existing = readBooking(reference);
      if (existing) {
        if (!existing.gds || !existing.searchActivityId) saveBooking({ ...existing, gds: existing.gds ?? gds, searchActivityId });
        continue;
      }
      const departure = day(departureOffset);
      const created = age === 0
        ? Math.max(new Date(now).setHours(0, 0, 0, 0), recentToday - index * 60_000)
        : new Date(day(-(age ?? 1)) + "T12:00:00").getTime() - index * 60_000;
      const actionAt = age || index === 7 ? created + 1_800_000 : recentToday;
      const ticketed = status === "Ticketed" ? actionAt : undefined;
      const request = {
        trip: "one", legs: [{ from, to, date: departure }], returnDate: "",
        travelers: { adults: 1, children: 0, infants: 0, cabin: "Economy Standard" },
        airlines: [code], flexible: false, directOnly: false,
      };
      const passenger = {
        given, surname, type: "Adult", birth: "1991-06-12", issuing: "IT",
        nationality: "IT", gender: "X", number: "SAMPLE" + (index + 1),
        expiry: "2035-06-12", preferences: {},
        ticket: ticketed ? reference + "-1" : "",
      };
      const deadline = age ? created + 3_600_000 : now + limit * 60_000;
      const expires = limit && limit < 120 ? Math.min(deadline, lastHourToday.getTime()) : deadline;
      saveBooking({
        reference, created, expires, status, ticketed, request, gds, searchActivityId,
        scheduleChanged: reference === "SK7A2L",
        contact: { email: "sample@example.com", phone: "" },
        segments: [{
          from, to, code, number: String(210 + index), duration: 195,
          departure: { date: departure, time: "15:25" },
          arrival: { date: departure, time: "18:40" },
        }],
        passengers: [passenger],
        fare: { category: "Economy", detail: "light", baggage: 25, cabinBaggage: 7, refundable: false, changes: 45, cancellation: 80 },
        pricing: bookingPricing(request.travelers, farePrice, "EUR"),
        events: reference === "SK7A2L" ? [{ action: "Issue requested", at: actionAt }]
          : status === "Booked" ? [] : [{ action: status, at: actionAt }],
      });
    }
    sessionStorage.setItem(seedKey, "1");
  } catch {
    // The dashboard remains available if this browser blocks session storage.
  }
})();
