"use strict";
/* ===== "Needs" rules (proposed PermissionRegistry `requires`) ===== */
const REQ = {};
const req = (p, ...d) => {
  if (!ALLSET.has(p)) return;
  REQ[p] = REQ[p] || new Set();
  d.forEach((x) => ALLSET.has(x) && x !== p && REQ[p].add(x));
};
FLOWS.forEach((f) =>
  f.steps.forEach((p, k) => {
    if (!isShared(p)) req(p, ...f.steps.slice(0, k), ...f.needs);
  }),
);
["1A", "1F", "TK", "FZ", "G9"].forEach((g) => {
  [
    "BOOKING_CANCEL",
    "BOOKING_SPLIT",
    "BOOKING_REQUOTE",
    "BOOKING_UPDATE",
    "BOOKING_ANCILLARY_REMOVE",
    "ANCILLARY_BAGGAGE_ADD",
    "ANCILLARY_MEAL_ADD",
    "ANCILLARY_SEAT_ADD",
    "TICKET_ISSUE",
    "TICKET_REFUND",
    "TICKET_VOID",
    "TICKET_QUOTE",
    "TICKET_RESHOP",
    "INVOICE_MANUAL",
  ].forEach((s) => {
    const p = `${g}_${s}`;
    if (!flowCount[p]) req(p, `${g}_BOOKING_RETRIVE`);
  });
  ["SEARCH_CALENDAR", "SEARCH_FARE_RULES", "SEARCH_UPSELL"].forEach((s) =>
    req(`${g}_${s}`, `${g}_SEARCH_FLIGHT`),
  );
});
req("1A_ORDER_CANCEL", "1A_ORDER_RETRIEVE");
req("1A_ORDER_VOID", "1A_ORDER_RETRIEVE");
req("1A_ORDER_ISSUE", "1A_ORDER_RETRIEVE");
req("NEXI_PAY_AND_ISSUE_TICKET", "1A_TICKET_ISSUE");
["USER", "OFFICE", "PAYMENTSLIP", "LIMIT", "ROLE", "PERMISSION"].forEach((n) => {
  req(`${n}_VIEW`, `${n}_LIST`);
  ["CREATE", "UPDATE", "DELETE", "INACTIVE", "UPLOAD", "ASSIGN"].forEach((v) =>
    req(`${n}_${v}`, `${n}_VIEW`),
  );
});
["DOCUMENT", "INVOICE", "FOP", "BANNER", "AIRLINE", "AIRPORT"].forEach((n) =>
  ["CREATE", "UPDATE", "DELETE", "UPLOAD", "DOWNLOAD", "STATUS", "PRIORITY"].forEach((v) =>
    req(`${n}_${v}`, `${n}_VIEW`),
  ),
);
["USER_PASSWORD_RESET_EMAIL", "USER_VIEW_AS", "DEVICE_BLOCK_UNBLOCK", "TWO_FACTOR_MANAGE"].forEach(
  (p) => req(p, "USER_VIEW"),
);
["OFFICE_MARGIN", "OFFICE_SEARCH_CONTROL", "GDS_OFFICE_ASSIGN"].forEach((p) =>
  req(p, "OFFICE_VIEW"),
);
req("GDS_OFFICE_UPDATE", "GDS_OFFICE_ASSIGN");
req("PERMISSION_UPDATE", "PERMISSION_ASSIGN");
req("AGREEMENT_MANAGE", "AGREEMENT_VIEW");
const reqOf = (p) => REQ[p] || new Set();
const DEP = {};
Object.entries(REQ).forEach(([p, ds]) => ds.forEach((d) => (DEP[d] = DEP[d] || new Set()).add(p)));
function closureOf(p) {
  const o = new Set(),
    st = [p];
  while (st.length) {
    const x = st.pop();
    if (o.has(x)) continue;
    o.add(x);
    reqOf(x).forEach((d) => st.push(d));
  }
  return o;
}
function dependentsIn(S, p) {
  const o = new Set(),
    st = [p];
  while (st.length) {
    const x = st.pop();
    (DEP[x] || []).forEach((d) => {
      if (S.has(d) && !o.has(d)) {
        o.add(d);
        st.push(d);
      }
    });
  }
  return o;
}
const allowed = (p, person) => !(COMPANY_ONLY.has(p) && person.officeType !== "company");
const canHave = (p, person) => [...closureOf(p)].every((x) => allowed(x, person));
