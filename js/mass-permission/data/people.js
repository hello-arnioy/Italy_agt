"use strict";

let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const PEOPLE = MASS_PERMISSION_PEOPLE,
  BASE = {};
function addAll(S, p) {
  closureOf(p).forEach((x) => S.add(x));
}
for (const p of PEOPLE) {
  const company = p.officeType === "company";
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
    // Keep the original sample assignments without restricting subsequent edits.
    if ((!company && [...closureOf(x)].some((code) => SAMPLE_COMPANY_PERMISSIONS.has(code))) || x.startsWith("ROLE")) return;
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
