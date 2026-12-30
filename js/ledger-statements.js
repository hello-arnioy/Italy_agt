"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const form = $("#ledger-filters");
  const query = $("#ledger-query");
  query.value = new URLSearchParams(location.search).get("pnr") ?? "";
  const rangeButton = $("#ledger-range");
  const clearRange = $("#clear-ledger-range");
  const viewport = $("#ledger-table");
  const mobileHistory = $("#ledger-mobile-history");
  const hint = $("#ledger-table-hint");
  const pagination = $("#ledger-pages");
  const sizeButton = $("#ledger-page-size");
  const exportButton = $("#export-statement");
  const columns = [...viewport.querySelectorAll("th")].map(header => header.textContent);
  const payments = samplePayments().filter(record => record.status === "Approved")
    .map(({ verifiedAt, reference, bank, depositor, amount }) => ({
      postedAt: verifiedAt, reference, bank, depositor, type: "payment", indicator: "Received",
      description: "Payment received", debit: 0, credit: amount,
    }));
  const sampleTickets = {
    "TKT-0001": { pnr: "L7Q2MX", ptc: "ADT", passenger: "Marin/Luca", ticketNumber: "001-0000001001" },
    "TKT-0002": { pnr: "V8K4RD", ptc: "ADT", passenger: "Costa/Nora", ticketNumber: "001-0000001002" },
    "TKT-0003": { pnr: "H3N9BF", ptc: "CHD", passenger: "Khan/Maya", ticketNumber: "001-0000001003" },
  };
  const ticketTransactions = [
    { postedAt: demoPaymentDate("2026-12-17") + "T09:30:00Z", reference: "TKT-0001", type: "ticket-charge",
      indicator: "Sales", description: "Ticket charge", debit: 32500, credit: 0 },
    { postedAt: demoPaymentDate("2026-12-19") + "T11:00:00Z", reference: "TKT-0002", type: "ticket-charge",
      indicator: "Sales", description: "Ticket charge", debit: 47000, credit: 0 },
    { postedAt: demoPaymentDate("2026-12-23") + "T09:10:00Z", reference: "TKT-0001", type: "refund",
      indicator: "Refund", description: "Refund", debit: 0, credit: 32500 },
    { postedAt: demoPaymentDate("2027-02-11") + "T10:15:00Z", reference: "TKT-0003", type: "ticket-charge",
      indicator: "Sales", description: "Ticket charge", debit: 71500, credit: 0 },
    { postedAt: demoPaymentDate("2027-02-12") + "T15:45:00Z", reference: "TKT-0002", type: "refund",
      indicator: "Refund", description: "Refund", debit: 0, credit: 21000 },
  ];
  // Sample group tickets bring the closing balance to the main account balance shown in the sidebar.
  const net = [...payments, ...ticketTransactions].reduce((sum, record) => sum + record.credit - record.debit, 0);
  const groupTickets = [
    ["B4T8WK", "Ricci/Paolo", 6, "11T11:20", 11], ["N2F7QD", "Hossain/Farid", 5, "11T12:05", 9],
    ["R9C3LX", "Greco/Marta", 8, "11T14:40", 14], ["K6J1VP", "Ahmed/Tania", 4, "11T16:10", 8],
    ["D7M5ZH", "Bruno/Carlo", 7, "12T08:30", 13], ["T3W9GB", "Islam/Rafiq", 6, "12T09:55", 12],
    ["F8Y2NC", "Sala/Giorgia", 9, "12T11:15", 17], ["P5H6RS", "Karim/Yusuf", 8, "12T14:20", 16],
  ];
  let remaining = net - WORKSPACE_ACCOUNT_BALANCE.available * 100;
  groupTickets.forEach(([pnr, passenger, travelers, time, share], index) => {
    const amount = index === groupTickets.length - 1 ? remaining
      : Math.round((net - WORKSPACE_ACCOUNT_BALANCE.available * 100) * share / 100);
    remaining -= amount;
    const reference = "GRP-" + String(index + 1).padStart(4, "0");
    const [day, clock] = time.split("T");
    sampleTickets[reference] = { pnr, ptc: "ADT", passenger: `${passenger} +${travelers - 1}`, ticketNumber: "001-000000200" + (index + 1) };
    ticketTransactions.push({ postedAt: demoPaymentDate("2027-02-" + day) + "T" + clock + ":00Z", reference, type: "ticket-charge",
      indicator: "Sales", description: "Ticket charge", debit: amount, credit: 0 });
  });
  const PASSENGER_CODES = { Adult: "ADT", Child: "CHD", Infant: "INF" };
  for (const booking of chargedBookings()) {
    const [lead] = booking.passengers;
    const tickets = booking.passengers.flatMap(person => bookingTickets(booking, person));
    sampleTickets[booking.reference] = {
      pnr: booking.reference, ptc: PASSENGER_CODES[lead.type], 
      ticketNumber: tickets[0].number + (tickets.length > 1 ? ` +${tickets.length - 1}` : ""),
      passenger: [lead.surname, lead.given].filter(Boolean).join("/")
        + (booking.passengers.length > 1 ? ` +${booking.passengers.length - 1}` : ""),
    };
    ticketTransactions.push({
      postedAt: new Date(booking.charge.at).toISOString(), reference: booking.reference, type: "ticket-charge",
      indicator: "Sales", description: "Ticket charge", debit: booking.charge.amount, credit: 0,
    });
  }
  // Compute the running balance in posting order before displaying newest first.
  let balance = 0;
  const records = [...payments, ...ticketTransactions]
    .sort((first, second) => first.postedAt.localeCompare(second.postedAt)
      || first.reference.localeCompare(second.reference))
    .map(record => {
      balance += record.credit - record.debit;
      return { ...record, ...sampleTickets[record.reference], date: record.postedAt.slice(0, 10), balance };
    })
    .reverse();
  let filtered = [];
  let page = 1;
  let pageSize = PAYMENT_PAGE_SIZES[0];
  let startDate = "";
  let endDate = "";
  let applied = { query: query.value, start: "", end: "" };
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

  function paymentDetail(record) {
    return record.depositor ? flightText("Payment received · Depositor: {name}", { name: record.depositor })
      : flightText(record.description);
  }

  function ticketFields(record) {
    return [record.pnr, record.ptc, record.passenger, record.ticketNumber];
  }

  function renderRow(record, date) {
    const row = document.createElement("tr");
    row.insertCell().textContent = date.format(new Date(record.date));
    row.insertCell().textContent = flightText(record.indicator);
    if (record.type === "payment") {
      const detail = row.insertCell();
      detail.className = "ledger-payment-detail";
      detail.colSpan = 4;
      detail.textContent = paymentDetail(record);
    } else {
      ticketFields(record).forEach((value, index) => {
        const cell = row.insertCell();
        if (index !== 2) cell.className = "ledger-code";
        cell.textContent = value || "—";
      });
    }
    for (const value of [record.credit || null, record.debit || null, record.balance]) {
      const cell = row.insertCell();
      cell.className = "ledger-money";
      cell.textContent = value === null ? "—" : money(value / 100);
    }
    return row;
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
        const payment = record.type === "payment";
        const detail = payment ? [record.depositor, record.bank] : ticketFields(record);
        details.append(flightElement("strong", flightText(record.description)),
          flightElement("small", detail.filter(Boolean).join(" · ")));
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

  function ledgerDateFormatter() {
    return new Intl.DateTimeFormat(flightLocale(), {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
  }

  function updateRangeLabel(format = ledgerDateFormatter()) {
    const rangeLabel = startDate ? format.formatRange(new Date(startDate), new Date(endDate)) : flightText("Select date range");
    $("#ledger-range-label").textContent = rangeLabel;
    rangeButton.setAttribute("aria-label", startDate ? `${flightText("Date range")}, ${rangeLabel}` : rangeLabel);
    clearRange.hidden = !startDate;
  }

  function render() {
    query.placeholder = flightText("Search transactions");
    const terms = applied.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const period = records.filter(record =>
      record.date >= applied.start && (!applied.end || record.date <= applied.end));
    filtered = period.filter(record => {
      const searchable = [record.reference, record.bank, record.depositor, ...ticketFields(record),
        flightText(record.indicator), flightText(record.description)].filter(Boolean).join(" ").toLocaleLowerCase();
      return terms.every(term => searchable.includes(term));
    });
    const date = ledgerDateFormatter();
    updateRangeLabel(date);
    const total = filtered.length;
    const pages = Math.ceil(total / pageSize);
    page = Math.min(page, Math.max(1, pages));
    const start = (page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);
    renderMobileHistory(visible, date);
    $("#ledger-rows").replaceChildren(...visible.map(record => renderRow(record, date)));
    mobileHistory.hidden = viewport.hidden = exportButton.disabled = !total;
    $("#ledger-empty").hidden = total > 0;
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

  function showFirstPage() {
    page = 1;
    render();
    viewport.scrollTop = 0;
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    applied = { query: query.value, start: startDate, end: endDate };
    picker.close();
    showFirstPage();
  });
  rangeButton.addEventListener("click", () => {
    if (picker.anchor === rangeButton) {
      picker.close(true);
      return;
    }
    picker.calendar(rangeButton, {
      title: flightText("Date range"),
      start: startDate, end: endDate, value: startDate, viewDate: records.at(-1)?.date,
      twoMonths: matchMedia("(min-width: 701px)").matches,
      rangeStartPrompt: "Select start date", rangeEndPrompt: "Select end date",
      onRangeSelect(from, to) {
        startDate = from;
        endDate = to;
        picker.close(true);
        updateRangeLabel();
      },
    });
  });
  clearRange.addEventListener("click", () => {
    if (picker.anchor === rangeButton) picker.close();
    startDate = endDate = "";
    updateRangeLabel();
    rangeButton.focus({ preventScroll: true });
  });
  sizeButton.addEventListener("click", () => {
    if (picker.anchor === sizeButton) {
      picker.close(true);
      return;
    }
    picker.preferences(sizeButton, flightText("Per page"),
      PAYMENT_PAGE_SIZES.map(value => ({ value, label: String(value) })), pageSize, value => {
        picker.close(true);
        pageSize = value;
        showFirstPage();
      });
    picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });
  exportButton.addEventListener("click", () => {
    const amount = cents => `EUR ${(cents / 100).toFixed(2)}`;
    const statement = filtered.map(record => [
      record.date, record.type === "payment" ? paymentDetail(record) : flightText(record.indicator),
      ...ticketFields(record).map(value => value ?? ""),
      record.credit ? amount(record.credit) : "", record.debit ? amount(record.debit) : "", amount(record.balance),
    ]);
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
