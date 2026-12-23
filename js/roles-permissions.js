"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const roleForm = $("#role-form");
  const bookingSystem = roleForm.elements.namedItem("bookingSystem");
  const permissionScopes = [...roleForm.querySelectorAll("[data-scope]")];
  const gdsCategories = {
    "Search & book": ["Book a flight", "Fare calendar", "Read fare rules", "See higher fare options"],
    "Manage the booking": ["Retrieve a booking", "Change a booking", "Cancel a booking"],
    "Issue the ticket": ["Issue tickets"],
    "After ticketing": ["Reissue tickets", "Refund tickets"],
    "Reports & invoices": ["View reports", "View invoices"],
  };
  const permissionGroups = {
    general: ["Manage bookings", "View payments"],
    sensitive: ["Manage users", "Manage roles"],
  };
  const assignment = $("#role-assignment");
  const assignmentForm = $("#role-assignment-form");
  const selectAll = $("#select-role-members");
  const selection = new Set();
  let currentName = "Super Admin";
  let editing = null;
  let scope = "gds";
  let category = Object.keys(gdsCategories)[0];
  let permissions;
  let gdsPermissions;
  let members = [];

  function checkbox(label, checked = false) {
    const input = flightElement("input", "", "selection-box");
    input.type = "checkbox";
    input.checked = checked;
    input.setAttribute("aria-label", label);
    return input;
  }

  function updateSelection() {
    selectAll.checked = members.length > 0 && selection.size === members.length;
    selectAll.indeterminate = selection.size > 0 && !selectAll.checked;
    $("#role-bulk").hidden = selection.size === 0;
    $("#role-selection-count").textContent = flightText("{count} selected", { count: selection.size });
  }

  function formatLastLogin(elapsedMinutes) {
    if (!Number.isFinite(elapsedMinutes)) return flightText("Never");
    const hours = Math.floor(elapsedMinutes / 60);
    const minutes = elapsedMinutes % 60;
    if (hours === 0) return flightText("{minutes}min ago", { minutes });
    if (minutes === 0) return flightText("{hours}h ago", { hours });
    return flightText("{hours}h {minutes}min ago", { hours, minutes });
  }

  function render() {
    const users = listDemoUsers();
    const roles = listDemoRoles(users);
    const current = roles.find(role => role.name === currentName) ?? roles[0];
    currentName = current.name;
    members = users.filter(user => user.role === current.name);
    for (const username of selection) if (!members.some(user => user.username === username)) selection.delete(username);
    for (const [fixed, target] of [[true, "#default-role-items"], [false, "#custom-role-items"]]) {
      $(target).replaceChildren(...roles.filter(role => Boolean(role.fixed) === fixed).map(role => {
        const button = flightElement("button", "", "role-list-choice");
        button.type = "button";
        if (role.name === current.name) button.setAttribute("aria-current", "true");
        button.append(flightElement("span", roleLabel(role)),
          flightElement("span", String(users.filter(user => user.role === role.name).length), "role-count"));
        button.addEventListener("click", () => {
          currentName = role.name;
          selection.clear();
          $("#role-feedback").textContent = "";
          render();
          $(target).querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
        });
        return button;
      }));
    }
    $("#role-name").textContent = roleLabel(current);
    const description = $("#role-description");
    description.textContent = DEFAULT_DEMO_ROLES.includes(current) ? flightText(current.description) : current.description;
    description.hidden = !description.textContent;
    $("#role-members").replaceChildren(...members.map(user => {
      const row = document.createElement("tr");
      const check = checkbox(flightText("Select {name}", { name: user.name }), selection.has(user.username));
      check.addEventListener("change", () => {
        if (check.checked) selection.add(user.username);
        else selection.delete(user.username);
        updateSelection();
      });
      row.insertCell().append(check);
      for (const value of [user.name, user.username, user.mobile || "—", formatLastLogin(user.loginMinutes)]) {
        row.insertCell().textContent = value;
      }
      const actions = flightElement("button", "", "role-icon-button role-row-menu");
      actions.type = "button";
      actions.setAttribute("aria-label", flightText("Actions for {name}", { name: user.name }));
      actions.setAttribute("aria-haspopup", "dialog");
      actions.setAttribute("aria-expanded", "false");
      actions.setAttribute("aria-controls", "search-picker");
      actions.append(flightIcon("more-vert", "ink-icon"));
      actions.addEventListener("click", () => {
        if (picker.anchor === actions) {
          picker.close(true);
          return;
        }
        picker.preferences(actions, flightText("Actions for {name}", { name: user.name }),
          [{ value: "remove", label: flightText("Remove from role") }], "", () => {
            picker.close();
            removeMembers([user.username]);
            $("#assign-role").focus();
          });
      });
      row.insertCell().append(actions);
      return row;
    }));
    $("#role-table").hidden = !members.length;
    $("#role-empty").hidden = Boolean(members.length);
    updateSelection();
  }

  function roleLabel(role) {
    return DEFAULT_DEMO_ROLES.some(item => item.name === role.name) ? flightText(role.name) : role.name;
  }

  function saveAssignments(usernames, role) {
    const updates = Object.fromEntries(usernames.map(username => [username, role]));
    localStorage.setItem(DEMO_ROLE_ASSIGNMENTS_KEY, JSON.stringify({ ...demoRoleAssignments(), ...updates }));
  }

  function removeMembers(usernames) {
    try { saveAssignments(usernames, "Unassigned"); }
    catch {
      $("#role-feedback").textContent = flightText("Could not save role changes in this browser.");
      return;
    }
    selection.clear();
    $("#role-feedback").textContent = "";
    render();
  }

  function openEditor(role) {
    picker.close();
    editing = role ?? null;
    scope = "gds";
    category = Object.keys(gdsCategories)[0];
    bookingSystem.selectedIndex = 0;
    permissions = new Set(role?.permissions);
    gdsPermissions = structuredClone(role?.gdsPermissions ?? {});
    roleForm.elements.namedItem("name").value = role ? roleLabel(role) : "";
    roleForm.elements.namedItem("name").readOnly = Boolean(role);
    roleForm.elements.namedItem("description").value = role?.description ?? "";
    roleForm.elements.namedItem("description").readOnly = Boolean(role?.fixed);
    $("#save-role").hidden = Boolean(role?.fixed);
    $("#role-form-error").textContent = "";
    renderEditor();
    $("#role-editor-title").focus();
  }

  function renderEditor() {
    const fixed = Boolean(editing?.fixed);
    const title = flightText(fixed ? "Role settings" : editing ? "Edit Custom Role" : "Create Custom Role");
    $("#role-editor-title").textContent = title;
    $("#role-editor-crumb").textContent = title;
    $("#discard-role").textContent = flightText(fixed ? "Back" : "Discard");
    $("#role-form input[name=name]").placeholder = flightText("Enter role name");
    $("#role-form textarea").placeholder = flightText("Describe the purpose of this role");
    $("#role-booking-system").hidden = scope !== "gds";
    $("#permission-categories").hidden = scope !== "gds";
    for (const button of permissionScopes) button.setAttribute("aria-pressed", String(button.dataset.scope === scope));
    $("#permission-categories").replaceChildren(...Object.keys(gdsCategories).map(label => {
      const button = flightElement("button", flightText(label));
      button.type = "button";
      if (label === category) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => {
        category = label;
        renderEditor();
        $("#permission-categories [aria-current]").focus({ preventScroll: true });
      });
      return button;
    }));
    const available = scope === "gds" ? gdsCategories[category] : permissionGroups[scope];
    const provider = bookingSystem.value;
    const gds = gdsPermissions[provider] ?? {};
    $("#permission-options").replaceChildren(...available.map(permission => {
      const label = flightElement("label", "", "permission-cell");
      const control = flightElement("span", "", "permission-control");
      label.append(flightElement("span", flightText(permission), "permission-name"), control);
      if (permission === "Book a flight") {
        const select = document.createElement("select");
        select.append(new Option(flightText("No access"), "none"), new Option(flightText("Allow booking"), "allow"));
        select.value = gds[permission] ?? (editing?.name === "Super Admin" ? "allow" : "none");
        select.disabled = fixed;
        select.addEventListener("change", () => {
          gds[permission] = select.value;
          gdsPermissions[provider] = gds;
        });
        control.append(select);
        return label;
      }
      const input = checkbox(flightText(permission), scope === "gds"
        ? gds[permission] ?? editing?.name === "Super Admin"
        : permissions.has(permission));
      input.className = "permission-switch";
      input.setAttribute("role", "switch");
      input.disabled = fixed;
      input.addEventListener("change", () => {
        if (scope === "gds") {
          gds[permission] = input.checked;
          gdsPermissions[provider] = gds;
        } else if (input.checked) permissions.add(permission);
        else permissions.delete(permission);
      });
      control.append(input);
      return label;
    }));
    $("#permission-options").style.setProperty("--permission-columns", available.length);
  }

  function showRoleRoute() {
    const params = new URLSearchParams(location.hash.slice(1));
    const roles = listDemoRoles(listDemoUsers());
    const role = roles.find(item => item.name === params.get("edit"));
    const editorOpen = params.has("create") || Boolean(role);
    $("#roles-overview").hidden = editorOpen;
    roleForm.hidden = !editorOpen;
    $("#roles-crumb").hidden = editorOpen;
    for (const id of ["role-editor-back", "role-editor-chevron", "role-editor-crumb"]) $("#" + id).hidden = !editorOpen;
    if (editorOpen) {
      if (role) currentName = role.name;
      $("#role-editor-back").href = "#" + new URLSearchParams({ role: currentName });
      openEditor(role);
    } else {
      currentName = params.get("role") ?? currentName;
      render();
    }
  }

  function returnToRoles(name = currentName) {
    location.replace("#" + new URLSearchParams({ role: name }));
  }

  for (const button of permissionScopes) button.addEventListener("click", () => {
    scope = button.dataset.scope;
    renderEditor();
  });
  bookingSystem.addEventListener("change", renderEditor);
  $("#create-role").addEventListener("click", () => { location.hash = "create"; });
  $("#role-settings").addEventListener("click", () => { location.hash = new URLSearchParams({ edit: currentName }); });
  $("#discard-role").addEventListener("click", () => returnToRoles());
  $("#role-editor-back").addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    returnToRoles();
  });
  window.addEventListener("hashchange", () => {
    showRoleRoute();
    if (roleForm.hidden) $("#roles-title").focus();
  });

  const errorFor = form => form.querySelector(".role-error");
  roleForm.addEventListener("submit", event => {
    event.preventDefault();
    if (editing?.fixed) return;
    const values = new FormData(roleForm);
    const name = editing?.name ?? values.get("name").trim();
    const existing = listDemoRoles(listDemoUsers()).some(role => role.name.toLowerCase() === name.toLowerCase());
    if (!name || (!editing && (existing || name.toLowerCase() === "unassigned"))) {
      errorFor(roleForm).textContent = flightText(name ? "This role name is already in use." : "Enter a role name.");
      roleForm.elements.namedItem("name").focus();
      return;
    }
    const role = { name, description: values.get("description").trim(), permissions: [...permissions], gdsPermissions };
    try {
      localStorage.setItem(DEMO_ROLES_KEY, JSON.stringify([...demoRoleSettings().filter(item => item.name !== name), role]));
    } catch {
      errorFor(roleForm).textContent = flightText("Could not save role changes in this browser.");
      return;
    }
    selection.clear();
    $("#role-feedback").textContent = "";
    returnToRoles(name);
  });

  $("#assign-role").addEventListener("click", event => {
    picker.close();
    const select = assignmentForm.elements.namedItem("username");
    const users = listDemoUsers().filter(user => user.role !== currentName);
    select.replaceChildren(new Option(flightText("Select a user"), ""), ...users.map(user =>
      new Option(`${user.name} · ${user.username}`, user.username)));
    errorFor(assignmentForm).textContent = "";
    event.currentTarget.focus({ preventScroll: true });
    assignment.showModal();
  });
  assignmentForm.addEventListener("submit", event => {
    event.preventDefault();
    const username = assignmentForm.elements.namedItem("username").value;
    if (!listDemoUsers().some(user => user.username === username)) return;
    try { saveAssignments([username], currentName); }
    catch {
      errorFor(assignmentForm).textContent = flightText("Could not save role changes in this browser.");
      return;
    }
    assignment.close();
    $("#role-feedback").textContent = "";
    render();
  });
  selectAll.addEventListener("change", () => {
    selection.clear();
    if (selectAll.checked) for (const user of members) selection.add(user.username);
    render();
  });
  $("#remove-selected-members").addEventListener("click", () => {
    removeMembers([...selection]);
    $("#assign-role").focus();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  window.addEventListener("storage", event => {
    if ([DEMO_USERS_KEY, DEMO_ROLES_KEY, DEMO_ROLE_ASSIGNMENTS_KEY].includes(event.key)) render();
  });
  setupFlightWorkspace(picker, {
    title: "Roles & Permissions | Popular Travels & Tours",
    onLanguageChange: () => {
      render();
      if (!roleForm.hidden) renderEditor();
    },
  });
  showRoleRoute();
})();
