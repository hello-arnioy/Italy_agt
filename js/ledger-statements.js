"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const form = $("#ledger-filters");
  const query = $("#ledger-query");
  const from = $("#ledger-from");
  const to = $("#ledger-to");
  const viewport = $("#ledger-table");
  const hint = $("#ledger-table-hint");
  const exportButton = $("#export-statement");
  const columns = [...viewport.querySelectorAll("th")].map(header => header.textContent);
  const payments = samplePayments().filter(record => record.status === "Approved")
    .map(({ verifiedAt, reference, agency, office, bank, amount }) => ({
      postedAt: verifiedAt, reference, agency, office, bank, description: "Payment received", debit: 0, credit: amount,
    }));
  const ticketTransactions = [
    { postedAt: "2026-12-17T09:30:00Z", reference: "TKT-0001", agency: "Islam Service Center",
      office: "Rome", description: "Ticket charge", debit: 32500, credit: 0 },
    { postedAt: "2026-12-19T11:00:00Z", reference: "TKT-0002", agency: "Sky Air Travels",
      office: "Milan", description: "Ticket charge", debit: 47000, credit: 0 },
    { postedAt: "2026-12-23T09:10:00Z", reference: "TKT-0001", agency: "Islam Service Center",
      office: "Rome", description: "Refund", debit: 0, credit: 32500 },
    { postedAt: "2027-02-11T10:15:00Z", reference: "TKT-0003", agency: "Adriatic Travel",
      office: "Naples", description: "Ticket charge", debit: 71500, credit: 0 },
    { postedAt: "2027-02-12T15:45:00Z", reference: "TKT-0002", agency: "Sky Air Travels",
      office: "Milan", description: "Refund", debit: 0, credit: 21000 },
  ];
  let balance = 0;
  const records = [...payments, ...ticketTransactions]
    .sort((first, second) => first.postedAt.localeCompare(second.postedAt)
      || first.reference.localeCompare(second.reference))
    .map(record => {
      balance += record.credit - record.debit;
      return { ...record, date: record.postedAt.slice(0, 10), balance };
    }).reverse();
  let filtered = [];
  let money;

  function updateScrollHint() {
    const overflow = !viewport.hidden && viewport.scrollWidth > viewport.clientWidth;
    hint.hidden = !overflow;
    if (overflow) viewport.setAttribute("aria-describedby", hint.id);
    else viewport.removeAttribute("aria-describedby");
  }
  const observer = new ResizeObserver(updateScrollHint);
  observer.observe(viewport);
  observer.observe(viewport.querySelector("table"));

  function render() {
    query.placeholder = flightText("Search transactions");
    const invalid = Boolean(from.value && to.value && from.value > to.value);
    $("#ledger-range-error").hidden = !invalid;
    to.setAttribute("aria-invalid", String(invalid));
    if (invalid) to.setAttribute("aria-describedby", "ledger-range-error");
    else to.removeAttribute("aria-describedby");
    const terms = query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    filtered = invalid ? [] : records.filter(record =>
      (!from.value || record.date >= from.value) && (!to.value || record.date <= to.value) &&
      terms.every(term => [record.reference, record.agency, record.office, record.bank ?? "", flightText(record.description)]
        .some(value => value.toLocaleLowerCase().includes(term))));
    const date = new Intl.DateTimeFormat(flightLocale(), {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
    $("#ledger-rows").replaceChildren(...filtered.map(record => {
      const row = document.createElement("tr");
      const amount = cents => money(cents / 100);
      for (const value of [date.format(new Date(record.date)), record.reference,
        record.agency, flightText(record.description), record.bank ?? "—",
        record.debit ? amount(record.debit) : "—", record.credit ? amount(record.credit) : "—", amount(record.balance)]) {
        row.insertCell().textContent = value;
      }
      return row;
    }));
    viewport.hidden = exportButton.disabled = !filtered.length;
    $("#ledger-empty").hidden = invalid || filtered.length > 0;
    $("#ledger-count").textContent = flightText(filtered.length === 1 ? "{count} transaction" : "{count} transactions",
      { count: new Intl.NumberFormat(flightLocale()).format(filtered.length) });
    updateScrollHint();
  }

  form.addEventListener("input", render);
  form.addEventListener("submit", event => event.preventDefault());
  exportButton.addEventListener("click", () => {
    const amount = cents => `EUR ${(cents / 100).toFixed(2)}`;
    const statement = filtered.map(record => [record.date, record.reference, record.agency,
      flightText(record.description), record.bank ?? "",
      record.debit ? amount(record.debit) : "", record.credit ? amount(record.credit) : "", amount(record.balance)]);
    downloadWorkspaceCsv("ledger-statement.csv", [columns.map(label => flightText(label)), ...statement]);
  });
  function renderWithCurrency(format) {
    money = format;
    render();
  }
  setupFlightWorkspace(picker, {
    title: "Ledger and statements | Popular Travels & Tours",
    onLanguageChange: renderWithCurrency,
    onCurrencyChange: renderWithCurrency,
  });
})();
