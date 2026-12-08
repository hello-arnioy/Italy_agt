"use strict";

const DEMO_OFFER_DURATION = 789_000;
const DAY_MS = 86_400_000;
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
  return SAMPLE_TRANSIT_TIMES[`${flight.airline}:${flight.from}`] ?? 0;
}

function resultFarePlans(match, cabin) {
  if (cabin === "All") {
    return Object.entries(CABIN_MULTIPLIERS).flatMap(([category, multiplier]) =>
      cabinFarePlans(match.code, category, match.basePrice * multiplier));
  }
  return cabinFarePlans(match.code, cabin === "Economy Standard" ? "Economy" : cabin, match.price);
}

function cabinFarePlans(code, category, price) {
  const smartBaggage = { EK: 35, QR: 40, TK: 50 };
  const baggage = smartBaggage[code] ?? 35;
  return [
    { detail: "light", price, baggage: 25, cabinBaggage: code === "AZ" ? null : 7, cabinPieces: code === "AZ" ? null : 1,
      changes: 169, cancellation: 267, refundable: false },
    { detail: "smart", price: Math.round(price * 1.017 * 100) / 100,
      baggage, cabinBaggage: 7, cabinPieces: 2, changes: 169, cancellation: 92, refundable: true },
    { detail: "flex", price: Math.round(price * 1.06 * 100) / 100,
      baggage: Math.max(40, baggage), cabinBaggage: 7, cabinPieces: 3, changes: 0, cancellation: 45, refundable: true },
  ].map(plan => ({ ...plan, category, id: `${category}-${plan.detail}` }));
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

function matchingItineraries(request) {
  const requestedLegs = [...request.legs];
  if (request.trip === "round") {
    const [first] = requestedLegs;
    requestedLegs.push({ from: first.to, to: first.from, date: request.returnDate });
  }

  const tolerance = request.flexible ? 3 : 0;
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
  return airlines.flatMap(code => {
    const services = eligible.filter(service => service.airline === code);
    const candidates = requestedLegs.map(leg => services.flatMap(service => {
      if (service.from !== leg.from || service.to !== leg.to) return [];
      const offset = Math.abs((Date.parse(service.date) - Date.parse(leg.date)) / DAY_MS);
      return offset <= tolerance ? [{ ...service, offset }] : [];
    }).sort((first, second) => first.offset - second.offset || first.fare - second.fare));

    function combine(index, itinerary, fare, duration) {
      if (index === candidates.length) {
        const id = itinerary.map(flight => `${flight.serviceId}-${flight.date}`).join("_");
        const basePrice = fare * equivalentAdults;
        return [{ id, code, itinerary, duration, basePrice, price: basePrice * cabinMultiplier }];
      }
      const previous = itinerary.at(-1);
      return candidates[index].flatMap(flight => {
        if (previous && schedule(flight).departureTimestamp < schedule(previous).arrivalTimestamp) return [];
        return combine(index + 1, [...itinerary, flight], fare + flight.fare, duration + flight.minutes);
      });
    }

    return combine(0, [], 0, 0);
  });
}

function localClockReading(time, zone) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const parts = Object.fromEntries(formatter.formatToParts(time).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function flightSchedule(flight) {
  const [departureTime, number] = SAMPLE_FLIGHT_TIMES[`${flight.airline}:${flight.from}`] ?? ["09:30", ""];
  const wallTime = Date.parse(`${flight.date}T${departureTime}:00Z`);
  let departure = wallTime;
  for (let pass = 0; pass < 2; pass++) {
    const local = localClockReading(departure, SAMPLE_TIME_ZONES[flight.from]);
    departure += wallTime - Date.parse(`${local.date}T${local.time}:00Z`);
  }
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

function flightDetailTimeline(flight) {
  const schedule = flightSchedule(flight);
  const stops = flight.via?.split(",").map(code => code.trim()) ?? [];
  const airports = [flight.from, ...stops, flight.to];
  const numbers = schedule.number.split(",").map(number => number.trim());
  const transit = stops.length ? flightTransit(flight) : 0;
  const weights = SAMPLE_SEGMENT_WEIGHTS[`${flight.airline}:${flight.from}`] ?? airports.slice(1).map(() => 1);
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
      from, to, number, aircraft: SAMPLE_AIRCRAFT[number], duration, connection,
      departure: localClockReading(departureTime, SAMPLE_TIME_ZONES[from]),
      arrival: localClockReading(arrivalTime, SAMPLE_TIME_ZONES[to]),
    };
    departureTime = arrivalTime + (connection ?? 0) * 60_000;
    return segment;
  });
}
