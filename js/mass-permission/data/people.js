"use strict";
/* ===== Example people (fake) ===== */
const first = [
  "Giulia",
  "Marco",
  "Sara",
  "Luca",
  "Chiara",
  "Alessandro",
  "Francesca",
  "Davide",
  "Elena",
  "Matteo",
  "Valentina",
  "Simone",
  "Laura",
  "Andrea",
  "Martina",
  "Paolo",
  "Federica",
  "Stefano",
  "Anna",
  "Roberto",
  "Ilaria",
  "Tommaso",
  "Noemi",
  "Fabio",
];
const last = [
  "Conti",
  "Ferri",
  "Galli",
  "Moretti",
  "Rinaldi",
  "Bruno",
  "Greco",
  "Marino",
  "Lombardi",
  "Costa",
  "Fontana",
  "Caruso",
  "Mariani",
  "Rizzo",
  "De Luca",
  "Testa",
  "Barbieri",
  "Villa",
  "Serra",
  "Longo",
  "Gatti",
  "Pellegrini",
  "Sala",
  "Monti",
];
const agencies = [
  "VIAGGI SOLE SRL",
  "AGENZIA MARE BLU",
  "ROMA TOUR & TRAVEL",
  "MILANO VIAGGI",
  "LAGUNA HOLIDAYS",
  "NAPOLI EXPRESS TRAVEL",
];
const MY_OFFICE = "POPULAR TRAVELS · ROMA";
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const PEOPLE = [],
  BASE = {};
function addAll(S, p) {
  closureOf(p).forEach((x) => S.add(x));
}
for (let i = 0; i < 24; i++) {
  const company = i % 5 === 4;
  const p = {
    id: i + 1,
    first: first[i],
    last: last[(i * 7) % last.length],
    office: company
      ? i % 2
        ? MY_OFFICE
        : "POPULAR TRAVELS · MILANO"
      : agencies[i % agencies.length],
    officeType: company ? "company" : "agency",
  };
  p.username = (p.first[0] + p.last.replace(/\s/g, "")).toUpperCase();
  p.name = p.first + " " + p.last;
  PEOPLE.push(p);
  const S = new Set();
  FLOWS.forEach((f) => {
    const n = f.steps.length,
      r = rand();
    const L = f.id.endsWith("book")
      ? r < 0.8
        ? n
        : r < 0.9
          ? 1
          : 0
      : r < 0.35
        ? n
        : r < 0.55
          ? n - 1
          : r < 0.7
            ? 1
            : 0;
    f.steps.slice(0, L).forEach((x) => addAll(S, x));
  });
  ALL.filter((x) => !flowCount[x]).forEach((x) => {
    if (!canHave(x, p) || x.startsWith("ROLE")) return;
    if (rand() < (isSensitive(x) ? 0.2 : 0.45)) addAll(S, x);
  });
  BASE[p.id] = S;
}
BASE[3].add("1A_TICKET_REISSUE");
BASE[3].delete("1A_TICKET_RESHOP"); // example of old, out-of-order data
BASE[8].add("1A_BOOKING_SPLIT");
BASE[8].delete("1A_BOOKING_RETRIVE");
const DRAFT = {},
  TOUCHED = {};
PEOPLE.forEach((p) => {
  DRAFT[p.id] = new Set(BASE[p.id]);
  TOUCHED[p.id] = new Set();
});
