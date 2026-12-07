"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const form = $("#flight-search");
  const controls = form.elements;
  const picker = new FlightSearchPicker($("#search-picker"), AIRPORTS);
  const infoDialog = $("#info-dialog");
  const results = $("#results");
  const workspace = $(".workspace");
  const historyKey = "popular.flight-search.history.v1";
  let history = readPreference(historyKey, INITIAL_HISTORY).map(({ airline, ...item }) => ({
    ...item,
    travelers: { ...DEFAULT_SEARCH.travelers, ...item.travelers },
    airlines: (item.airlines ?? (airline ? [airline] : [])).filter(code => Object.hasOwn(AIRLINES, code)),
    directOnly: item.directOnly ?? DEFAULT_SEARCH.directOnly,
  }));
  let currency = readPreference("popular.currency", "EUR");
  let search = structuredClone(DEFAULT_SEARCH);
  let submittedSearch;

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

  function localDate(value) {
    return new Date(`${value}T12:00:00`);
  }

  function shortDate(value) {
    return localDate(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  }

  function dayDistance(first, second) {
    return Math.round((Date.parse(first) - Date.parse(second)) / 86_400_000);
  }

  function airportName(code) {
    return `${code} · ${AIRPORTS[code][2]}`;
  }

  function travelerLabel(travelers) {
    const count = travelerCount(travelers);
    return `${count} ${count === 1 ? "Traveler" : "Travelers"}`;
  }

  function icon(name, className = "") {
    const img = document.createElement("img");
    img.src = `assets/icons/${name}.svg`;
    img.alt = "";
    img.className = className;
    return img;
  }

  function element(tag, text, className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  }

  function renderDates() {
    for (const field of $$("[data-date]", form)) {
      const index = Number(field.dataset.leg || 0);
      const date = field.dataset.date === "return" ? search.returnDate : search.legs[index].date;
      const value = date ? `${shortDate(date)} ‘${date.slice(2, 4)}` : "Select date";
      $("strong", field).textContent = value;
      const weekday = $("small", field);
      if (weekday) weekday.textContent = date ? localDate(date).toLocaleDateString("en-GB", { weekday: "long" }) : "";
    }
  }

  function renderAirports() {
    for (const button of $$("[data-airport]", form)) {
      const index = Number(button.dataset.leg || 0);
      const code = search.legs[index][button.dataset.airport];
      $("strong", button).textContent = airportName(code);
      const details = $("small", button);
      if (details) details.textContent = AIRPORTS[code].slice(0, 2).join(", ");
    }
  }

  function renderTravelers() {
    const button = $("#travelers");
    $("strong", button).textContent = travelerLabel(search.travelers);
    $("small", button).textContent = search.travelers.cabin;
  }

  function showError(message = "") {
    const error = $("#search-error");
    error.textContent = message;
    error.hidden = !message;
  }

  function renderAirlineLabel() {
    const [first, ...others] = search.airlines;
    const label = first ? (others.length ? `${search.airlines.length} airlines selected` : AIRLINES[first]) : "All Airlines";
    const button = $("#airline-select");
    $("span", button).textContent = label;
    button.setAttribute("aria-label", `Airline preference, ${label}`);
  }

  function renderForm() {
    controls.trip.value = search.trip;
    controls.flexible.checked = search.flexible;
    controls.directOnly.checked = search.directOnly;
    renderTrip();
    renderTravelers();
    renderAirlineLabel();
  }

  function renderTrip() {
    const roundTrip = search.trip === "round";
    $("#search-fields").dataset.trip = search.trip;
    $("#return-field").hidden = !roundTrip;
    $("#date-separator").hidden = !roundTrip;
    $("#multi-city").hidden = search.trip !== "multi";
    if (search.trip === "multi" && search.legs.length === 1) {
      const first = search.legs[0];
      search.legs.push({ from: first.to, to: first.from, date: search.returnDate || first.date });
    }
    renderAdditionalFlights();
    renderAirports();
    renderDates();
  }

  function legField(label, control) {
    const field = element("label", label, "dialog-field");
    field.append(control);
    return field;
  }

  function renderAdditionalFlights() {
    const container = $("#additional-flights");
    container.replaceChildren();
    if (search.trip !== "multi") return;

    search.legs.slice(1).forEach((_, offset) => {
      const index = offset + 1;
      const row = element("div", "", "leg-row");
      row.append(element("strong", `Flight ${index + 1}`));

      for (const key of ["from", "to"]) {
        const button = legTrigger(index, key === "from" ? "From" : "To");
        button.dataset.airport = key;
        row.append(button);
      }

      const date = legTrigger(index, "Departure");
      date.dataset.date = "departure";
      row.append(date);

      if (search.legs.length > 2) {
        const remove = element("button", "Remove", "plain-link");
        remove.type = "button";
        remove.setAttribute("aria-label", `Remove flight ${index + 1}`);
        remove.addEventListener("click", () => {
          search.legs.splice(index, 1);
          renderAdditionalFlights();
          renderAirports();
          renderDates();
          const nextRow = container.children[offset];
          (nextRow?.querySelector("button") ?? $("#add-flight")).focus();
        });
        row.append(remove);
      }
      container.append(row);
    });
    $("#add-flight").hidden = search.legs.length >= 6;
  }

  function legTrigger(index, label) {
    const button = element("button", "", "search-field leg-field");
    button.type = "button";
    button.dataset.leg = index;
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", "search-picker");
    button.setAttribute("aria-expanded", "false");
    button.append(element("span", label, "field-label"), element("strong", ""));
    return button;
  }

  function advanceTo(selector, viewDate) {
    const next = $(selector, form);
    if (!next) return;
    const bounds = next.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > document.documentElement.clientHeight) {
      next.scrollIntoView({ block: "center" });
    }
    openPicker(next, viewDate);
  }

  function legSelector(field, value, index) {
    const leg = index ? `[data-leg="${index}"]` : ":not([data-leg])";
    return `[data-${field}="${value}"]${leg}`;
  }

  function openPicker(button, viewDate) {
    const index = Number(button.dataset.leg || 0);
    const leg = search.legs[index];

    if (button.dataset.airport) {
      const key = button.dataset.airport;
      const from = key === "from";
      picker.airports(button, {
        title: from ? "Select departure airport" : "Select destination airport",
        selected: leg[key],
        excluded: leg[from ? "to" : "from"],
        onSelect(code) {
          leg[key] = code;
          renderAirports();
          showError();
          advanceTo(from ? legSelector("airport", "to", index) : legSelector("date", "departure", index));
        },
      });
      return;
    }

    if (button.dataset.date) {
      const returning = button.dataset.date === "return";
      const roundTrip = search.trip === "round";
      const today = FlightSearchPicker.dateKey(new Date());
      const preceding = returning ? search.legs[0].date : search.legs[index - 1]?.date;
      picker.calendar(button, {
        title: returning ? "Select return date" : "Select departure date",
        value: returning ? search.returnDate : leg.date,
        start: roundTrip ? search.legs[0].date : "",
        end: roundTrip ? search.returnDate : "",
        min: preceding && preceding > today ? preceding : today,
        viewDate,
        onSelect(date) {
          if (returning) {
            search.returnDate = date;
          } else {
            leg.date = date;
            if (roundTrip && search.returnDate < date) search.returnDate = "";
            if (search.trip === "multi") {
              for (const following of search.legs.slice(index + 1)) {
                if (following.date < date) following.date = "";
              }
            }
          }
          renderDates();
          showError();

          if (roundTrip && !returning) {
            advanceTo("#return-field", date);
          } else if (search.trip === "multi" && index + 1 < search.legs.length) {
            advanceTo(legSelector("airport", "from", index + 1));
          } else {
            advanceTo("#travelers");
          }
        },
      });
      return;
    }

    if (button.id === "airline-select") {
      picker.airlines(button, {
        airlines: AIRLINES,
        logos: AIRLINE_LOGOS,
        selected: search.airlines,
        onContinue(airlines) {
          search.airlines = airlines;
          renderAirlineLabel();
          showError();
          picker.close(true);
        },
      });
      return;
    }

    picker.travelers(button, search.travelers, Object.keys(CABIN_MULTIPLIERS), travelers => {
      search.travelers = travelers;
      renderTravelers();
      picker.close();
      $(".search-submit").focus();
    });
  }

  function renderHistory() {
    const container = $("#history");
    container.replaceChildren();
    $("#history-empty").hidden = history.length > 0;
    $("#clear-history").hidden = history.length === 0;

    for (const item of history) {
      const first = item.legs[0];
      const last = item.legs.at(-1);
      const end = item.displayEnd || (item.trip === "round" ? item.returnDate : item.trip === "multi" ? last.date : "");
      const mode = item.trip === "round" ? "round-trip" : "one-way";
      const button = element("button", "", "history-card");
      button.type = "button";
      const route = element("span", first.from, "history-route");
      route.append(icon(mode, "ink-icon"), document.createTextNode(last.to));
      const dates = end ? `${shortDate(first.date)} – ${shortDate(end)}` : shortDate(first.date);
      button.append(
        element("strong", AIRPORTS[last.to][0]),
        icon("open", "open-icon ink-icon"),
        route,
        element("small", `${dates} · ${travelerLabel(item.travelers).toLowerCase()}`),
      );
      button.addEventListener("click", () => {
        search = structuredClone(item);
        results.hidden = true;
        showError();
        renderForm();
        $("[data-airport='from']").focus();
      });
      container.append(button);
    }
  }

  function rememberSearch(request) {
    const key = JSON.stringify(request);
    history = [request, ...history.filter(item => JSON.stringify(item) !== key)].slice(0, 4);
    savePreference(historyKey, history);
    renderHistory();
  }

  function matchingItineraries(request, requestedLegs) {
    const tolerance = request.flexible ? 3 : 0;
    const airlines = request.airlines.length ? request.airlines : Object.keys(AIRLINES);
    return airlines.flatMap(code => {
      const services = SAMPLE_SERVICES.filter(service => service.airline === code && (!request.directOnly || !service.via));
      const candidatesByLeg = requestedLegs.map(leg => services
        .filter(service => service.from === leg.from && service.to === leg.to)
        .flatMap(service => service.dates.map(date => ({ ...service, date, offset: Math.abs(dayDistance(date, leg.date)) })))
        .filter(service => service.offset <= tolerance));

      // Find the latest feasible date for each leg, starting with the final flight.
      const latestDates = [];
      for (let index = candidatesByLeg.length - 1; index >= 0; index--) {
        const next = latestDates[index + 1];
        const dates = candidatesByLeg[index].map(flight => flight.date).filter(date => !next || date <= next);
        if (!dates.length) return [];
        latestDates[index] = dates.sort().at(-1);
      }

      const itinerary = [];
      for (const [index, candidates] of candidatesByLeg.entries()) {
        const previous = itinerary.at(-1)?.date;
        const valid = candidates
          .filter(flight => (!previous || flight.date >= previous) && flight.date <= latestDates[index])
          .sort((first, second) => first.offset - second.offset || first.fare - second.fare);
        itinerary.push(valid[0]);
      }

      const travelers = request.travelers;
      const equivalentAdults = travelers.adults + (travelers.children + travelers.kids) * 0.75 + travelers.infants * 0.1;
      const subtotal = itinerary.reduce((sum, flight) => sum + flight.fare, 0);
      return [{ code, itinerary, price: subtotal * equivalentAdults * CABIN_MULTIPLIERS[travelers.cabin] }];
    }).sort((first, second) => first.price - second.price);
  }

  function renderResults(request) {
    const legs = [...request.legs];
    if (request.trip === "round") {
      const first = legs[0];
      legs.push({ from: first.to, to: first.from, date: request.returnDate });
    }
    const matches = matchingItineraries(request, legs);
    const money = new Intl.NumberFormat("en-GB", { style: "currency", currency });
    const count = matches.length;
    $("#result-summary").textContent = count
      ? `${count} sample ${count === 1 ? "itinerary" : "itineraries"} · ${travelerLabel(request.travelers)} · ${request.travelers.cabin}. Prices and availability are illustrative.`
      : "No sample itineraries match these airports, dates, and airline preferences.";
    const container = $("#flight-results");
    container.replaceChildren();

    for (const match of matches) {
      const article = element("article", "", "result-card");
      const details = element("div", "");
      const list = element("ul", "");
      for (const flight of match.itinerary) {
        const duration = `${Math.floor(flight.minutes / 60)}h ${flight.minutes % 60}m`;
        const stops = flight.via ? `1 stop via ${flight.via}` : "Nonstop";
        list.append(element("li", `${flight.from} → ${flight.to} · ${shortDate(flight.date)} · ${duration} · ${stops}`));
      }
      details.append(element("h3", AIRLINES[match.code]), list);
      const price = element("div", "");
      price.append(element("strong", money.format(match.price * SAMPLE_CURRENCY_RATES[currency])), element("small", "Sample total"));
      article.append(details, price);
      container.append(article);
    }
    results.hidden = false;
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const request = structuredClone(search);
    delete request.displayEnd;
    if (request.trip !== "multi") request.legs = request.legs.slice(0, 1);
    if (request.trip !== "round") request.returnDate = "";
    request.flexible = controls.flexible.checked;
    request.directOnly = controls.directOnly.checked;
    const duplicate = request.legs.findIndex(leg => leg.from === leg.to);
    if (duplicate !== -1) {
      showError(`Choose different departure and destination airports for flight ${duplicate + 1}.`);
      $$(`[data-airport="to"]`, form)[duplicate].focus();
      return;
    }
    const invalidDate = request.legs.findIndex((leg, index) => !leg.date || leg.date < (request.legs[index - 1]?.date ?? ""));
    if (invalidDate !== -1) {
      showError(`Choose a valid departure date for flight ${invalidDate + 1}.`);
      $(legSelector("date", "departure", invalidDate), form).focus();
      return;
    }
    if (request.trip === "round" && (!request.returnDate || request.returnDate < request.legs[0].date)) {
      showError("Choose a return date on or after departure.");
      $("#return-field").focus();
      return;
    }
    picker.close();
    showError();
    submittedSearch = request;
    rememberSearch(request);
    renderResults(request);
    results.focus();
  });

  form.addEventListener("change", event => {
    showError();
    if (event.target.name === "trip") {
      picker.close();
      search.trip = controls.trip.value;
      renderTrip();
    }
  });

  form.addEventListener("reset", event => {
    event.preventDefault();
    picker.close();
    search = structuredClone(DEFAULT_SEARCH);
    results.hidden = true;
    renderForm();
    showError();
  });

  form.addEventListener("click", event => {
    const button = event.target.closest("[data-airport], [data-date], #travelers, #airline-select");
    if (!button) return;
    if (button === picker.anchor) picker.close(true);
    else openPicker(button);
  });

  $("#swap-airports").addEventListener("click", () => {
    const leg = search.legs[0];
    picker.close();
    [leg.from, leg.to] = [leg.to, leg.from];
    renderAirports();
    showError();
  });

  $("#add-flight").addEventListener("click", () => {
    const previous = search.legs.at(-1);
    search.legs.push({ from: previous.to, to: previous.from, date: previous.date });
    renderAdditionalFlights();
    renderAirports();
    renderDates();
    advanceTo(legSelector("airport", "from", search.legs.length - 1));
  });

  for (const button of $$("[data-close]")) button.addEventListener("click", () => button.closest("dialog").close());

  $("#clear-history").addEventListener("click", () => {
    history = [];
    savePreference(historyKey, history);
    renderHistory();
    $("#recent-heading").tabIndex = -1;
    $("#recent-heading").focus();
  });

  $("#close-results").addEventListener("click", () => {
    results.hidden = true;
    $(".search-submit").focus();
  });

  function showInfo(title, content) {
    $("#info-title").textContent = title;
    $("#info-body").replaceChildren(content);
    infoDialog.showModal();
  }

  const messages = {
    language: ["Language", "English (United Kingdom)"],
    support: ["Support", "A workspace support channel has not been connected."],
    notifications: ["Notifications", "You have no new notifications."],
    profile: ["Sky Air Travels", "Travel agency"],
  };

  for (const button of $$("[data-info]")) {
    button.addEventListener("click", () => {
      if (button.dataset.info === "currency") {
        const select = document.createElement("select");
        for (const code of Object.keys(SAMPLE_CURRENCY_RATES)) select.add(new Option(code, code));
        select.value = currency;
        select.addEventListener("change", () => {
          currency = select.value;
          savePreference("popular.currency", currency);
          updateCurrencyButton();
          if (submittedSearch && !results.hidden) renderResults(submittedSearch);
          infoDialog.close();
        });
        showInfo("Search currency", legField("Currency for sample fares", select));
        return;
      }
      const [title, message] = messages[button.dataset.info];
      showInfo(title, element("p", message));
    });
  }

  for (const button of $$("[data-section]")) {
    button.addEventListener("click", () => showInfo(button.dataset.section, element("p", "This page is not available in this release.")));
  }

  const collapse = $("#collapse-sidebar");
  const mobileMenu = $("#mobile-menu");
  const mobile = matchMedia("(max-width: 800px)");

  function setSidebar(active) {
    if (mobile.matches) {
      workspace.classList.toggle("is-menu-open", active);
      mobileMenu.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-expanded", String(active));
      collapse.setAttribute("aria-label", "Close sidebar");
      return;
    }
    workspace.classList.toggle("is-collapsed", !active);
    collapse.setAttribute("aria-expanded", String(active));
    collapse.setAttribute("aria-label", active ? "Collapse sidebar" : "Expand sidebar");
  }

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

  function updateCurrencyButton() {
    $("#currency-button").textContent = currency;
    $("#currency-button").setAttribute("aria-label", `Search currency, ${currency}`);
  }

  $("#theme-button").addEventListener("click", () => {
    updateTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  setSidebar(!mobile.matches);
  updateTheme(readPreference("popular.theme", "light"));
  updateCurrencyButton();
  renderForm();
  renderHistory();
})();
