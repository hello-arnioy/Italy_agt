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

  function personalActivityCounts(username, now = Date.now()) {
    const start = searchActivityStart(now);
    const inPeriod = at => at >= start && at <= now;
    const counts = { pnrs: 0, tickets: 0, cancelled: 0, flights: 0, calendar: 0 };

    for (const entry of readSearchActivity()) {
      if (!inPeriod(entry?.at) || (entry.actor ?? POPULAR_TRAVELS_ACCOUNT.username) !== username) continue;
      if (entry.search?.flexible) counts.calendar++;
      else counts.flights++;
    }

    for (const prefix of [BOOKING_REGULAR_PREFIX, BOOKING_PREVIEW_PREFIX]) {
      // The original workspace stored real interactions for one account. Preview records may be seeded.
      const legacyActor = prefix === BOOKING_REGULAR_PREFIX ? POPULAR_TRAVELS_ACCOUNT.username : null;
      for (const record of listBookings(prefix)) {
        if (inPeriod(record.created) && (record.createdBy ?? legacyActor) === username) counts.pnrs++;
        const untrackedActor = record.createdBy == null ? legacyActor : null;
        const events = record.events ?? [];
        for (const event of events) {
          if (!inPeriod(event.at) || (event.actor ?? untrackedActor) !== username) continue;
          if (event.action === "Cancelled") counts.cancelled++;
          if (event.action === "Ticketed") {
            counts.tickets += event.ticketCount ?? (record.passengers ?? []).reduce(
              (total, person) => total + bookingTickets(record, person).length, 0);
          }
        }
      }
    }
    return counts;
  }

  function profileActivityPanel() {
    const counts = personalActivityCounts(organization.username);
    const number = new Intl.NumberFormat(flightLocale());
    const panel = flightElement("section", "", "profile-activity");
    const heading = flightElement("h2", flightText("My activity"));
    heading.id = "profile-activity-title";
    panel.setAttribute("aria-labelledby", heading.id);
    const context = flightElement("p", flightText("Last 30 days in this tab"), "profile-activity-context");
    const metrics = flightElement("dl", "", "profile-activity-metrics");
    for (const [key, label] of [
      ["pnrs", "Total PNRs"], ["tickets", "Tickets issued"], ["cancelled", "Cancelled"],
      ["flights", "Flight searches"], ["calendar", "Calendar searches"],
    ]) {
      const metric = document.createElement("div");
      metric.append(flightElement("dt", flightText(label)), flightElement("dd", number.format(counts[key])));
      metrics.append(metric);
    }
    panel.append(heading, context, metrics);
    return panel;
  }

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
        const profile = profileSettingsPanel(organization, avatar.cloneNode(), savedWorkspaceProfile());
        profile.querySelector(".workspace-settings-summary").after(profileActivityPanel());
        content.replaceChildren(profile, profilePermissionsPanel(organization.role));
      }
    },
  });
  if (view === "profile") {
    window.addEventListener("pageshow", event => {
      if (event.persisted) $(".profile-activity").replaceWith(profileActivityPanel());
    });
  }
})();
