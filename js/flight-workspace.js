"use strict";

const POPULAR_TRAVELS_ACCOUNT = Object.freeze({
  name: "Popular Travels",
  profileName: "ArghyaRaj Niloy",
  username: "popular.admin",
  type: "Company office",
  role: "Super Admin",
  office: "Popular Travels · Roma",
  officeType: "company",
  logo: "assets/icons/favicon.png",
});

const WORKSPACE_PROFILE_KEY = "popular.workspaceProfile";
const WORKSPACE_COMPANY_LOGO_KEY = "popular.workspaceCompanyLogo";
const DEFAULT_WORKSPACE_PROFILE = Object.freeze({
  firstName: "ArghyaRaj",
  lastName: "Niloy",
  email: "hello.arniloy@gmail.com",
  mobile: "+880 1303 373938",
});

function readPreference(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The page still works for the current session if storage is disabled.
  }
}

function flightElement(tag, text, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function flightIcon(name, className = "") {
  const img = document.createElement("img");
  img.src = `assets/icons/${name}.svg`;
  img.alt = "";
  img.className = className;
  return img;
}

function downloadWorkspaceCsv(filename, rows) {
  const escapeCell = value => {
    const text = String(value ?? "");
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = rows.map(row => row.map(escapeCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sampleCurrencyFormatter(currency, options = {}) {
  const format = new Intl.NumberFormat(flightLocale(), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    ...options,
  });
  const rate = SAMPLE_CURRENCY_RATES[currency];
  return euros => format.format(euros * rate);
}

function openWorkspaceRecord(dialog) {
  dialog.showModal();
  dialog.scrollTop = 0;
}

function workspaceSettingsUrl(view) {
  const params = new URLSearchParams({ view });
  if (new URLSearchParams(location.search).get("demo") === "1") params.set("demo", "1");
  return `workspace-settings.html?${params}`;
}

function savedWorkspaceProfile() {
  return { ...DEFAULT_WORKSPACE_PROFILE, ...readPreference(WORKSPACE_PROFILE_KEY, {}) };
}

function workspaceSettingsPanel(name, image, sections, { label, description, status, action } = {}) {
  const content = flightElement("div", "", "workspace-settings");
  const summary = flightElement("header", "", "workspace-settings-summary");
  const identity = flightElement("div", "", "workspace-settings-identity");
  if (label) identity.append(flightElement("small", flightText(label)));
  identity.append(flightElement("strong", name));
  if (description) identity.append(flightElement("small", flightText(description)));
  summary.append(image, identity);
  if (status) {
    const badge = flightElement("span", "", "workspace-settings-status");
    badge.append(flightElement("span", flightText("Status") + " ", "visually-hidden"), flightText(status));
    summary.append(badge);
  }
  if (action) summary.append(action);
  content.append(summary);

  const grid = flightElement("div", "", "workspace-settings-sections");
  for (const [heading, fields, style] of sections) {
    const section = flightElement("section", "", "workspace-settings-section");
    if (style) section.classList.add(style);
    const list = document.createElement("dl");
    for (const [key, value, href] of fields) {
      const field = flightElement("div", "", "workspace-settings-field");
      const detail = flightElement("dd", "");
      if (href) {
        const link = flightElement("a", value);
        link.href = href;
        detail.append(link);
      } else {
        detail.textContent = flightText(value ?? "Not provided");
        detail.classList.toggle("is-missing", value == null);
      }
      field.append(flightElement("dt", flightText(key)), detail);
      list.append(field);
    }
    section.append(flightElement("h3", flightText(heading)), list);
    grid.append(section);
  }
  content.append(grid);
  return content;
}

function companySettingsPanel(logo, updateLogo) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg";
  input.hidden = true;
  const trigger = flightElement("button", "", "workspace-logo-upload");
  trigger.type = "button";
  trigger.setAttribute("aria-label", flightText("Change company logo"));
  trigger.title = flightText("Change company logo");
  const image = flightElement("img", "");
  image.src = logo;
  image.alt = "";
  trigger.append(image, flightIcon("edit-outline", "ink-icon workspace-logo-edit"));
  const content = workspaceSettingsPanel("Popular Travels & Tours", trigger, [
    ["Company details", [
      ["Entity type"], ["Legal representative"], ["Trading number"], ["Office type", "Company"],
    ]],
    ["Address", [
      ["Office address", "Via Principe Amadeo 269, 00185"], ["Country", "Italy"], ["City", "Rome"],
      ["Province"], ["Region"], ["Postal code"],
    ], "workspace-settings-address"],
    ["Contact details", [
      ["Email", "ptt@populartravels.it", "mailto:ptt@populartravels.it"],
      ["Phone", "+39 06 44704905", "tel:+390644704905"],
    ]],
    ["Tax details", [
      ["VAT number"], ["Codice Univoco"], ["Codice Fiscale", "RSSMRA85T10A562S"],
    ]],
    ["Bank details", [["Account number"]]],
  ], { label: "Legal name", status: "Active" });
  const feedback = flightElement("p", "", "workspace-settings-feedback");
  feedback.setAttribute("role", "status");
  content.append(input, feedback);
  trigger.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (!input.accept.split(",").includes(file.type) || file.size > 2 * 1024 * 1024) {
      feedback.textContent = flightText("Choose one PNG or JPEG image no larger than 2 MB.");
      return;
    }
    trigger.disabled = true;
    feedback.textContent = "";
    let source;
    try {
      source = await readRecordImage(file);
    } catch {
      feedback.textContent = flightText("Could not read the image. Choose a valid PNG or JPEG image.");
    } finally {
      trigger.disabled = false;
    }
    if (!source || !content.isConnected || content.closest("dialog")?.open === false) return;
    try {
      localStorage.setItem(WORKSPACE_COMPANY_LOGO_KEY, JSON.stringify(source));
    } catch {
      feedback.textContent = flightText("Could not save changes in this browser.");
      return;
    }
    updateLogo(source);
    image.src = source;
    feedback.textContent = flightText("Company logo updated.");
  });
  return content;
}

function profileSettingsPanel(organization, image, profile, onEdit) {
  image.classList.add("workspace-settings-avatar");
  const fields = profile
    ? [
      ["First Name", profile.firstName], ["Last Name", profile.lastName], ["Username", "arniloy_2027"],
      ["Designation", "Office Staff"], ["Office", "Bangladesh"],
    ]
    : [["Username", organization.username], ["Designation", organization.role], ["Office", organization.office]];
  const sections = [["Personal information", fields]];
  let action;
  if (profile) {
    sections.push(["Contact details", [
      ["Email", profile.email || null, profile.email ? `mailto:${profile.email}` : null],
      ["Mobile", profile.mobile || null, profile.mobile ? `tel:${profile.mobile.replace(/[^+\d]/g, "")}` : null],
    ]]);
    action = flightElement("button", flightText("Edit"), "workspace-settings-edit");
    action.type = "button";
    action.addEventListener("click", onEdit);
  }
  const name = profile ? `${profile.firstName} ${profile.lastName}` : organization.profileName ?? POPULAR_TRAVELS_ACCOUNT.profileName;
  return workspaceSettingsPanel(name, image, sections, { description: organization.name, action });
}

function profileEditForm(profile, onSave, onCancel) {
  const form = flightElement("form", "", "workspace-profile-edit");
  const fields = flightElement("div", "", "workspace-profile-fields");
  for (const [name, label, type, autocomplete] of [
    ["firstName", "First Name", "text", "given-name"],
    ["lastName", "Last Name", "text", "family-name"],
    ["email", "Email", "email", "email"],
    ["mobile", "Mobile", "tel", "tel"],
  ]) {
    const field = flightElement("label", "");
    const input = document.createElement("input");
    input.name = name;
    input.type = type;
    input.autocomplete = autocomplete;
    input.value = profile[name];
    input.required = type === "text";
    input.maxLength = type === "email" ? 254 : type === "tel" ? 32 : 80;
    field.append(flightElement("span", flightText(label)), input);
    fields.append(field);
  }
  const feedback = flightElement("p", "", "workspace-settings-feedback");
  feedback.setAttribute("role", "status");
  const actions = flightElement("div", "", "popup-actions workspace-profile-actions");
  const cancel = flightElement("button", flightText("Cancel"));
  cancel.type = "button";
  cancel.addEventListener("click", onCancel);
  const save = flightElement("button", flightText("Save changes"), "primary");
  save.type = "submit";
  actions.append(cancel, save);
  form.append(fields, feedback, actions);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const updated = Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, value.trim()]));
    if (!updated.firstName || !updated.lastName) {
      feedback.textContent = flightText("Enter a first name and last name.");
      form.elements.namedItem(updated.firstName ? "lastName" : "firstName").focus();
      return;
    }
    try {
      localStorage.setItem(WORKSPACE_PROFILE_KEY, JSON.stringify(updated));
    } catch {
      feedback.textContent = flightText("Could not save changes in this browser.");
      return;
    }
    onSave(updated);
  });
  return form;
}

function mountProfileMenu(picker, organization, showInfo) {
  const profileButton = document.querySelector('[data-info="profile"]');
  const profileMenu = flightElement("div", "", "profile-menu");
  profileMenu.id = "profile-menu";
  profileMenu.popover = "auto";
  profileMenu.setAttribute("role", "group");
  profileMenu.setAttribute("aria-labelledby", "profile-menu-name");
  const profileHeader = flightElement("div", "", "profile-menu-profile");
  const profileImage = profileButton.querySelector("img").cloneNode();
  const profileIdentity = document.createElement("div");
  const profileName = flightElement("strong", "");
  function updateProfileName() {
    if (organization.officeType === "company") {
      const { firstName, lastName } = savedWorkspaceProfile();
      profileName.textContent = `${firstName} ${lastName}`;
    } else {
      profileName.textContent = organization.profileName ?? POPULAR_TRAVELS_ACCOUNT.profileName;
    }
  }
  updateProfileName();
  profileName.id = "profile-menu-name";
  const profileRole = flightElement("small", organization.role);
  profileRole.setAttribute("data-i18n", "");
  profileIdentity.append(profileName, profileRole);
  profileHeader.append(profileImage, profileIdentity);
  profileMenu.append(profileHeader);

  const demo = new URLSearchParams(location.search).get("demo") === "1";
  const profileHref = organization.officeType === "company" ? workspaceSettingsUrl("profile") : null;
  const profileActions = [
    ["Profile Settings", "account-circle", profileHref, () => {
      showInfo("Profile Settings", profileSettingsPanel(organization, profileImage.cloneNode()), { wide: true });
    }],
    ["Password & security", "shield", null, () => openPasswordDialog(() => showInfo("Password & security",
      flightElement("p", flightText("Your new password meets all the rules. This demo has no sign-in, so nothing was changed."))))],
    ["Log out", "log-out", null, () => {
      if (demo) location.assign("dashboard.html");
      else showInfo("Log out", flightElement("p", flightText("There is no active sign-in session.")));
    }],
  ];
  for (const [label, icon, href, action] of profileActions) {
    const button = flightElement(href ? "a" : "button", "", "profile-menu-option");
    if (href) {
      button.href = href;
      if (location.pathname.endsWith("/workspace-settings.html") && new URLSearchParams(location.search).get("view") === "profile") {
        button.setAttribute("aria-current", "page");
      }
    } else button.type = "button";
    const symbol = flightElement("span", "", "profile-menu-icon");
    symbol.setAttribute("aria-hidden", "true");
    symbol.style.setProperty("--profile-icon", `var(--symbol-${icon})`);
    const caption = flightElement("span", label);
    caption.setAttribute("data-i18n", "");
    button.append(symbol, caption);
    button.addEventListener("click", () => {
      profileMenu.hidePopover();
      if (action && !href) {
        profileButton.focus({ preventScroll: true });
        action();
      }
    });
    profileMenu.append(button);
  }
  profileButton.after(profileMenu);
  profileButton.setAttribute("popovertarget", profileMenu.id);
  profileButton.setAttribute("aria-controls", profileMenu.id);
  profileButton.setAttribute("aria-expanded", "false");
  profileButton.addEventListener("click", () => picker.close());
  function positionProfileMenu() {
    if (!profileMenu.matches(":popover-open")) return;
    const bounds = profileButton.getBoundingClientRect();
    const edge = 8;
    const viewport = document.documentElement;
    const left = Math.max(edge, Math.min(bounds.right, viewport.clientWidth - edge) - profileMenu.offsetWidth);
    const top = Math.max(edge, Math.min(bounds.bottom + edge, viewport.clientHeight - profileMenu.offsetHeight - edge));
    profileMenu.style.left = `${left}px`;
    profileMenu.style.top = `${top}px`;
  }
  profileMenu.addEventListener("toggle", () => {
    profileButton.setAttribute("aria-expanded", String(profileMenu.matches(":popover-open")));
    positionProfileMenu();
  });
  window.addEventListener("resize", positionProfileMenu);
  window.addEventListener("scroll", positionProfileMenu, { passive: true, capture: true });
  return updateProfileName;
}

function setupFlightWorkspace(picker, { title, onLanguageChange, onCurrencyChange = () => {}, organization = POPULAR_TRAVELS_ACCOUNT }) {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const sidebar = mountWorkspaceSidebar(picker, showInfo, organization);
  const refreshProfile = mountProfileMenu(picker, organization, showInfo);
  const translatedText = $$("[data-i18n]").map(node => [node, node.textContent]);
  const translatedAttributes = [
    ...$$("[data-i18n-aria]").map(node => [node, "aria-label", node.getAttribute("aria-label")]),
    ...$$("[data-i18n-alt]").map(node => [node, "alt", node.getAttribute("alt")]),
    ...$$("[data-i18n-placeholder]").map(node => [node, "placeholder", node.getAttribute("placeholder")]),
  ];
  const infoDialog = $("#info-dialog");
  const savedLanguage = readPreference("popular.language", "en");
  const defaultCurrency = "EUR";
  const savedCurrency = readPreference("popular.currency", defaultCurrency);
  let currency = Object.hasOwn(SAMPLE_CURRENCY_RATES, savedCurrency) ? savedCurrency : defaultCurrency;

  function showInfo(title, content, { wide = false } = {}) {
    infoDialog.classList.toggle("popup-wide", wide);
    $("#info-title").textContent = flightText(title);
    $("#info-body").replaceChildren(content);
    if (infoDialog.open) infoDialog.scrollTop = 0;
    else openWorkspaceRecord(infoDialog);
  }

  const messages = {
    guide: ["How it works",
      "Search for flights by route, dates, and travelers. Compare fares and baggage allowances before selecting a flight.",
      "Find an existing reservation with Search PNR in the sidebar."],
    notifications: ["Notifications", "You have no new notifications."],
  };

  for (const button of $$('[data-info]:not([data-info="profile"])')) {
    button.addEventListener("click", () => {
      const [title, ...paragraphs] = messages[button.dataset.info];
      const content = document.createDocumentFragment();
      for (const paragraph of paragraphs) content.append(flightElement("p", flightText(paragraph)));
      showInfo(title, content);
    });
  }

  function updateTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $("#theme-button").setAttribute("aria-pressed", String(theme === "dark"));
    savePreference("popular.theme", theme);
  }

  const currencyButton = $("#currency-button");
  const languageButton = $("#language-button");
  const currencyOptions = [
    { value: "EUR", symbol: "€", name: "Euro" },
    { value: "GBP", symbol: "£", name: "British pound" },
    { value: "USD", symbol: "$", name: "US dollar" },
    { value: "BDT", symbol: "৳", name: "Bangladeshi taka" },
  ];
  const languageOptions = Object.entries(FLIGHT_LANGUAGES).map(([value, { name, flag }]) => ({ value, label: name, flag }));

  function updatePreferences() {
    const language = FLIGHT_LANGUAGES[document.documentElement.lang];
    currencyButton.textContent = currency;
    currencyButton.setAttribute("aria-label", flightText("Search currency, {currency}", { currency }));
    languageButton.setAttribute("aria-label", flightText("Language, {language}", { language: language.name }));
    const flag = $("img", languageButton);
    flag.src = language.flag === "flag-uk" && flag.dataset.englishSrc ? flag.dataset.englishSrc : `assets/icons/${language.flag}.svg`;
  }

  function applyLanguage(value) {
    document.documentElement.lang = Object.hasOwn(FLIGHT_LANGUAGES, value) ? value : "en";
    document.title = flightText(title);
    for (const [node, original] of translatedText) node.textContent = flightText(original);
    for (const [node, attribute, original] of translatedAttributes) node.setAttribute(attribute, flightText(original));
    sidebar.updateLanguage();
    updatePreferences();
    sidebar.renderCurrency(currency, sampleCurrencyFormatter(currency));
    onLanguageChange(sampleCurrencyFormatter(currency));
  }

  currencyButton.addEventListener("click", () => {
    if (picker.anchor === currencyButton) {
      picker.close(true);
      return;
    }
    const options = currencyOptions.map(({ value, symbol, name }) => ({ value, symbol, label: `${value} · ${flightText(name)}` }));
    picker.preferences(currencyButton, flightText("Search currency"), options, currency, value => {
      currency = value;
      savePreference("popular.currency", currency);
      updatePreferences();
      sidebar.renderCurrency(currency, sampleCurrencyFormatter(currency));
      onCurrencyChange(sampleCurrencyFormatter(currency));
      picker.close(true);
    });
  });

  languageButton.addEventListener("click", () => {
    if (picker.anchor === languageButton) {
      picker.close(true);
      return;
    }
    picker.preferences(languageButton, flightText("Language"), languageOptions, document.documentElement.lang, value => {
      savePreference("popular.language", value);
      if (value === "it" && currency !== "EUR") {
        currency = "EUR";
        savePreference("popular.currency", currency);
      }
      applyLanguage(value);
      picker.close(true);
    });
  });

  $("#theme-button").addEventListener("click", () => {
    updateTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  for (const button of $$("[data-close]")) button.addEventListener("click", () => button.closest("dialog").close());
  updateTheme(readPreference("popular.theme", "light"));
  applyLanguage(savedLanguage);
  return { refreshBalance: sidebar.refreshBalance, updateOfficeLogo: sidebar.updateOfficeLogo, refreshProfile };
}
