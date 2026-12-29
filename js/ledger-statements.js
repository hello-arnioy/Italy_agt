"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const form = $("#ledger-filters");
  const query = $("#ledger-query");
  const transactionType = $("#ledger-type");
  const from = $("#ledger-from");
  const to = $("#ledger-to");
  const viewport = $("#ledger-table");
  const mobileHistory = $("#ledger-mobile-history");
  const hint = $("#ledger-table-hint");
  const pagination = $("#ledger-pages");
  const sizeButton = $("#ledger-page-size");
  const exportButton = $("#export-statement");
  const columns = [...viewport.querySelectorAll("th")].map(header => header.textContent);
  const payments = samplePayments().filter(record => record.status === "Approved")
    .map(({ verifiedAt, reference, bank, amount }) => ({
      postedAt: verifiedAt, reference, bank, type: "payment", description: "Payment received", debit: 0, credit: amount,
    }));
  const ticketTransactions = [
    { postedAt: "2026-12-17T09:30:00Z", reference: "TKT-0001", type: "ticket-charge",
      description: "Ticket charge", debit: 32500, credit: 0 },
    { postedAt: "2026-12-19T11:00:00Z", reference: "TKT-0002", type: "ticket-charge",
      description: "Ticket charge", debit: 47000, credit: 0 },
    { postedAt: "2026-12-23T09:10:00Z", reference: "TKT-0001", type: "refund",
      description: "Refund", debit: 0, credit: 32500 },
    { postedAt: "2027-02-11T10:15:00Z", reference: "TKT-0003", type: "ticket-charge",
      description: "Ticket charge", debit: 71500, credit: 0 },
    { postedAt: "2027-02-12T15:45:00Z", reference: "TKT-0002", type: "refund",
      description: "Refund", debit: 0, credit: 21000 },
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
  let page = 1;
  let pageSize = PAYMENT_PAGE_SIZES[0];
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

  function renderSummary(period, startDate, invalid) {
    $("#ledger-summary").hidden = invalid;
    if (invalid) return;
    const opening = records.find(record => record.date < startDate)?.balance ?? 0;
    let debit = 0;
    let credit = 0;
    for (const record of period) {
      debit += record.debit;
      credit += record.credit;
    }
    $("#ledger-opening").textContent = money(opening / 100);
    $("#ledger-total-debit").textContent = money(debit / 100);
    $("#ledger-total-credit").textContent = money(credit / 100);
    $("#ledger-closing").textContent = money((opening + credit - debit) / 100);
  }

  function renderMobileHistory(visible, date) {
    const groups = new Map();
    for (const record of visible) {
      if (!groups.has(record.date)) groups.set(record.date, []);
      groups.get(record.date).push(record);
    }
    mobileHistory.replaceChildren(...Array.from(groups, ([day, transactions]) => {
      const group = flightElement("section", "", "ledger-day");
      const heading = flightElement("header", "", "ledger-day-heading");
      const count = transactions.length;
      heading.append(flightElement("h3", date.format(new Date(day))),
        flightElement("span", flightText(count === 1 ? "{count} transaction" : "{count} transactions", { count })));
      const list = flightElement("ul", "", "ledger-day-transactions");
      for (const record of transactions) {
        const row = flightElement("li", "", "ledger-mobile-transaction");
        row.dataset.type = record.type;
        const icon = flightElement("span", "", "ledger-transaction-icon");
        icon.setAttribute("aria-hidden", "true");
        const details = flightElement("div", "", "ledger-transaction-detail");
        details.append(flightElement("strong", flightText(record.description)),
          flightElement("small", [record.reference, record.bank].filter(Boolean).join(" · ")));
        const amounts = flightElement("div", "", "ledger-transaction-amounts");
        const signed = record.debit ? `− ${money(record.debit / 100)}` : `+ ${money(record.credit / 100)}`;
        amounts.append(flightElement("strong", signed),
          flightElement("small", `${flightText("Running balance")} ${money(record.balance / 100)}`));
        row.append(icon, details, amounts);
        list.append(row);
      }
      group.append(heading, list);
      return group;
    }));
  }

  function render() {
    query.placeholder = flightText("Search transactions");
    const startDate = from.value;
    const endDate = to.value;
    const invalid = Boolean(startDate && endDate && startDate > endDate);
    $("#ledger-range-error").hidden = !invalid;
    to.setAttribute("aria-invalid", String(invalid));
    if (invalid) to.setAttribute("aria-describedby", "ledger-range-error");
    else to.removeAttribute("aria-describedby");
    const terms = query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const period = invalid ? [] : records.filter(record =>
      record.date >= startDate && (!endDate || record.date <= endDate));
    renderSummary(period, startDate, invalid);
    filtered = period.filter(record =>
      (!transactionType.value || record.type === transactionType.value) &&
      terms.every(term => [record.reference, record.bank ?? "", flightText(record.description)]
        .some(value => value.toLocaleLowerCase().includes(term))));
    const date = new Intl.DateTimeFormat(flightLocale(), {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
    const total = filtered.length;
    const pages = Math.ceil(total / pageSize);
    page = Math.min(page, Math.max(1, pages));
    const start = (page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);
    renderMobileHistory(visible, date);
    $("#ledger-rows").replaceChildren(...visible.map(record => {
      const row = document.createElement("tr");
      const amount = cents => money(cents / 100);
      for (const value of [date.format(new Date(record.date)), record.reference,
        flightText(record.description), record.bank ?? "—",
        record.debit ? amount(record.debit) : "—", record.credit ? amount(record.credit) : "—", amount(record.balance)]) {
        row.insertCell().textContent = value;
      }
      return row;
    }));
    mobileHistory.hidden = viewport.hidden = exportButton.disabled = !total;
    $("#ledger-empty").hidden = invalid || total > 0;
    $("#ledger-count").textContent = total
      ? flightText("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total })
      : flightText("{count} transactions", { count: 0 });
    sizeButton.textContent = String(pageSize);
    renderPaymentPages(pagination, page, pages, target => {
      page = target;
      render();
      viewport.scrollTop = 0;
    });
    updateScrollHint();
  }

  function applyFilters() {
    page = 1;
    render();
    viewport.scrollTop = 0;
  }

  form.addEventListener("input", applyFilters);
  form.addEventListener("submit", event => event.preventDefault());
  sizeButton.addEventListener("click", () => {
    if (picker.anchor === sizeButton) {
      picker.close(true);
      return;
    }
    picker.preferences(sizeButton, flightText("Per page"),
      PAYMENT_PAGE_SIZES.map(value => ({ value, label: String(value) })), pageSize, value => {
        picker.close(true);
        pageSize = value;
        applyFilters();
      });
    picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });
  exportButton.addEventListener("click", () => {
    const amount = cents => `EUR ${(cents / 100).toFixed(2)}`;
    const statement = filtered.map(record => [record.date, record.reference,
      flightText(record.description), record.bank ?? "",
      record.debit ? amount(record.debit) : "", record.credit ? amount(record.credit) : "", amount(record.balance)]);
    downloadWorkspaceCsv("ledger-statement.csv", [columns.map(label => flightText(label)), ...statement]);
  });
  function renderWithCurrency(format) {
    money = format;
    const code = $("#currency-button").textContent;
    const symbol = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
      .formatToParts(0).find(part => part.type === "currency").value;
    $("#ledger-account-currency").textContent = code === symbol ? code : `${code} / ${symbol}`;
    $("#ledger-available").textContent = money(WORKSPACE_ACCOUNT_BALANCE.available);
    $("#ledger-credit-limit").textContent = money(WORKSPACE_ACCOUNT_BALANCE.creditLimit);
    $("#ledger-outstanding").textContent = money(WORKSPACE_ACCOUNT_BALANCE.outstanding);
    render();
  }
  setupFlightWorkspace(picker, {
    title: "Ledger and statements | Popular Travels & Tours",
    onLanguageChange: renderWithCurrency,
    onCurrencyChange: renderWithCurrency,
  });
})();
