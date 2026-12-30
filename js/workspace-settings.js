"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const view = new URLSearchParams(location.search).get("view") === "profile" ? "profile" : "company";
  const title = view === "profile" ? "Profile Settings" : "Agency settings";
  const parent = view === "profile" ? "User" : "Agency";
  const organization = POPULAR_TRAVELS_ACCOUNT;
  const content = $("#settings-content");
  const avatar = $('[data-info="profile"] img');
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
        content.replaceChildren(profileSettingsPanel(organization, avatar.cloneNode(), savedWorkspaceProfile()));
      }
    },
  });
})();
