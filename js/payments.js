"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const statuses = ["Approved", "Pending", "Rejected"];
  const records = samplePayments();
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const form = $("#payment-filters");
  const query = $("#payment-query");
  const statusButton = $("#payment-status");
  const sizeButton = $("#payment-page-size");
  const viewport = $("#payments-table");
  const hint = $("#payments-table-hint");
  const rows = $("#payment-rows");
  const pagination = $("#payment-pages");
  const exportButton = $("#export-payments");
  const resetButton = $("#clear-payment-filters");
  const columns = [...viewport.querySelectorAll("th")].map(cell => cell.textContent);
  const sortButtons = [...viewport.querySelectorAll("[data-payment-sort]")];
  const dates = [
    { key: "paid", label: "Payment Date", input: $("#payment-date"), value: "" },
    { key: "received", label: "Receiving Date", input: $("#receiving-date"), value: "" },
  ];
  let status = "";
  let applied = { query: "", status: "", dates: [] };
  let sortKey = "paid";
  let sortDirection = "descending";
  let pageSize = PAYMENT_PAGE_SIZES[0];
  let page = 1;
  let filtered = [];
  let openDisclosure = null;

  function formatDate(value) {
    const date = FlightSearchPicker.dateObject(value);
    return new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", year: "numeric" }).format(date);
  }

  function updateScrollHint() {
    const overflow = !viewport.hidden && viewport.scrollWidth > viewport.clientWidth;
    hint.hidden = !overflow;
    if (overflow) viewport.setAttribute("aria-describedby", hint.id);
    else viewport.removeAttribute("aria-describedby");
  }
  const tableObserver = new ResizeObserver(updateScrollHint);
  tableObserver.observe(viewport);
  tableObserver.observe(viewport.querySelector("table"));

  function setDetailsOpen(disclosure, open) {
    disclosure.button.setAttribute("aria-expanded", String(open));
    disclosure.details.hidden = !open;
    disclosure.row.classList.toggle("is-expanded", open);
  }

  function paymentRows(record, money, timestamp, expandedReference) {
    const row = flightElement("tr", "", "payment-item");
    const details = flightElement("tr", "", "payment-detail-row");
    details.id = "details-" + record.reference;
    const button = flightElement("button", record.agency, "payment-detail-toggle");
    button.type = "button";
    button.setAttribute("aria-label", flightText("{agency}, payment {reference}", record));
    button.setAttribute("aria-controls", details.id);
    row.insertCell().append(button);
    const values = [record.depositor, money.format(record.amount / 100), record.bank,
      formatDate(record.paid), formatDate(record.received)];
    row.append(...values.map(value => flightElement("td", value)));
    const badge = flightElement("span", flightText(record.status), "payment-badge");
    badge.dataset.status = record.status;
    row.insertCell().append(badge);

    const file = flightElement("a", flightText("Sample payment attachment.pdf"), "payment-attachment");
    file.href = "assets/payments/sample-payment-attachment.pdf";
    file.download = "sample-payment-attachment.pdf";
    file.target = "_blank";
    file.rel = "noopener";
    const icon = flightElement("img", "", "ink-icon");
    icon.src = "assets/retrieve/ledger.svg";
    icon.alt = "";
    file.append(icon);
    const remark = {
      Approved: "Payment verified.",
      Pending: "Awaiting verification.",
      Rejected: "Payment verification failed.",
    }[record.status];
    const remarks = document.createDocumentFragment();
    remarks.append(flightElement("strong", flightText("Sample payment {reference}", record)),
      flightElement("p", flightText(remark)));

    const panel = flightElement("dl", "", "payment-details");
    const fields = [
      ["Email", record.email],
      ["Uploaded at", timestamp.format(new Date(record.uploadedAt))],
      ["Verified at", record.verifiedAt ? timestamp.format(new Date(record.verifiedAt)) : flightText("N/A")],
      ["Files", file],
      ["Remarks", remarks, "payment-remarks"],
    ];
    for (const [label, value, className] of fields) {
      const field = flightElement("div", "", className);
      const description = document.createElement("dd");
      description.append(value);
      field.append(flightElement("dt", flightText(label)), description);
      panel.append(field);
    }
    const cell = details.insertCell();
    cell.colSpan = columns.length;
    cell.append(panel);

    const disclosure = { reference: record.reference, button, row, details };
    const expanded = expandedReference === record.reference;
    setDetailsOpen(disclosure, expanded);
    if (expanded) openDisclosure = disclosure;
    button.addEventListener("click", () => {
      const open = openDisclosure !== disclosure;
      if (openDisclosure) setDetailsOpen(openDisclosure, false);
      openDisclosure = open ? disclosure : null;
      if (open) setDetailsOpen(disclosure, true);
    });
    row.addEventListener("click", event => {
      if (event.target.closest("button") || window.getSelection()?.type === "Range") return;
      button.focus({ preventScroll: true });
      button.click();
    });
    return [row, details];
  }

  function updateFilterControls() {
    query.placeholder = flightText("Search by office or email…");
    statusButton.textContent = status ? flightText(status) : flightText("Payment status (all)");
    statusButton.setAttribute("aria-label", status
      ? flightText("Payment status ({status})", { status: flightText(status) })
      : statusButton.textContent);
    sizeButton.textContent = String(pageSize);
    for (const { control, clear, input } of dates) {
      control.translate();
      clear.hidden = !input.value;
    }
  }

  function render() {
    const terms = applied.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    filtered = records.filter(record => (!applied.status || record.status === applied.status)
      && applied.dates.every(({ key, value }) => !value || value === record[key])
      && terms.every(term => [record.agency, record.office, record.email].some(value => value.toLocaleLowerCase().includes(term))));
    const alternate = sortKey === "paid" ? "received" : "paid";
    const direction = sortDirection === "ascending" ? 1 : -1;
    filtered.sort((first, second) => direction * (
      first[sortKey].localeCompare(second[sortKey]) || first[alternate].localeCompare(second[alternate])));
    for (const button of sortButtons) {
      const heading = button.closest("th");
      if (button.dataset.paymentSort === sortKey) heading.setAttribute("aria-sort", sortDirection);
      else heading.removeAttribute("aria-sort");
    }
    const total = filtered.length;
    const pages = Math.ceil(total / pageSize);
    page = Math.min(page, Math.max(1, pages));
    const start = (page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);
    const money = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "EUR" });
    const timestamp = new Intl.DateTimeFormat(flightLocale(), {
      day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
    });
    const expandedReference = openDisclosure?.reference;
    openDisclosure = null;
    rows.replaceChildren(...visible.flatMap(record => paymentRows(record, money, timestamp, expandedReference)));

    updateFilterControls();
    exportButton.disabled = viewport.hidden = !total;
    $("#payments-empty").hidden = Boolean(total);
    $("#payment-count").textContent = total
      ? flightText("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total })
      : flightText("0 payments");
    renderPaymentPages(pagination, page, pages, target => {
      page = target;
      render();
    });
    updateScrollHint();
  }

  function showFirstPage() {
    page = 1;
    render();
    viewport.scrollLeft = 0;
  }

  function bindOptions(button, title, choices, getValue, choose) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      picker.preferences(button, flightText(title), choices.map(([value, label]) => ({
        value, label: flightText(label),
      })), getValue(), value => {
        picker.close(true);
        choose(value);
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  bindOptions(statusButton, "Payment status (all)", [["", "Payment status (all)"],
    ...statuses.map(value => [value, value])], () => status, value => {
    status = value;
    updateFilterControls();
  });
  bindOptions(sizeButton, "Per page", PAYMENT_PAGE_SIZES.map(value => [value, String(value)]),
    () => pageSize, value => {
      pageSize = value;
      showFirstPage();
    });

  for (const filter of dates) {
    const { input, label } = filter;
    const field = input.parentElement;
    filter.clear = field.nextElementSibling;
    filter.control = picker.dateField(input, field, {
      title: label,
      feedbackAnchor: field.parentElement,
      calendarOptions: () => ({ openOnToday: !filter.value }),
      onDate(value) {
        filter.value = value;
      },
    });
    input.addEventListener("input", () => {
      filter.clear.hidden = !input.value;
    });
    filter.clear.addEventListener("click", () => {
      filter.control.write("");
      filter.value = "";
      filter.clear.hidden = true;
      input.focus();
    });
  }

  for (const button of sortButtons) {
    button.addEventListener("click", () => {
      const field = button.dataset.paymentSort;
      sortDirection = field === sortKey && sortDirection === "descending" ? "ascending" : "descending";
      sortKey = field;
      page = 1;
      render();
    });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    applied = {
      query: query.value, status,
      dates: dates.map(({ key, value }) => ({ key, value })),
    };
    picker.close();
    showFirstPage();
  });
  resetButton.addEventListener("click", () => {
    form.reset();
    status = "";
    for (const filter of dates) {
      filter.value = "";
      filter.control.write("");
    }
    updateFilterControls();
    query.focus();
  });
  exportButton.addEventListener("click", () => {
    const values = filtered.map(record => [record.agency, record.depositor, `EUR ${(record.amount / 100).toFixed(2)}`,
      record.bank, record.paid, record.received, flightText(record.status)]);
    downloadWorkspaceCsv("payments.csv", [columns.map(label => flightText(label)), ...values]);
  });

  setupFlightWorkspace(picker, { title: "Payments | Popular Travels & Tours", onLanguageChange: render });
})();
