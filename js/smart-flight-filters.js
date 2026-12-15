"use strict";

function parseSmartFlightFilters(prompt, currency) {
  const text = prompt.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const airlineText = FlightSearchPicker.searchText(prompt);
  const values = {};
  const budget = text.match(/(?:under|below|up to|at most|max(?:imum)?|budget(?: of)?|less than|sotto|meno di|fino a|al massimo|massimo)\s*(?:i\s+)?(€|\$|£|eur|usd|gbp|bdt|৳)?\s*(\d+(?:[.,]\d+|[ \u00a0]\d{3})*)(?:\s*(€|\$|£|eur|usd|gbp|bdt|৳|euro|dollars?|dollari|pounds?|sterline))?(?![\d.,]|\s*(?:kg|stops?|scali|hours?|ore|pieces?|colli)\b)/u);
  if (budget) {
    const [, prefix, numeral, suffix] = budget;
    const marks = numeral.match(/[.,]/g) ?? [];
    const lastMark = Math.max(numeral.lastIndexOf("."), numeral.lastIndexOf(","));
    const hasDecimal = marks.length > 0 && numeral.length - lastMark - 1 <= 2;
    const amount = hasDecimal
      ? Number(numeral.slice(0, lastMark).replace(/[^\d]/g, "") + "." + numeral.slice(lastMark + 1))
      : Number(numeral.replace(/[^\d]/g, ""));
    const unit = prefix ?? suffix;
    const chosen = !unit ? currency : /^(?:bdt|৳)$/.test(unit) ? "BDT" : /^(?:€|eur|euro)$/.test(unit) ? "EUR" : /^(?:£|gbp|pounds?|sterline)$/.test(unit) ? "GBP" : "USD";
    if (amount > 0 && Number.isSafeInteger(Math.round(amount * 100))) {
      values.budget = Math.round(amount / (SAMPLE_CURRENCY_RATES[chosen] ?? 1) * 100) / 100;
    }
  }

  const stops = new Set();
  if (/\b(?:non[- ]?stop|direct flights?|flights? direct|no (?:layovers?|stops?)|without (?:layovers?|stops?)|vol[oi] dirett[oi]|senza scal[oi]|0 (?:stops?|scali))\b/.test(text)) stops.add(0);
  if (/\b(?:1|one|un|uno)\s*(?:stops?|layovers?|scal[oi])\b/.test(text)) stops.add(1);
  if (/\b(?:[2-9]|two|due)\+?\s*(?:stops?|layovers?|scal[oi])\b/.test(text)) stops.add(2);
  if (stops.size) values.stops = stops.size === 3 ? null : stops;

  const baggage = text.match(/\b(20|25|30|40|50)\s*kg\b/);
  if (baggage) values.baggage = Number(baggage[1]);
  const pieces = text.match(/\b(\d+)\s*(?:pieces?|coll[oi])\b/);
  const pieceCount = Number(pieces?.[1]);
  if (pieceCount >= 1 && pieceCount <= MAX_CARRY_ON_PIECES) values.cabinPieces = pieceCount;
  if (values.cabinPieces || /\b(?:with cabin baggage|cabin baggage included|carry[- ]on included|bagaglio a mano incluso|con bagaglio a mano)\b/.test(text)) values.confirmed = true;
  if (/\b(?:refundable|rimborsabil[ei])\b/.test(text) && !/\b(?:non[- ]|not )r(?:efundable|imborsabil[ei])\b/.test(text)) values.refundable = true;

  const airlines = Object.entries(AIRLINES)
    .filter(([, name]) => (` ${airlineText} `).includes(` ${FlightSearchPicker.searchText(name)} `))
    .map(([code]) => code);
  return { values, airlines };
}
