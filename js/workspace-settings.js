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
  const activityPresets = [
    ["1", "Today", "Today"],
    ["7", "7D", "Last 7 days"],
    ["15", "15D", "Last 15 days"],
    ["30", "30D", "Last 30 days"],
    ["90", "90D", "Last 90 days"],
    ["year", "1Y", "Past year"],
    ["custom", "", "Custom range"],
  ];
  let activityPreset = "30";
  let customActivityDates;

  function activityPeriod(now = Date.now()) {
    if (activityPreset === "custom") {
      const [from, to] = customActivityDates;
      const lastDay = new Date(to + "T00:00:00");
      lastDay.setDate(lastDay.getDate() + 1);
      return { start: new Date(from + "T00:00:00").getTime(), end: Math.min(now, lastDay.getTime() - 1) };
    }
    const start = new Date(now);
    if (activityPreset === "year") {
      // Include today and start the day after last year's anniversary.
      // February 29 already rolls forward to March 1 in a non-leap year.
      const month = start.getMonth();
      start.setFullYear(start.getFullYear() - 1);
      if (start.getMonth() === month) start.setDate(start.getDate() + 1);
    } else {
      start.setDate(start.getDate() - Number(activityPreset) + 1);
    }
    return { start: start.setHours(0, 0, 0, 0), end: now };
  }

  function personalActivityCounts(username, { start, end }) {
    const inPeriod = at => at >= start && at <= end;
    const counts = { pnrs: 0, tickets: 0, cancelled: 0, flights: 0, calendar: 0 };

    for (const entry of readSearchActivity()) {
      if (!inPeriod(entry?.at) || (entry.actor ?? POPULAR_TRAVELS_ACCOUNT.username) !== username) continue;
      if (entry.search?.flexible) counts.calendar++;
      else counts.flights++;
    }

    for (const prefix of [BOOKING_REGULAR_PREFIX, BOOKING_PREVIEW_PREFIX]) {
      // The original workspace stored real interactions for one account. Preview records may be seeded.
      const legacyActor = prefix === BOOKING_REGULAR_PREFIX ? POPULAR_TRAVELS_ACCOUNT.username : null;
      for (const record of listBookings(prefix, { currentTabOnly: true })) {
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
    const number = new Intl.NumberFormat(flightLocale());
    const dates = new Intl.DateTimeFormat(flightLocale(), { day: "numeric", month: "short", year: "numeric" });
    const panel = flightElement("section", "", "profile-activity");
    const header = flightElement("header", "", "profile-activity-header");
    const intro = document.createElement("div");
    const heading = flightElement("h2", flightText("My activity"));
    heading.id = "profile-activity-title";
    panel.setAttribute("aria-labelledby", heading.id);
    const context = flightElement("p", flightText("Activity recorded in this tab."), "profile-activity-context");
    intro.append(heading, context);
    const controls = flightElement("div", "", "profile-activity-controls filter-button-theme");
    const periods = flightElement("div", "", "filter-buttons");
    periods.setAttribute("role", "group");
    periods.setAttribute("aria-label", flightText("Activity period"));
    const periodButtons = new Map();

    const range = flightElement("button", "", "profile-activity-range");
    range.type = "button";
    range.setAttribute("aria-haspopup", "dialog");
    range.setAttribute("aria-controls", picker.panel.id);
    range.setAttribute("aria-expanded", "false");
    const rangeLabel = document.createElement("span");
    range.append(rangeLabel, flightIcon("calendar-month", "ink-icon"));
    controls.append(periods, range);
    header.append(intro, controls);

    const metrics = flightElement("dl", "", "profile-activity-metrics");
    metrics.setAttribute("aria-live", "polite");
    const values = new Map();
    for (const [key, label] of [
      ["pnrs", "Total PNRs"], ["tickets", "Tickets issued"], ["cancelled", "Cancelled"],
      ["flights", "Flight searches"], ["calendar", "Calendar searches"],
    ]) {
      const metric = document.createElement("div");
      const value = document.createElement("dd");
      values.set(key, value);
      metric.append(flightElement("dt", flightText(label)), value);
      metrics.append(metric);
    }

    function refresh() {
      const counts = personalActivityCounts(organization.username, activityPeriod());
      for (const [key, value] of values) value.textContent = number.format(counts[key]);
      for (const [preset, button] of periodButtons) button.setAttribute("aria-pressed", String(preset === activityPreset));
      range.hidden = activityPreset !== "custom";
      if (!range.hidden) {
        const label = dates.formatRange(...customActivityDates.map(FlightSearchPicker.dateObject));
        rangeLabel.textContent = label;
        range.setAttribute("aria-label", `${flightText("Date range")}, ${label}`);
      }
    }

    function selectPeriod(preset) {
      if (picker.anchor === range) picker.close();
      if (preset === "custom" && !customActivityDates) {
        const { start, end } = activityPeriod();
        customActivityDates = [start, end].map(at => FlightSearchPicker.dateKey(new Date(at)));
      }
      activityPreset = preset;
      refresh();
      if (activityPreset === "custom") range.click();
    }

    for (const [preset, text, label] of activityPresets) {
      const button = flightElement("button", flightText(text));
      button.type = "button";
      button.setAttribute("aria-label", flightText(label));
      if (preset === "custom") {
        button.classList.add("profile-activity-custom");
        button.append(flightIcon("add", "ink-icon"));
      }
      button.addEventListener("click", () => selectPeriod(preset));
      periodButtons.set(preset, button);
      periods.append(button);
    }
    range.addEventListener("click", () => {
      if (picker.anchor === range) {
        picker.close(true);
        return;
      }
      const [start, end] = customActivityDates;
      picker.calendar(range, {
        title: flightText("Date range"), start, end, value: end,
        max: FlightSearchPicker.dateKey(new Date()),
        twoMonths: matchMedia("(min-width: 701px)").matches,
        rangeStartPrompt: "Select start date", rangeEndPrompt: "Select end date",
        onRangeSelect(from, to) {
          customActivityDates = [from, to];
          picker.close(true);
          refresh();
        },
      });
    });
    refresh();
    panel.append(header, metrics);
    return panel;
  }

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
      const name = flightText(row.name);
      item.append(flightElement("span", name, "permission-name"));
      if (row.steps) {
        item.append(flightElement("span", flightText(allowed ? "All steps" : "No access"), "permission-level"));
      } else {
        const control = document.createElement("input");
        control.type = "checkbox";
        control.className = "permission-switch";
        control.checked = allowed;
        control.disabled = true;
        control.setAttribute("role", "switch");
        control.setAttribute("aria-label", name);
        item.append(control);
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

  const picker = new FlightSearchPicker($("#search-picker"), {});
  const workspace = setupFlightWorkspace(picker, {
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
      if (!event.persisted) return;
      const activity = $(".profile-activity");
      if (picker.anchor && activity.contains(picker.anchor)) picker.close();
      activity.replaceWith(profileActivityPanel());
    });
  }
})();
