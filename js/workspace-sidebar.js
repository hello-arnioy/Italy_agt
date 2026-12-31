"use strict";

const WORKSPACE_ACCOUNT_BALANCE = Object.freeze({ available: 12450, creditLimit: 2980, outstanding: 0 });
const BOOKING_REGULAR_PREFIX = "popular.reservation.";
const BOOKING_PREVIEW_PREFIX = "popular.dashboardSample.reservation.";
const BOOKING_REFERENCE = /^[A-Z0-9]{6}$/;
const TAB_ONLY_PASSENGER_FIELDS = ["number", "expiry", "birth", "issuing", "nationality", "gender"];

function bookingStorageKeys(prefix, shared = false) {
  try {
    return Object.keys(shared ? localStorage : sessionStorage).filter(key => key.startsWith(prefix));
  } catch {
    return [];
  }
}

function savedBookingRecord(key, shared = false) {
  try {
    return JSON.parse((shared ? localStorage : sessionStorage).getItem(key));
  } catch {
    return null;
  }
}

function shareBooking(key, record) {
  const { childDetailsId, ...request } = record.request;
  const passengers = record.passengers.map(person =>
    Object.fromEntries(Object.entries(person).filter(([field]) => !TAB_ONLY_PASSENGER_FIELDS.includes(field))));
  localStorage.setItem(key, JSON.stringify({ ...record, request, passengers }));
}

function shareTabBooking(key, record) {
  if (!record || !BOOKING_REFERENCE.test(record.reference) || savedBookingRecord(key, true)) return;
  try {
    const bookingRevision = crypto.randomUUID();
    shareBooking(key, { ...record, bookingRevision });
    record.bookingRevision = bookingRevision;
  } catch { /* Existing reservations remain available in this tab. */ }
}

// Each issued ticket stores its charge on the booking, so the balance and ledger always agree with the bookings.
function chargedBookings() {
  const preview = new URLSearchParams(location.search).get("demo") === "1";
  const prefix = preview ? BOOKING_PREVIEW_PREFIX : BOOKING_REGULAR_PREFIX;
  const keys = new Set([...bookingStorageKeys(prefix), ...(preview ? [] : bookingStorageKeys(prefix, true))]);
  return [...keys].map(key => (preview ? null : savedBookingRecord(key, true)) ?? savedBookingRecord(key))
    .filter(record => record?.charge).sort((first, second) => first.charge.at - second.charge.at);
}

// A passenger holds one ticket number per flight segment, built from the number stored when the ticket was issued.
function bookingTickets(record, passenger) {
  if (!passenger.ticket) return [];
  const segments = record.segments ?? [];
  if (segments.length < 2) return [{ number: passenger.ticket, segment: segments[0] }];
  return segments.map((segment, index) => ({ number: passenger.ticket + "-" + (index + 1), segment }));
}

function workspaceBalance() {
  const spent = chargedBookings().reduce((sum, record) => sum + record.charge.amount, 0) / 100;
  const { available, creditLimit, outstanding } = WORKSPACE_ACCOUNT_BALANCE;
  return {
    available: Math.max(0, available - spent),
    creditLimit,
    outstanding: outstanding + Math.max(0, spent - available),
    spendable: available + creditLimit - outstanding - spent,
  };
}

function mountWorkspaceSidebar(picker, showInfo, organization) {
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
  const mobile = matchMedia("(max-width: 800px)");
  const submenus = [];
  let expandedSubmenu;

  for (const key of bookingStorageKeys(BOOKING_REGULAR_PREFIX)) shareTabBooking(key, savedBookingRecord(key));
  const balance = workspaceBalance();
  let formatBalance;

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
    <a class="sidebar-compact-brand" href="flight-search.html" aria-label="Flight Search" data-i18n-aria>
      <img alt="">
    </a>
    <div class="agency">
      <img alt="">
      <span><strong></strong><small data-i18n></small></span>
      <button class="agency-menu-trigger" type="button" popovertarget="agency-menu" aria-label="Agency options" data-i18n-aria></button>
    </div>
    <div id="agency-menu" class="agency-menu" popover="auto" role="group" aria-label="Agency options" data-i18n-aria>
      <div class="agency-menu-profile">
        <img alt="">
        <span><strong></strong><small></small></span>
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
      <p data-balance="available" data-balance-amount="${balance.available}">€12,450.00</p>
      <dl>
        <div><dt data-i18n>Credit limit</dt><dd data-balance-amount="${balance.creditLimit}">€2,980.00</dd></div>
        <div><dt data-i18n>Due balance</dt><dd data-balance="outstanding" data-balance-amount="${balance.outstanding}">€0.00</dd></div>
      </dl>
    </section>
    <a class="sidebar-wallet icon-button" href="ledger-statements.html${demoSuffix}#ledger-history-title"
      aria-label="Ledger and statements" data-i18n-aria>
      <img class="ink-icon" src="assets/icons/payments.svg" alt="">
    </a>`;

  const agencyCard = sidebar.querySelector(".agency");
  const agencyTrigger = agencyCard.querySelector(".agency-menu-trigger");
  const agencyMenu = sidebar.querySelector("#agency-menu");
  const companyOffice = organization.officeType === "company";
  agencyCard.querySelector("strong").textContent = organization.name;
  agencyCard.querySelector("small").textContent = companyOffice ? organization.role : organization.type;
  const sidebarImages = [agencyCard.querySelector("img"), sidebar.querySelector(".sidebar-compact-brand img"),
    agencyMenu.querySelector(".agency-menu-profile img")];
  const officeLogo = companyOffice ? readPreference(WORKSPACE_COMPANY_LOGO_KEY, organization.logo) : organization.logo;

  function updateOfficeLogo(source) {
    for (const image of sidebarImages) image.src = source;
  }

  updateOfficeLogo(officeLogo);
  if (companyOffice) {
    agencyTrigger.setAttribute("aria-label", "Company options");
    agencyMenu.setAttribute("aria-label", "Company options");
  }
  agencyMenu.querySelector(".agency-menu-profile strong").textContent = organization.name;
  agencyMenu.querySelector(".agency-menu-profile small").textContent = organization.office;
  const agencyOptions = [
    ["Agency profile", "storefront", companyOffice ? workspaceSettingsUrl("company") : null],
    ...(organization?.usersHref === null ? [] : [["Users", "account-circle", organization?.usersHref ?? "users.html" + demoSuffix]]),
    ["Documents & GDS", "agreement"],
    ["Help and support", "support"],
    ["Invite a team member", "invite-arrow"],
  ];

  for (const [label, symbol, href] of agencyOptions) {
    const item = flightElement(href ? "a" : "button", "", "agency-menu-option");
    if (href) {
      item.href = href;
      if (href.split("?")[0] === page && !onAllUsers && (page !== "workspace-settings.html" || params.get("view") !== "profile")) {
        item.setAttribute("aria-current", "page");
      }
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
      closeAgencyMenu();
      agencyTrigger.focus({ preventScroll: true });
      let content;
      if (label === "Agency profile") {
        content = agencyMenu.querySelector(".agency-menu-profile").cloneNode(true);
      } else {
        content = flightElement("p", flightText("This page is not available in this release."));
      }
      showInfo(label, content);
    });
  }

  function closeAgencyMenu() {
    if (agencyMenu.matches(":popover-open")) agencyMenu.hidePopover();
  }

  function positionAgencyMenu() {
    if (!agencyMenu.matches(":popover-open")) return;
    const bounds = agencyCard.getBoundingClientRect();
    const viewport = document.documentElement;
    const gap = 8;
    const right = bounds.right + gap;
    const fitsBeside = right + agencyMenu.offsetWidth <= viewport.clientWidth - gap;
    const left = fitsBeside ? right : bounds.left;
    const top = fitsBeside ? bounds.top : bounds.bottom + gap;
    agencyMenu.style.left = `${Math.max(gap, Math.min(left, viewport.clientWidth - agencyMenu.offsetWidth - gap))}px`;
    agencyMenu.style.top = `${Math.max(gap, Math.min(top, viewport.clientHeight - agencyMenu.offsetHeight - gap))}px`;
  }

  agencyTrigger.setAttribute("aria-controls", agencyMenu.id);
  agencyTrigger.setAttribute("aria-expanded", "false");
  agencyTrigger.addEventListener("click", () => picker.close());
  agencyMenu.addEventListener("toggle", () => {
    agencyTrigger.setAttribute("aria-expanded", String(agencyMenu.matches(":popover-open")));
    positionAgencyMenu();
  });
  for (const target of [agencyTrigger, agencyMenu]) {
    target.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !agencyMenu.matches(":popover-open")) return;
      event.preventDefault();
      closeAgencyMenu();
      agencyTrigger.focus({ preventScroll: true });
    });
  }
  window.addEventListener("resize", positionAgencyMenu);
  sidebar.addEventListener("scroll", closeAgencyMenu, { passive: true });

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

  function updateSubmenus() {
    const sidebarOpen = mobile.matches ? workspace.classList.contains("is-menu-open")
      : !workspace.classList.contains("is-collapsed");
    for (const { trigger, menu } of submenus) {
      const open = sidebarOpen && menu === expandedSubmenu;
      menu.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
    }
  }

  function addSubmenu(trigger, id, items) {
    const menu = flightElement("ul", "", "nav-submenu");
    menu.id = id;
    menu.hidden = true;
    trigger.classList.add("nav-submenu-trigger");
    trigger.setAttribute("aria-controls", id);
    trigger.setAttribute("aria-expanded", "false");

    for (const entry of items) {
      const row = document.createElement("li");
      const option = flightElement(entry.href ? "a" : "button", "");
      const icon = flightElement("span", "", "nav-submenu-icon");
      icon.setAttribute("aria-hidden", "true");
      icon.dataset.tone = entry.tone;
      icon.style.setProperty("--navigation-icon", `var(--symbol-${entry.icon})`);
      const caption = flightElement("span", entry.label);
      caption.setAttribute("data-i18n", "");
      option.append(icon, caption);
      if (entry.href) {
        option.href = entry.href;
        if (entry.current) {
          option.setAttribute("aria-current", entry.current);
          trigger.classList.add("has-current-submenu");
          expandedSubmenu = menu;
        }
      } else {
        option.type = "button";
        const soon = flightElement("span", "Soon", "nav-soon");
        soon.setAttribute("data-i18n", "");
        option.append(soon);
        option.addEventListener("click", () => showUnavailableItem(entry.label));
      }
      row.append(option);
      menu.append(row);
    }

    trigger.addEventListener("click", () => {
      picker.close();
      closeAgencyMenu();
      expandedSubmenu = menu.hidden ? menu : null;
      if (!mobile.matches && workspace.classList.contains("is-collapsed")) setSidebar(true);
      else updateSubmenus();
    });
    for (const target of [trigger, menu]) {
      target.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.key !== "Escape" || menu.hidden) return;
        event.preventDefault();
        expandedSubmenu = null;
        updateSubmenus();
        trigger.focus({ preventScroll: true });
      });
    }
    submenus.push({ trigger, menu });
    trigger.after(menu);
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
      { label: "Ledger and statements", href: "ledger-statements.html" + demoSuffix,
        current: page === "ledger-statements.html", icon: "ledger" },
    ]],
    ["Administration", [
      { label: "Agreement", id: "agreement-submenu", icon: "agreement",
        items: [
          { label: "Profiles", icon: "account-circle", tone: "blue" },
          { label: "Templates", icon: "agreement", tone: "violet" },
          { label: "Drafts", icon: "edit-outline", tone: "amber" },
          { label: "Signed", icon: "check", tone: "green" },
        ] },
      { label: "Reports & Analysis", id: "reports-analysis-submenu",
        icon: "reports",
        items: [
          { label: "Search List", icon: "search", tone: "blue" },
          { label: "Request List", icon: "booking", tone: "amber" },
          { label: "Login Report", icon: "history", tone: "violet" },
          { label: "Daily Report", icon: "clock", tone: "cyan" },
          { label: "Sales Reports", icon: "reports", tone: "rose" },
          { label: "Ledger", icon: "ledger", tone: "green" },
        ] },
      { label: "Configuration", id: "configuration-submenu", icon: "configuration",
        items: [
          { label: "Agency", icon: "storefront", tone: "amber", href: "agency.html" + demoSuffix, current: page === "agency.html" && "page" },
          { label: "Users", icon: "material-person", tone: "blue", href: configurationUsers, current: onAllUsers && "page" },
          { label: "Roles & Permissions", icon: "shield", tone: "violet", href: organization.rolesHref ?? "roles-permissions.html" + demoSuffix, current: page === "roles-permissions.html" && "page" },
          { label: "Mass Permission", icon: "configuration", tone: "rose", href: "mass-permission.html" + demoSuffix, current: page === "mass-permission.html" && "page" },
          { label: "Airlines", icon: "flight", tone: "cyan", href: "airlines.html", current: page === "airlines.html" && "page" },
          { label: "Airports", icon: "takeoff", tone: "blue", href: "airports.html", current: page === "airports.html" && "page" },
          { label: "Forms of Payment", icon: "payments", tone: "green" },
          { label: "Banners", icon: "dashboard", tone: "amber", href: "banners.html", current: page === "banners.html" && "page" },
          { label: "Search Control", icon: "search", tone: "violet", href: "search-control.html" + demoSuffix,
            current: page === "search-control.html" && "page" },
        ] },
      { label: "Activity Log", id: "activity-log-submenu",
        icon: "history", items: [
          { label: "Backend", icon: "ledger", tone: "violet", href: "activity-log.html?view=backend", current: document.body.dataset.activityView === "backend" && "page" },
          { label: "Search Engine", icon: "search", tone: "cyan", href: "activity-log.html?view=search-engine", current: document.body.dataset.activityView === "search-engine" && "page" },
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
      image.dataset.icon = icon;
      image.style.setProperty("--navigation-icon", `var(--symbol-${icon})`);
      const caption = flightElement("span", label, "navigation-label");
      caption.setAttribute("data-i18n", "");
      control.append(image, caption);
      group.append(control);
      if (children) addSubmenu(control, id, children);
      else if (!href) control.addEventListener("click", () => showUnavailableItem(label));
    }
    sidebar.querySelector(".balance").before(group);
  }

  function setSidebar(active) {
    if (!active) closeAgencyMenu();
    if (mobile.matches) {
      workspace.classList.toggle("is-menu-open", active);
      mobileMenu.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-label", flightText("Close sidebar"));
      updateSubmenus();
      return;
    }
    workspace.classList.toggle("is-collapsed", !active);
    collapse.setAttribute("aria-expanded", String(active));
    collapse.setAttribute("aria-label", flightText(active ? "Collapse sidebar" : "Expand sidebar"));
    updateSubmenus();
  }

  function focusPnrSearch() {
    picker.close();
    closeAgencyMenu();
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
    closeAgencyMenu();
    workspace.classList.remove("is-menu-open");
    mobileMenu.setAttribute("aria-expanded", "false");
    setSidebar(!mobile.matches && !workspace.classList.contains("is-collapsed"));
  });
  setSidebar(!mobile.matches);

  function renderAmounts() {
    for (const amount of sidebar.querySelectorAll("[data-balance-amount]")) {
      amount.textContent = formatBalance(Number(amount.dataset.balanceAmount));
    }
  }

  function refreshBalance() {
    const current = workspaceBalance();
    for (const amount of sidebar.querySelectorAll("[data-balance]")) amount.dataset.balanceAmount = current[amount.dataset.balance];
    if (formatBalance) renderAmounts();
  }
  if (!preview) window.addEventListener("storage", event => {
    if (event.storageArea === localStorage && (event.key === null || event.key.startsWith(BOOKING_REGULAR_PREFIX))) refreshBalance();
  });

  return {
    updateOfficeLogo,
    refreshBalance,
    updateLanguage() {
      pnrInput.placeholder = flightText("Search PNR…");
      setSidebar(collapse.getAttribute("aria-expanded") === "true");
    },
    renderCurrency(currency, format) {
      sidebar.querySelector("[data-balance-currency]").textContent = currency;
      formatBalance = format;
      renderAmounts();
    },
  };
}
