"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const roleForm = $("#role-form");
  const permissionDialog = $("#linked-permission-dialog");
  const bookingSystem = roleForm.elements.namedItem("bookingSystem");
  const permissionScopes = [...roleForm.querySelectorAll("[data-scope]")];
  const bookingSystems = ROLE_PERMISSION_CATALOG.filter(group => group.scope === "gds");
  const requestedAgency = new URLSearchParams(location.search).get("agency");
  const scopedAgency = agencyDirectory().find(record => record.name === requestedAgency);
  const agency = scopedAgency ? requestedAgency : POPULAR_TRAVELS_ACCOUNT.name;
  const { rolesKey, assignmentsKey } = roleStorageKeys(agency);
  $("#role-agency-crumb").textContent = agency;
  if (scopedAgency) {
    $("#agency-create-user").href = agencyUsersUrl(agency) + "#new-user";
    $("#role-create-user").href = agencyUsersUrl(agency) + "#new-user";
  }
  const permissionDependents = new Map();
  for (const [code, requirements] of Object.entries(ROLE_PERMISSION_REQUIREMENTS)) {
    for (const requirement of requirements) {
      if (!permissionDependents.has(requirement)) permissionDependents.set(requirement, []);
      permissionDependents.get(requirement).push(code);
    }
  }
  const flowCounts = new Map();
  const permissionLabels = new Map();
  for (const { groups, name, scope } of ROLE_PERMISSION_CATALOG) {
    for (const [heading, rows] of Object.entries(groups)) {
      const group = scope === "gds" ? name : heading;
      for (const row of rows) {
        if (row.code) permissionLabels.set(row.code, { group, name: row.name });
        for (const [code, step] of row.steps ?? []) {
          flowCounts.set(code, (flowCounts.get(code) ?? 0) + 1);
          if (!permissionLabels.has(code)) permissionLabels.set(code, { group, name: step, flow: row.name });
        }
      }
    }
  }
  const legacyProviderNames = { TK: "TKConnect", G9: "AirArabia" };
  const legacyPermissionKeys = {
    "Open a booking": "Retrieve a booking",
    "Change flights before ticketing": "Change a booking",
    "Issue a ticket": "Issue tickets",
    "Change a ticket (reissue)": "Reissue tickets",
    "Refund a ticket": "Refund tickets",
    "Sales report": "View reports",
  };
  const assignment = $("#role-assignment");
  const assignmentForm = $("#role-assignment-form");
  const assignmentInput = $("#role-assignment-query");
  const assignmentPicker = mountSearchableSelect(assignmentInput, assignmentForm.elements.namedItem("username"), {
    emptyMessage: "No matching users.",
    invalidMessage: "Select a user from the list.",
  });
  const selectAll = $("#select-role-members");
  const selection = new Set();
  let currentName = "Super Admin";
  let previewUser = "";
  let previewRole = "";
  let editing = null;
  let scope = "gds";
  let permissionCodes;
  let agencyPolicy = {};
  let pendingPermissionChange;
  let members = [];

  function canReassign(user) {
    return user.agency === agency && (scopedAgency || user.username !== POPULAR_TRAVELS_ACCOUNT.username);
  }

  function checkbox(label, checked = false) {
    const input = flightElement("input", "", "selection-box");
    input.type = "checkbox";
    input.checked = checked;
    input.setAttribute("aria-label", label);
    return input;
  }

  function updateSelection() {
    const reassignable = members.filter(canReassign).length;
    selectAll.disabled = reassignable === 0;
    selectAll.checked = reassignable > 0 && selection.size === reassignable;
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

  function roleUsers() {
    return scopedAgency ? listAgencyUsers(scopedAgency) : listCompanyUsers();
  }

  function agencyRoleUsers(users = roleUsers()) {
    return users.filter(user => user.agency === agency);
  }

  function renderAgencies(directory) {
    const collator = new Intl.Collator(flightLocale());
    const number = new Intl.NumberFormat(flightLocale());
    $("#role-agency-rows").replaceChildren(...directory.toSorted((a, b) => collator.compare(a.name, b.name)).map(record => {
      const row = document.createElement("tr");
      const link = flightElement("a", record.name, "role-agency-link");
      link.href = agencyRolesUrl(record.name);
      row.insertCell().append(link);
      const count = listAgencyUsers(record).filter(user => user.role === AGENCY_AGENT_ROLE).length;
      row.insertCell().textContent = number.format(count);
      row.addEventListener("click", event => {
        if (!event.target.closest("a") && !window.getSelection()?.toString()) link.click();
      });
      return row;
    }));
  }

  function renderAgencyPermissions(users = roleUsers(), roles = listDemoRoles(users, rolesKey)) {
    const user = users.find(item => item.username === previewUser);
    const selectedRole = user?.role ?? previewRole;
    const role = roles.find(item => item.name === selectedRole);
    const area = $("#agency-permission-area");
    const summary = $("#agency-permission-summary");
    const edit = $("#agency-permissions-edit");
    const title = $("#agency-permissions-title");
    title.textContent = selectedRole
      ? flightText("Permissions for {role}", { role: role ? roleLabel(role) : flightText(selectedRole) })
      : flightText("Permissions");
    $("#agency-permission-area-label").hidden = !role;
    edit.hidden = !role || role.fixed;
    if (!edit.hidden) edit.href = "#" + new URLSearchParams({ edit: role.name });
    if (!role) {
      const message = selectedRole ? "No permissions assigned." : "Select a user to view their role permissions.";
      summary.replaceChildren(flightElement("p", flightText(message), "role-empty"));
      return;
    }

    agencyPolicy = currentAgencyPolicy();
    const areas = [
      ...bookingSystems.map(system => [system.id, system.name, [system]]),
      ...[["general", "General"], ["sensitive", "Sensitive"]].map(([key, label]) =>
        [key, flightText(label), ROLE_PERMISSION_CATALOG.filter(group => group.scope === key)]),
    ];
    const activeArea = areas.find(([key]) => key === area.value) ?? areas[0];
    area.replaceChildren(...areas.map(([key, label]) => new Option(label, key)));
    area.value = activeArea[0];
    const codes = new Set(role.permissionCodes ?? legacyPermissionCodes(role));
    const fullAccess = role.name === "Super Admin";
    const sections = activeArea[2].flatMap(system => availablePermissionGroups(system).map(([heading, rows]) => {
      const section = flightElement("section", "", "permission-group");
      section.append(flightElement("h3", flightText(heading)));
      for (const permission of rows) {
        let level = fullAccess || codes.has(permission.code) ? "Allowed" : "No access";
        if (permission.steps) {
          const firstMissing = permission.steps.findIndex(([code]) => !codes.has(code));
          const count = fullAccess || firstMissing < 0 ? permission.steps.length : firstMissing;
          level = permission.steps[count - 1]?.[1] ?? "No access";
        }
        const row = flightElement("div", "", "permission-row");
        const value = flightElement("span", flightText(level), "agency-permission-level");
        value.toggleAttribute("data-granted", level !== "No access");
        row.append(flightElement("span", flightText(permission.name), "permission-name"), value);
        section.append(row);
      }
      return section;
    }));
    summary.replaceChildren(...(sections.length ? sections : [
      flightElement("p", flightText("No permissions are available in this section."), "role-empty"),
    ]));
  }

  function selectPreviewUser(username) {
    previewUser = username;
    previewRole = "";
    for (const row of $("#agency-users").rows) {
      const selected = row.dataset.username === username;
      row.toggleAttribute("data-previewing", selected);
      row.querySelector(".agency-user-name").setAttribute("aria-pressed", String(selected));
    }
    renderAgencyPermissions();
  }

  function renderAgencyRoster() {
    const collator = new Intl.Collator(flightLocale());
    const users = roleUsers().sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.username, b.username));
    const roles = listDemoRoles(users, rolesKey);
    $("#agency-users").replaceChildren(...users.map(user => {
      const row = document.createElement("tr");
      row.dataset.username = user.username;
      row.toggleAttribute("data-previewing", user.username === previewUser);
      const name = flightElement("button", user.name, "agency-user-name");
      name.type = "button";
      name.setAttribute("aria-pressed", String(user.username === previewUser));
      name.setAttribute("aria-controls", "agency-permissions");
      name.addEventListener("click", () => selectPreviewUser(user.username));
      row.insertCell().append(name);
      row.insertCell().textContent = user.username;
      const select = document.createElement("select");
      select.setAttribute("aria-label", flightText("Role for {name}", { name: user.name }));
      select.append(...roles.map(role => new Option(roleLabel(role), role.name)), new Option(flightText("Unassigned"), "Unassigned"));
      select.value = user.role;
      select.addEventListener("change", () => {
        const feedback = $("#agency-user-role-feedback");
        try { saveAssignments([user.username], select.value); }
        catch {
          select.value = roleUsers().find(item => item.username === user.username)?.role ?? "Unassigned";
          feedback.textContent = flightText("Could not save role changes in this browser.");
          return;
        }
        feedback.textContent = flightText("Role updated for {name}.", { name: user.name });
        selectPreviewUser(user.username);
      });
      row.insertCell().append(select);
      row.addEventListener("click", event => {
        if (!event.target.closest("button, select") && !window.getSelection()?.toString()) selectPreviewUser(user.username);
      });
      return row;
    }));
    renderAgencyPermissions(users, roles);
  }

  function render() {
    if (scopedAgency) {
      renderAgencyRoster();
      return;
    }
    const allUsers = roleUsers();
    const roles = listDemoRoles(allUsers, rolesKey);
    const users = agencyRoleUsers(allUsers);
    const current = roles.find(role => role.name === currentName) ?? roles[0];
    currentName = current.name;
    const directory = agencyDirectory();
    const showAgencies = current.name === AGENCY_AGENT_ROLE;
    members = users.filter(user => user.role === current.name);
    $("#assign-role").hidden = showAgencies;
    $("#role-add-agency").hidden = !showAgencies;
    $("#role-agencies").hidden = !showAgencies;
    if (showAgencies) renderAgencies(directory);
    for (const username of selection) {
      if (!members.some(user => user.username === username && canReassign(user))) selection.delete(username);
    }
    for (const [fixed, target] of [[true, "#default-role-items"], [false, "#custom-role-items"]]) {
      $(target).replaceChildren(...roles.filter(role => Boolean(role.fixed) === fixed).map(role => {
        const button = flightElement("button", "", "role-list-choice");
        button.type = "button";
        if (role.name === current.name) button.setAttribute("aria-current", "true");
        const companyCount = users.filter(user => user.role === role.name).length;
        const count = role.name === AGENCY_AGENT_ROLE ? directory.length : companyCount;
        button.append(flightElement("span", roleLabel(role)), flightElement("span", String(count), "role-count"));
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
      const check = checkbox(flightText("Select {name}", { name: user.name }), canReassign(user) && selection.has(user.username));
      check.disabled = !canReassign(user);
      check.addEventListener("change", () => {
        if (check.checked) selection.add(user.username);
        else selection.delete(user.username);
        updateSelection();
      });
      row.insertCell().append(check);
      row.insertCell().textContent = user.name;
      row.insertCell().textContent = user.username;
      const phone = row.insertCell();
      phone.className = "role-member-phone";
      phone.textContent = user.mobile || "—";
      row.insertCell().textContent = formatLastLogin(user.loginMinutes);
      const actionsCell = row.insertCell();
      if (!canReassign(user)) return row;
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
            $("#assign-role:not([hidden]), #role-add-agency:not([hidden])")?.focus();
          });
      });
      actionsCell.append(actions);
      return row;
    }));
    $("#role-table").hidden = !members.length;
    $("#role-empty").hidden = showAgencies || Boolean(members.length);
    updateSelection();
  }

  function roleLabel(role) {
    return DEFAULT_DEMO_ROLES.some(item => item.name === role.name) ? demoRoleLabel(role.name) : role.name;
  }

  function saveAssignments(usernames, role) {
    saveDemoRoleAssignments(assignmentsKey, usernames, role);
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
    bookingSystem.value = bookingSystems[0]?.id ?? "";
    permissionCodes = new Set(role?.permissionCodes ?? legacyPermissionCodes(role));
    roleForm.elements.namedItem("name").value = role ? roleLabel(role) : "";
    roleForm.elements.namedItem("name").readOnly = Boolean(role);
    roleForm.elements.namedItem("description").value = role?.description ?? "";
    roleForm.elements.namedItem("description").readOnly = Boolean(role?.fixed);
    $("#save-role").hidden = Boolean(role?.fixed);
    $("#role-form-error").textContent = "";
    renderEditor();
    $("#role-editor-title").focus();
  }

  function legacyPermissionCodes(role) {
    const codes = new Set();
    if (!role) return codes;
    const legacy = new Set(role.permissions);
    if (legacy.has("Manage users")) ["USER_LIST", "USER_VIEW"].forEach(code => codes.add(code));
    if (legacy.has("Manage roles")) ["PERMISSION_LIST", "PERMISSION_VIEW"].forEach(code => codes.add(code));
    if (legacy.has("View payments")) ["PAYMENTSLIP_LIST", "PAYMENTSLIP_VIEW"].forEach(code => codes.add(code));

    for (const system of bookingSystems) {
      const saved = role.gdsPermissions?.[legacyProviderNames[system.id] ?? system.name] ?? {};
      for (const { name, code, steps } of Object.values(system.groups).flat()) {
        const previous = saved[legacyPermissionKeys[name] ?? name];
        if (steps) {
          const bookingAccess = name === "Book a flight" && legacy.has("Create bookings");
          const count = previous === "allow" || previous === true || bookingAccess ? steps.length
            : ["search", "price", "check"].includes(previous) ? 1 : 0;
          steps.slice(0, count).forEach(([step]) => codes.add(step));
        } else if (previous === true || previous === "allow" || (previous === undefined && legacy.has("Manage bookings")
          && ["Open a booking", "Search the booking list"].includes(name))) {
          codes.add(code);
        }
      }
    }
    return codes;
  }

  function linkedPermissionCodes(code, links) {
    const linked = new Set();
    const pending = [code];
    while (pending.length) {
      const next = pending.pop();
      if (linked.has(next)) continue;
      linked.add(next);
      pending.push(...links(next));
    }
    return linked;
  }

  function isAgencyPermissionAvailable(code, policy = agencyPolicy) {
    return [...linkedPermissionCodes(code, key => ROLE_PERMISSION_REQUIREMENTS[key] ?? [])]
      .every(required => policy[required] !== false);
  }

  function currentAgencyPolicy() {
    const initialPolicy = readCreatedAgencies().find(record => record.name === agency)?.permissions ?? {};
    const companyPolicy = readAgencyPermissionPolicies()[agency] ?? {};
    return { ...initialPolicy, ...companyPolicy };
  }

  function availablePermissionGroups(system) {
    return Object.entries(system.groups).map(([heading, rows]) => [
      heading,
      rows.flatMap(row => {
        if (!row.steps) return isAgencyPermissionAvailable(row.code) ? [row] : [];
        const firstUnavailable = row.steps.findIndex(([code]) => !isAgencyPermissionAvailable(code));
        const steps = firstUnavailable === -1 ? row.steps : row.steps.slice(0, firstUnavailable);
        return steps.length ? [{ ...row, steps, fullFlowAvailable: firstUnavailable === -1 }] : [];
      }),
    ]).filter(([, rows]) => rows.length);
  }

  function enablePermission(draft, code) {
    for (const required of linkedPermissionCodes(code, key => ROLE_PERMISSION_REQUIREMENTS[key] ?? [])) {
      draft.add(required);
    }
  }

  function disablePermission(draft, code, linked = linkedPermissionCodes(code, key => permissionDependents.get(key) ?? [])) {
    for (const dependent of linked) draft.delete(dependent);
  }

  function changePermissionLevel(draft, steps, level) {
    const codes = steps.map(([code]) => code);
    for (const code of codes.slice(level).reverse()) {
      if (!draft.has(code)) continue;
      const linked = linkedPermissionCodes(code, key => permissionDependents.get(key) ?? []);
      const usedByAnotherFlow = flowCounts.get(code) > 1 && [...linked].some(dependent =>
        !codes.includes(dependent) && flowCounts.has(dependent) && draft.has(dependent));
      if (!usedByAnotherFlow) disablePermission(draft, code, linked);
    }
    codes.slice(0, level).forEach(code => enablePermission(draft, code));
  }

  function linkedPermissionItems(codes) {
    return codes.map(code => {
      const permission = permissionLabels.get(code);
      if (!permission) return code;
      const name = permission.flow
        ? flightText("{group}: {name}", { group: flightText(permission.flow), name: flightText(permission.name) })
        : flightText(permission.name);
      return flightText("{group}: {name}", { group: flightText(permission.group), name });
    }).sort((a, b) => a.localeCompare(b, flightLocale())).map(name => flightElement("li", name));
  }

  function applyPermissionChange(control, directCodes, change, sync) {
    agencyPolicy = currentAgencyPolicy();
    if (!directCodes.every(code => isAgencyPermissionAvailable(code))) {
      renderEditor();
      return;
    }
    const draft = new Set(permissionCodes);
    change(draft);
    const removed = [...permissionCodes].filter(code => !draft.has(code) && !directCodes.includes(code) && isAgencyPermissionAvailable(code));
    const added = [...draft].filter(code => !permissionCodes.has(code) && !directCodes.includes(code));
    const apply = () => {
      permissionCodes = draft;
      sync();
    };
    if (!added.length && !removed.length) {
      apply();
      return;
    }

    const both = added.length > 0 && removed.length > 0;
    const title = both ? "Change linked access?" : added.length ? "Add required access?" : "Remove linked access?";
    const message = both ? "This change will turn on required permissions and turn off permissions that depend on the access being removed."
      : added.length ? "These permissions are required and will also be turned on."
        : "These permissions depend on the access you’re removing and will also be turned off.";
    $("#linked-permission-title").textContent = flightText(title);
    $("#linked-permission-message").textContent = flightText(message);
    $("#linked-permission-cancel").textContent = flightText(added.length ? "Cancel" : "Keep access");
    $("#linked-permission-confirm").textContent = flightText(both ? "Apply changes"
      : added.length ? "Add required access" : "Remove linked access");
    $("#required-permission-list").replaceChildren(...linkedPermissionItems(added));
    $("#linked-permission-list").replaceChildren(...linkedPermissionItems(removed));
    $("#required-permission-group").hidden = !added.length;
    $("#removed-permission-group").hidden = !removed.length;
    $("#required-permission-heading").hidden = !both;
    $("#removed-permission-heading").hidden = !both;
    pendingPermissionChange = apply;
    sync();
    control.focus({ preventScroll: true });
    permissionDialog.showModal();
  }

  permissionDialog.querySelector("form").addEventListener("submit", event => {
    if (event.submitter?.value === "confirm") pendingPermissionChange?.();
    pendingPermissionChange = null;
  });
  permissionDialog.addEventListener("cancel", () => { pendingPermissionChange = null; });

  function renderEditor() {
    const fixed = Boolean(editing?.fixed);
    const title = flightText(fixed ? "Role settings" : editing ? "Edit Custom Role" : "Create Custom Role");
    $("#role-editor-title").textContent = title;
    $("#role-editor-crumb").textContent = title;
    $("#discard-role").textContent = flightText(fixed ? "Back" : "Discard");
    $("#role-form input[name=name]").placeholder = flightText("Enter role name");
    $("#role-form textarea").placeholder = flightText("Describe the purpose of this role");
    agencyPolicy = currentAgencyPolicy();
    const provider = bookingSystem.value;
    const availableSystems = bookingSystems.filter(system => availablePermissionGroups(system).length);
    bookingSystem.replaceChildren(...availableSystems.map(system => new Option(system.name, system.id)));
    if (availableSystems.some(system => system.id === provider)) bookingSystem.value = provider;
    bookingSystem.hidden = scope !== "gds" || availableSystems.length === 0;
    for (const button of permissionScopes) button.setAttribute("aria-pressed", String(button.dataset.scope === scope));

    const groups = scope === "gds"
      ? availableSystems.filter(system => system.id === bookingSystem.value)
      : ROLE_PERMISSION_CATALOG.filter(group => group.scope === scope);
    const fullAccess = editing?.name === "Super Admin";
    const syncControls = [];
    const syncPermissions = () => syncControls.forEach(sync => sync());
    const sections = groups.flatMap(group => availablePermissionGroups(group).map(([heading, rows]) => {
      const section = flightElement("section", "", "permission-group");
      section.append(flightElement("h3", flightText(heading)));
      for (const row of rows) {
        const label = flightElement("label", "", "permission-row");
        const text = flightElement("span", flightText(row.name), "permission-name");
        if (row.steps) {
          const select = document.createElement("select");
          select.dataset.permissionFlow = row.steps[0][0];
          select.append(new Option(flightText("No access"), "0"), ...row.steps.map(([, step], index) =>
            new Option(flightText(row.fullFlowAvailable && index + 1 === row.steps.length ? "All steps" : step), String(index + 1))));
          const sync = () => {
            const firstMissing = row.steps.findIndex(([code]) => !permissionCodes.has(code));
            select.value = String(fullAccess || firstMissing === -1 ? row.steps.length : firstMissing);
          };
          syncControls.push(sync);
          sync();
          select.disabled = fixed;
          select.addEventListener("change", () => {
            const level = Number(select.value);
            applyPermissionChange(select, row.steps.map(([code]) => code),
              draft => changePermissionLevel(draft, row.steps, level), syncPermissions);
          });
          label.append(text, select);
        } else {
          const input = checkbox(flightText("{group}: {name}", {
            group: flightText(heading), name: flightText(row.name),
          }), fullAccess || permissionCodes.has(row.code));
          input.className = "permission-switch";
          input.dataset.permissionCode = row.code;
          input.setAttribute("role", "switch");
          input.disabled = fixed;
          syncControls.push(() => { input.checked = fullAccess || permissionCodes.has(row.code); });
          input.addEventListener("change", () => {
            const change = input.checked ? enablePermission : disablePermission;
            applyPermissionChange(input, [row.code], draft => change(draft, row.code), syncPermissions);
          });
          label.append(text, input);
        }
        section.append(label);
      }
      return section;
    }));
    $("#permission-options").replaceChildren(...(sections.length ? sections : [
      flightElement("p", flightText("No permissions are available in this section."), "role-empty"),
    ]));
  }

  function showRoleRoute() {
    if (permissionDialog.open) {
      pendingPermissionChange = null;
      permissionDialog.close();
    }
    const params = new URLSearchParams(location.hash.slice(1));
    const roles = listDemoRoles(roleUsers(), rolesKey);
    const role = roles.find(item => item.name === params.get("edit"));
    const editorOpen = params.has("create") || Boolean(role);
    $("#roles-overview").hidden = editorOpen || Boolean(scopedAgency);
    $("#agency-roster").hidden = editorOpen || !scopedAgency;
    roleForm.hidden = !editorOpen;
    $("#roles-crumb").hidden = editorOpen;
    for (const id of ["role-editor-back", "role-editor-chevron", "role-editor-crumb"]) $("#" + id).hidden = !editorOpen;
    if (editorOpen) {
      if (role) currentName = role.name;
      $("#role-editor-back").href = scopedAgency ? "#" : "#" + new URLSearchParams({ role: currentName });
      openEditor(role);
    } else {
      const requestedRole = params.get("role");
      if (scopedAgency && requestedRole) {
        previewUser = "";
        previewRole = requestedRole;
      } else if (!scopedAgency && requestedRole) currentName = requestedRole;
      render();
    }
  }

  function returnToRoles(name = scopedAgency ? "" : currentName) {
    location.replace(name ? "#" + new URLSearchParams({ role: name }) : "#");
  }

  for (const button of permissionScopes) button.addEventListener("click", () => {
    scope = button.dataset.scope;
    renderEditor();
  });
  bookingSystem.addEventListener("change", renderEditor);
  $("#agency-permission-area").addEventListener("change", () => renderAgencyPermissions());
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
    if (roleForm.hidden) $(scopedAgency ? "#agency-roster-title" : "#roles-title").focus();
  });

  const errorFor = form => form.querySelector(".role-error");
  roleForm.addEventListener("submit", event => {
    event.preventDefault();
    if (editing?.fixed) return;
    const values = new FormData(roleForm);
    const name = editing?.name ?? values.get("name").trim();
    const normalizedName = name.toLowerCase();
    const existing = listDemoRoles(roleUsers(), rolesKey).some(role => role.name.toLowerCase() === normalizedName
      || (role.name === AGENCY_AGENT_ROLE && ["agency", roleLabel(role).toLowerCase()].includes(normalizedName)));
    if (!name || (!editing && (existing || name.toLowerCase() === "unassigned"))) {
      errorFor(roleForm).textContent = flightText(name ? "This role name is already in use." : "Enter a role name.");
      roleForm.elements.namedItem("name").focus();
      return;
    }
    const initialCodes = new Set(editing?.permissionCodes ?? legacyPermissionCodes(editing));
    const currentPolicy = currentAgencyPolicy();
    const role = {
      ...editing,
      name,
      description: values.get("description").trim(),
      permissionCodes: [...permissionCodes].filter(code => initialCodes.has(code) || isAgencyPermissionAvailable(code, currentPolicy)),
    };
    try {
      localStorage.setItem(rolesKey, JSON.stringify([...demoRoleSettings(rolesKey).filter(item => item.name !== name), role]));
    } catch {
      errorFor(roleForm).textContent = flightText("Could not save role changes in this browser.");
      return;
    }
    selection.clear();
    $("#role-feedback").textContent = "";
    returnToRoles(name);
  });

  function availableRoleUsers() {
    return agencyRoleUsers().filter(user => user.role !== currentName && canReassign(user));
  }

  $("#assign-role").addEventListener("click", event => {
    picker.close();
    assignmentInput.placeholder = flightText("Search by name or username");
    const collator = new Intl.Collator(flightLocale());
    const users = availableRoleUsers().sort((first, second) => collator.compare(first.name, second.name));
    assignmentPicker.reset(users.map(user => ({
      label: `${user.name} · ${user.username}`,
      value: user.username,
    })));
    errorFor(assignmentForm).textContent = "";
    event.currentTarget.focus({ preventScroll: true });
    assignment.showModal();
  });
  assignmentInput.addEventListener("input", () => { errorFor(assignmentForm).textContent = ""; });
  assignmentForm.addEventListener("submit", event => {
    event.preventDefault();
    const username = assignmentForm.elements.namedItem("username").value;
    if (!availableRoleUsers().some(user => user.username === username)) {
      errorFor(assignmentForm).textContent = flightText("Select an eligible user from the list.");
      assignmentInput.focus();
      return;
    }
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
    if (selectAll.checked) for (const user of members.filter(canReassign)) selection.add(user.username);
    render();
  });
  $("#remove-selected-members").addEventListener("click", () => {
    removeMembers([...selection]);
    $("#assign-role:not([hidden]), #role-add-agency:not([hidden])")?.focus();
  });
  function refreshAgencyPermissions() {
    if (roleForm.hidden) {
      if (scopedAgency) renderAgencyPermissions();
      return;
    }
    if (permissionDialog.open) {
      pendingPermissionChange = null;
      permissionDialog.close();
    }
    renderEditor();
  }

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    render();
    refreshAgencyPermissions();
  });
  window.addEventListener("storage", event => {
    if ([DEMO_USERS_KEY, AGENCY_DIRECTORY_KEY, rolesKey, assignmentsKey].includes(event.key)
      || event.key?.startsWith(`${DEMO_ROLE_ASSIGNMENTS_KEY}:`) || event.key === DEMO_ROLE_ASSIGNMENTS_KEY) render();
    if (event.key === MASS_PERMISSION_STORAGE_KEY || event.key === null) {
      const policy = currentAgencyPolicy();
      if (JSON.stringify(policy) !== JSON.stringify(agencyPolicy)) refreshAgencyPermissions();
    }
  });
  setupFlightWorkspace(picker, {
    title: "Roles & Permissions | Popular Travels & Tours",
    organization: scopedAgency ? {
      name: agency, type: "Travel agency", role: "Agency administrator", office: agency,
      officeType: "agency", logo: "assets/images/agency.png", usersHref: agencyUsersUrl(agency), rolesHref: agencyRolesUrl(agency),
    } : undefined,
    onLanguageChange: () => {
      render();
      if (!roleForm.hidden) renderEditor();
    },
  });
  showRoleRoute();
})();
