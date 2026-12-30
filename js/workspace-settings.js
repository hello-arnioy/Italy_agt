"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const view = new URLSearchParams(location.search).get("view") === "profile" ? "profile" : "company";
  const title = view === "profile" ? "Profile Settings" : "Company settings";
  const organization = POPULAR_TRAVELS_ACCOUNT;
  const content = $("#settings-content");
  const avatar = $('[data-info="profile"] img');
  let profile = savedWorkspaceProfile();
  let editor = null;

  for (const section of ["company", "profile"]) {
    const link = $(`#${section}-settings-link`);
    link.href = workspaceSettingsUrl(section);
    if (section === view) link.setAttribute("aria-current", "page");
  }

  function showProfile(focusEdit = false) {
    editor = null;
    $("#settings-title").textContent = flightText(title);
    const panel = profileSettingsPanel(organization, avatar.cloneNode(), profile, () => showEditor(profile, true));
    content.replaceChildren(panel);
    if (focusEdit) panel.querySelector(".workspace-settings-edit").focus({ preventScroll: true });
  }

  function showEditor(draft, focusFirst = false) {
    $("#settings-title").textContent = flightText("Edit profile");
    editor = profileEditForm(draft, updated => {
      profile = updated;
      workspace.refreshProfile();
      showProfile(true);
    }, () => showProfile(true));
    content.replaceChildren(editor);
    if (focusFirst) editor.elements.namedItem("firstName").focus();
  }

  const workspace = setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: title + " | Popular Travels & Tours",
    onLanguageChange() {
      $("#settings-crumb").textContent = flightText(title);
      if (view === "company") {
        $("#settings-title").textContent = flightText(title);
        const logo = readPreference(WORKSPACE_COMPANY_LOGO_KEY, organization.logo);
        content.replaceChildren(companySettingsPanel(logo, source => workspace.updateOfficeLogo(source)));
      } else if (editor) {
        showEditor(Object.fromEntries(new FormData(editor)));
      } else {
        showProfile();
      }
    },
  });
})();
