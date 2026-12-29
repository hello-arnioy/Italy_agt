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
  const records = samplePayments().filter(record => record.status === "Approved")
    .sort((first, second) => second.verifiedAt.localeCompare(first.verifiedAt)
      || second.reference.localeCompare(first.reference));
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
    const description = flightText("Payment received");
    filtered = invalid ? [] : records.filter(record =>
      (!from.value || record.received >= from.value) && (!to.value || record.received <= to.value) &&
      terms.every(term => [record.reference, record.agency, record.office, record.bank, description]
        .some(value => value.toLocaleLowerCase().includes(term))));
    const date = new Intl.DateTimeFormat(flightLocale(), {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
    $("#ledger-rows").replaceChildren(...filtered.map(record => {
      const row = document.createElement("tr");
      for (const value of [date.format(new Date(record.received)), record.reference,
        record.agency, description, record.bank, money(record.amount / 100)]) {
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
    const description = flightText("Payment received");
    const statement = filtered.map(record => [record.received, record.reference, record.agency,
      description, record.bank, `EUR ${(record.amount / 100).toFixed(2)}`]);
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
