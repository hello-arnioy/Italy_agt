"use strict";

function mountWorkspaceSidebar(picker, showInfo) {
  const sidebar = document.querySelector("#sidebar");
  const workspace = sidebar.closest(".workspace");
  const page = location.pathname.split("/").at(-1);
  const params = new URLSearchParams(location.search);
  const preview = params.get("demo") === "1";
  const demoSuffix = preview ? "?demo=1" : "";
  const onDashboard = page === "dashboard.html";
  const onFlightSearch = page === "flight-search.html";
  const onRetrieve = page === "booking-retrieve.html";
  const assets = onRetrieve ? "assets/retrieve/" : "assets/icons/";
  const sidebarIcon = assets + (onRetrieve ? "sidebar-close.svg" : "sidebar.svg");
  const mobile = matchMedia("(max-width: 800px)");
  const submenus = [];

  sidebar.setAttribute("aria-label", "Workspace navigation");
  sidebar.setAttribute("data-i18n-aria", "");
  sidebar.innerHTML = `
    <div class="brand-row">
      <a class="brand" href="flight-search.html" aria-label="Popular Travels &amp; Tours">
        <img src="${assets}brand.svg" alt="">
        <img src="${assets}tagline.svg" alt="">
      </a>
      <button id="collapse-sidebar" class="icon-button collapse" type="button" aria-controls="sidebar">
        <img class="ink-icon" src="${sidebarIcon}" alt="">
      </button>
    </div>
    <button class="agency" type="button" data-info="profile">
      <img src="assets/${onRetrieve ? "retrieve" : "images"}/agency.png" alt="">
      <span><strong>Sky Air Travels</strong><small data-i18n>Travel agency</small></span>
    </button>
    <form class="sidebar-pnr" action="booking-retrieve.html" method="get" role="search" aria-label="Search PNR" data-i18n-aria>
      <div class="sidebar-pnr-field">
        <button type="submit" aria-label="Search PNR" data-i18n-aria><img class="ink-icon" src="assets/icons/search.svg" alt=""></button>
        <input type="text" name="q" required autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search" aria-label="Search PNR" aria-keyshortcuts="Meta+K Control+K" data-i18n-aria>
      </div>
      <kbd aria-hidden="true"></kbd>
      ${preview ? '<input type="hidden" name="demo" value="1">' : ""}
    </form>
    <section class="balance" data-i18n-aria aria-label="Available balance">
      <div><strong data-i18n>Available balance</strong><span data-balance-currency>EUR</span></div>
      <p data-balance-amount="12450">€12,450.00</p>
      <dl>
        <div><dt data-i18n>Credit limit</dt><dd data-balance-amount="2980">€2,980.00</dd></div>
        <div><dt data-i18n>Due balance</dt><dd data-balance-amount="0">€0.00</dd></div>
      </dl>
    </section>`;

  if (onDashboard) {
    sidebar.insertAdjacentHTML("afterbegin", `
      <svg class="visually-hidden" aria-hidden="true">
        <defs>
          <filter id="dashboard-icon-accent" color-interpolation-filters="sRGB">
            <feFlood result="accent"/>
            <feComposite in="accent" in2="SourceAlpha" operator="in"/>
          </filter>
        </defs>
      </svg>`);
  }

  const pnrInput = sidebar.querySelector('.sidebar-pnr input[name="q"]');
  const pnrSubmit = sidebar.querySelector('.sidebar-pnr button');
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform)
    ? flightIcon("keyboard-command")
    : document.createTextNode("Ctrl");
  sidebar.querySelector(".sidebar-pnr kbd").append(modifier, document.createTextNode("K"));

  const collapse = sidebar.querySelector("#collapse-sidebar");
  const mobileMenu = flightElement("button", "", "icon-button mobile-menu");
  mobileMenu.id = "mobile-menu";
  mobileMenu.type = "button";
  mobileMenu.setAttribute("aria-label", "Toggle sidebar");
  mobileMenu.setAttribute("data-i18n-aria", "");
  mobileMenu.setAttribute("aria-controls", "sidebar");
  mobileMenu.setAttribute("aria-expanded", "false");
  const mobileIcon = flightElement("img", "", "ink-icon");
  mobileIcon.src = sidebarIcon;
  mobileIcon.alt = "";
  mobileMenu.append(mobileIcon);
  workspace.querySelector(".breadcrumb").prepend(mobileMenu);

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

  function showUnavailableItem(item, label) {
    sidebar.querySelector(".nav-submenu [aria-current], .navigation > [aria-current='true']")?.removeAttribute("aria-current");
    item.setAttribute("aria-current", "true");
    showSubmenus();
    showInfo(label, flightElement("p", flightText("This page is not available in this release.")));
  }

  function addSubmenu(trigger, id, items) {
    const menu = flightElement("ul", "", "nav-submenu");
    menu.id = id;
    const submenu = { trigger, menu };
    submenus.push(submenu);
    trigger.classList.add("nav-submenu-trigger");
    trigger.setAttribute("aria-controls", id);
    trigger.addEventListener("click", () => {
      const collapsed = !mobile.matches && workspace.classList.contains("is-collapsed");
      if (collapsed) setSidebar(true);
      if (!menu.hidden && menu.querySelector("[aria-current]")) return;
      showSubmenus(collapsed || menu.hidden ? submenu : null);
    });

    for (const item of items) {
      const entry = document.createElement("li");
      const option = typeof item === "string"
        ? flightElement("button", item)
        : flightElement("a", item.label);
      option.setAttribute("data-i18n", "");
      if (typeof item === "string") {
        option.type = "button";
        option.addEventListener("click", () => showUnavailableItem(option, item));
      } else {
        option.href = item.href;
        if (item.current) option.setAttribute("aria-current", item.current);
      }
      entry.append(option);
      menu.append(entry);
    }
    setSubmenu(submenu, Boolean(menu.querySelector("[aria-current]")));
    trigger.after(menu);
  }

  const retrieveIconClass = onRetrieve ? "retrieve-nav-icon" : "";
  const nav = [
    ["Workspace", [
      { label: "Dashboard", href: "dashboard.html" + demoSuffix, current: onDashboard,
        icon: "assets/retrieve/dashboard.svg", iconClass: onDashboard ? "dashboard-nav-icon" : retrieveIconClass },
      { label: "Flight Search", href: "flight-search.html", current: onFlightSearch,
        icon: onFlightSearch ? "assets/icons/flight.svg" : "assets/retrieve/flight-search.svg", iconClass: retrieveIconClass },
      { label: "Booking", id: "booking-submenu", icon: assets + (onRetrieve ? "booking.svg?v=figma" : "booking.svg"), items: [
        { label: "Booking List", href: "booking-retrieve.html" + demoSuffix,
          current: onRetrieve && params.get("view") !== "duplicates" && (params.has("ref") ? "location" : "page") },
        "Booking Time-limit List", "Booking Departure List",
        { label: "Duplicate Booking List", href: "booking-retrieve.html?view=duplicates" + (preview ? "&demo=1" : ""),
          current: onRetrieve && params.get("view") === "duplicates" && (params.has("ref") ? "location" : "page") },
      ] },
    ]],
    ["Business", [
      { label: "Payments", id: "payments-submenu", icon: assets + "payments.svg",
        items: ["Payment List", "Card Payment List", "Nexi Payment List"] },
      { label: "Manual Invoices", icon: "assets/retrieve/ledger.svg", iconClass: "muted-nav-icon" },
    ]],
    ["Administration", [
      { label: "Agreement", id: "agreement-submenu", icon: assets + "agreement.svg",
        items: ["Profiles", "Templates", "Drafts", "Signed"] },
      { label: "Reports & Analysis", id: "reports-analysis-submenu",
        icon: assets + (onRetrieve ? "reports.svg" : "reports.png"), iconClass: onRetrieve ? retrieveIconClass : "reference-icon",
        items: ["Search List", "Request List", "Login Report", "Daily Report", "Sales Reports", "Ledger"] },
      { label: "Settings & Configuration", id: "configuration-submenu", icon: assets + "configuration.svg",
        items: ["Offices", "Users", "Airlines", "Airports", "Mass Permission", "Forms of Payment", "Banners", "Search Control"] },
      { label: "Activity Log", id: "activity-log-submenu", iconClass: "muted-nav-icon",
        icon: "assets/retrieve/history.svg", items: [
          { label: "Backend", href: "activity-log.html?view=backend", current: document.body.dataset.activityView === "backend" && "page" },
          { label: "Search Engine", href: "activity-log.html?view=search-engine", current: document.body.dataset.activityView === "search-engine" && "page" },
        ] },
    ]],
  ];

  for (const [heading, items] of nav) {
    const group = flightElement("nav", "", "navigation");
    group.setAttribute("aria-label", heading);
    group.setAttribute("data-i18n-aria", "");
    const title = flightElement("h2", heading);
    title.setAttribute("data-i18n", "");
    group.append(title);
    for (const { label, href, current, icon, iconClass, id, items: children } of items) {
      const control = flightElement(href ? "a" : "button", "");
      control.setAttribute("aria-label", label);
      control.setAttribute("data-i18n-aria", "");
      if (href) control.href = href;
      else control.type = "button";
      if (current) control.setAttribute("aria-current", "page");
      const image = flightElement("img", "", iconClass);
      image.src = icon;
      image.alt = "";
      const caption = flightElement("span", label);
      caption.setAttribute("data-i18n", "");
      control.append(image, caption);
      group.append(control);
      if (children) addSubmenu(control, id, children);
      else if (!href) control.addEventListener("click", () => showUnavailableItem(control, label));
    }
    sidebar.querySelector(".balance").before(group);
  }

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
        !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || document.querySelector("dialog[open]")) return;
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
  setSidebar(!mobile.matches);

  return {
    updateLanguage() {
      pnrInput.placeholder = flightText("Search PNR…");
      setSidebar(collapse.getAttribute("aria-expanded") === "true");
    },
    renderCurrency(currency, format) {
      sidebar.querySelector("[data-balance-currency]").textContent = currency;
      for (const amount of sidebar.querySelectorAll("[data-balance-amount]")) {
        amount.textContent = format(Number(amount.dataset.balanceAmount));
      }
    },
  };
}
