"use strict";

const FEATURED_AIRPORTS = {
  DAC: ["Dhaka", "Bangladesh", "Hazrat Shahjalal International Airport"],
  CXB: ["Cox's Bazar", "Bangladesh", "Cox's Bazar Airport"],
  JSR: ["Jessore", "Bangladesh", "Jessore Airport"],
  CGP: ["Chittagong", "Bangladesh", "Shah Amanat International Airport"],
  SPD: ["Saidpur", "Bangladesh", "Saidpur Airport"],
  FCO: ["Rome", "Italy", "Leonardo da Vinci–Fiumicino Airport"],
  LHR: ["London", "United Kingdom", "Heathrow Airport"],
  CDG: ["Paris", "France", "Charles de Gaulle Airport"],
  JFK: ["New York", "United States", "John F. Kennedy International Airport"],
  DXB: ["Dubai", "United Arab Emirates", "Dubai International Airport"],
  IST: ["Istanbul", "Türkiye", "Istanbul Airport"],
  DOH: ["Doha", "Qatar", "Hamad International Airport"],
  MXP: ["Milan", "Italy", "Malpensa Airport"],
  SIN: ["Singapore", "Singapore", "Changi Airport"],
  BKK: ["Bangkok", "Thailand", "Suvarnabhumi Airport"],
  KUL: ["Kuala Lumpur", "Malaysia", "Kuala Lumpur International Airport"],
};

const airportCountries = new Intl.DisplayNames(["en-GB"], { type: "region" });
const countryNames = new Map();
const AIRPORTS = { ...FEATURED_AIRPORTS };

for (const [code, city, countryCode, name] of AIRPORT_CATALOG) {
  if (Object.hasOwn(FEATURED_AIRPORTS, code)) {
    AIRPORTS[code] = [...FEATURED_AIRPORTS[code], countryCode];
    continue;
  }
  if (!countryNames.has(countryCode)) countryNames.set(countryCode, airportCountries.of(countryCode));
  AIRPORTS[code] = [city, countryNames.get(countryCode), name, countryCode];
}

const AIRLINES = {
  G9: "Air Arabia",
  BG: "Biman Bangladesh Airlines",
  EK: "Emirates",
  EY: "Etihad Airways",
  QR: "Qatar Airways",
  SV: "Saudi Arabian Airlines",
  TK: "Turkish Airlines",
  FZ: "flydubai",
  AZ: "ITA Airways",
  BA: "British Airways",
  AF: "Air France",
};

const AIRLINE_LOGOS = {
  G9: "air-arabia.png",
  BG: "biman.png",
  EK: "emirates.png",
  EY: "etihad.png",
  QR: "qatar.png",
  SV: "saudia.png",
  TK: "turkish.png",
  FZ: "flydubai.png",
  AZ: "ita-airways.svg",
  BA: "british-airways.svg",
  AF: "air-france.svg",
};

// Demo dates are written for a workspace opened on DEMO_TODAY and move with the real date.
const DEMO_TODAY = "2026-12-17";
function shiftDate(value, days) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}
function flightToday() {
  return new Date().toLocaleDateString("sv-SE");
}
function flightTomorrow() {
  return shiftDate(flightToday(), 1);
}
function demoDate(value, writtenFor = DEMO_TODAY) {
  return shiftDate(value, daysBetween(writtenFor, flightToday()));
}

const DEFAULT_SEARCH = {
  trip: "round",
  legs: [{ from: "DAC", to: "FCO", date: demoDate("2026-12-20") }],
  returnDate: demoDate("2027-02-10"),
  travelers: { adults: 4, children: 0, infants: 0, cabin: "Economy" },
  airlines: [],
  flexible: true,
  directOnly: false,
};

const INITIAL_HISTORY = [
  { ...DEFAULT_SEARCH, legs: [{ from: "FCO", to: "DAC", date: demoDate("2026-12-20") }], returnDate: demoDate("2027-02-18"),
    travelers: { ...DEFAULT_SEARCH.travelers, adults: 2 } },
  { ...DEFAULT_SEARCH, trip: "one", legs: [{ from: "FCO", to: "LHR", date: demoDate("2026-12-30") }] },
  { ...DEFAULT_SEARCH, legs: [{ from: "FCO", to: "CDG", date: demoDate("2026-12-24") }], returnDate: demoDate("2026-12-26"),
    travelers: { ...DEFAULT_SEARCH.travelers, adults: 1 } },
  { ...DEFAULT_SEARCH, trip: "one", legs: [{ from: "FCO", to: "JFK", date: demoDate("2027-01-01") }],
    displayEnd: demoDate("2027-01-30"), travelers: { ...DEFAULT_SEARCH.travelers, adults: 3 } },
];

// Illustrative inventory. Each service lists the dates available in the demo.
const SAMPLE_SERVICES = [
  { from: "DAC", to: "FCO", airline: "QR", via: "DOH", dates: [demoDate("2026-12-20"), demoDate("2026-12-22")], minutes: 795, fare: 410 },
  { from: "FCO", to: "DAC", airline: "QR", via: "DOH", dates: [demoDate("2026-12-20"), demoDate("2027-02-10")], minutes: 765, fare: 390 },
  { from: "DAC", to: "FCO", airline: "EK", via: "DXB", dates: [demoDate("2026-12-19"), demoDate("2026-12-20"), demoDate("2027-02-18")], minutes: 1375, fare: 340, lightOnlyDates: [demoDate("2026-12-20")] },
  { from: "FCO", to: "DAC", airline: "EK", via: "DXB", dates: [demoDate("2026-12-20"), demoDate("2027-02-10"), demoDate("2027-02-12")], minutes: 675, fare: 365 },
  { from: "DAC", to: "FCO", airline: "TK", via: "IST", dates: [demoDate("2026-12-21"), demoDate("2027-02-18")], minutes: 780, fare: 365 },
  { from: "FCO", to: "DAC", airline: "TK", via: "IST", dates: [demoDate("2026-12-20"), demoDate("2027-02-11")], minutes: 750, fare: 385 },
  { from: "DAC", to: "FCO", airline: "SV", via: "JED, RUH", stops: 2, dates: [demoDate("2026-12-20")], minutes: 1260, fare: 475 },
  { from: "FCO", to: "DAC", airline: "SV", via: "RUH, JED", stops: 2, dates: [demoDate("2027-02-10")], minutes: 1090, fare: 450 },
  { from: "FCO", to: "LHR", airline: "BA", dates: [demoDate("2026-12-30"), demoDate("2027-01-01")], minutes: 165, fare: 118 },
  { from: "FCO", to: "LHR", airline: "AZ", dates: [demoDate("2026-12-30")], minutes: 160, fare: 109 },
  { from: "FCO", to: "CDG", airline: "AF", dates: [demoDate("2026-12-24")], minutes: 130, fare: 98 },
  { from: "CDG", to: "FCO", airline: "AF", dates: [demoDate("2026-12-26"), demoDate("2026-12-28")], minutes: 125, fare: 111 },
  { from: "FCO", to: "JFK", airline: "AZ", dates: [demoDate("2027-01-01"), demoDate("2027-01-03")], minutes: 575, fare: 414 },
  { from: "LHR", to: "JFK", airline: "BA", dates: [demoDate("2027-01-01")], minutes: 470, fare: 371 },
];

const CABIN_MULTIPLIERS = { Economy: 0.9, "Economy Premium": 1.45, Business: 2.2, "First Class": 3.4 };
const FLIGHT_CABINS = ["All", ...Object.keys(CABIN_MULTIPLIERS)];
const LEGACY_CABINS = new Map([["Economy Standard", "Economy"], ["Premium Economy", "Economy Premium"], ["First", "First Class"]]);
const SAMPLE_CURRENCY_RATES = { EUR: 1, GBP: 0.86, USD: 1.10, BDT: 140 };

function travelerCount({ adults, children, infants }) {
  return adults + children + infants;
}

function normalizeFlightTravelers(travelers) {
  const { adults, children, kids = 0, infants, cabin } = { ...DEFAULT_SEARCH.travelers, ...travelers };
  if (![adults, children, kids, infants].every(count => Number.isInteger(count) && count >= 0)) return null;
  const party = { adults, children: children + kids, infants, cabin: LEGACY_CABINS.get(cabin) ?? cabin };
  return adults >= 1 && infants <= adults && travelerCount(party) <= 9 && FLIGHT_CABINS.includes(party.cabin)
    ? party : null;
}

function isFlightDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function flightPassengerAge(birth, departure) {
  return Number(departure.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(departure.slice(5) < birth.slice(5));
}

function flightBirthDateAnniversary(date, yearsAgo, daysAfter = 0) {
  const [year, month, day] = date.split("-").map(Number);
  const birthYear = year - yearsAgo;
  const lastDay = new Date(Date.UTC(birthYear, month, 0)).getUTCDate();
  return new Date(Date.UTC(birthYear, month - 1, Math.min(day, lastDay) + daysAfter))
    .toISOString().slice(0, 10);
}

function flightChildBirthDateRange(departure, lastDate = departure) {
  const latest = flightBirthDateAnniversary(departure, 2);
  const today = new Date().toLocaleDateString("sv-SE");
  const lastTravelDate = lastDate > departure ? lastDate : departure;
  return { min: flightBirthDateAnniversary(lastTravelDate, 12, 1), max: latest < today ? latest : today };
}

function isFlightChildBirthDate(value, departure, lastDate) {
  if (!isFlightDate(value) || !isFlightDate(departure)) return false;
  const { min, max } = flightChildBirthDateRange(departure, lastDate);
  return value >= min && value <= max;
}

const FLIGHT_CHILD_DETAILS_KEY = "popular.flight-search.childBirthDates";
const FLIGHT_CHILD_DETAILS_ID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const FLIGHT_CHILD_AGES = Array.from({ length: 10 }, (_, index) => index + 2);

function readFlightChildBirthDates(request) {
  if (!request?.childDetailsId) return [];
  try {
    const stored = JSON.parse(sessionStorage.getItem(FLIGHT_CHILD_DETAILS_KEY));
    return stored?.id === request.childDetailsId && Array.isArray(stored.dates) ? stored.dates : [];
  } catch {
    return [];
  }
}

function readFlightChildAges(request) {
  const departure = request.legs[0].date;
  const dates = request.childAges ? [] : readFlightChildBirthDates(request);
  return Array.from({ length: request.travelers.children }, (_, index) => {
    const date = dates[index];
    const age = request.childAges?.[index] ?? (isFlightDate(date) && isFlightDate(departure)
      ? flightPassengerAge(date, departure) : null);
    return FLIGHT_CHILD_AGES.includes(age) ? age : null;
  });
}

function readFlightSearch(fallback = structuredClone(DEFAULT_SEARCH)) {
  const encoded = new URLSearchParams(location.search).get("search");
  if (!encoded) return fallback;
  try {
    const input = JSON.parse(encoded);
    const { trip, legs, returnDate, travelers } = input;
    if (!["one", "round", "multi"].includes(trip)) return fallback;
    if (!Array.isArray(legs) || (trip === "multi" ? legs.length < 2 || legs.length > 6 : legs.length !== 1)) return fallback;
    if (!legs.every((leg, index) => leg && Object.hasOwn(AIRPORTS, leg.from) && Object.hasOwn(AIRPORTS, leg.to)
      && leg.from !== leg.to && isFlightDate(leg.date) && (!index || leg.date >= legs[index - 1].date))) return fallback;
    if (trip === "round" && (!isFlightDate(returnDate) || returnDate < legs[0].date)) return fallback;
    const party = normalizeFlightTravelers(travelers);
    if (!party) return fallback;
    return {
      trip,
      legs: legs.map(({ from, to, date }) => ({ from, to, date })),
      returnDate: trip === "round" ? returnDate : "",
      travelers: party,
      ...(Array.isArray(input.childAges) && party.children ? {
        childAges: input.childAges.slice(0, party.children).map(age => FLIGHT_CHILD_AGES.includes(age) ? age : null),
      } : {}),
      childDetailsId: FLIGHT_CHILD_DETAILS_ID.test(input.childDetailsId) ? input.childDetailsId : undefined,
      airlines: Array.isArray(input.airlines) ? [...new Set(input.airlines.filter(code => Object.hasOwn(AIRLINES, code)))] : [],
      flexible: input.flexible === true,
      ...(input.flexible === true && input.exactDates === true ? { exactDates: true } : {}),
      directOnly: input.directOnly === true,
    };
  } catch {
    return fallback;
  }
}

function flightSearchUrl(page, request, expiresAt) {
  const params = new URLSearchParams({ search: JSON.stringify(request) });
  if (expiresAt) params.set("expires", expiresAt);
  return `${page}?${params}`;
}
