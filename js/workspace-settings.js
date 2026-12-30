"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const view = new URLSearchParams(location.search).get("view") === "profile" ? "profile" : "company";
  const title = view === "profile" ? "My profile" : "Agency profile";
  const parent = view === "profile" ? "User" : "Agency";
  const organization = POPULAR_TRAVELS_ACCOUNT;
  const content = $("#settings-content");
  const avatar = $('[data-info="profile"] img');
  const bookingSystems = ROLE_PERMISSION_CATALOG.filter(group => group.scope === "gds");
  let permissionScope = "gds";
  let bookingSystem = bookingSystems[0].id;

  // The same permissions as the role editor, shown as plain values so nothing here can be changed.
  function profilePermissionsPanel(role) {
    // The signed-in demo account is a Super Admin, a role that always has full access.
    const allowed = role === "Super Admin";
    const panel = flightElement("section", "", "profile-permissions");
    panel.setAttribute("aria-labelledby", "profile-permissions-title");
    const title = flightElement("h2", flightText("My permissions"));
    title.id = "profile-permissions-title";
    const toolbar = flightElement("div", "", "permission-toolbar");
    const tabs = flightElement("div", "", "permission-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", flightText("Permission scope"));
    const system = document.createElement("select");
    system.setAttribute("aria-label", flightText("Booking system"));
    system.append(...bookingSystems.map(({ id, name }) => new Option(name, id)));
    system.value = bookingSystem;
    const options = flightElement("div", "");

    function permissionRow(row) {
      const item = flightElement("div", "", "permission-row");
      item.append(flightElement("span", flightText(row.name), "permission-name"));
      if (row.steps) {
        item.append(flightElement("span", flightText(allowed ? "All steps" : "No access"), "permission-level"));
      } else {
        const mark = flightElement("span", "", "permission-switch");
        mark.toggleAttribute("data-on", allowed);
        mark.append(flightElement("span", flightText(allowed ? "Allowed" : "Not allowed"), "visually-hidden"));
        item.append(mark);
      }
      return item;
    }

    function renderPermissions() {
      for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.scope === permissionScope));
      system.hidden = permissionScope !== "gds";
      const groups = ROLE_PERMISSION_CATALOG.filter(group =>
        permissionScope === "gds" ? group.id === bookingSystem : group.scope === permissionScope);
      options.replaceChildren(...groups.flatMap(group => Object.entries(group.groups).map(([heading, rows]) => {
        const section = flightElement("section", "", "permission-group");
        section.append(flightElement("h3", flightText(heading)), ...rows.map(permissionRow));
        return section;
      })));
    }

    for (const [scope, label] of [["gds", "GDS"], ["general", "General"], ["sensitive", "Sensitive"]]) {
      const tab = flightElement("button", flightText(label));
      tab.type = "button";
      tab.dataset.scope = scope;
      tab.addEventListener("click", () => {
        permissionScope = scope;
        renderPermissions();
      });
      tabs.append(tab);
    }
    system.addEventListener("change", () => {
      bookingSystem = system.value;
      renderPermissions();
    });
    toolbar.append(tabs, system);
    panel.append(title,
      flightElement("p", flightText("What your role, {role}, lets you view, create, edit, or delete. You can’t change this here.", { role: flightText(role) }),
        "profile-permissions-description"), toolbar, options);
    renderPermissions();
    return panel;
  }

  const workspace = setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: title + " | Popular Travels & Tours",
    onLanguageChange() {
      $("#settings-parent").textContent = flightText(parent);
      $("#settings-crumb").textContent = flightText(title);
      $("#settings-title").textContent = flightText(title);
      if (view === "company") {
        const logo = readPreference(WORKSPACE_COMPANY_LOGO_KEY, organization.logo);
        content.replaceChildren(companySettingsPanel(logo, source => workspace.updateOfficeLogo(source)));
      } else {
        content.replaceChildren(profileSettingsPanel(organization, avatar.cloneNode(), savedWorkspaceProfile()),
          profilePermissionsPanel(organization.role));
      }
    },
  });
})();
