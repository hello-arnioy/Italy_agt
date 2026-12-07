"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const form = $("#flight-search");
  const controls = form.elements;
  const airportDialog = $("#airport-dialog");
  const airportQuery = $("#airport-query");
  const travelerDialog = $("#travelers-dialog");
  const travelerForm = $("#traveler-form");
  const infoDialog = $("#info-dialog");
  const results = $("#results");
  const workspace = $(".workspace");
  const historyKey = "popular.flight-search.history.v1";
  let history = readPreference(historyKey, INITIAL_HISTORY);
  let currency = readPreference("popular.currency", "EUR");
  let search = structuredClone(DEFAULT_SEARCH);
  let airportTarget;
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

  function travelerCount(travelers) {
    return travelers.adults + travelers.children + travelers.infants;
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
    for (const input of [controls.departure, controls.return]) {
      const field = input.closest("label");
      const date = input.value;
      $("strong", field).textContent = date ? `${shortDate(date)} ‘${date.slice(2, 4)}` : "Select date";
      $("small", field).textContent = date ? localDate(date).toLocaleDateString("en-GB", { weekday: "long" }) : "";
    }
    controls.return.min = controls.departure.value;
  }

  function renderAirports() {
    for (const button of $$("[data-airport]", $("#search-fields"))) {
      const code = search.legs[0][button.dataset.airport];
      $("strong", button).textContent = airportName(code);
      $("small", button).textContent = AIRPORTS[code].slice(0, 2).join(", ");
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

  function renderForm() {
    controls.trip.value = search.trip;
    controls.departure.value = search.legs[0].date;
    controls.return.value = search.returnDate;
    controls.airline.value = search.airline;
    controls.flexible.checked = search.flexible;
    renderTrip();
    renderAirports();
    renderDates();
    renderTravelers();
  }

  function renderTrip() {
    const roundTrip = search.trip === "round";
    $("#search-fields").dataset.trip = search.trip;
    $("#return-field").hidden = !roundTrip;
    $("#date-separator").hidden = !roundTrip;
    controls.return.disabled = !roundTrip;
    $("#multi-city").hidden = search.trip !== "multi";
    if (search.trip === "multi" && search.legs.length === 1) {
      const first = search.legs[0];
      search.legs.push({ from: first.to, to: first.from, date: controls.return.value || first.date });
    }
    renderAdditionalFlights();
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

    search.legs.slice(1).forEach((leg, offset) => {
      const index = offset + 1;
      const row = element("div", "", "leg-row");
      row.append(element("strong", `Flight ${index + 1}`));

      for (const key of ["from", "to"]) {
        const button = element("button", airportName(leg[key]), "plain-link");
        button.type = "button";
        button.dataset.airport = key;
        button.dataset.leg = index;
        row.append(legField(key === "from" ? "From" : "To", button));
      }

      const date = document.createElement("input");
      date.type = "date";
      date.value = leg.date;
      date.min = search.legs[index - 1].date;
      date.required = true;
      date.addEventListener("change", () => {
        leg.date = date.value;
        const nextDate = row.nextElementSibling?.querySelector("input");
        if (nextDate) nextDate.min = date.value;
        showError();
      });
      row.append(legField("Departure", date));

      if (search.legs.length > 2) {
        const remove = element("button", "Remove", "plain-link");
        remove.type = "button";
        remove.setAttribute("aria-label", `Remove flight ${index + 1}`);
        remove.addEventListener("click", () => {
          search.legs.splice(index, 1);
          renderAdditionalFlights();
          const nextRow = container.children[offset];
          (nextRow?.querySelector("button") ?? $("#add-flight")).focus();
        });
        row.append(remove);
      }
      container.append(row);
    });
    $("#add-flight").hidden = search.legs.length >= 6;
  }

  function renderAirportOptions() {
    const filter = airportQuery.value.trim().toLowerCase();
    const options = $("#airport-options");
    options.replaceChildren();

    for (const [code, [city, country, name]] of Object.entries(AIRPORTS)) {
      if (!`${code} ${city} ${country} ${name}`.toLowerCase().includes(filter)) continue;
      const option = element("button", "", "airport-option");
      option.type = "button";
      option.setAttribute("aria-pressed", String(search.legs[airportTarget.index][airportTarget.key] === code));
      option.append(element("strong", airportName(code)), element("small", `${city}, ${country}`));
      option.addEventListener("click", () => {
        search.legs[airportTarget.index][airportTarget.key] = code;
        renderAirports();
        if (airportTarget.index) airportTarget.trigger.textContent = airportName(code);
        showError();
        airportDialog.close();
      });
      options.append(option);
    }
    if (!options.children.length) options.append(element("p", "No matching airports."));
  }

  function selectAirport(button) {
    const key = button.dataset.airport;
    airportTarget = { key, index: Number(button.dataset.leg || 0), trigger: button };
    $("#airport-title").textContent = key === "from" ? "Choose departure airport" : "Choose destination airport";
    airportQuery.value = "";
    renderAirportOptions();
    airportDialog.showModal();
    airportQuery.focus();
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
    const airlines = request.airline ? [request.airline] : Object.keys(AIRLINES);
    return airlines.flatMap(code => {
      const services = SAMPLE_SERVICES.filter(service => service.airline === code);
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
      const equivalentAdults = travelers.adults + travelers.children * 0.75 + travelers.infants * 0.1;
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
    request.legs[0].date = controls.departure.value;
    if (request.trip !== "multi") request.legs = request.legs.slice(0, 1);
    request.returnDate = request.trip === "round" ? controls.return.value : "";
    request.airline = controls.airline.value;
    request.flexible = controls.flexible.checked;
    const duplicate = request.legs.findIndex(leg => leg.from === leg.to);
    if (duplicate !== -1) {
      showError(`Choose different departure and destination airports for flight ${duplicate + 1}.`);
      $$(`[data-airport="to"]`, form)[duplicate].focus();
      return;
    }
    showError();
    submittedSearch = request;
    rememberSearch(request);
    renderResults(request);
    results.focus();
  });

  form.addEventListener("change", event => {
    showError();
    if (event.target.name === "trip") {
      search.trip = controls.trip.value;
      renderTrip();
    }
    if (event.target === controls.departure || event.target === controls.return) {
      search.legs[0].date = controls.departure.value;
      search.returnDate = controls.return.value;
      renderDates();
      const next = $("#additional-flights input");
      if (next) next.min = controls.departure.value;
    }
  });

  form.addEventListener("reset", event => {
    event.preventDefault();
    search = structuredClone(DEFAULT_SEARCH);
    results.hidden = true;
    renderForm();
    showError();
  });

  form.addEventListener("click", event => {
    const button = event.target.closest("[data-airport]");
    if (button) selectAirport(button);
  });

  $("#swap-airports").addEventListener("click", () => {
    const leg = search.legs[0];
    [leg.from, leg.to] = [leg.to, leg.from];
    renderAirports();
    showError();
  });

  $("#add-flight").addEventListener("click", () => {
    const previous = search.legs.at(-1);
    search.legs.push({ from: previous.to, to: previous.from, date: previous.date });
    renderAdditionalFlights();
    $("#additional-flights").lastElementChild.querySelector("button").focus();
  });

  $("#travelers").addEventListener("click", () => {
    for (const [key, value] of Object.entries(search.travelers)) travelerForm.elements[key].value = value;
    $("#traveler-error").hidden = true;
    travelerDialog.showModal();
  });

  travelerForm.addEventListener("submit", event => {
    event.preventDefault();
    const { adults, children, infants, cabin } = travelerForm.elements;
    const travelers = { adults: adults.valueAsNumber, children: children.valueAsNumber, infants: infants.valueAsNumber, cabin: cabin.value };
    const error = $("#traveler-error");

    if (travelerCount(travelers) > 9 || travelers.infants > travelers.adults) {
      error.textContent = "Select up to nine travelers and at least one adult for each infant.";
      error.hidden = false;
      return;
    }
    search.travelers = travelers;
    renderTravelers();
    travelerDialog.close();
  });

  airportQuery.addEventListener("input", renderAirportOptions);
  airportQuery.addEventListener("keydown", event => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      $("#airport-options button")?.focus();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      $("#airport-options button")?.click();
    }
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

  for (const [code, name] of Object.entries(AIRLINES)) controls.airline.add(new Option(name, code));
  setSidebar(!mobile.matches);
  updateTheme(readPreference("popular.theme", "light"));
  updateCurrencyButton();
  renderForm();
  renderHistory();
})();
