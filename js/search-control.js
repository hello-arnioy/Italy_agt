"use strict";

const SEARCH_CONTROL_KEY = "popular.configuration.searchControl";
const SEARCH_CONTROL_STATUSES = ["Blocked", "Active", "Graced"];

// The visible offices in the reference are an example snapshot. Emails and unshown records are left unspecified.
function referenceSearchOffices() {
  return [
    ["Chowdhury Salek Uddin", "P"],
    ["Amici Alimeltri", "", "2025-05-07", 240],
    ["Rifixura Di Khan Md Imran", "E", "2026-12-10", 740],
    ["Rana Masud", "E", "2026-12-19", 1220],
    ["Wanderlust S.R.L. Semplific…", ""],
    ["Madina Minimarket Di Faru…", "P", "2026-10-12", 670],
    ["Azad Multiservizi Di Azad S…", "P"],
    ["Azad Telecom & Multiserviz…", "E", "2026-12-24", 2380],
    ["Branduro Di Fahim Moham…", "P", "2026-12-21", 988],
    ["Robin Hossain", "", "2024-12-10", 968.12],
    ["Rahman Shompa", "P"],
    ["Shikder Shabaz", "P"],
    ["Hossain Ikram", "P"],
    ["CAF BANGLA SHAHADAT H…", "B", "2026-12-29", 5000, 0, 100, "2026-12-29T12:50:01"],
    ["FARIHA INTERNATIONAL", "B", "2026-12-23", 1500, 31.30, 100, "2026-12-09T17:01:21"],
    ["Impresa Multiservizi Kamru…", "D", "2026-12-19", 245.42, 0, 100, "2026-07-27T19:40:23"],
    ["VIOLY", "B", "2026-12-30", 1000, 1667.54, 200, "2026-12-22T17:22:43", "2026-12-22", "2027-01-07"],
    ["Hazera Market", "D", "2026-12-28", 2770, 0, 100, "2026-12-23T16:08:35"],
    ["Light House Travel & Tours …", "B", "2026-12-26", 3307, 5864.26, 4000, "2026-12-26T18:19:11"],
    ["Amin Mohamed Ruhul", "E", "2026-02-09", 55, 53.82],
    ["Dubai Travels", "A", "2026-12-30", 8296, 28307.64, 100, "2026-11-17T10:03:21"],
    ["Sushanto Telecom", "D", "2026-12-17", 728, 997.87, 100, "2026-08-09T12:58:46"],
    ["TECH MILANO", "B", "2026-12-29", 5000, 3849.65, 100, "2026-12-06T12:08:08"],
  ].map(([name, code, transactionDate = "", amount = 0, due = 0, limit = 100, updated = "", graceStart = "", graceEnd = ""]) =>
    ({ id: "reference:" + name, name, code, transactionDate, amount, due, limit, updated, graceStart, graceEnd,
      status: graceStart ? "Graced" : "Active" }));
}

function searchControlOffices(changes) {
  const agencyPayments = new Map();
  for (const payment of samplePayments()) {
    if (payment.status !== "Approved") continue;
    if (!agencyPayments.has(payment.agency)) agencyPayments.set(payment.agency, []);
    agencyPayments.get(payment.agency).push(payment);
  }
  const directory = agencyDirectory().map(agency => {
    const payments = (agencyPayments.get(agency.name) ?? []).sort((first, second) =>
      second.paid.localeCompare(first.paid) || second.reference.localeCompare(first.reference));
    const payment = payments[0];
    return {
      ...agency, id: "office:" + agency.name,
      transactionDate: payment?.paid ?? "", amount: payment ? payment.amount / 100 : null,
      payments,
      users: listAgencyUsers(agency),
    };
  });
  return [...referenceSearchOffices(), ...directory].map(office => ({ ...office, ...changes[office.id] }));
}

function matchingSearchOffices(offices, { query, status }) {
  const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const digits = query.replace(/\D/g, "");
  const phoneQuery = digits && /^[\d\s+().-]+$/.test(query);
  return offices.filter(office => {
    if (status && office.status !== status) return false;
    if (!terms.length) return true;
    const contacts = [office, ...(office.users ?? [])];
    const fields = [office.name, ...contacts.flatMap(contact => [contact.username, contact.email, contact.mobile, contact.phone])]
      .map(normalize);
    return terms.every(term => fields.some(value => value.includes(term)))
      || Boolean(phoneQuery && contacts.some(contact =>
        [contact.mobile, contact.phone].some(number => number?.replace(/\D/g, "").includes(digits))));
  });
}

(() => {
  const $ = selector => document.querySelector(selector);
  const t = flightText;
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const query = $("#office-query");
  const statusButton = $("#office-status-filter");
  const sortButton = $("#catalog-sort");
  const sizeButton = $("#catalog-page-size");
  const viewport = $("#catalog-table");
  const rows = $("#office-rows");
  const pagination = $("#catalog-pages");
  const dialog = $("#office-dialog");
  const editor = $("#office-editor");
  const statusInput = $("#office-edit-status");
  const limitInput = $("#office-edit-limit");
  const grace = $("#office-grace");
  const graceStart = $("#office-grace-start");
  const graceEnd = $("#office-grace-end");
  const editError = $("#office-edit-error");
  const feedback = $("#search-control-feedback");
  const statusChoices = [["", "Status (any)"], ...SEARCH_CONTROL_STATUSES.map(status => [status, status])];
  const sortChoices = [["ascending", "Sort by Name (A–Z)"], ["descending", "Sort by Name (Z–A)"]];
  const actions = [
    ["guest", "View as a Guest"],
    ["ledger", "View Ledger"],
    ["operation", "Operation"],
    ["access", "Manage Access"],
  ];
  let submittedQuery = "";
  let status = "";
  let sorting = "ascending";
  let page = 1;
  let pageSize = PAYMENT_PAGE_SIZES[0];
  let selectedOffice;
  let dateFormat, timeFormat, moneyFormat;

  const savedChanges = () => readPreference(SEARCH_CONTROL_KEY, {});
  const amount = value => value == null ? "—" : moneyFormat.format(value);
  const day = value => value ? dateFormat.format(FlightSearchPicker.dateObject(value)) : "—";
  const time = value => value ? timeFormat.format(new Date(value)) : "—";
  const gracePeriod = office => office.graceStart && office.graceEnd
    ? dateFormat.formatRange(FlightSearchPicker.dateObject(office.graceStart), FlightSearchPicker.dateObject(office.graceEnd)) : "—";

  function bindOptions(button, title, options, selected, choose) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      picker.preferences(button, t(title), options.map(([value, label]) => ({ value, label: t(label) })), selected(), value => {
        picker.close(true);
        choose(value);
      });
    });
  }

  function details(entries) {
    $("#office-details").replaceChildren(...entries.map(([label, value]) => {
      const row = flightElement("div", "");
      row.append(flightElement("dt", t(label)), flightElement("dd", value));
      return row;
    }));
  }

  function updateGraceFields() {
    const enabled = statusInput.value === "Graced";
    grace.hidden = !enabled;
    graceStart.required = graceEnd.required = enabled;
  }

  function openOffice(office, action) {
    picker.close();
    $("#office-dialog-title").textContent = t(actions.find(([key]) => key === action)[1]);
    $("#office-dialog-name").textContent = office.name;
    editor.hidden = action !== "access";
    $("#office-guest-note").hidden = action !== "guest";
    editError.hidden = true;
    details([]);
    if (action === "access") {
      selectedOffice = office.id;
      statusInput.replaceChildren(...SEARCH_CONTROL_STATUSES.map(value => new Option(t(value), value)));
      if (SEARCH_CONTROL_STATUSES.includes(office.status)) {
        statusInput.value = office.status;
      } else {
        const placeholder = new Option(t("Select status"), "", true, true);
        placeholder.disabled = true;
        statusInput.prepend(placeholder);
        statusInput.value = "";
      }
      limitInput.value = office.limit ?? "";
      graceStart.value = office.graceStart ?? "";
      graceEnd.value = office.graceEnd ?? "";
      updateGraceFields();
    } else if (action === "operation") {
      const changes = office.history ?? [];
      details(changes.length ? changes.map(change => [change.status, time(change.at)])
        : [["Status", t(office.status)], ["Status Updated", time(office.updated)]]);
    } else if (action === "ledger") {
      const transactions = office.payments?.length
        ? office.payments.map(payment => [payment.reference, day(payment.paid) + " · " + amount(payment.amount / 100)])
        : [["Last Transaction Date", day(office.transactionDate)], ["Last Transaction Amount", amount(office.amount)]];
      details([...transactions, ["Due", amount(office.due)], ["Due Limit", amount(office.limit)]]);
    } else {
      details([["Email", office.email || "—"], ["Status", t(office.status)], ["Grace Period", gracePeriod(office)],
        ["Due", amount(office.due)], ["Due Limit", amount(office.limit)]]);
    }
    openWorkspaceRecord(dialog);
  }

  function makeOfficeRow(office) {
    const row = document.createElement("tr");
    const name = flightElement("div", office.name, "office-name");
    if (office.code) name.append(flightElement("span", office.code, "office-code"));
    const badge = flightElement("span", t(office.status), "user-status");
    badge.dataset.status = office.status;
    row.insertCell().append(name);
    row.insertCell().append(badge);
    for (const value of [time(office.updated), gracePeriod(office), day(office.transactionDate)]) {
      const cell = row.insertCell();
      cell.className = "office-date";
      cell.textContent = value;
    }
    for (const value of [office.amount, office.due, office.limit]) {
      const cell = row.insertCell();
      cell.className = "office-money";
      cell.textContent = amount(value);
    }
    const button = flightElement("button", "", "catalog-row-action");
    button.type = "button";
    button.dataset.office = office.id;
    const label = t("Actions for {name}", { name: office.name });
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "search-picker");
    button.append(flightIcon("more-vert", "ink-icon"));
    bindOptions(button, label, actions, () => null, action => openOffice(office, action));
    row.insertCell().append(button);
    return row;
  }

  function render() {
    if (picker.anchor && rows.contains(picker.anchor)) picker.close();
    dateFormat = new Intl.DateTimeFormat(flightLocale(), { day: "2-digit", month: "short", year: "numeric" });
    timeFormat = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeStyle: "medium" });
    moneyFormat = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "EUR" });
    statusButton.textContent = t(status || "Status (any)");
    sortButton.textContent = t(sortChoices.find(([value]) => value === sorting)[1]);
    $("#office-name-heading").setAttribute("aria-sort", sorting);
    sizeButton.textContent = String(pageSize);
    const collator = new Intl.Collator(flightLocale(), { sensitivity: "base", numeric: true });
    const direction = sorting === "ascending" ? 1 : -1;
    const matches = matchingSearchOffices(searchControlOffices(savedChanges()), { query: submittedQuery, status })
      .sort((first, second) => direction * collator.compare(first.name, second.name));
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    page = Math.min(page, pages);
    const start = (page - 1) * pageSize;
    const visible = matches.slice(start, start + pageSize);
    rows.replaceChildren(...visible.map(makeOfficeRow));
    viewport.hidden = !visible.length;
    $("#office-empty").hidden = Boolean(visible.length);
    $("#office-count").textContent = visible.length
      ? t("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total: matches.length })
      : t("0 records");
    renderPaymentPages(pagination, page, pages, showPage);
  }

  function showPage(target) {
    page = target;
    render();
    viewport.scrollTop = 0;
  }

  bindOptions(statusButton, "Status", statusChoices, () => status, value => { status = value; showPage(1); });
  bindOptions(sortButton, "Sort by name", sortChoices, () => sorting, value => { sorting = value; showPage(1); });
  bindOptions(sizeButton, "Per page", PAYMENT_PAGE_SIZES.map(value => [value, String(value)]), () => pageSize, value => {
    pageSize = value;
    showPage(1);
  });
  $("#search-control-filters").addEventListener("submit", event => {
    event.preventDefault();
    submittedQuery = query.value;
    picker.close();
    showPage(1);
  });
  $("#office-reset").addEventListener("click", () => {
    query.value = submittedQuery = status = "";
    showPage(1);
    query.focus();
  });
  statusInput.addEventListener("change", updateGraceFields);
  editor.addEventListener("submit", event => {
    event.preventDefault();
    const graced = statusInput.value === "Graced";
    if (graced && graceEnd.value < graceStart.value) {
      editError.textContent = t("End date must be on or after start date.");
      editError.hidden = false;
      graceEnd.focus();
      return;
    }
    const changes = savedChanges();
    const office = searchControlOffices(changes).find(item => item.id === selectedOffice);
    if (!office) return;
    const updated = statusInput.value === office.status ? office.updated : new Date().toISOString();
    const history = [...(office.history ?? [])];
    if (updated !== office.updated) {
      if (!history.length && office.updated) history.push({ status: office.status, at: office.updated });
      history.unshift({ status: statusInput.value, at: updated });
    }
    const key = office.id;
    try {
      localStorage.setItem(SEARCH_CONTROL_KEY, JSON.stringify({ ...changes, [key]: {
        status: statusInput.value, limit: limitInput.valueAsNumber, updated, history,
        graceStart: graced ? graceStart.value : "", graceEnd: graced ? graceEnd.value : "",
      } }));
    } catch {
      editError.textContent = t("Could not save changes in this browser.");
      editError.hidden = false;
      return;
    }
    dialog.close();
    render();
    feedback.textContent = t("Search control updated for {agency}.", { agency: office.name });
    (rows.querySelector('[data-office="' + CSS.escape(key) + '"]') ?? statusButton).focus();
  });
  window.addEventListener("storage", event => {
    if (event.key === null || [SEARCH_CONTROL_KEY, AGENCY_DIRECTORY_KEY, DEMO_USERS_KEY].includes(event.key)) render();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  setupFlightWorkspace(picker, { title: "Search Control | Popular Travels & Tours", onLanguageChange: render });
})();
