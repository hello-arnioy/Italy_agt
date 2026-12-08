"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const picker = new FlightSearchPicker($("#search-picker"), AIRPORTS);
  const original = readFlightSearch();
  let request = structuredClone(original);
  let dateWindow = 0;
  let sort = "price";
  let browsing = false;
  let money;
  let firstRender = true;
  const expanded = new Set();
  const supportedAirlines = Object.keys(AIRLINES);
  const providedExpiry = Number(new URLSearchParams(location.search).get("expires"));
  const expiry = Number.isFinite(providedExpiry) && providedExpiry > 0
    ? Math.min(providedExpiry, Date.now() + DEMO_OFFER_DURATION)
    : Date.now() + DEMO_OFFER_DURATION;

  function dateLabel(value, long = false) {
    const date = new Date(`${value}T12:00:00`);
    const options = { day: "numeric", month: "short" };
    if (long) options.weekday = "short";
    const label = date.toLocaleDateString(flightLocale(), options);
    return long ? `${label} ’${value.slice(2, 4)}` : label;
  }

  function routeLabel(code) {
    return `${flightText(AIRPORTS[code][0])} (${code})`;
  }

  function travelerLabel() {
    const count = travelerCount(request.travelers);
    return flightText(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
  }

  function lastDate(search) {
    return search.trip === "round" ? search.returnDate : search.trip === "multi" ? search.legs.at(-1).date : "";
  }

  function durationLabel(duration) {
    return `${Math.floor(duration / 60)}h ${duration % 60}m`;
  }

  function stopLabel(flight) {
    return flight.via ? flightText("1 Stop ({airport})", { airport: flight.via }) : flightText("Nonstop");
  }

  function setSearchUrl() {
    const target = flightSearchUrl("flight-result.html", request, expiry);
    history.replaceState(history.state, "", target);
  }

  function renderHeading() {
    const first = request.legs[0];
    const route = [first.from, ...request.legs.map(leg => leg.to)];
    const destination = lastDate(request);
    const dates = [first.date, destination].filter(Boolean).map(date => dateLabel(date, true)).join(" – ");
    const trips = { one: "One Way", round: "Round Trip", multi: "Multi-city" };
    $("#route-title").textContent = route.map(routeLabel).join(" — ");
    $("#trip-summary").textContent = [
      flightText(trips[request.trip]), dates, travelerLabel(), flightText(request.travelers.cabin),
    ].join(" · ");
    $("#modify-search").href = flightSearchUrl("flight-search.html", request);
  }

  function renderTimer() {
    const seconds = Math.max(0, Math.ceil((expiry - Date.now()) / 1000));
    $("#offer-label").textContent = flightText(seconds ? "Offer expires in" : "Offer expired");
    $("#offer-countdown").hidden = seconds === 0;
    $("#offer-minutes").textContent = String(Math.floor(seconds / 60)).padStart(2, "0");
    $("#offer-seconds").textContent = String(seconds % 60).padStart(2, "0");
  }

  function centerActiveDate() {
    const options = $("#date-options");
    const active = $('[aria-pressed="true"]', options);
    if (!active) return;
    const row = options.getBoundingClientRect();
    const selected = active.getBoundingClientRect();
    options.scrollLeft += selected.left + selected.width / 2 - row.left - row.width / 2;
  }

  function renderDateStrip() {
    const options = $("#date-options");
    options.replaceChildren();
    for (let index = dateWindow - 3; index <= dateWindow + 3; index++) {
      const candidate = shiftFlightSearch(original, index);
      const date = candidate.legs[0].date;
      const dates = [date, lastDate(candidate)].filter(Boolean).map(value => dateLabel(value)).join(" – ");
      const matches = matchingItineraries({ ...request, legs: candidate.legs, returnDate: candidate.returnDate });
      const price = matches.length ? money(Math.min(...matches.map(match => match.price))) : "—";
      const button = flightElement("button", "", "date-option");
      button.type = "button";
      button.dataset.date = date;
      button.setAttribute("aria-pressed", String(date === request.legs[0].date));
      button.append(flightElement("strong", dates), flightElement("small", price));
      button.addEventListener("click", () => {
        request = { ...request, legs: candidate.legs, returnDate: candidate.returnDate };
        setSearchUrl();
        render();
        const active = $(`[data-date="${date}"]`, options);
        active?.focus({ preventScroll: true });
      });
      options.append(button);
    }
    centerActiveDate();
  }

  function logo(code) {
    const badge = flightElement("span", "", "result-logo");
    if (AIRLINE_LOGOS[code]) {
      const image = document.createElement("img");
      image.src = `assets/airlines/${AIRLINE_LOGOS[code]}.png`;
      image.alt = "";
      badge.append(image);
    } else {
      badge.textContent = code;
      badge.setAttribute("aria-hidden", "true");
    }
    return badge;
  }

  function renderFilters() {
    const mobileToggle = $("#toggle-result-filters");
    mobileToggle.textContent = flightText(mobileToggle.getAttribute("aria-expanded") === "true" ? "Hide filters" : "Show filters");
    const count = request.airlines.length + Number(request.directOnly);
    $("#filter-count").textContent = flightText(count === 1 ? "{count} filter selected" : "{count} filters selected", { count });
    $("#clear-filters").disabled = count === 0;
    const query = FlightSearchPicker.searchText($("#find-airline").value);
    const pool = query || browsing ? supportedAirlines : supportedAirlines.filter((code, index) => index < 7 || request.airlines.includes(code));
    const list = $("#result-airlines");
    list.replaceChildren();
    for (const code of pool) {
      const name = AIRLINES[code];
      if (!FlightSearchPicker.searchText(`${code} ${name}`).includes(query)) continue;
      const row = flightElement("label", "", "result-airline-option");
      const checkbox = document.createElement("input");
      checkbox.className = "selection-box";
      checkbox.type = "checkbox";
      checkbox.value = code;
      checkbox.checked = request.airlines.includes(code);
      checkbox.addEventListener("change", () => {
        const filtered = new Set(request.airlines);
        if (checkbox.checked) filtered.add(code);
        else filtered.delete(code);
        request.airlines = [...filtered];
        setSearchUrl();
        render();
        $(`input[value="${code}"]`, list)?.focus({ preventScroll: true });
      });
      row.append(logo(code), flightElement("span", name), checkbox);
      list.append(row);
    }
    if (!list.children.length) list.append(flightElement("p", flightText("No matching airlines."), "result-muted"));
    const browse = $("#browse-airlines");
    browse.hidden = Boolean(query);
    browse.setAttribute("aria-expanded", String(browsing));
    browse.textContent = flightText(browsing ? "Show fewer airlines" : "Browse all airlines");
  }

  function flightEndpoint(date, time, airport, offset = 0) {
    const point = flightElement("div", "", "flight-endpoint");
    const clock = flightElement("div", "", "flight-clock");
    clock.append(flightElement("strong", time));
    if (offset > 0) clock.append(flightElement("small", flightText("+{count} Day", { count: offset }), "day-offset"));
    point.append(flightElement("small", dateLabel(date, true)), clock, flightElement("span", airport, "result-muted"));
    return point;
  }

  function buildLeg(flight) {
    const { departureTime, arrival, number, arrivalOffset } = flightSchedule(flight);
    const leg = flightElement("div", "", "result-leg");
    const carrier = flightElement("div", "", "result-carrier");
    const name = flightElement("div", "");
    name.append(flightElement("strong", AIRLINES[flight.airline]), flightElement("small", number, "result-muted"));
    carrier.append(logo(flight.airline), name);
    const progress = flightElement("div", "", "result-progress");
    progress.append(
      flightElement("small", durationLabel(flight.minutes), "result-muted"),
      flightIcon("route-progress"),
      flightElement("strong", stopLabel(flight)),
    );
    leg.append(carrier, flightEndpoint(flight.date, departureTime, flight.from), progress,
      flightEndpoint(arrival.date, arrival.time, flight.to, arrivalOffset));
    return leg;
  }

  function resultDialog(title, build) {
    $("#info-title").textContent = flightText(title);
    $("#info-body").replaceChildren(build());
    $("#info-dialog").showModal();
  }

  function showRules() {
    resultDialog("Fare rules", () => {
      const body = flightElement("div", "");
      body.append(flightElement("p", flightText("Sample fares include the baggage allowance shown on the itinerary.")),
        flightElement("p", flightText("Change and refund conditions depend on the selected fare.")));
      return body;
    });
  }

  function fareOptions(match) {
    const section = flightElement("div", "", "fare-options");
    const fares = [[request.travelers.cabin, 1, "Standard fare"], ["Flex", 1.15, "Flexible fare"]];
    for (const [label, multiplier, detail] of fares) {
      const option = flightElement("div", "", "fare-option");
      option.append(flightElement("strong", flightText(label)), flightElement("span", flightText(detail), "result-muted"),
        flightElement("strong", money(match.price * multiplier), "price-accent"));
      section.append(option);
    }
    return section;
  }

  function buildCard(match) {
    const card = flightElement("article", "", "result-flight");
    const body = flightElement("div", "", "result-flight-body");
    const legs = flightElement("div", "", "result-legs");
    legs.append(...match.itinerary.map(buildLeg));
    const fare = flightElement("div", "", "result-fare");
    const amount = flightElement("div", "", "fare-amount");
    amount.append(flightElement("span", flightText("Starting from"), "result-muted"), flightElement("strong", money(match.price), "price-accent"));
    const toggle = flightElement("button", "", "primary result-fare-button");
    toggle.type = "button";
    const toggleLabel = flightElement("span", "");
    toggle.append(toggleLabel, flightIcon("chevron"));
    const options = fareOptions(match);
    options.id = `fare-options-${match.code}`;
    toggle.setAttribute("aria-controls", options.id);
    const update = () => {
      const open = expanded.has(match.code);
      toggle.setAttribute("aria-expanded", String(open));
      toggleLabel.textContent = flightText(open ? "Hide fares" : "View fares");
      options.hidden = !open;
      amount.classList.toggle("is-open", open);
    };
    toggle.addEventListener("click", () => {
      if (expanded.has(match.code)) expanded.delete(match.code);
      else expanded.add(match.code);
      update();
    });
    update();
    fare.append(amount, toggle);
    body.append(legs, fare);

    const footer = flightElement("footer", "", "result-flight-footer");
    const notes = flightElement("div", "", "result-notes");
    notes.append(flightElement("span", "1F"), flightElement("span", "NDC", "result-ndc"),
      flightElement("span", flightText("25Kg baggage")));
    const links = flightElement("div", "", "result-footer-links");
    const rules = flightElement("button", flightText("Fare rules"), "result-link");
    const details = flightElement("button", flightText("View flight details"), "result-link accent");
    rules.type = details.type = "button";
    rules.addEventListener("click", showRules);
    details.addEventListener("click", () => resultDialog("Flight details", () => {
      const container = flightElement("div", "", "result-detail-legs");
      container.append(...match.itinerary.map(buildLeg));
      return container;
    }));
    links.append(rules, details);
    footer.append(notes, links);
    card.append(body, footer, options);
    return card;
  }

  function renderList() {
    const matches = matchingItineraries(request).sort((first, second) =>
      sort === "price" ? first.price - second.price : first.duration - second.duration);
    if (firstRender && matches.length > 1) expanded.add(matches[1].code);
    firstRender = false;
    $("#result-count").textContent = flightText(matches.length === 1 ? "{count} Available Flight" : "{count} Available Flights", { count: matches.length });
    const list = $("#flight-list");
    list.replaceChildren(...matches.map(buildCard));
    if (!matches.length) list.append(flightElement("p", flightText("No sample itineraries match these airports, dates, and airline preferences."), "result-empty"));
    for (const button of $$("[data-sort]")) button.setAttribute("aria-pressed", String(button.dataset.sort === sort));
  }

  function render() {
    renderHeading();
    renderDateStrip();
    renderFilters();
    renderList();
    renderTimer();
  }

  function shiftWindow(days) {
    dateWindow += days;
    renderDateStrip();
  }

  window.addEventListener("resize", centerActiveDate);
  $("#earlier-dates").addEventListener("click", () => shiftWindow(-1));
  $("#later-dates").addEventListener("click", () => shiftWindow(1));
  $("#find-airline").addEventListener("input", renderFilters);
  $("#toggle-result-filters").addEventListener("click", event => {
    const toggle = event.currentTarget;
    toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
    renderFilters();
  });
  $("#browse-airlines").addEventListener("click", () => {
    browsing = !browsing;
    renderFilters();
  });
  $("#clear-filters").addEventListener("click", () => {
    request.airlines = [];
    request.directOnly = false;
    $("#find-airline").value = "";
    setSearchUrl();
    render();
  });
  for (const button of $$("[data-sort]")) {
    button.addEventListener("click", () => {
      sort = button.dataset.sort;
      renderList();
    });
  }

  setupFlightWorkspace(picker, {
    title: "Flight Result | Popular Travels & Tours",
    onLanguageChange(format) {
      money = format;
      $("#find-airline").placeholder = flightText("Search airlines");
      render();
    },
    onCurrencyChange(format) {
      money = format;
      renderDateStrip();
      renderList();
    },
  });
  setSearchUrl();
  setInterval(renderTimer, 1000);
})();
