"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const storageKey = "popular.demoUsers";
  const statuses = ["Active", "Inactive", "Pending"];
  const sorts = { ascending: "Sort by Name (A–Z)", descending: "Sort by Name (Z–A)" };
  const sampleNames = [
    "Alba Moretti", "Amelia Costa", "Andrea Riva", "Arianna Greco", "Bruno Marino", "Camilla Conti",
    "Carlo Gallo", "Chiara Rizzi", "Dario Fontana", "Elena Lombardi", "Elisa Ferretti", "Fabio Villa",
    "Giada Rossi", "Giulia Leone", "Irene Serra", "Leo Romano", "Luca Ricci", "Marco Bruno",
    "Marta De Luca", "Matteo Russo", "Mia Barbieri", "Nadia Costa", "Nina Martinelli", "Omar Ferri",
    "Paolo Esposito", "Rita Bellini", "Sara Colombo", "Sofia Rinaldi", "Teresa Giordano", "Vera Mancini",
    "Viola Ferrari", "Zoe Bianchi",
  ];
  const agencies = ["Sky Air Travels", "Adriatic Travel Services", "Roma Travel Partners", "Milano Travel Office"];
  const sampleUsers = sampleNames.map((name, index) => {
    const username = name.toLowerCase().replaceAll(" ", ".");
    return { name, username, email: username + "@example.com", agency: agencies[index % agencies.length],
      role: "Sales Executive", mobile: "+1 202 555 " + String(100 + index).padStart(4, "0"),
      status: index % 8 === 4 ? "Inactive" : index % 8 === 7 ? "Pending" : "Active" };
  });
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const query = $("#user-query");
  const statusButton = $("#user-status");
  const sortButton = $("#user-sort");
  const sizeButton = $("#user-page-size");
  const viewport = $("#users-table");
  const rows = $("#user-rows");
  const pagination = $("#user-pages");
  const exportButton = $("#export-users");
  const dialog = $("#add-user-dialog");
  const addButton = $("#add-user");
  const form = $("#add-user-form");
  const feedback = $("#user-form-feedback");
  const headers = [...viewport.querySelectorAll("th")].map(cell => cell.textContent);
  let status = "";
  let sorting = "ascending";
  let pageSize = 10;
  let page = 1;
  let filtered = [];

  function savedUsers() {
    const saved = readPreference(storageKey, []);
    return Array.isArray(saved) ? saved : [];
  }

  function matchingUsers(users) {
    const terms = query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const collator = new Intl.Collator(flightLocale(), { sensitivity: "base" });
    const direction = sorting === "ascending" ? 1 : -1;
    return users.filter(user => (!status || status === user.status) && terms.every(term =>
      [user.name, user.username, user.email].some(value => value.toLocaleLowerCase().includes(term))))
      .sort((first, second) => direction * collator.compare(first.name, second.name)
        || collator.compare(first.username, second.username));
  }

  function rowValues(user) {
    return [user.name, user.username, user.agency, flightText(user.role), user.mobile || "—", flightText(user.status)];
  }

  function pageButton(target, label, pageCount, direction) {
    const button = flightElement("button", direction ? "" : String(target));
    button.type = "button";
    button.setAttribute("aria-label", label);
    if (direction) button.dataset.direction = direction;
    if (!direction && target === page) button.setAttribute("aria-current", "page");
    button.disabled = target < 1 || target > pageCount;
    button.addEventListener("click", () => {
      page = target;
      viewport.scrollTop = 0;
      render();
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

  function updateScrollHint() {
    const hint = $("#users-table-hint");
    const overflow = !viewport.hidden && viewport.scrollWidth > viewport.clientWidth;
    hint.hidden = !overflow;
    if (overflow) viewport.setAttribute("aria-describedby", hint.id);
    else viewport.removeAttribute("aria-describedby");
  }
  const observer = new ResizeObserver(updateScrollHint);
  observer.observe(viewport);
  observer.observe(viewport.querySelector("table"));

  function render() {
    filtered = matchingUsers([...sampleUsers, ...savedUsers()]);
    const pageCount = Math.ceil(filtered.length / pageSize);
    page = Math.min(page, Math.max(1, pageCount));
    const start = (page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);
    rows.replaceChildren(...visible.map(user => {
      const row = document.createElement("tr");
      row.dataset.username = user.username;
      const values = rowValues(user);
      row.append(...values.slice(0, -1).map(value => flightElement("td", value)));
      const badge = flightElement("span", values.at(-1), "user-status");
      badge.dataset.status = user.status;
      row.insertCell().append(badge);
      return row;
    }));

    query.placeholder = flightText("Search by name, email, or username…");
    statusButton.textContent = flightText(status || "User status (all)");
    statusButton.setAttribute("aria-label", status ? flightText("User status ({status})", { status: flightText(status) }) : statusButton.textContent);
    sortButton.textContent = flightText(sorts[sorting]);
    viewport.querySelector("th").setAttribute("aria-sort", sorting);
    sizeButton.textContent = String(pageSize);
    viewport.hidden = exportButton.disabled = !visible.length;
    $("#users-empty").hidden = Boolean(visible.length);
    $("#user-count").textContent = visible.length
      ? flightText("Showing {first}–{last} of {total}", { first: start + 1, last: start + visible.length, total: filtered.length })
      : flightText("0 users");
    pagination.replaceChildren();
    pagination.hidden = pageCount < 2;
    if (pageCount > 1) {
      const first = Math.max(1, Math.min(page - 1, pageCount - 3));
      pagination.append(pageButton(page - 1, flightText("Previous page"), pageCount, "previous"));
      for (let number = first; number <= Math.min(first + 3, pageCount); number++) {
        pagination.append(pageButton(number, flightText("Page {page}", { page: number }), pageCount));
      }
      pagination.append(pageButton(page + 1, flightText("Next page"), pageCount, "next"));
    }
    updateScrollHint();
  }

  function applyFilters() {
    page = 1;
    viewport.scrollTop = 0;
    render();
  }

  function bindOptions(button, title, choices, selected, choose) {
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      const options = choices.map(([value, label]) => ({ value, label: flightText(label) }));
      picker.preferences(button, flightText(title), options, selected(), value => {
        picker.close(true);
        choose(value);
        applyFilters();
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  bindOptions(statusButton, "User status", [["", "User status (all)"], ...statuses.map(value => [value, value])],
    () => status, value => { status = value; });
  bindOptions(sortButton, "Sort users", Object.entries(sorts), () => sorting, value => { sorting = value; });
  bindOptions(sizeButton, "Per page", [10, 25, 50, 100].map(value => [value, String(value)]),
    () => pageSize, value => { pageSize = value; });

  addButton.addEventListener("click", () => {
    picker.close();
    form.reset();
    feedback.textContent = "";
    addButton.focus({ preventScroll: true });
    dialog.showModal();
  });
  form.addEventListener("input", () => { feedback.textContent = ""; });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const user = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
    user.status = "Pending";
    const saved = savedUsers();
    const users = [...sampleUsers, ...saved];
    if (!user.name || !user.agency) {
      feedback.textContent = flightText("Enter a full name and agency name.");
      form.elements.namedItem(user.name ? "agency" : "name").focus();
      return;
    }
    for (const [field, error] of [["username", "This username is already in use."], ["email", "This email is already in use."]]) {
      if (users.some(existing => existing[field].toLowerCase() === user[field].toLowerCase())) {
        feedback.textContent = flightText(error);
        form.elements.namedItem(field).focus();
        return;
      }
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved, user]));
    } catch {
      feedback.textContent = flightText("Could not save the user in this browser.");
      return;
    }
    dialog.close();
    query.value = status = "";
    page = 1 + Math.floor(matchingUsers([...users, user]).indexOf(user) / pageSize);
    render();
    const name = rows.querySelector(`[data-username="${CSS.escape(user.username)}"] td`);
    if (name) {
      name.tabIndex = -1;
      name.focus();
    }
  });

  $("#user-filters").addEventListener("submit", event => { event.preventDefault(); applyFilters(); });
  query.addEventListener("input", applyFilters);
  $("#reset-user-filters").addEventListener("click", () => { query.value = status = ""; applyFilters(); query.focus(); });
  exportButton.addEventListener("click", () => downloadWorkspaceCsv("users.csv",
    [[...headers.map(label => flightText(label)), flightText("Email")], ...filtered.map(user => [...rowValues(user), user.email])]));
  window.addEventListener("storage", event => { if (event.key === storageKey) render(); });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  setupFlightWorkspace(picker, { title: "Users | Popular Travels & Tours", onLanguageChange: render });
})();
