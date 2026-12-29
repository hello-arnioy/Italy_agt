"use strict";
/* ===== Items (what the menu lists) ===== */
const STAGES = [
  ["search", "Search & book"],
  ["manage", "Manage the booking"],
  ["extras", "Extras"],
  ["ticket", "Issue the ticket"],
  ["after", "After ticketing"],
  ["reports", "Reports & invoices"],
];
const ITEMS = [];
FLOWS.forEach((f) =>
  ITEMS.push({
    key: "f:" + f.id,
    type: "flow",
    flow: f,
    g: f.g,
    name: f.name,
    perms: f.steps,
    seqKey: "flow:" + f.id.split("_")[1],
    desc: f.steps.map((p) => label(p).name).join(" → "),
    stage: /reissue/.test(f.id)
      ? "after"
      : /issue/.test(f.id)
        ? "ticket"
        : /rebook/.test(f.id)
          ? "manage"
          : "search",
  }),
);
MULTIS.forEach((m) =>
  ITEMS.push({
    key: "m:" + m.id,
    type: "multi",
    g: m.g,
    name: m.name,
    desc: m.desc,
    perms: m.perms,
    stage: m.stage,
  }),
);
/* The Amadeus order is the reference: every booking system lists its single permissions in this order */
const CANON = [
  /* search & book */ "flow:book",
  "SEARCH_CALENDAR",
  "SEARCH_FARE_RULES",
  "SEARCH_UPSELL",
  /* manage: find → open (needed first) → change details → change flights → cancel last */ "BOOKING_SEARCH",
  "BOOKING_RETRIVE",
  "ORDER_RETRIEVE",
  "BOOKING_UPDATE",
  "BOOKING_REQUOTE",
  "BOOKING_SPLIT",
  "flow:rebook",
  "BOOKING_CANCEL",
  "ORDER_CANCEL",
  /* issue: price → issue → pay by card */ "flow:issue",
  "TICKET_ISSUE",
  "ORDER_ISSUE",
  "PAY_AND_ISSUE_TICKET",
  /* after ticketing: same-day void → change → refund */ "TICKET_VOID",
  "ORDER_VOID",
  "flow:reissue",
  "TICKET_REFUND",
  /* reports */ "REPORT_SALES",
  "INVOICE_MANUAL",
];
const STARTS_HERE = new Set(["BOOKING_RETRIVE", "ORDER_RETRIEVE"]); // most booking actions need this, so it is marked
const ITEM_NAME = { TICKET_ISSUE: "Issue a ticket", ORDER_ISSUE: "Issue a ticket" }; // same name as the Amadeus 2-step "Issue a ticket"
const UNUSED_GDS = new Set(["1F_TICKET_RESHOP"]); // no screen uses it; Farelogix reissue starts with 1F_TICKET_REISSUE
ALL.filter((p) => !flowCount[p] && !inMulti.has(p)).forEach((p) => {
  const l = label(p),
    pv = provOf(p),
    r = p.split("_").slice(1).join("_");
  let g = pv,
    stage = "reports";
  if (!pv) g = p.startsWith("REPORT_") ? "reports" : "allgds";
  if (UNUSED_GDS.has(p)) {
    ITEMS.push({
      key: "p:" + p,
      type: "single",
      perm: p,
      g: "gdsunused",
      name: `${l.name} (${PROVIDERS[pv]})`,
      desc: "No screen uses this yet.",
      perms: [p],
      stage: "after",
      order: 99,
    });
    return;
  }
  if (p === "NEXI_PAY_AND_ISSUE_TICKET") stage = "ticket";
  else if (p === "BOOKING_RETRIEVE_OUTSIDE") stage = "manage";
  else if (pv)
    stage = r.startsWith("SEARCH_")
      ? "search"
      : r.startsWith("BOOKING_") ||
          r.startsWith("REBOOK_") ||
          r === "ORDER_RETRIEVE" ||
          r === "ORDER_CANCEL"
        ? "manage"
        : ["TICKET_ISSUE", "TICKET_QUOTE", "ORDER_ISSUE"].includes(r)
          ? "ticket"
          : r.startsWith("TICKET_") || r === "ORDER_VOID"
            ? "after"
            : "reports";
  ITEMS.push({
    key: "p:" + p,
    type: "single",
    perm: p,
    g,
    name: (pv && ITEM_NAME[r]) || l.name,
    desc: l.desc,
    perms: [p],
    stage,
    order: CANON.indexOf(p === "NEXI_PAY_AND_ISSUE_TICKET" ? "PAY_AND_ISSUE_TICKET" : r),
  });
});
const SENSITIVE = new Set(
  ITEMS.filter((it) => secOf(it.g).id === "sensitive")
    .flatMap((it) => it.perms)
    .concat(["NEXI_PAY_AND_ISSUE_TICKET"]),
);
const isSensitive = (p) => SENSITIVE.has(p);
const itemOfPerm = (p) => ITEMS.find((it) => it.perms.includes(p));
// Items are built once at load, so their text is translated when it is shown.
function itemDesc(it) {
  return it.type === "flow" ? it.flow.steps.map((p) => label(p).name).join(" → ") : flightText(it.desc);
}
function permName(p) {
  const it = itemOfPerm(p),
    l = label(p).name;
  const pv = provOf(p);
  if (it && it.type === "multi" && it.g !== "FZ" && it.g !== "G9") return `${flightText(it.name)}: ${l}`;
  if (it && it.type === "multi") return `${l} (${PROVIDERS[pv]})`;
  return pv ? `${l} (${PROVIDERS[pv]})` : l;
}
