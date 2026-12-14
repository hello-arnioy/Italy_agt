"use strict";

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

function sampleCurrencyFormatter(currency) {
  const format = new Intl.NumberFormat(flightLocale(), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  });
  const rate = SAMPLE_CURRENCY_RATES[currency];
  return euros => format.format(euros * rate);
}

function setupFlightWorkspace(picker, { title, onLanguageChange, onCurrencyChange = () => {} }) {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const workspace = $(".workspace");
  const submenus = [];
  const preview = new URLSearchParams(location.search).get("demo") === "1";
  const dashboardLink = $('.navigation a[href="dashboard.html"]');
  if (preview && dashboardLink) dashboardLink.href += "?demo=1";
  const pnrForm = flightElement("form", "", "sidebar-pnr");
  pnrForm.action = "booking-retrieve.html";
  pnrForm.method = "get";
  pnrForm.setAttribute("role", "search");
  pnrForm.setAttribute("aria-label", "Search PNR");
  pnrForm.setAttribute("data-i18n-aria", "");
  const pnrInput = document.createElement("input");
  pnrInput.type = "text";
  pnrInput.name = "q";
  pnrInput.required = true;
  pnrInput.autocomplete = "off";
  pnrInput.autocapitalize = "characters";
  pnrInput.spellcheck = false;
  pnrInput.enterKeyHint = "search";
  pnrInput.setAttribute("aria-label", "Search PNR");
  pnrInput.setAttribute("aria-keyshortcuts", "Meta+K Control+K");
  pnrInput.setAttribute("data-i18n-aria", "");
  const pnrSubmit = flightElement("button", "");
  pnrSubmit.type = "submit";
  pnrSubmit.setAttribute("aria-label", "Search PNR");
  pnrSubmit.setAttribute("data-i18n-aria", "");
  pnrSubmit.append(flightIcon("search", "ink-icon"));
  const shortcut = flightElement("kbd", "");
  shortcut.setAttribute("aria-hidden", "true");
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform)
    ? flightIcon("keyboard-command")
    : document.createTextNode("Ctrl");
  shortcut.append(modifier, document.createTextNode("K"));
  const pnrField = flightElement("div", "", "sidebar-pnr-field");
  pnrField.append(pnrSubmit, pnrInput);
  pnrForm.append(pnrField, shortcut);
  if (preview) {
    const demoInput = document.createElement("input");
    demoInput.type = "hidden";
    demoInput.name = "demo";
    demoInput.value = "1";
    pnrForm.append(demoInput);
  }
  $(".sidebar .agency").after(pnrForm);

  function setSubmenu({ trigger, menu }, open) {
    trigger.setAttribute("aria-expanded", String(open));
    menu.hidden = !open;
  }

  function showSubmenus(browsed) {
    for (const submenu of submenus) {
      const selected = Boolean(submenu.menu.querySelector("[aria-current]"));
      setSubmenu(submenu, submenu === browsed || selected);
    }
  }

  function addSubmenu(trigger, id, label, items) {
    const menu = flightElement("ul", "", "nav-submenu");
    menu.id = id;
    const submenu = { trigger, menu };
    submenus.push(submenu);
    trigger.classList.add("nav-submenu-trigger");
    trigger.setAttribute("aria-label", label);
    trigger.setAttribute("data-i18n-aria", "");
    trigger.setAttribute("aria-controls", id);
    trigger.addEventListener("click", () => {
      const collapsed = !mobile.matches && workspace.classList.contains("is-collapsed");
      if (collapsed) setSidebar(true);
      if (!menu.hidden && menu.querySelector("[aria-current]")) return;
      showSubmenus(collapsed || menu.hidden ? submenu : null);
    });
    for (const item of items) {
      const entry = document.createElement("li");
      if (typeof item === "string") {
        const button = flightElement("button", item);
        button.type = "button";
        button.dataset.section = item;
        button.setAttribute("data-i18n", "");
        button.addEventListener("click", () => {
          $(".nav-submenu [aria-current]")?.removeAttribute("aria-current");
          button.setAttribute("aria-current", "true");
          showSubmenus();
        });
        entry.append(button);
      } else {
        entry.append(item);
      }
      menu.append(entry);
    }
    setSubmenu(submenu, Boolean(menu.querySelector("[aria-current]")));
    trigger.after(menu);
  }

  const bookingLink = $('.navigation a[href="booking-retrieve.html"]');
  if (bookingLink) {
    if (preview) bookingLink.href += "?demo=1";
    const bookingPage = location.pathname === new URL(bookingLink.href).pathname;
    const hasReference = new URLSearchParams(location.search).has("ref");
    const bookingTrigger = document.createElement("button");
    bookingTrigger.type = "button";
    bookingTrigger.append(...bookingLink.childNodes);
    bookingLink.replaceWith(bookingTrigger);
    bookingLink.textContent = "Booking List";
    bookingLink.setAttribute("data-i18n", "");
    if (bookingPage) bookingLink.setAttribute("aria-current", hasReference ? "location" : "page");
    addSubmenu(bookingTrigger, "booking-submenu", "Booking",
      [bookingLink, "Booking Time-limit List", "Booking Departure List", "Manual Invoice List"]);
  }
  const logLinks = [["backend", "Backend"], ["search-engine", "Search Engine"]].map(([view, label]) => {
    const link = flightElement("a", label);
    link.href = "activity-log.html?view=" + view;
    link.setAttribute("data-i18n", "");
    if (document.body.dataset.activityView === view) link.setAttribute("aria-current", "page");
    return link;
  });
  const businessSubmenus = {
    Payments: ["Payment List", "Card Payment List", "Nexi Payment List"],
    "Reports & Analysis": ["Search List", "Request List", "Login Report", "Daily Report", "Sales Reports", "Ledger"],
    "Activity Log": logLinks,
    Agreement: ["Profiles", "Templates", "Drafts", "Signed"],
    Configuration: ["Offices", "Users", "Airlines", "Airports", "Mass Permission", "Forms of Payment", "Banners", "Search Control"],
  };
  for (const [label, items] of Object.entries(businessSubmenus)) {
    const trigger = $(`.navigation button[data-section="${label}"]`);
    if (!trigger) continue;
    trigger.removeAttribute("data-section");
    const id = label.toLowerCase().replace(/[^a-z]+/g, "-") + "-submenu";
    addSubmenu(trigger, id, label, items);
  }
  const translatedText = $$("[data-i18n]").map(node => [node, node.textContent]);
  const translatedAttributes = [
    ...$$("[data-i18n-aria]").map(node => [node, "aria-label", node.getAttribute("aria-label")]),
    ...$$("[data-i18n-alt]").map(node => [node, "alt", node.getAttribute("alt")]),
  ];
  const infoDialog = $("#info-dialog");
  const savedCurrency = readPreference("popular.currency", "EUR");
  let currency = Object.hasOwn(SAMPLE_CURRENCY_RATES, savedCurrency) ? savedCurrency : "EUR";

  function renderCurrency() {
    const format = sampleCurrencyFormatter(currency);
    $("[data-balance-currency]").textContent = currency;
    for (const amount of $$("[data-balance-amount]")) {
      amount.textContent = format(Number(amount.dataset.balanceAmount));
    }
  }

  function showInfo(title, content) {
    $("#info-title").textContent = flightText(title);
    $("#info-body").replaceChildren(content);
    infoDialog.showModal();
  }

  const messages = {
    support: ["Support", "A workspace support channel has not been connected."],
    notifications: ["Notifications", "You have no new notifications."],
    profile: ["Sky Air Travels", "Travel agency"],
  };

  for (const button of $$("[data-info]")) {
    button.addEventListener("click", () => {
      const [title, message] = messages[button.dataset.info];
      showInfo(title, flightElement("p", flightText(message)));
    });
  }

  for (const button of $$("[data-section]")) {
    button.addEventListener("click", () => showInfo(button.dataset.section, flightElement("p", flightText("This page is not available in this release."))));
  }

  const collapse = $("#collapse-sidebar");
  const mobileMenu = $("#mobile-menu");
  const mobile = matchMedia("(max-width: 800px)");

  function setSidebar(active) {
    if (mobile.matches) {
      workspace.classList.toggle("is-menu-open", active);
      mobileMenu.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-label", flightText("Close sidebar"));
      for (const { trigger, menu } of submenus) trigger.setAttribute("aria-expanded", String(!menu.hidden));
      return;
    }
    workspace.classList.toggle("is-collapsed", !active);
    for (const { trigger, menu } of submenus) trigger.setAttribute("aria-expanded", String(active && !menu.hidden));
    collapse.setAttribute("aria-expanded", String(active));
    collapse.setAttribute("aria-label", flightText(active ? "Collapse sidebar" : "Expand sidebar"));
  }

  function focusPnrSearch() {
    picker.close();
    setSidebar(true);
    pnrInput.focus();
    pnrInput.select();
  }

  pnrSubmit.addEventListener("click", event => {
    if (!mobile.matches && workspace.classList.contains("is-collapsed")) {
      event.preventDefault();
      focusPnrSearch();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.shiftKey ||
        !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || $("dialog[open]")) return;
    event.preventDefault();
    focusPnrSearch();
  });

  collapse.addEventListener("click", () => {
    const next = collapse.getAttribute("aria-expanded") !== "true";
    setSidebar(next);
    if (mobile.matches && !next) mobileMenu.focus();
  });

  mobileMenu.addEventListener("click", () => {
    const next = mobileMenu.getAttribute("aria-expanded") !== "true";
    setSidebar(next);
    if (next) collapse.focus();
  });

  mobile.addEventListener("change", () => {
    workspace.classList.remove("is-menu-open");
    mobileMenu.setAttribute("aria-expanded", "false");
    setSidebar(!mobile.matches && !workspace.classList.contains("is-collapsed"));
  });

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
    pnrInput.placeholder = flightText("Search PNR…");
    setSidebar(collapse.getAttribute("aria-expanded") === "true");
    updatePreferences();
    renderCurrency();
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
      renderCurrency();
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
  setSidebar(!mobile.matches);
  updateTheme(readPreference("popular.theme", "light"));
  applyLanguage(readPreference("popular.language", "en"));
}
