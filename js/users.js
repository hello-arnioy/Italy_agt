"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const showAllAgencies = params.get("view") === "all";
  const agency = showAllAgencies ? undefined : agencyDirectory().find(record => record.name === params.get("agency"));
  const office = agency?.name ?? POPULAR_TRAVELS_ACCOUNT.name;
  const { rolesKey, assignmentsKey } = roleStorageKeys(office);
  const officeUsers = () => agency ? listAgencyUsers(agency) : listCompanyUsers();
  const statuses = ["Active", "Inactive", "Pending"];
  const sorts = { ascending: "Sort by Name (A–Z)", descending: "Sort by Name (Z–A)" };
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const query = $("#user-query");
  const statusButton = $("#user-status");
  const sortButton = $("#user-sort");
  const sizeButton = $("#user-page-size");
  const viewport = $("#users-table");
  const rows = $("#user-rows");
  const pagination = $("#user-pages");
  const exportButton = $("#export-users");
  const headers = [...viewport.querySelectorAll("th:not([data-user-actions])")].map(cell => cell.textContent);
  let status = "";
  let applied = { query: "", status: "" };
  let sorting = "ascending";
  let pageSize = 10;
  let page = 1;
  let filtered = [];

  function matchingUsers(users) {
    const terms = applied.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const collator = new Intl.Collator(flightLocale(), { sensitivity: "base" });
    const direction = sorting === "ascending" ? 1 : -1;
    return users
      .filter(user => (!applied.status || applied.status === user.status) && terms.every(term =>
        [user.name, user.username, user.email].some(value => value.toLocaleLowerCase().includes(term))))
      .sort((first, second) => direction * collator.compare(first.name, second.name)
        || collator.compare(first.username, second.username));
  }

  function rowValues(user) {
    return [user.name, user.username, user.agency, demoRoleLabel(user.role), user.mobile || "—", flightText(user.status)];
  }

  function viewUser(user) {
    const details = flightElement("dl", "", "user-details");
    const values = [...rowValues(user), user.email || "—"];
    [...headers, "Email"].forEach((label, index) => {
      details.append(flightElement("dt", flightText(label)), flightElement("dd", values[index]));
    });
    $("#info-title").textContent = flightText("User details");
    $("#info-body").replaceChildren(details);
    $("#info-dialog").showModal();
  }

  function rowAction(user) {
    const button = flightElement("button", "", "user-row-action");
    button.type = "button";
    const label = flightText("Actions for {name}", { name: user.name });
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "search-picker");
    button.append(flightIcon("more-vert", "ink-icon"));
    button.addEventListener("click", () => {
      if (picker.anchor === button) {
        picker.close(true);
        return;
      }
      const options = [{ value: "details", label: flightText("View details") }];
      if (agency || user.username !== POPULAR_TRAVELS_ACCOUNT.username) {
        options.push({ value: "role", label: flightText("Change role") });
      }
      picker.preferences(button, label, options, "", action => {
        picker.close(true);
        if (action === "role") changeRole(user, button);
        else viewUser(user);
      });
      picker.body.querySelector("button")?.focus({ preventScroll: true });
    });
    return button;
  }

  function changeRole(user, anchor) {
    const roles = listDemoRoles(officeUsers(), rolesKey, Boolean(agency)).map(role => ({ value: role.name, label: demoRoleLabel(role.name) }));
    roles.push({ value: "Unassigned", label: flightText("Unassigned") });
    picker.preferences(anchor, flightText("Change role"), roles, user.role, role => {
      picker.close(true);
      try {
        saveDemoRoleAssignments(assignmentsKey, [user.username], role);
      } catch {
        $("#user-role-feedback").textContent = flightText("Could not save role changes in this browser.");
        return;
      }
      $("#user-role-feedback").textContent = flightText("Role updated for {name}.", { name: user.name });
      render();
      rows.querySelector(`[data-username="${CSS.escape(user.username)}"] .user-row-action`)?.focus({ preventScroll: true });
    });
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
    if (rows.contains(picker.anchor)) picker.close();
    filtered = matchingUsers(showAllAgencies ? agencyDirectory().flatMap(listAgencyUsers) : officeUsers());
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
      if (!showAllAgencies) {
        const actions = row.insertCell();
        actions.setAttribute("data-user-actions", "");
        actions.append(rowAction(user));
      }
      return row;
    }));

    query.placeholder = flightText("Search by name, email, or username…");
    updateStatusButton();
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

  function updateStatusButton() {
    statusButton.textContent = flightText(status || "User status (all)");
    statusButton.setAttribute("aria-label", status ? flightText("User status ({status})", { status: flightText(status) }) : statusButton.textContent);
  }

  function showFirstPage() {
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
      });
      picker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  bindOptions(statusButton, "User status", [["", "User status (all)"], ...statuses.map(value => [value, value])],
    () => status, value => { status = value; updateStatusButton(); });
  bindOptions(sortButton, "Sort users", Object.entries(sorts), () => sorting, value => { sorting = value; showFirstPage(); });
  bindOptions(sizeButton, "Per page", [10, 25, 50, 100].map(value => [value, String(value)]),
    () => pageSize, value => { pageSize = value; showFirstPage(); });

  function mountAddUser() {
    const dialog = $("#add-user-dialog");
    const addButton = $("#add-user");
    const form = $("#add-user-form");
    const feedback = $("#user-form-feedback");
    const saveButton = form.querySelector('[type="submit"]');
    const callingCode = form.elements.namedItem("callingCode");
    const phoneFlag = $(".user-phone-flag");
    const imageFeedback = $("#user-image-feedback");
    const imageUpload = setupRecordImageUpload({
      input: $("#user-image-file"),
      trigger: $("#user-image-upload"),
      filename: $("#user-image-filename"),
      feedback: imageFeedback,
      saveButton,
      invalidMessage: "Choose one PNG or JPEG image no larger than 2 MB.",
    });
    let formRevision = 0;

    function updatePhoneFlag() {
      const flags = { "+39": "🇮🇹", "+44": "🇬🇧", "+1": "🇺🇸" };
      phoneFlag.toggleAttribute("data-bangladesh", callingCode.value === "+880");
      phoneFlag.textContent = flags[callingCode.value] ?? "";
    }

    callingCode.addEventListener("change", updatePhoneFlag);
    addButton.addEventListener("click", () => {
      picker.close();
      formRevision++;
      const users = officeUsers();
      form.elements.namedItem("role").replaceChildren(...listDemoRoles(users, rolesKey, Boolean(agency))
        .map(role => new Option(demoRoleLabel(role.name), role.name)));
      form.reset();
      saveButton.disabled = false;
      form.elements.namedItem("role").value = SALES_EXECUTIVE_ROLE;
      updatePhoneFlag();
      imageUpload.reset();
      feedback.textContent = "";
      addButton.focus({ preventScroll: true });
      openWorkspaceRecord(dialog);
    });
    form.addEventListener("input", () => { feedback.textContent = ""; });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (saveButton.disabled) return;
      const { firstName, lastName, callingCode, mobile, ...fields } = Object.fromEntries(
        [...new FormData(form)].map(([key, value]) => [key, value.trim()]));
      if (!firstName || !lastName) {
        feedback.textContent = flightText("Enter a first name and last name.");
        form.elements.namedItem(firstName ? "lastName" : "firstName").focus();
        return;
      }
      const user = {
        ...fields,
        name: firstName + " " + lastName,
        agency: office,
        email: "",
        mobile: mobile && callingCode && !mobile.startsWith("+") ? callingCode + " " + mobile : mobile,
        status: "Pending",
      };
      const file = imageUpload.file;
      if (file) {
        const revision = formRevision;
        saveButton.disabled = true;
        try {
          user.imageData = await readRecordImage(file);
          user.imageName = file.name;
        } catch {
          if (revision === formRevision && dialog.open) {
            imageFeedback.textContent = flightText("Could not read the image. Choose a valid PNG or JPEG image.");
            $("#user-image-upload").focus();
          }
          return;
        } finally {
          if (revision === formRevision) saveButton.disabled = false;
        }
        if (revision !== formRevision || !dialog.open) return;
      }
      const saved = savedDemoUsers();
      const users = [...agencyDirectory().flatMap(listAgencyUsers), ...saved, ...listCompanyUsers()];
      if (users.some(existing => existing.username.toLowerCase() === user.username.toLowerCase())) {
        feedback.textContent = flightText("This username is already in use.");
        form.elements.namedItem("username").focus();
        return;
      }
      try {
        localStorage.setItem(DEMO_USERS_KEY, JSON.stringify([...saved, user]));
      } catch {
        feedback.textContent = flightText("Could not save the user in this browser.");
        return;
      }
      dialog.close();
      query.value = status = "";
      applied = { query: "", status: "" };
      page = 1 + Math.floor(matchingUsers(officeUsers()).findIndex(person => person.username === user.username) / pageSize);
      render();
      const name = rows.querySelector(`[data-username="${CSS.escape(user.username)}"] td`);
      if (name) {
        name.tabIndex = -1;
        name.focus();
      }
    });
    addButton.hidden = false;
    if (location.hash === "#new-user") addButton.click();
  }

  $("#user-filters").addEventListener("submit", event => {
    event.preventDefault();
    applied = { query: query.value, status };
    picker.close();
    showFirstPage();
  });
  $("#reset-user-filters").addEventListener("click", () => {
    query.value = status = "";
    updateStatusButton();
    query.focus();
  });
  exportButton.addEventListener("click", () => downloadWorkspaceCsv("users.csv",
    [[...headers.map(label => flightText(label)), flightText("Email")], ...filtered.map(user => [...rowValues(user), user.email])]));
  window.addEventListener("storage", event => {
    if ([DEMO_USERS_KEY, AGENCY_DIRECTORY_KEY, assignmentsKey, rolesKey].includes(event.key)
      || (showAllAgencies && (event.key === DEMO_ROLE_ASSIGNMENTS_KEY || event.key?.startsWith(`${DEMO_ROLE_ASSIGNMENTS_KEY}:`)))) render();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  if (showAllAgencies) {
    $("[data-user-actions]").remove();
    $("#add-user").remove();
    $("#add-user-dialog").remove();
    $("#users-scope").textContent = "Configuration";
    $("#users-description").textContent = "View and manage users across all agencies.";
  } else $("[data-user-actions]").hidden = false;
  if (agency) {
    $("#users-scope").textContent = office;
    $("#agency-user-roles").href = agencyRolesUrl(office);
    $("#agency-user-roles").hidden = false;
  }
  setupFlightWorkspace(picker, {
    title: "Users | Popular Travels & Tours",
    organization: agency ? {
      name: office, type: "Travel agency", role: "Agency administrator", office,
      officeType: "agency", logo: "assets/images/agency.png", usersHref: agencyUsersUrl(office), rolesHref: agencyRolesUrl(office),
    } : undefined,
    onLanguageChange() {
      if (agency) $("#users-description").textContent = flightText("View and manage users at {agency}.", { agency: office });
      render();
    },
  });
  if (!showAllAgencies) mountAddUser();
})();
