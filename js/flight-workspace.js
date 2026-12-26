"use strict";

const POPULAR_TRAVELS_ACCOUNT = Object.freeze({
  name: "Popular Travels",
  username: "popular.admin",
  type: "Company office",
  role: "Super Admin",
  office: "Popular Travels · Roma",
  officeType: "company",
  logo: "assets/icons/favicon.png",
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

function sampleCurrencyFormatter(currency) {
  const format = new Intl.NumberFormat(flightLocale(), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  });
  const rate = SAMPLE_CURRENCY_RATES[currency];
  return euros => format.format(euros * rate);
}

function openWorkspaceRecord(dialog, form, fullPage) {
  const setupHeader = dialog.querySelector(".workspace-setup-header");
  const setupTitle = setupHeader.querySelector("h2");
  const drawerTitle = dialog.querySelector(".record-drawer-title-row h2");
  const actions = dialog.querySelector(".record-drawer-actions");
  dialog.classList.toggle("workspace-setup", fullPage);
  setupHeader.hidden = !fullPage;
  drawerTitle.closest(".record-drawer-title-row").hidden = fullPage;
  dialog.querySelector(".workspace-setup-title").hidden = !fullPage;
  actions.classList.toggle("workspace-setup-actions", fullPage);
  actions.querySelector("[data-close]").textContent = flightText(fullPage ? "Close" : "Cancel");
  (fullPage ? setupHeader : form).append(actions);
  const title = fullPage ? setupTitle : drawerTitle;
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.showModal();
  title.focus({ preventScroll: true });
  (fullPage ? dialog : form.querySelector(".record-drawer-body")).scrollTop = 0;
}

function setupFlightWorkspace(picker, { title, onLanguageChange, onCurrencyChange = () => {}, organization = POPULAR_TRAVELS_ACCOUNT }) {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const sidebar = mountWorkspaceSidebar(picker, showInfo, organization);
  const translatedText = $$("[data-i18n]").map(node => [node, node.textContent]);
  const translatedAttributes = [
    ...$$("[data-i18n-aria]").map(node => [node, "aria-label", node.getAttribute("aria-label")]),
    ...$$("[data-i18n-alt]").map(node => [node, "alt", node.getAttribute("alt")]),
  ];
  const infoDialog = $("#info-dialog");
  const savedLanguage = readPreference("popular.language", "en");
  const defaultCurrency = "EUR";
  const savedCurrency = readPreference("popular.currency", defaultCurrency);
  let currency = Object.hasOwn(SAMPLE_CURRENCY_RATES, savedCurrency) ? savedCurrency : defaultCurrency;

  function showInfo(title, content) {
    $("#info-title").textContent = flightText(title);
    $("#info-body").replaceChildren(content);
    infoDialog.showModal();
  }

  const messages = {
    guide: ["How it works",
      "Search for flights by route, dates, and travelers. Compare fares and baggage allowances before selecting a flight.",
      "Find an existing reservation with Search PNR in the sidebar."],
    notifications: ["Notifications", "You have no new notifications."],
    profile: [organization.name, organization.role, organization.office],
  };

  for (const button of $$("[data-info]")) {
    button.addEventListener("click", () => {
      const [title, ...paragraphs] = messages[button.dataset.info];
      const content = document.createDocumentFragment();
      for (const paragraph of paragraphs) content.append(flightElement("p", flightText(paragraph)));
      if (button.dataset.info === "profile" && organization?.usersHref !== null) {
        const users = flightElement("a", flightText("Users"));
        const params = new URLSearchParams();
        if (new URLSearchParams(location.search).get("demo") === "1") params.set("demo", "1");
        users.href = organization?.usersHref ?? (params.size ? `users.html?${params}` : "users.html");
        const link = document.createElement("p");
        link.append(users);
        content.append(link);
      }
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
}
