"use strict";

const DEMO_OFFER_DURATION = 15 * 60_000;
const DAY_MS = 86_400_000;
const BOOKING_CUTOFF = 2 * 3_600_000;
const MAX_CARRY_ON_PIECES = 2;
const BAGGAGE_FILTERS = [20, 25, 30, 40, 50];
const FLIGHT_TIME_RANGES = ["00:00–05:59", "06:00–11:59", "12:00–17:59", "18:00–23:59"];

const SAMPLE_TRANSIT_TIMES = {
  "EK:DAC": 790, "EK:FCO": 120, "QR:DAC": 245, "QR:FCO": 190,
  "TK:DAC": 220, "TK:FCO": 140, "SV:DAC": 540, "SV:FCO": 440,
};

function flightStops(flight) {
  return flight.stops ?? Number(Boolean(flight.via));
}

function flightTransit(flight) {
  if (flight.transitMinutes !== undefined) return flight.transitMinutes;
  return SAMPLE_TRANSIT_TIMES[`${flight.airline}:${flight.from}`] ?? 0;
}

// Illustrative booking classes and inventory for the local demo.
const DEMO_BOOKING_CLASSES = { Economy: "NOYB", "Economy Premium": "WTEP", Business: "JCDI", "First Class": "FAPR" };

function demoFareInventory(category, fareIndex, seatsNeeded) {
  return {
    bookingClass: DEMO_BOOKING_CLASSES[category][fareIndex % DEMO_BOOKING_CLASSES[category].length],
    availableSeats: Math.max(seatsNeeded, 4 + fareIndex),
  };
}

const MAX_DEMO_FARE_OPTIONS = 9;

function demoFareOptionCount(match) {
  const key = [...match.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return 4 + key % (MAX_DEMO_FARE_OPTIONS - 3);
}

function fareOptionsPerCabin(cabin, count) {
  if (cabin !== "All") return [[cabin, count]];
  const cabins = Object.keys(CABIN_MULTIPLIERS);
  return cabins.map((category, index) => [category, Math.ceil((count - index) / cabins.length)]);
}

function resultFarePlans(match, cabin, seatsNeeded, count = demoFareOptionCount(match)) {
  return fareOptionsPerCabin(cabin, count).flatMap(([category, limit]) => {
    const price = cabin === "All" ? match.basePrice * CABIN_MULTIPLIERS[category] : match.price;
    return cabinFarePlans(match.code, category, price, seatsNeeded).slice(0, limit);
  });
}

function usesAirArabiaFareSelection(match, request) {
  return match.code === "G9" && request.trip === "round" && match.itinerary.length === 2;
}

function pairRoundTripFares(outbound, inbound) {
  return outbound.flatMap(first => inbound.map(second => ({
    id: `${first.id}~${second.id}`,
    legs: [first, second],
    category: first.category,
    price: Math.round((first.price + second.price) * 100) / 100,
    baggage: Math.min(first.baggage, second.baggage),
    cabinPieces: Math.min(first.cabinPieces, second.cabinPieces),
    refundable: first.refundable && second.refundable,
  })));
}

function airArabiaFarePlans(match, request, count, cabin = request.travelers.cabin) {
  const { adults, children, infants } = request.travelers;
  const travelers = adults + children * .75 + infants * .1;
  const [outbound, inbound] = match.itinerary;
  function legFares(leg, category, limit) {
    const price = Math.round(leg.fare * travelers * CABIN_MULTIPLIERS[category] * 100) / 100;
    return cabinFarePlans(match.code, category, price, adults + children).slice(0, limit);
  }
  return fareOptionsPerCabin(cabin, count).flatMap(([category, limit]) =>
    pairRoundTripFares(legFares(outbound, category, limit), legFares(inbound, category, count)));
}

function bookableFarePlans(match, request) {
  const { adults, children, cabin } = request.travelers;
  if (match.code === "G9") {
    const fareCabin = cabin === "All" ? "Economy" : cabin;
    const count = 3;
    return usesAirArabiaFareSelection(match, request)
      ? airArabiaFarePlans(match, request, count, fareCabin)
      : resultFarePlans(match, fareCabin, adults + children, count);
  }
  return resultFarePlans(match, cabin, adults + children);
}

function findBookableFarePlan(match, request, fareId) {
  if (!fareId) return;
  const current = bookableFarePlans(match, request).find(plan => plan.id === fareId);
  if (current) return current;

  // Preserve older booking links when a fare no longer appears among the displayed choices.
  const { cabin, adults, children } = request.travelers;
  const allOptions = MAX_DEMO_FARE_OPTIONS * Object.keys(CABIN_MULTIPLIERS).length;
  const plans = fareId.includes("~")
    ? usesAirArabiaFareSelection(match, request)
      ? airArabiaFarePlans(match, request, allOptions)
      : legacyEmiratesFarePlans(match, request)
    : resultFarePlans(match, cabin, adults + children, allOptions);
  return plans.find(plan => plan.id === fareId);
}

// Air Arabia now uses the two-step selection. Older Emirates booking links still resolve their original fares.
function legacyEmiratesFarePlans(match, request) {
  if (match.code !== "EK" || request.trip !== "round" || match.itinerary.length !== 2) return [];
  const { adults, children, infants, cabin } = request.travelers;
  const seatsNeeded = adults + children;
  const travelers = adults + children * .75 + infants * .1;
  const cabins = cabin === "All" ? Object.keys(CABIN_MULTIPLIERS) : [cabin];
  const families = [
    { detail: "Saver", multiplier: 1, baggage: 25, cabinPieces: 1, seatIncluded: false,
      changes: 100, cancellation: 150, refundable: true, miles: 2600, upgradeMiles: 195000 },
    { detail: "Flex", multiplier: 1.12, baggage: 30, cabinPieces: MAX_CARRY_ON_PIECES, seatIncluded: true,
      changes: 75, cancellation: 125, refundable: true, miles: 4600, upgradeMiles: 105000 },
    { detail: "Flex Plus", multiplier: 1.52, baggage: 35, cabinPieces: MAX_CARRY_ON_PIECES, seatIncluded: true,
      changes: 0, cancellation: 0, refundable: true, miles: 6000, upgradeMiles: 81000 },
  ];
  const [outbound, inbound] = match.itinerary;
  function legFares(leg, category) {
    return families.map((family, fareIndex) => ({
      ...family, ...demoFareInventory(category, fareIndex, seatsNeeded), category, cabinBaggage: 7,
      id: `${category}-${family.detail}`,
      price: Math.round(leg.fare * travelers * CABIN_MULTIPLIERS[category] * family.multiplier * 100) / 100,
    }));
  }
  return cabins.flatMap(category => pairRoundTripFares(legFares(outbound, category), legFares(inbound, category)));
}

function cabinFarePlans(code, category, price, seatsNeeded) {
  const smartBaggage = { EK: 35, QR: 40, TK: 50 };
  const baggage = smartBaggage[code] ?? 35;
  const plans = [
    { detail: "light", price, baggage: 25, cabinBaggage: code === "AZ" ? null : 7, cabinPieces: code === "AZ" ? null : 1,
      changes: 169, cancellation: 267, refundable: false },
    { detail: "smart", price: Math.round(price * 1.017 * 100) / 100,
      baggage, cabinBaggage: 7, cabinPieces: MAX_CARRY_ON_PIECES, changes: 169, cancellation: 92, refundable: true },
    { detail: "flex", price: Math.round(price * 1.06 * 100) / 100,
      baggage: Math.max(40, baggage), cabinBaggage: 7, cabinPieces: MAX_CARRY_ON_PIECES, changes: 0, cancellation: 45, refundable: true },
  ];
  for (const [detail, multiplier, weight, changes, cancellation] of [
    ["flex plus", 1.12, 50, 0, 20],
    ["comfort", 1.16, 50, 0, 18],
    ["comfort plus", 1.2, 55, 0, 15],
    ["flex max", 1.25, 55, 0, 10],
    ["premium flex", 1.32, 60, 0, 5],
    ["flex complete", 1.4, 65, 0, 0],
  ]) {
    plans.push({
      detail, price: Math.round(price * multiplier * 100) / 100,
      baggage: Math.max(weight, baggage), cabinBaggage: 7, cabinPieces: MAX_CARRY_ON_PIECES,
      changes, cancellation, refundable: true,
    });
  }
  return plans.map((plan, fareIndex) => ({
    ...plan, ...demoFareInventory(category, fareIndex, seatsNeeded),
    category, id: `${category}-${plan.detail.replaceAll(" ", "-")}`,
  }));
}

const SAMPLE_FLIGHT_TIMES = {
  "EK:DAC": ["18:45", "EK-583, EK-95"],
  "EK:FCO": ["20:50", "EK-96, EK-584"],
  "QR:DAC": ["10:05", "QR-641, QR-113"],
  "QR:FCO": ["15:10", "QR-132, QR-640"],
  "SV:DAC": ["02:20", "SV-803, SV-1030, SV-207"],
  "SV:FCO": ["15:10", "SV-208, SV-1029, SV-804"],
  "TK:DAC": ["06:55", "TK-713, TK-1865"],
  "TK:FCO": ["19:50", "TK-1864, TK-712"],
  "BA:FCO": ["11:35", "BA-551"],
  "BA:LHR": ["13:10", "BA-177"],
  "AZ:FCO": ["09:05", "AZ-202"],
  "AF:FCO": ["12:45", "AF-1205"],
  "AF:CDG": ["14:20", "AF-1304"],
};

const SAMPLE_TIME_ZONES = {
  DAC: "Asia/Dhaka",
  FCO: "Europe/Rome",
  LHR: "Europe/London",
  CDG: "Europe/Paris",
  JFK: "America/New_York",
  DXB: "Asia/Dubai",
  DOH: "Asia/Qatar",
  IST: "Europe/Istanbul",
  JED: "Asia/Riyadh",
  RUH: "Asia/Riyadh",
};

function shiftFlightDate(value, days) {
  return new Date(Date.parse(value) + days * DAY_MS).toISOString().slice(0, 10);
}

function shiftFlightSearch(request, days) {
  return {
    ...request,
    legs: request.legs.map(leg => ({ ...leg, date: shiftFlightDate(leg.date, days) })),
    returnDate: request.returnDate ? shiftFlightDate(request.returnDate, days) : "",
  };
}

// Fill out the dated examples with repeatable demo schedules for the requested route.
const DEMO_RESULT_TARGET = 40;
const DEMO_WEEKDAY_FARE_ADJUSTMENTS = [24, 0, 3, 6, 9, 18, 27];
const DEMO_HUBS = { G9: "SHJ", BG: "DAC", EK: "DXB", EY: "AUH", QR: "DOH", SV: "JED",
  TK: "IST", FZ: "DXB", AZ: "FCO", BA: "LHR", AF: "CDG" };

function demoFlightMinutes(from, to) {
  const origin = FLIGHT_MAP_LOCATIONS[from];
  const destination = FLIGHT_MAP_LOCATIONS[to];
  if (!origin || !destination) return 150;
  const rad = Math.PI / 180;
  const [lon1, lat1] = origin;
  const [lon2, lat2] = destination;
  const arc = Math.sin((lat2 - lat1) * rad / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(Math.min(1, arc)));
  return 30 + 5 * Math.ceil(km / 65);
}

function demoItinerary(legs, code, carrierIndex, service) {
  const seed = carrierIndex + service * 11;
  const itinerary = legs.map(({ from, to, date }, index) => {
    const hub = DEMO_HUBS[code];
    const via = (seed % 3 !== 0 && hub !== from && hub !== to) ? hub : null;
    const transitMinutes = via ? 60 + seed % 8 * 15 : 0;
    const airborne = via ? demoFlightMinutes(from, via) + demoFlightMinutes(via, to) : demoFlightMinutes(from, to);
    const minutes = airborne + transitMinutes + seed % 5 * 5;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const fare = Math.round(45 + airborne * 0.64 + (seed * 19 + index * 7) % 100)
      + DEMO_WEEKDAY_FARE_ADJUSTMENTS[weekday];
    const flightNo = 100 + service * 12 + index * 2;
    const number = via ? `${code}-${flightNo}, ${code}-${flightNo + 1}` : `${code}-${flightNo}`;
    return { from, to, date, airline: code, via, minutes, transitMinutes, fare, number };
  });

  // Reserve enough time for later legs before choosing each departure slot.
  const latest = [];
  for (let i = legs.length - 1; i >= 0; i--) {
    const nextLegLimit = i + 1 < legs.length ? latest[i + 1] - (itinerary[i].minutes + 45) * 60000 : Infinity;
    latest[i] = Math.min(legs[i].end, nextLegLimit);
    if (latest[i] < legs[i].start) return null;
  }
  let earliest = 0;
  for (const [i, flight] of itinerary.entries()) {
    const start = Math.max(earliest, legs[i].start);
    const slots = 1 + Math.floor((latest[i] - start) / 60000);
    flight.departureTimestamp = start + ((seed * 37 + i * 73 + 330) % slots) * 60000;
    earliest = flight.departureTimestamp + (flight.minutes + 45) * 60000;
  }
  return itinerary;
}

// Sales close two hours before departure, measured from when the offers were made so a chosen offer stays valid.
function matchingItineraries(request, { offeredAt = Date.now() } = {}) {
  const salesClose = offeredAt + BOOKING_CUTOFF;
  const requestedLegs = [...request.legs];
  if (request.trip === "round") {
    const [first] = requestedLegs;
    requestedLegs.push({ from: first.to, to: first.from, date: request.returnDate });
  }

  const tolerance = request.flexible && !request.exactDates ? 3 : 0;
  const airlines = request.airlines.length ? request.airlines : Object.keys(AIRLINES);
  const { adults, children, infants, cabin } = request.travelers;
  const equivalentAdults = adults + children * 0.75 + infants * 0.1;
  const cabinMultiplier = CABIN_MULTIPLIERS[cabin] ?? CABIN_MULTIPLIERS.Economy;
  const eligible = SAMPLE_SERVICES.flatMap((service, index) => {
    if (!airlines.includes(service.airline) || (request.directOnly && flightStops(service))) return [];
    return service.dates.map(date => ({ ...service, date, serviceId: index }));
  });

  const schedules = new Map();
  function schedule(flight) {
    const key = `${flight.serviceId}-${flight.date}`;
    if (!schedules.has(key)) schedules.set(key, flightSchedule(flight));
    return schedules.get(key);
  }

  // Include every eligible service/date combination for each carrier.
  const matches = airlines.flatMap(code => {
    const services = eligible.filter(service => service.airline === code);
    const candidates = requestedLegs.map(leg => services.flatMap(service => {
      if (service.from !== leg.from || service.to !== leg.to) return [];
      if (schedule(service).departureTimestamp < salesClose) return [];
      const offset = Math.abs((Date.parse(service.date) - Date.parse(leg.date)) / DAY_MS);
      return offset <= tolerance ? [{ ...service, offset }] : [];
    }).sort((first, second) => first.offset - second.offset || first.fare - second.fare));

    function combine(index, itinerary, fare, duration) {
      if (index === candidates.length) {
        const id = itinerary.map(flight => `${flight.serviceId}-${flight.date}`).join("_");
        const basePrice = fare * equivalentAdults;
        return [{ id, code, itinerary, duration, basePrice, price: basePrice * cabinMultiplier, fareType: "Public" }];
      }
      const previous = itinerary.at(-1);
      return candidates[index].flatMap(flight => {
        if (previous && schedule(flight).departureTimestamp < schedule(previous).arrivalTimestamp) return [];
        return combine(index + 1, [...itinerary, flight], fare + flight.fare, duration + flight.minutes);
      });
    }

    return combine(0, [], 0, 0);
  });

  const windows = requestedLegs.map(leg => ({
    ...leg,
    start: wallTimeTimestamp(leg.date, "00:00", SAMPLE_TIME_ZONES[leg.from]),
    end: wallTimeTimestamp(leg.date, "23:59", SAMPLE_TIME_ZONES[leg.from]),
  }));
  const carriers = Object.keys(AIRLINES);
  // Each carrier has at least 40 nonstop variants, even for a single-airline search.
  for (let service = 0; service < DEMO_RESULT_TARGET * 3 && matches.length < DEMO_RESULT_TARGET; service++) {
    for (const [carrierIndex, code] of carriers.entries()) {
      if (!airlines.includes(code)) continue;
      const itinerary = demoItinerary(windows, code, carrierIndex, service);
      if (!itinerary || itinerary[0].departureTimestamp < salesClose || (request.directOnly && itinerary.some(flightStops))) continue;
      const basePrice = itinerary.reduce((sum, leg) => sum + leg.fare, 0) * equivalentAdults;
      const duration = itinerary.reduce((sum, leg) => sum + leg.minutes, 0);
      // Give generated demo offers both published and private fare examples.
      const fareType = (carrierIndex + service) % 2 === 0 ? "Private" : "Public";
      matches.push({ id: `demo-${code}-${service}`, code, itinerary, duration, basePrice,
        price: basePrice * cabinMultiplier, fareType });
      if (matches.length >= DEMO_RESULT_TARGET) break;
    }
  }
  return matches;
}

const clockFormatters = new Map();
function localClockReading(time, zone = "UTC") {
  if (!clockFormatters.has(zone)) clockFormatters.set(zone, new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }));
  const parts = Object.fromEntries(clockFormatters.get(zone).formatToParts(time).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function wallTimeTimestamp(date, time, zone) {
  const wallTime = Date.parse(`${date}T${time}:00Z`);
  let timestamp = wallTime;
  for (let pass = 0; pass < 2; pass++) {
    const local = localClockReading(timestamp, zone);
    timestamp += wallTime - Date.parse(`${local.date}T${local.time}:00Z`);
  }
  return timestamp;
}

function flightSchedule(flight) {
  const [sampleTime, sampleNumber] = SAMPLE_FLIGHT_TIMES[`${flight.airline}:${flight.from}`] ?? ["09:30", ""];
  const departure = flight.departureTimestamp ?? wallTimeTimestamp(flight.date, sampleTime, SAMPLE_TIME_ZONES[flight.from]);
  const departureTime = localClockReading(departure, SAMPLE_TIME_ZONES[flight.from]).time;
  const number = flight.number ?? sampleNumber;
  const arrivalTimestamp = departure + flight.minutes * 60_000;
  const arrival = localClockReading(arrivalTimestamp, SAMPLE_TIME_ZONES[flight.to]);
  const arrivalOffset = (Date.parse(arrival.date) - Date.parse(flight.date)) / DAY_MS;
  return { departureTime, arrival, number, arrivalOffset, departureTimestamp: departure, arrivalTimestamp };
}

// The sample inventory stores total durations. These proportions split the
// airborne time while preserving each itinerary's published demo endpoints.
const SAMPLE_SEGMENT_WEIGHTS = {
  "EK:DAC": [325, 400], "EK:FCO": [365, 260],
  "QR:DAC": [310, 360], "QR:FCO": [345, 285],
  "TK:DAC": [500, 155], "TK:FCO": [155, 455],
  "SV:DAC": [420, 110, 330], "SV:FCO": [325, 100, 350],
};
const SAMPLE_AIRCRAFT = { "EK-583": "Boeing 77W", "EK-95": "Boeing 77W" };
// Illustrative aircraft for each airline: [flights under 5 hours, longer flights].
const SAMPLE_FLEETS = {
  G9: ["Airbus A320", "Airbus A321neo"], BG: ["Boeing 737-800", "Boeing 787-9"],
  EK: ["Boeing 77W", "Boeing 77W"], EY: ["Airbus A321neo", "Boeing 787-9"],
  QR: ["Airbus A320", "Airbus A350-900"], SV: ["Airbus A320", "Airbus A330-300"],
  TK: ["Airbus A321neo", "Airbus A330-300"], FZ: ["Boeing 737 MAX 8", "Boeing 737 MAX 8"],
  AZ: ["Airbus A320neo", "Airbus A330-900"], BA: ["Airbus A320", "Boeing 787-9"],
  AF: ["Airbus A320", "Airbus A350-900"],
};

function flightDetailTimeline(flight) {
  const schedule = flightSchedule(flight);
  const stops = flight.via?.split(",").map(code => code.trim()) ?? [];
  const airports = [flight.from, ...stops, flight.to];
  const numbers = schedule.number.split(",").map(number => number.trim());
  const transit = stops.length ? flightTransit(flight) : 0;
  const weights = (flight.number ? null : SAMPLE_SEGMENT_WEIGHTS[`${flight.airline}:${flight.from}`])
    ?? airports.slice(1).map((to, index) => demoFlightMinutes(airports[index], to));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let completedWeight = 0;
  let departureTime = schedule.departureTimestamp;
  return airports.slice(1).map((to, index) => {
    const from = airports[index];
    const airTime = flight.minutes - transit;
    const elapsedBefore = Math.round(airTime * completedWeight / totalWeight);
    completedWeight += weights[index];
    const duration = Math.round(airTime * completedWeight / totalWeight) - elapsedBefore;
    const arrivalTime = departureTime + duration * 60_000;
    const connection = index < stops.length
      ? Math.round(transit * (index + 1) / stops.length) - Math.round(transit * index / stops.length) : null;
    const number = numbers[index];
    const segment = {
      from, to, number, aircraft: SAMPLE_AIRCRAFT[number] ?? SAMPLE_FLEETS[flight.airline]?.[Number(duration >= 300)], duration, connection,
      departure: localClockReading(departureTime, SAMPLE_TIME_ZONES[from]),
      arrival: localClockReading(arrivalTime, SAMPLE_TIME_ZONES[to]),
    };
    departureTime = arrivalTime + (connection ?? 0) * 60_000;
    return segment;
  });
}
