"use strict";

function mountWorkspaceSidebar(picker, showInfo) {
  const sidebar = document.querySelector("#sidebar");
  const workspace = sidebar.closest(".workspace");
  const page = location.pathname.split("/").at(-1);
  const params = new URLSearchParams(location.search);
  const preview = params.get("demo") === "1";
  const demoSuffix = preview ? "?demo=1" : "";
  const onUsers = page === "users.html";
  const onAllUsers = onUsers && params.get("view") === "all";
  const configurationUsers = "users.html?view=all" + (preview ? "&demo=1" : "");
  const onDashboard = page === "dashboard.html";
  const onFlightSearch = page === "flight-search.html";
  const onRetrieve = page === "booking-retrieve.html";
  const assets = onRetrieve ? "assets/retrieve/" : "assets/icons/";
  const sidebarIcon = assets + (onRetrieve ? "sidebar-close.svg" : "sidebar.svg");
  const agencyLogo = `assets/${onRetrieve ? "retrieve" : "images"}/agency.png`;
  const agencyEmail = "support@skyairtravels.it";
  const mobile = matchMedia("(max-width: 800px)");
  const sideMenus = [];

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
    <div class="agency">
      <img src="${agencyLogo}" alt="">
      <span><strong>Sky Air Travels</strong><small data-i18n>Travel agency</small></span>
      <button class="agency-menu-trigger" type="button" popovertarget="agency-menu" aria-label="Agency options" data-i18n-aria></button>
    </div>
    <div id="agency-menu" class="agency-menu" popover="auto" role="group" aria-label="Agency options" data-i18n-aria>
      <div class="agency-menu-profile">
        <img src="${agencyLogo}" alt="">
        <span><strong>Sky Air Travels</strong><small>${agencyEmail}</small></span>
      </div>
    </div>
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

  const agencyCard = sidebar.querySelector(".agency");
  const agencyTrigger = agencyCard.querySelector(".agency-menu-trigger");
  const agencyMenu = sidebar.querySelector("#agency-menu");
  const agencyOptions = [
    ["Agency Settings", "storefront"],
    ["Users", "account-circle", "users.html" + demoSuffix],
    ["Roles & Permissions", "shield", "roles-permissions.html" + demoSuffix],
    ["Documents & GDS", "agreement"],
    ["Help and support", "support"],
    ["Invite a team member", "invite-arrow"],
  ];

  for (const [label, symbol, href] of agencyOptions) {
    const item = flightElement(href ? "a" : "button", "", "agency-menu-option");
    if (href) {
      item.href = href;
      if (href.split("?")[0] === page && !onAllUsers) item.setAttribute("aria-current", "page");
    } else item.type = "button";
    const icon = flightElement("span", "", "agency-menu-icon");
    icon.setAttribute("aria-hidden", "true");
    icon.style.setProperty("--agency-option-icon", `var(--symbol-${symbol})`);
    const caption = flightElement("span", label);
    caption.setAttribute("data-i18n", "");
    if (label === "Invite a team member") {
      item.classList.add("agency-menu-invite");
      item.append(caption, icon);
    } else {
      item.append(icon, caption);
    }
    if (label === "Help and support") item.classList.add("agency-menu-help");
    agencyMenu.append(item);
    if (href) continue;
    item.addEventListener("click", () => {
      closeSideMenu(agencyMenu);
      agencyTrigger.focus({ preventScroll: true });
      let content;
      if (label === "Agency Settings") {
        content = agencyMenu.querySelector(".agency-menu-profile").cloneNode(true);
      } else if (label === "Help and support") {
        content = flightElement("a", agencyEmail, "agency-support-link");
        content.href = `mailto:${agencyEmail}`;
      } else {
        content = flightElement("p", flightText("This page is not available in this release."));
      }
      showInfo(label, content);
    });
  }

  function closeSideMenu(menu) {
    if (menu.matches(":popover-open")) menu.hidePopover();
  }

  function bindSideMenu(trigger, menu, anchor, edge = anchor) {
    sideMenus.push(menu);
    trigger.setAttribute("popovertarget", menu.id);
    trigger.setAttribute("aria-controls", menu.id);
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => picker.close());

    function position() {
      if (!menu.matches(":popover-open")) return;
      const bounds = anchor.getBoundingClientRect();
      const viewport = document.documentElement;
      const gap = 8;
      const right = edge.getBoundingClientRect().right + gap;
      const fitsBeside = right + menu.offsetWidth <= viewport.clientWidth - gap;
      const left = fitsBeside ? right : bounds.left;
      const top = fitsBeside ? bounds.top : bounds.bottom + gap;
      menu.style.left = `${Math.max(gap, Math.min(left, viewport.clientWidth - menu.offsetWidth - gap))}px`;
      menu.style.top = `${Math.max(gap, Math.min(top, viewport.clientHeight - menu.offsetHeight - gap))}px`;
    }

    menu.addEventListener("toggle", () => {
      trigger.setAttribute("aria-expanded", String(menu.matches(":popover-open")));
      position();
    });
    window.addEventListener("resize", position);
    for (const target of [trigger, menu]) {
      target.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !menu.matches(":popover-open")) return;
        event.preventDefault();
        closeSideMenu(menu);
        trigger.focus({ preventScroll: true });
      });
    }
  }

  function closeSideMenus() { sideMenus.forEach(closeSideMenu); }

  bindSideMenu(agencyTrigger, agencyMenu, agencyCard);
  sidebar.addEventListener("scroll", closeSideMenus, { passive: true });

  const pnrInput = sidebar.querySelector('.sidebar-pnr input[name="q"]');
  const pnrSubmit = sidebar.querySelector('.sidebar-pnr button');
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform)
    ? flightElement("span", "", "sidebar-pnr-command")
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

  function showUnavailableItem(label) {
    showInfo(label, flightElement("p", flightText("This page is not available in this release.")));
  }

  const submenuIcons = {
    Profiles: "account-circle", Templates: "agreement", Drafts: "edit-outline", Signed: "check",
    "Search List": "search", "Request List": "agreement", "Login Report": "account-circle",
    "Daily Report": "clock", "Sales Reports": "reports", Ledger: "ledger",
    Offices: "storefront", Users: "account-circle", Airlines: "flight", Airports: "takeoff",
    "Mass Permission": "shield", "Forms of Payment": "payments", Banners: "dashboard",
    "Search Control": "search", Backend: "configuration", "Search Engine": "search",
  };

  function addSubmenu(trigger, id, label, icon, items) {
    const menu = flightElement("div", "", "agency-menu nav-submenu");
    menu.id = id;
    menu.setAttribute("popover", "auto");
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", label);
    menu.setAttribute("data-i18n-aria", "");
    const heading = flightElement("p", label, "nav-submenu-heading");
    heading.setAttribute("data-i18n", "");
    menu.append(heading);

    for (const item of items) {
      const entry = typeof item === "string" ? { label: item } : item;
      const option = flightElement(entry.href ? "a" : "button", "", "agency-menu-option");
      const symbol = flightElement("span", "", "agency-menu-icon");
      symbol.setAttribute("aria-hidden", "true");
      symbol.style.setProperty("--agency-option-icon", `var(--symbol-${submenuIcons[entry.label] ?? icon})`);
      const caption = flightElement("span", entry.label);
      caption.setAttribute("data-i18n", "");
      option.append(symbol, caption);
      if (entry.href) {
        option.href = entry.href;
        if (entry.current) {
          option.setAttribute("aria-current", entry.current);
          trigger.classList.add("has-current-submenu");
        }
      } else {
        option.type = "button";
        option.addEventListener("click", () => {
          closeSideMenu(menu);
          trigger.focus({ preventScroll: true });
          showUnavailableItem(entry.label);
        });
      }
      menu.append(option);
    }
    trigger.classList.add("nav-submenu-trigger");
    trigger.after(menu);
    bindSideMenu(trigger, menu, trigger, sidebar);
  }

  const nav = [
    ["Workspace", [
      { label: "Dashboard", href: "dashboard.html" + demoSuffix, current: onDashboard,
        icon: "dashboard" },
      { label: "Flight Search", href: "flight-search.html", current: onFlightSearch,
        icon: "flight" },
      { label: "Bookings", href: "booking-retrieve.html" + demoSuffix, current: onRetrieve, icon: "booking" },
    ]],
    ["Business", [
      { label: "Payments", href: "payments.html" + demoSuffix, current: page === "payments.html", icon: "payments" },
      { label: "Manual Invoices", icon: "ledger" },
    ]],
    ["Administration", [
      { label: "Agreement", id: "agreement-submenu", icon: "agreement",
        items: ["Profiles", "Templates", "Drafts", "Signed"] },
      { label: "Reports & Analysis", id: "reports-analysis-submenu",
        icon: "reports",
        items: ["Search List", "Request List", "Login Report", "Daily Report", "Sales Reports", "Ledger"] },
      { label: "Configuration", id: "configuration-submenu", icon: "configuration",
        items: ["Offices",
          { label: "Users", href: configurationUsers, current: onAllUsers && "page" },
          { label: "Airlines", href: "airlines.html", current: page === "airlines.html" && "page" },
          { label: "Airports", href: "airports.html", current: page === "airports.html" && "page" },
          "Mass Permission", "Forms of Payment",
          { label: "Banners", href: "banners.html", current: page === "banners.html" && "page" },
          "Search Control"] },
      { label: "Activity Log", id: "activity-log-submenu",
        icon: "history", items: [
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
    for (const { label, href, current, icon, id, items: children } of items) {
      const control = flightElement(href ? "a" : "button", "");
      control.setAttribute("aria-label", label);
      control.setAttribute("data-i18n-aria", "");
      if (href) control.href = href;
      else control.type = "button";
      if (current) control.setAttribute("aria-current", "page");
      const image = flightElement("span", "", "navigation-icon");
      image.setAttribute("aria-hidden", "true");
      image.style.setProperty("--navigation-icon", `var(--symbol-${icon})`);
      const caption = flightElement("span", label, "navigation-label");
      caption.setAttribute("data-i18n", "");
      control.append(image, caption);
      group.append(control);
      if (children) addSubmenu(control, id, label, icon, children);
      else if (!href) control.addEventListener("click", () => showUnavailableItem(label));
    }
    sidebar.querySelector(".balance").before(group);
  }

  function setSidebar(active) {
    if (!active) closeSideMenus();
    if (mobile.matches) {
      workspace.classList.toggle("is-menu-open", active);
      mobileMenu.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-label", flightText("Close sidebar"));
      return;
    }
    workspace.classList.toggle("is-collapsed", !active);
    collapse.setAttribute("aria-expanded", String(active));
    collapse.setAttribute("aria-label", flightText(active ? "Collapse sidebar" : "Expand sidebar"));
  }

  function focusPnrSearch() {
    picker.close();
    closeSideMenus();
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
    closeSideMenus();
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
