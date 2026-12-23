"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const statuses = ["Approved", "Pending", "Rejected"];
  const pageSizes = [10, 25, 50, 100];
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
  const dates = [
    { key: "paid", label: "Payment Date", button: $("#payment-date"), value: "" },
    { key: "received", label: "Receiving Date", button: $("#receiving-date"), value: "" },
  ];
  let status = "";
  let pageSize = pageSizes[0];
  let page = 1;
  let filtered = [];
  let openDisclosure = null;

  function samplePayments() {
    const depositors = ["Luca Bianchi", "Amina Karim", "Marco Conti", "Sofia Costa", "Nadia Rossi",
      "Omar Rahman", "Maya Ricci", "Elena Moretti", "Sara Ahmed", "Davide Romano"];
    const banks = ["BPER Banca S.p.A (BPER)", "Intesa Sanpaolo (ISP)",
      "Monte dei Paschi di Siena (MPS)", "Poste Italiane / Banco Posta (BP)"];
    const amounts = [79649, 373500, 165835];
    const offices = [
      ["Islam Service Center", "Rome", "rome@example.com"],
      ["Sky Air Travels", "Milan", "milan@example.com"],
      ["Adriatic Travel", "Naples", "naples@example.com"],
    ];
    return Array.from({ length: 32 }, (_, index) => {
      const [agency, office, email] = offices[Math.floor(index / 10) % offices.length];
      const paid = ["2026-12-15", "2026-12-15", "2026-11-21", "2027-02-10"][index % 4];
      const received = index % 10 === 0 ? "2026-12-15" : "2027-02-10";
      const status = index % 10 === 1 ? "Pending" : [4, 5].includes(index % 10) ? "Rejected" : "Approved";
      return {
        agency, office, email,
        reference: "PAY-" + String(index + 1).padStart(4, "0"),
        depositor: depositors[index % depositors.length],
        amount: amounts[index % amounts.length],
        bank: banks[[0, 1, 2, 2, 3, 1, 2, 0, 1, 3][index % 10]],
        paid, received, status,
        uploadedAt: paid + "T10:15:00Z",
        verifiedAt: status === "Pending" ? "" : received + "T16:30:00Z",
      };
    });
  }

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

  function pageButton(target, label, direction) {
    const button = flightElement("button", direction ? "" : String(target));
    button.type = "button";
    button.setAttribute("aria-label", label);
    if (direction) button.dataset.direction = direction;
    if (target === page) button.setAttribute("aria-current", "page");
    button.disabled = target < 1 || target > Math.ceil(filtered.length / pageSize);
    button.addEventListener("click", () => {
      page = target;
      render();
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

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

  function render() {
    const terms = query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    filtered = records.filter(record => (!status || record.status === status)
      && dates.every(({ key, value }) => !value || value === record[key])
      && terms.every(term => [record.agency, record.office, record.email].some(value => value.toLocaleLowerCase().includes(term))));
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

    query.placeholder = flightText("Search by office or email…");
    statusButton.textContent = status ? flightText(status) : flightText("Payment status (all)");
    statusButton.setAttribute("aria-label", status
      ? flightText("Payment status ({status})", { status: flightText(status) })
      : statusButton.textContent);
    sizeButton.textContent = String(pageSize);
    for (const { button, label, value } of dates) {
      button.querySelector("span").textContent = value ? formatDate(value) : flightText(label);
      button.setAttribute("aria-label", value
        ? flightText("{label}, {date}", { label: flightText(label), date: formatDate(value) }) : flightText(label));
      button.nextElementSibling.hidden = !value;
    }
    exportButton.disabled = viewport.hidden = !total;
    $("#payments-empty").hidden = Boolean(total);
    resetButton.hidden = !status && !terms.length && !dates.some(({ value }) => value);
    $("#payment-count").textContent = total
      ? flightText("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total })
      : flightText("0 payments");
    pagination.hidden = pages < 2;
    pagination.replaceChildren();
    if (pages > 1) {
      const first = Math.max(1, Math.min(page - 1, pages - 3));
      pagination.append(pageButton(page - 1, flightText("Previous page"), "previous"));
      for (let number = first; number <= Math.min(first + 3, pages); number++) {
        pagination.append(pageButton(number, flightText("Page {page}", { page: number })));
      }
      pagination.append(pageButton(page + 1, flightText("Next page"), "next"));
    }
    updateScrollHint();
  }

  function applyFilters() {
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
        applyFilters();
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  bindOptions(statusButton, "Payment status (all)", [["", "Payment status (all)"],
    ...statuses.map(value => [value, value])], () => status, value => { status = value; });
  bindOptions(sizeButton, "Per page", pageSizes.map(value => [value, String(value)]),
    () => pageSize, value => { pageSize = value; });

  for (const filter of dates) {
    const { button, label } = filter;
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      picker.calendar(button, {
        title: flightText(label),
        value: filter.value,
        singleMonth: true,
        openOnToday: true,
        onSelect(value) {
          filter.value = value;
          picker.close(true);
          applyFilters();
        },
      });
    });
    button.nextElementSibling.addEventListener("click", () => {
      filter.value = "";
      applyFilters();
      button.focus();
    });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    applyFilters();
  });
  query.addEventListener("input", applyFilters);
  resetButton.addEventListener("click", () => {
    form.reset();
    status = "";
    for (const filter of dates) filter.value = "";
    applyFilters();
    query.focus();
  });
  exportButton.addEventListener("click", () => {
    const values = filtered.map(record => [record.agency, record.depositor, `EUR ${(record.amount / 100).toFixed(2)}`,
      record.bank, record.paid, record.received, flightText(record.status)]);
    downloadWorkspaceCsv("payments.csv", [columns.map(label => flightText(label)), ...values]);
  });

  setupFlightWorkspace(picker, { title: "Payments | Popular Travels & Tours", onLanguageChange: render });
})();
