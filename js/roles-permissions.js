"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const roleEditor = $("#role-editor");
  const roleForm = $("#role-form");
  const assignment = $("#role-assignment");
  const assignmentForm = $("#role-assignment-form");
  const selectAll = $("#select-role-members");
  const selection = new Set();
  let currentName = "Super Admin";
  let editing = null;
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
    $("#role-feedback").textContent = flightText("Role membership updated.");
    render();
  }

  function openEditor(role, trigger) {
    picker.close();
    editing = role;
    const fixed = Boolean(role?.fixed);
    $("#role-editor-title").textContent = flightText(role ? "Role settings" : "Create custom roles");
    roleForm.elements.namedItem("name").value = role ? roleLabel(role) : "";
    roleForm.elements.namedItem("name").readOnly = Boolean(role);
    roleForm.elements.namedItem("description").value = role?.description ?? "";
    roleForm.elements.namedItem("description").readOnly = fixed;
    $("#permission-options").replaceChildren(...DEMO_PERMISSIONS.map(permission => {
      const label = document.createElement("label");
      const check = checkbox(flightText(permission), role?.permissions.includes(permission));
      check.name = "permission";
      check.value = permission;
      check.disabled = fixed;
      label.append(check, flightElement("span", flightText(permission)));
      return label;
    }));
    $("#save-role").hidden = fixed;
    errorFor(roleForm).textContent = "";
    trigger.focus({ preventScroll: true });
    roleEditor.showModal();
  }

  const errorFor = form => form.querySelector(".role-error");
  $("#create-role").addEventListener("click", event => openEditor(null, event.currentTarget));
  $("#role-settings").addEventListener("click", event =>
    openEditor(listDemoRoles(listDemoUsers()).find(role => role.name === currentName), event.currentTarget));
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
    const role = { name, description: values.get("description").trim(), permissions: values.getAll("permission") };
    try {
      localStorage.setItem(DEMO_ROLES_KEY, JSON.stringify([...demoRoleSettings().filter(item => item.name !== name), role]));
    } catch {
      errorFor(roleForm).textContent = flightText("Could not save role changes in this browser.");
      return;
    }
    roleEditor.close();
    if (currentName !== name) selection.clear();
    currentName = name;
    $("#role-feedback").textContent = flightText("Role saved.");
    render();
  });

  $("#assign-role").addEventListener("click", event => {
    picker.close();
    const select = assignmentForm.elements.namedItem("username");
    const users = listDemoUsers().filter(user => user.role !== currentName);
    select.replaceChildren(new Option(flightText("Select a user"), ""), ...users.map(user =>
      new Option(`${user.name} · ${user.username}`, user.username)));
    $("#role-assignment-message").textContent = flightText("Assign an existing user to this role. Their previous role will be replaced.");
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
    $("#role-feedback").textContent = flightText("Role membership updated.");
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
  setupFlightWorkspace(picker, { title: "Roles & Permissions | Popular Travels & Tours", onLanguageChange: render });
})();
