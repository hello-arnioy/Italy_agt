"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const picker = new FlightSearchPicker($("#search-picker"), AIRPORTS);
  let submittedSearch = readFlightSearch(null);
  const original = submittedSearch ?? { ...DEFAULT_SEARCH, flexible: false };
  let searchActivityId = history.state?.searchActivityId;
  let request = structuredClone(original);
  const preferences = readResultPreferences();
  const fareCalendar = $("#fare-calendar");
  const fareCalendarWindow = { departure: original.legs[0].date, return: original.returnDate };
  let calendarRendered = false;
  let sort = preferences.sort;
  let browsing = false;
  let direction = preferences.direction;
  let filters = preferences.filters;
  let money;
  let expandedFareId = null;
  let selectedOutboundFareId = null;
  const baggagePopup = flightElement("div", "", "carry-on-popup");
  baggagePopup.popover = "manual";
  baggagePopup.setAttribute("aria-hidden", "true");
  document.body.append(baggagePopup);
  let baggageAnchor = null;
  let baggageCloseTimer;

  function hideBaggagePopup() {
    clearTimeout(baggageCloseTimer);
    if (!baggageAnchor) return;
    baggagePopup.hidePopover();
    baggageAnchor = null;
  }

  function showBaggagePopup(anchor, message) {
    clearTimeout(baggageCloseTimer);
    if (!baggageAnchor) baggagePopup.showPopover();
    baggageAnchor = anchor;
    baggagePopup.textContent = message;
    const rect = anchor.getBoundingClientRect();
    const { width, height } = baggagePopup.getBoundingClientRect();
    const left = Math.max(8, Math.min(innerWidth - width - 8, rect.left + (rect.width - width) / 2));
    const top = rect.bottom + height + 8 < innerHeight ? rect.bottom + 6 : rect.top - height - 6;
    baggagePopup.style.left = `${left}px`;
    baggagePopup.style.top = `${Math.max(8, top)}px`;
  }

  function scheduleBaggageClose() {
    clearTimeout(baggageCloseTimer);
    baggageCloseTimer = setTimeout(() => {
      if (!baggageAnchor?.matches(":focus-visible")) hideBaggagePopup();
    }, 150);
  }

  baggagePopup.addEventListener("pointerenter", () => clearTimeout(baggageCloseTimer));
  baggagePopup.addEventListener("pointerleave", scheduleBaggageClose);
  document.addEventListener("pointerdown", event => {
    if (baggageAnchor && !baggageAnchor.contains(event.target) && !baggagePopup.contains(event.target)) hideBaggagePopup();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") hideBaggagePopup();
  });
  window.addEventListener("scroll", hideBaggagePopup, true);
  window.addEventListener("resize", hideBaggagePopup);
  const supportedAirlines = Object.keys(AIRLINES);
  let resultAirlines = new Set();
  const providedExpiry = Number(new URLSearchParams(location.search).get("expires"));
  const expiry = Number.isFinite(providedExpiry) && providedExpiry > 0
    ? Math.min(providedExpiry, Date.now() + DEMO_OFFER_DURATION)
    : Date.now() + DEMO_OFFER_DURATION;
  const expiryDialog = mountOfferExpiryDialog({
    onSearchAgain: () => refreshFlightSearch(request, serializeResultPreferences()),
    onCancel: () => location.replace(flightSearchUrl("flight-search.html", request)),
  });
  let expiryPromptShown = false;

  function showOfferExpiry() {
    if ($("dialog[open]")) return;
    picker.close();
    hideBaggagePopup();
    expiryDialog.showModal();
    expiryPromptShown = true;
  }

  function serializeResultPreferences() {
    return JSON.stringify({
      sort, direction,
      filters: { ...filters, stops: filters.stops ? [...filters.stops] : null },
    });
  }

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
    const stops = flightStops(flight);
    if (!stops) return flightText("Nonstop");
    return flightText(stops === 1 ? "1 Stop ({airport})" : "{count} Stops ({airport})", { count: stops, airport: flight.via });
  }

  function emptyFilters() {
    return {
      stops: null, budget: null, baggage: null, cabinPieces: null, confirmed: false, refundable: false,
      outbound: { transit: null, departure: null }, return: { transit: null, departure: null },
    };
  }

  function readResultPreferences() {
    let saved;
    try {
      saved = JSON.parse(new URLSearchParams(location.search).get("resultPreferences"));
    } catch {
      // A bookmarked search can still run if its saved filters cannot be read.
    }
    const filters = emptyFilters();
    if (request.directOnly) filters.stops = new Set([0]);
    const selected = saved?.filters;
    if (selected) {
      const range = value => {
        const min = Number.isFinite(value?.min) ? value.min : null;
        const max = Number.isFinite(value?.max) ? value.max : null;
        return min === null && max === null ? null : { min, max };
      };
      if (Array.isArray(selected.stops)) filters.stops = new Set(selected.stops.filter(stop => [0, 1, 2].includes(stop)));
      filters.budget = range(selected.budget);
      if (BAGGAGE_FILTERS.includes(selected.baggage)) filters.baggage = selected.baggage;
      filters.confirmed = selected.confirmed === true;
      if (filters.confirmed && Number.isInteger(selected.cabinPieces)
        && selected.cabinPieces >= 1 && selected.cabinPieces <= MAX_CARRY_ON_PIECES) {
        filters.cabinPieces = selected.cabinPieces;
      }
      filters.refundable = selected.refundable === true;
      for (const key of request.trip === "round" ? ["outbound", "return"] : ["outbound"]) {
        const rule = selected[key];
        filters[key].transit = range(rule?.transit);
        if (Number.isInteger(rule?.departure) && FLIGHT_TIME_RANGES[rule.departure]) filters[key].departure = rule.departure;
      }
    }
    return {
      filters,
      sort: ["duration", "best"].includes(saved?.sort) ? saved.sort : "price",
      direction: request.trip === "round" && saved?.direction === "return" ? "return" : "outbound",
    };
  }

  function filterCount() {
    const directional = [filters.outbound, filters.return].reduce(
      (count, rule) => count + Number(rule.transit !== null) + Number(rule.departure !== null), 0);
    return request.airlines.length + (filters.stops ? Math.max(1, filters.stops.size) : 0) + directional + Number(filters.budget !== null)
      + Number(filters.baggage !== null) + Number(filters.cabinPieces !== null) + Number(filters.confirmed) + Number(filters.refundable);
  }

  function searchInventory(search) {
    const airlines = original.airlines.length && search.airlines.length
      ? [...new Set([...original.airlines, ...search.airlines])] : [];
    return matchingItineraries({ ...search, airlines, directOnly: original.directOnly && search.directOnly });
  }

  function visibleMatches(search) {
    return searchInventory(search).flatMap(match => {
      if (search.airlines.length && !search.airlines.includes(match.code)) return [];
      if (filters.stops && !match.itinerary.every(leg => filters.stops.has(Math.min(flightStops(leg), 2)))) return [];
      for (const key of search.trip === "round" ? ["outbound", "return"] : ["outbound"]) {
        const flight = key === "return" ? match.itinerary.at(-1) : match.itinerary[0];
        const rule = filters[key];
        if (!withinRange(flightTransit(flight), rule.transit)) return [];
        if (rule.departure !== null) {
          const hour = Number(flightSchedule(flight).departureTime.slice(0, 2));
          if (Math.floor(hour / 6) !== rule.departure) return [];
        }
      }
      const plans = bookableFarePlans(match, search).filter(fare =>
        withinRange(fare.price, filters.budget)
        && (filters.baggage === null || fare.baggage >= filters.baggage)
        && (!filters.confirmed || fare.cabinPieces >= (filters.cabinPieces ?? 1))
        && (!filters.refundable || fare.refundable));
      return plans.length ? [{ ...match, price: Math.min(...plans.map(fare => fare.price)), plans }] : [];
    });
  }

  function withinRange(value, selection) {
    return value >= (selection?.min ?? -Infinity) && value <= (selection?.max ?? Infinity);
  }

  function updateResultFilters() {
    request.directOnly = filters.stops?.size === 1 && filters.stops.has(0);
    setSearchUrl();
    renderHeading();
    renderFareCalendar();
    renderAdvancedFilters();
    renderList();
  }

  function setSearchUrl() {
    const target = flightSearchUrl("flight-result.html", request, expiry);
    history.replaceState(history.state, "", target);
  }

  const tripLabels = { one: "One Way", round: "Round Trip", multi: "Multi-city" };

  function renderHeading() {
    const first = request.legs[0];
    const route = [first.from, ...request.legs.map(leg => leg.to)];
    const destination = lastDate(request);
    const dates = [first.date, destination].filter(Boolean).map(date => dateLabel(date, true)).join(" – ");
    $("#route-title").textContent = route.map(routeLabel).join(" — ");
    $("#trip-summary").textContent = [
      flightText(tripLabels[request.trip]), dates, travelerLabel(), flightText(request.travelers.cabin),
    ].join(" · ");
  }

  function renderTimer() {
    const seconds = Math.max(0, Math.ceil((expiry - Date.now()) / 1000));
    $("#offer-label").textContent = flightText(seconds ? "Time Remaining" : "Offer expired");
    $("#offer-countdown").hidden = seconds === 0;
    $("#offer-minutes").textContent = String(Math.floor(seconds / 60)).padStart(2, "0");
    $("#offer-seconds").textContent = String(seconds % 60).padStart(2, "0");
    if (!seconds && !expiryPromptShown) showOfferExpiry();
  }

  function enableMouseDrag(track) {
    let gesture;
    let suppressClick = false;

    track.addEventListener("pointerdown", event => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      suppressClick = false;
      if (track.scrollWidth <= track.clientWidth) return;
      gesture = { id: event.pointerId, x: event.clientX, scrollLeft: track.scrollLeft };
    });
    track.addEventListener("pointermove", event => {
      if (gesture?.id !== event.pointerId) return;
      const offset = event.clientX - gesture.x;
      if (!suppressClick) {
        if (Math.abs(offset) < 6) return;
        suppressClick = true;
        track.classList.add("is-dragging");
        track.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
      track.scrollLeft = gesture.scrollLeft - offset;
    });

    function finishDrag(event) {
      if (gesture?.id !== event.pointerId) return;
      gesture = undefined;
      track.classList.remove("is-dragging");
    }

    track.addEventListener("pointerup", finishDrag);
    track.addEventListener("pointercancel", finishDrag);
    track.addEventListener("lostpointercapture", finishDrag);
    track.addEventListener("pointerleave", event => {
      if (!suppressClick) finishDrag(event);
    });
    track.addEventListener("dragstart", event => event.preventDefault());
    track.addEventListener("click", event => {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }

  function calendarDates(center) {
    return Array.from({ length: 7 }, (_, index) => shiftFlightDate(center, index - 3));
  }

  function fareDateHeading(date, scope) {
    const heading = document.createElement("th");
    heading.scope = scope;
    const day = new Date(`${date}T12:00:00`).toLocaleDateString(flightLocale(), { weekday: "short" });
    heading.append(flightElement("small", day), flightElement("span", dateLabel(date)));
    return heading;
  }

  function calendarFare(departure, returnDate) {
    const offset = (Date.parse(departure) - Date.parse(original.legs[0].date)) / DAY_MS;
    const { legs } = shiftFlightSearch(original, offset);
    const candidate = { ...request, legs, returnDate, exactDates: true };
    const price = returnDate && returnDate < departure ? Infinity
      : visibleMatches(candidate).reduce((lowest, match) => Math.min(lowest, match.price), Infinity);
    return { candidate, price };
  }

  function renderFareCalendar() {
    fareCalendar.hidden = !request.flexible;
    if (fareCalendar.hidden) return;
    const round = request.trip === "round";
    $("#fare-calendar-title").textContent = flightText(round ? "Compare departure and return dates" : "Compare departure dates");
    if (!fareCalendar.open) return;
    const table = $("#fare-calendar-table");
    const departures = calendarDates(fareCalendarWindow.departure);
    const returns = round ? calendarDates(fareCalendarWindow.return) : [""];
    const grid = returns.map(date => departures.map(departure => calendarFare(departure, date)));
    const faresInWindow = grid.flat().filter(fare => Number.isFinite(fare.price));
    let selected;

    const selectedDeparture = request.legs[0].date;
    const selectedReturn = request.returnDate;
    const lowest = faresInWindow.reduce((cheapest, fare) => {
      const preferred = fare.candidate.legs[0].date === selectedDeparture && fare.candidate.returnDate === selectedReturn;
      return fare.price < cheapest.price || (preferred && fare.price === cheapest.price) ? fare : cheapest;
    }, { price: Infinity });
    const distinguishLowestFare = faresInWindow.length === 1 || faresInWindow.some(fare => fare.price > lowest.price);
    $("#fare-calendar-returns").hidden = !round;
    $(".fare-calendar-legend").hidden = !Number.isFinite(lowest.price);
    $("#fare-calendar-minimum").textContent = Number.isFinite(lowest.price) ? money(lowest.price) : "";
    const head = document.createElement("thead");
    head.insertRow().append(...departures.map(date => {
      const heading = fareDateHeading(date, "col");
      heading.classList.toggle("fare-calendar-axis-selected", date === selectedDeparture);
      return heading;
    }));
    if (round) {
      const corner = flightElement("th", "", "fare-calendar-return-date");
      corner.scope = "col";
      corner.append(flightElement("span", flightText("Return"), "visually-hidden"));
      head.rows[0].append(corner);
    }

    const body = document.createElement("tbody");
    for (const [rowIndex, fares] of grid.entries()) {
      const row = body.insertRow();
      for (const fare of fares) {
        const cell = row.insertCell();
        const { candidate, price } = fare;
        const departureSelected = candidate.legs[0].date === selectedDeparture;
        const returnSelected = round && candidate.returnDate === selectedReturn;
        cell.classList.toggle("fare-calendar-axis-selected", departureSelected || returnSelected);
        if (!Number.isFinite(price)) {
          cell.classList.add("fare-calendar-unavailable");
          cell.append(flightElement("span", flightText("No flights available"), "visually-hidden"));
          const dash = flightElement("span", "—");
          dash.setAttribute("aria-hidden", "true");
          cell.append(dash);
          continue;
        }
        const active = departureSelected && (!round || returnSelected);
        const button = flightElement("button", "", "fare-calendar-fare");
        button.type = "button";
        button.setAttribute("aria-pressed", String(active));
        const dates = [candidate.legs[0].date, lastDate(candidate)].filter(Boolean).map(date => dateLabel(date, true)).join(" – ");
        const displayPrice = money(price);
        button.textContent = displayPrice;
        button.toggleAttribute("data-long-price", displayPrice.length > 9);
        const isLowest = distinguishLowestFare && price === lowest.price;
        button.classList.toggle("fare-calendar-minimum-fare", isLowest);
        const description = `${dates} · ${displayPrice}`;
        button.setAttribute("aria-label", isLowest ? `${description} · ${flightText("Lowest fare")}` : description);
        button.addEventListener("click", () => {
          request = candidate;
          expandedFareId = selectedOutboundFareId = null;
          setSearchUrl();
          render();
          $('[aria-pressed="true"]', table)?.focus({ preventScroll: true });
        });
        cell.append(button);
        if (active) selected = button;
      }
      if (round) {
        const heading = fareDateHeading(returns[rowIndex], "row");
        heading.className = "fare-calendar-return-date";
        heading.classList.toggle("fare-calendar-axis-selected", returns[rowIndex] === selectedReturn);
        row.append(heading);
      }
    }
    table.replaceChildren(head, body);
    if (!calendarRendered) {
      const viewport = $("#fare-calendar-scroll");
      const anchor = selected ?? $("th.fare-calendar-axis-selected", head);
      const area = viewport.getBoundingClientRect();
      const cell = anchor?.getBoundingClientRect();
      viewport.scrollLeft = cell ? viewport.scrollLeft + cell.left - area.left + (cell.width - area.width) / 2 : 0;
    }
    calendarRendered = true;
  }

  function logo(code) {
    const badge = flightElement("span", "", "result-logo");
    if (AIRLINE_LOGOS[code]) {
      const image = document.createElement("img");
      image.src = `assets/airlines/${AIRLINE_LOGOS[code]}`;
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
    const query = FlightSearchPicker.searchText($("#find-airline").value);
    const availableAirlines = supportedAirlines.filter(code => resultAirlines.has(code));
    const selectedAirlines = supportedAirlines.filter(code => request.airlines.includes(code));
    const ordered = [...new Set([...availableAirlines, ...selectedAirlines, ...supportedAirlines])];
    const pool = query || browsing ? ordered : ordered.slice(0, 3);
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

  function setRange(id, minimum, maximum, selection, format) {
    const slider = $(`#${id}-slider`);
    const lower = $(`#${id}-lower`);
    const upper = $(`#${id}-upper`);
    const selectedMin = selection?.min ?? minimum;
    const selectedMax = selection?.max ?? maximum;
    slider.dataset.min = minimum;
    slider.dataset.max = maximum;
    lower.min = minimum;
    lower.max = selectedMax;
    upper.min = selectedMin;
    upper.max = maximum;
    lower.value = selectedMin;
    upper.value = selectedMax;
    lower.disabled = upper.disabled = minimum === maximum;
    const lowerLabel = format(lower.valueAsNumber);
    const upperLabel = format(upper.valueAsNumber);
    lower.setAttribute("aria-valuetext", lowerLabel);
    upper.setAttribute("aria-valuetext", upperLabel);
    const position = value => minimum === maximum ? 0 : (value - minimum) / (maximum - minimum) * 100;
    slider.style.setProperty("--range-lower", `${position(lower.valueAsNumber)}%`);
    slider.style.setProperty("--range-upper", `${position(upper.valueAsNumber)}%`);
    $(`#${id}-selected-min`).textContent = lowerLabel;
    $(`#${id}-selected-max`).textContent = upperLabel;
  }

  function bindRange(id, setSelection) {
    const slider = $(`#${id}-slider`);
    const track = $(".filter-slider-track", slider);
    const lower = $(`#${id}-lower`);
    const upper = $(`#${id}-upper`);
    let drag;

    function applyRange() {
      const min = lower.valueAsNumber === Number(slider.dataset.min) ? null : lower.valueAsNumber;
      const max = upper.valueAsNumber === Number(slider.dataset.max) ? null : upper.valueAsNumber;
      setSelection(min === null && max === null ? null : { min, max });
      updateResultFilters();
    }

    function moveHandle(clientX) {
      const { left, width } = track.getBoundingClientRect();
      if (!width) return;
      const { min, max } = slider.dataset;
      const ratio = Math.max(0, Math.min(1, (clientX - drag.offset - left) / width));
      const value = Number(min) + (Number(max) - Number(min)) * ratio;
      const previous = drag.handle.value;
      drag.handle.value = value;
      if (drag.handle.value !== previous) applyRange();
    }

    lower.addEventListener("input", applyRange);
    upper.addEventListener("input", applyRange);
    slider.addEventListener("pointerdown", event => {
      if (lower.disabled || drag || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      const x = event.clientX;
      const lowerThumb = $(".filter-thumb-lower", slider).getBoundingClientRect();
      const upperThumb = $(".filter-thumb-upper", slider).getBoundingClientRect();
      const lowerX = lowerThumb.left + lowerThumb.width / 2;
      const upperX = upperThumb.left + upperThumb.width / 2;
      const useLower = Math.abs(x - lowerX) < Math.abs(x - upperX) || (lowerX === upperX && x < lowerX);
      const handle = useLower ? lower : upper;
      const distance = x - (useLower ? lowerX : upperX);
      const onThumb = Math.abs(distance) <= lowerThumb.width / 2;
      drag = { handle, pointerId: event.pointerId, offset: onThumb ? distance : 0, startX: x, overlap: lowerX === upperX && onThumb };
      slider.setPointerCapture(event.pointerId);
      handle.focus({ preventScroll: true });
      if (!onThumb) moveHandle(x);
    });
    slider.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.pointerId) return;
      if (drag.overlap) {
        if (event.clientX === drag.startX) return;
        drag.handle = event.clientX < drag.startX ? lower : upper;
        drag.handle.focus({ preventScroll: true });
        drag.overlap = false;
      }
      moveHandle(event.clientX);
    });
    slider.addEventListener("lostpointercapture", event => {
      if (event.pointerId === drag?.pointerId) drag = undefined;
    });
  }

  function renderAdvancedFilters() {
    const count = filterCount();
    $("#filter-count").textContent = flightText(count === 1 ? "{count} filter selected" : "{count} filters selected", { count });
    $(".filter-summary").hidden = count === 0;
    const all = searchInventory(request);
    const prices = all.flatMap(match => bookableFarePlans(match, request).map(fare => fare.price));
    const low = prices.length ? Math.floor(Math.min(...prices) * 100) / 100 : 0;
    const high = prices.length ? Math.ceil(Math.max(...prices) * 100) / 100 : 0;
    const passengers = travelerCount(request.travelers);
    $("#budget-passengers").textContent = flightText(passengers === 1 ? "Maximum for 1 passenger" : "Maximum for all {count} passengers", { count: passengers });
    const currency = $("#currency-button").textContent;
    const budgetMoney = sampleCurrencyFormatter(currency, {
      currencyDisplay: currency === "EUR" ? "symbol" : "code",
      minimumFractionDigits: 0,
    });
    const budget = filters.budget;
    setRange("budget", Math.min(low, budget?.min ?? low, budget?.max ?? low),
      Math.max(high, budget?.min ?? high, budget?.max ?? high), budget, budgetMoney);

    $("#confirmed-baggage").checked = filters.confirmed;
    $("#cabin-piece-options").hidden = !filters.confirmed;
    for (const button of $$("[data-cabin-pieces]")) {
      const count = Number(button.dataset.cabinPieces);
      button.textContent = flightText(count === 1 ? "{count} piece" : "{count} pieces", { count });
      button.setAttribute("aria-pressed", String(count === filters.cabinPieces));
    }
    $("#refundable-fares").checked = filters.refundable;
    $("#direction-options").hidden = request.trip !== "round";
    for (const button of $$("[data-direction]")) button.setAttribute("aria-pressed", String(button.dataset.direction === direction));

    const transits = all.map(match => flightTransit(direction === "return" ? match.itinerary.at(-1) : match.itinerary[0]));
    const minTransit = transits.length ? Math.min(...transits) : 0;
    const maxTransit = transits.length ? Math.max(...transits) : 0;
    const transit = filters[direction].transit;
    setRange("transit", Math.min(minTransit, transit?.min ?? minTransit, transit?.max ?? minTransit),
      Math.max(maxTransit, transit?.min ?? maxTransit, transit?.max ?? maxTransit), transit, durationLabel);
    const origin = direction === "return" ? request.legs[0].to : request.legs[0].from;
    const [, country, , countryCode] = AIRPORTS[origin];
    $("#departure-local-time").textContent = flightText("Local time in {country}", { country: flightCountry(country, countryCode) });

    for (const button of $$("[data-baggage]")) button.setAttribute("aria-pressed", String(Number(button.dataset.baggage) === filters.baggage));
    for (const button of $$("[data-time-range]")) button.setAttribute("aria-pressed", String(Number(button.dataset.timeRange) === filters[direction].departure));

    const connections = $("#connection-options");
    for (const input of $$("[data-stops]", connections)) {
      const stops = Number(input.dataset.stops);
      const fares = all.filter(match => match.itinerary.every(leg => Math.min(flightStops(leg), 2) === stops)).map(match => match.price);
      input.disabled = fares.length === 0 && !(request.directOnly && stops === 0);
      input.checked = input.disabled || (filters.stops?.has(stops) ?? true);
      input.closest("label").querySelector("strong").textContent = flightText(["Direct flights", "1 stop", "2+ stops"][stops]);
      input.closest("label").querySelector("small").textContent = fares.length
        ? flightText("from {amount}", { amount: money(Math.min(...fares)) })
        : flightText("No flights available");
    }
  }

  function buildAdvancedFilters() {
    for (let stops = 0; stops < 3; stops++) {
      const row = flightElement("label", "", "connection-option");
      const text = flightElement("span", "");
      text.append(flightElement("strong", ""), flightElement("small", "", "result-muted"));
      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "selection-box";
      input.dataset.stops = stops;
      input.addEventListener("change", () => {
        const available = $$("[data-stops]:enabled").map(option => Number(option.dataset.stops));
        const selected = filters.stops ?? new Set(available);
        if (input.checked) selected.add(stops);
        else selected.delete(stops);
        filters.stops = available.every(stop => selected.has(stop)) ? null : selected;
        updateResultFilters();
      });
      row.append(text, input);
      $("#connection-options").append(row);
    }

    for (const [id, values, attribute, change] of [
      ["cabin-piece-options", Array.from({ length: MAX_CARRY_ON_PIECES }, (_, index) => [index + 1, ""]), "cabinPieces",
        value => { filters.cabinPieces = filters.cabinPieces === value ? null : value; }],
      ["baggage-options", BAGGAGE_FILTERS.map(weight => [weight, `${weight} kg`]), "baggage",
        value => { filters.baggage = filters.baggage === value ? null : value; }],
      ["time-options", FLIGHT_TIME_RANGES.map((label, index) => [index, label]), "timeRange",
        value => { filters[direction].departure = filters[direction].departure === value ? null : value; }],
    ]) {
      for (const [key, label] of values) {
        const button = flightElement("button", label);
        button.type = "button";
        button.dataset[attribute] = key;
        button.addEventListener("click", () => { change(key); updateResultFilters(); });
        $(`#${id}`).append(button);
      }
    }

    for (const [id, key] of [["confirmed-baggage", "confirmed"], ["refundable-fares", "refundable"]]) {
      $(`#${id}`).addEventListener("change", event => {
        filters[key] = event.currentTarget.checked;
        if (!filters.confirmed) filters.cabinPieces = null;
        updateResultFilters();
      });
    }
    for (const button of $$("[data-direction]")) button.addEventListener("click", () => {
      direction = button.dataset.direction;
      renderAdvancedFilters();
    });

    bindRange("budget", selection => { filters.budget = selection; });
    bindRange("transit", selection => { filters[direction].transit = selection; });
  }

  function cardEndpoint(airport, { date, time }) {
    const point = flightElement("div", "", "flight-endpoint");
    const clock = flightElement("time", `${airport} (${time})`, "flight-clock");
    clock.dateTime = `${date}T${time}`;
    point.append(clock, flightElement("small", `${dateLabel(date)} ’${date.slice(2, 4)}`, "result-muted"));
    return point;
  }

  function cardSegment(flight, segment, fare, fareType, showDetails) {
    const row = flightElement("div", "", "result-segment");
    const carrier = flightElement("div", "", "result-carrier");
    const service = flightElement("div", "", "result-service");
    const number = flightElement("button", segment.number, "result-link result-flight-number");
    number.type = "button";
    number.setAttribute("aria-haspopup", "dialog");
    number.setAttribute("aria-controls", "flight-details-dialog");
    number.addEventListener("click", () => showDetails(number));
    const identity = flightElement("div", "", "result-flight-identity");
    identity.append(number, flightElement("span", `, ${flightText(fareType)}`, "result-fare-type"));
    const cabin = `${flightText(fare.category)} (${fare.bookingClass}-${fare.availableSeats})`;
    service.append(identity, flightElement("small", cabin, "result-cabin-class"),
      flightElement("small", AIRLINES[flight.airline], "result-muted"));
    carrier.append(logo(flight.airline), service);

    const route = flightElement("div", "", "result-segment-route");
    const elapsed = flightElement("div", "", "result-segment-elapsed");
    const plane = flightIcon("route-flight", "result-plane ink-icon");
    plane.setAttribute("aria-hidden", "true");
    elapsed.append(plane, flightElement("span", durationLabel(segment.duration), "result-duration"));
    route.append(cardEndpoint(segment.from, segment.departure), elapsed,
      flightElement("span", flightText("To"), "visually-hidden"),
      cardEndpoint(segment.to, segment.arrival));

    const allowance = flightElement("div", "", "result-allowance");
    const carryOn = fare.cabinBaggage == null ? flightText("Unconfirmed")
      : `${fare.cabinBaggage} kg`;
    allowance.append(
      flightElement("small", flightText(fare.detail), "result-muted"),
      flightElement("strong", flightText("{weight} kg", { weight: fare.baggage })),
      flightElement("small", flightText("Carry-on: {allowance}", { allowance: carryOn }), "result-muted"),
    );
    row.append(carrier, route, allowance);
    return row;
  }

  function buildLeg(flight, fare, fareType, showDetails) {
    const leg = flightElement("div", "", "result-leg");
    for (const segment of flightDetailTimeline(flight)) {
      leg.append(cardSegment(flight, segment, fare, fareType, showDetails));
      if (segment.connection !== null) {
        const connection = flightText("{time} layover at {airport}", {
          time: durationLabel(segment.connection), airport: segment.to,
        });
        const divider = flightElement("div", "", "result-layover");
        divider.append(flightElement("span", connection));
        leg.append(divider);
      }
    }
    return leg;
  }

  function resultDialog(title, build) {
    $("#info-title").textContent = flightText(title);
    $("#info-body").replaceChildren(build());
    $("#info-dialog").showModal();
  }

  const detailsDialog = $("#flight-details-dialog");
  const detailsBody = $("#flight-details-body");
  const fareRulesDialog = $("#fare-rules-dialog");
  let detailsTrigger;
  let fareRulesTrigger;
  fareRulesDialog.addEventListener("close", () => fareRulesTrigger?.focus({ preventScroll: true }));
  detailsDialog.addEventListener("close", () => detailsTrigger?.focus({ preventScroll: true }));
  detailsDialog.addEventListener("click", event => {
    if (event.target === detailsDialog && event.clientX < detailsDialog.getBoundingClientRect().left) {
      detailsDialog.close();
    }
  });

  function detailIcon(name) {
    return flightIcon(name, `detail-icon detail-icon-${name} ink-icon`);
  }

  function detailEndpoint(airport, localTime, showAirportName) {
    const row = flightElement("li", "", "detail-endpoint");
    const time = flightElement("time", localTime.time);
    time.dateTime = `${localTime.date}T${localTime.time}`;
    const name = showAirportName ? detailAirportLabel(airport) : routeLabel(airport);
    row.append(time, flightElement("span", name));
    return row;
  }

  function detailAirportLabel(code) {
    return `${AIRPORTS[code][2]} (${code})`;
  }

  function detailSegment(flight, segment, index, count) {
    const card = flightElement("article", "", "detail-segment");
    const header = flightElement("header", "", "detail-segment-header");
    const summary = flightElement("div", "");
    const meta = [segment.number, segment.aircraft, dateLabel(segment.departure.date, true)].filter(Boolean);
    summary.append(flightElement("h4", AIRLINES[flight.airline]), flightElement("p", meta.join(" · ")));
    header.append(summary, logo(flight.airline));
    const timeline = flightElement("ol", "", "detail-timeline");
    const duration = flightElement("li", "", "detail-duration");
    duration.append(detailIcon("clock"), document.createTextNode(durationLabel(segment.duration)));
    timeline.append(detailEndpoint(segment.from, segment.departure, index > 0), duration,
      detailEndpoint(segment.to, segment.arrival, index < count - 1));
    card.append(header, timeline);
    return card;
  }

  function detailLayover(segment) {
    const row = flightElement("div", "", "detail-layover");
    const airport = segment.to;
    const label = flightText(segment.connection >= 360 ? "Long layover at {airport}" : "Layover at {airport}", { airport });
    const description = flightText("{time} layover at {airport}", {
      time: durationLabel(segment.connection), airport: detailAirportLabel(airport),
    });
    row.append(detailIcon("clock"), flightElement("strong", label), flightElement("p", description));
    return row;
  }

  function detailJourney(flight) {
    const section = flightElement("section", "", "detail-journey");
    const carrier = flightElement("p", "", "detail-carrier");
    carrier.append(logo(flight.airline), flightElement("strong", AIRLINES[flight.airline]));
    const route = flightElement("h3", "", "detail-route");
    route.append(flightElement("span", routeLabel(flight.from)), detailIcon("takeoff"),
      flightElement("span", flightText("To"), "visually-hidden"),
      flightElement("span", routeLabel(flight.to)));
    const summary = [dateLabel(flight.date, true), durationLabel(flight.minutes), stopLabel(flight)].join(" · ");
    section.append(carrier, route, flightElement("p", summary, "detail-journey-meta"));
    const segments = flightDetailTimeline(flight);
    segments.forEach((segment, index) => {
      section.append(detailSegment(flight, segment, index, segments.length));
      if (segment.connection !== null) section.append(detailLayover(segment));
    });
    return section;
  }

  function showFlightDetails(match, trigger) {
    detailsTrigger = trigger;
    detailsBody.replaceChildren(...match.itinerary.map(detailJourney));
    detailsDialog.showModal();
    detailsDialog.scrollTop = 0;
  }

  function fareName(fare) {
    if (fare.seatIncluded !== undefined) return `${flightText(fare.category)} · ${flightText(fare.detail)}`;
    return flightText(`{cabin} ${fare.detail}`, { cabin: flightText(fare.category) });
  }

  function fareTerms(fare) {
    return [
      ["Seat selection", flightText("With charges")],
      ["Carry-on Baggage", fare.cabinBaggage === null ? flightText("Unconfirmed") : flightText("{weight} kg / piece", {
        weight: fare.cabinBaggage,
      })],
      ["Flight changes", fare.changes ? flightText("From {amount}", { amount: money(fare.changes) }) : flightText("No change fee")],
      ["Refund", flightText(fare.refundable ? "Partially refundable" : "Non-refundable")],
      ["Cancellation", flightText("From {amount}", { amount: money(fare.cancellation) })],
    ];
  }

  function fareTermsTable(fare) {
    const terms = flightElement("dl", "", "fare-terms");
    for (const [label, value] of fareTerms(fare)) {
      const row = flightElement("div", "");
      row.append(flightElement("dt", flightText(label)), flightElement("dd", value));
      terms.append(row);
    }
    return terms;
  }

  function fareRuleSection(code, title, content, open = false) {
    const section = flightElement("details", "", "fare-rule");
    section.open = open;
    const body = flightElement("div", "", "fare-rule-body");
    body.append(typeof content === "string" ? flightElement("p", flightText(content)) : content);
    section.append(flightElement("summary", `${code}. ${flightText(title)}`), body);
    return section;
  }

  function showRules(match, trigger) {
    fareRulesTrigger = trigger;
    const routes = $("#fare-rules-routes");
    const dateFormat = new Intl.DateTimeFormat(flightLocale(), {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
    const emirates = usesEmiratesFareSelection(match, request);
    const buttons = match.itinerary.map((leg, index) => {
      const button = flightElement("button", "", "fare-rules-route");
      button.type = "button";
      button.setAttribute("aria-controls", "fare-rules-content");
      const direction = request.trip === "multi" ? flightText("Flight {number}", { number: index + 1 })
        : flightText(index === 0 ? "Outbound" : "Return");
      button.append(flightElement("span", direction),
        flightElement("strong", `${leg.from} – ${leg.to}`), flightElement("small", ""));
      button.addEventListener("click", () => selectRoute(index));
      return button;
    });

    function selectRoute(index) {
      const leg = match.itinerary[index];
      const date = $("#fare-rules-date");
      date.dateTime = flightDetailTimeline(leg)[0].departure.date;
      date.textContent = dateFormat.format(new Date(date.dateTime));
      $("#fare-rules-airline").textContent = `${AIRLINES[leg.airline]} (${leg.airline})`;
      buttons.forEach((button, buttonIndex) => {
        const selected = buttonIndex === index;
        button.setAttribute("aria-pressed", String(selected));
        button.lastElementChild.textContent = flightText(selected ? "Viewing rules"
          : request.trip === "multi" ? "View fare rules" : buttonIndex === 0 ? "View outbound rules" : "View return rules");
      });
      const fares = emirates ? new Map(match.plans.map(plan => [plan.legs[index].id, plan.legs[index]])).values()
        : match.plans;
      const penalties = document.createDocumentFragment();
      for (const fare of fares) {
        penalties.append(flightElement("h4", fareName(fare)), emirates ? emiratesFareTerms(fare) : fareTermsTable(fare));
      }
      const unavailable = "No details are available for this rule category.";
      $("#fare-rules-content").replaceChildren(
        fareRuleSection("VC", "Voluntary changes", "Voluntary change conditions may apply to reissue or revalidation. See Penalties for fare-specific fees and refund terms.", true),
        fareRuleSection("PE", "Penalties", penalties),
        fareRuleSection("RU", "Rule application", "These conditions apply to the selected route and the fare options shown under Penalties."),
        fareRuleSection("MN", "Min stay", unavailable),
        fareRuleSection("MX", "Max stay", unavailable),
        fareRuleSection("BO", "Blackouts", unavailable),
        fareRuleSection("DA", "Day/time", unavailable),
      );
    }

    routes.replaceChildren(...buttons);
    selectRoute(0);
    fareRulesDialog.showModal();
    fareRulesDialog.scrollTop = 0;
  }

  function fareBaggage(fare, match) {
    const allowances = flightElement("div", "", "fare-allowances");
    const directions = request.trip === "round" ? ["Outbound", "Return"] : request.trip === "multi"
      ? match.itinerary.map((_, index) => flightText("Flight {number}", { number: index + 1 })) : ["Outbound"];
    for (const directionLabel of directions) {
      const box = flightElement("div", "", "fare-allowance");
      const pieces = fare.cabinPieces;
      const message = pieces == null ? flightText("Carry-on baggage allowance unconfirmed")
        : flightText(pieces === 1 ? "{count} carry-on bag available" : "{count} carry-on bags available", { count: pieces });
      const graphic = flightElement("button", "", "luggage-mark");
      graphic.type = "button";
      graphic.setAttribute("aria-label", `${flightText(directionLabel)} · ${message}`);
      for (let index = 0; index < MAX_CARRY_ON_PIECES; index++) {
        const mark = flightElement("i", "", index < pieces ? "included" : "");
        mark.setAttribute("aria-hidden", "true");
        graphic.append(mark);
      }
      const show = () => showBaggagePopup(graphic, message);
      graphic.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") show(); });
      graphic.addEventListener("pointerleave", scheduleBaggageClose);
      graphic.addEventListener("focus", show);
      graphic.addEventListener("blur", () => { if (baggageAnchor === graphic) hideBaggagePopup(); });
      graphic.addEventListener("click", show);
      const label = flightElement("div", "", "fare-allowance-label");
      label.append(flightElement("small", flightText(directionLabel)),
        flightElement("strong", flightText("{weight}kg/adult", { weight: fare.baggage })));
      box.append(label, graphic);
      allowances.append(box);
    }
    return allowances;
  }

  function startBooking(match, fare) {
    if (Date.now() >= expiry) {
      showOfferExpiry();
      return;
    }
    const target = new URL(flightSearchUrl("flight-booking.html", request, expiry), location.href);
    target.searchParams.set("offer", match.id);
    target.searchParams.set("fare", fare.id);
    target.searchParams.set("resultPreferences", serializeResultPreferences());
    if (searchActivityId) target.searchParams.set("activity", searchActivityId);
    location.assign(target);
  }

  function emiratesFareTerms(fare) {
    const usd = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "USD", currencyDisplay: "code" });
    const miles = new Intl.NumberFormat(flightLocale());
    const fee = amount => amount ? usd.format(amount) : flightText("Complimentary");
    const benefits = [
      ["Seat selection", flightText(fare.seatIncluded ? "Complimentary" : "With charges")],
      ["Checked baggage", flightText("{weight} kg", { weight: fare.baggage })],
      ["Change fee", fee(fare.changes)],
      ["Refund fee", fee(fare.cancellation)],
      ["Skywards Miles", miles.format(fare.miles)],
    ];
    if (fare.category.startsWith("Economy")) {
      benefits.push(["Upgrade to Business", flightText(fare.detail === "Saver" ? "From check-in · {miles} miles" : "{miles} miles", {
        miles: miles.format(fare.upgradeMiles),
      })]);
    }
    const terms = flightElement("dl", "", "fare-terms emirates-fare-terms");
    for (const [label, value] of benefits) {
      const row = flightElement("div", "");
      row.append(flightElement("dt", flightText(label)), flightElement("dd", value));
      terms.append(row);
    }
    return terms;
  }

  function emiratesFareOptions(match) {
    const section = flightElement("section", "", "fare-options emirates-fare-options");
    const titleId = `fare-heading-${match.id}`;
    section.setAttribute("aria-labelledby", titleId);
    const outboundFares = new Map(match.plans.map(plan => [plan.legs[0].id, plan.legs[0]]));

    function renderStep(moveFocus = false) {
      const selected = outboundFares.get(selectedOutboundFareId);
      const leg = match.itinerary[selected ? 1 : 0];
      const route = flightText("{from} to {to}", {
        from: flightText(AIRPORTS[leg.from][0]), to: flightText(AIRPORTS[leg.to][0]),
      });
      const heading = flightElement("header", "", "emirates-fare-heading");
      const title = flightElement("h3", flightText(selected ? "Choose your return fare" : "Choose your outbound fare"));
      title.id = titleId;
      title.tabIndex = -1;
      heading.append(flightElement("p", route), title,
        flightElement("small", flightText("Sample fare benefits per person")));
      section.replaceChildren(heading);

      if (selected) {
        const summary = flightElement("div", "", "emirates-outbound-summary");
        const change = flightElement("button", flightText("Change outbound fare"), "result-link accent");
        change.type = "button";
        change.addEventListener("click", () => {
          selectedOutboundFareId = null;
          renderStep(true);
        });
        summary.append(flightElement("strong", flightText("Outbound · {fare} · {amount}", {
          fare: fareName(selected), amount: money(selected.price),
        })), change);
        section.append(summary);
      }
      const choices = selected
        ? match.plans.filter(plan => plan.legs[0].id === selected.id).map(plan => [plan.legs[1], plan])
        : [...outboundFares.values()].map(fare => [fare, null]);
      const cabins = new Map();
      for (const choice of choices) {
        const category = choice[0].category;
        if (!cabins.has(category)) cabins.set(category, []);
        cabins.get(category).push(choice);
      }
      const count = travelerCount(request.travelers);
      for (const [category, cabinChoices] of cabins) {
        const grid = flightElement("div", "", "emirates-fare-grid");
        if (cabins.size > 1) section.append(flightElement("h4", flightText(category), "emirates-fare-cabin"));
        grid.style.setProperty("--fare-columns", cabinChoices.length);
        for (const [index, [fare, combined]] of cabinChoices.entries()) {
          const card = flightElement("article", "", "emirates-fare-card");
          const label = flightElement("header", "", "emirates-fare-card-heading");
          label.append(flightElement("h4", flightText(fare.detail)), flightElement("strong", money(fare.price)),
            flightElement("small", flightText(count === 1 ? "For {count} traveler" : "For {count} travelers", { count })));
          const select = flightElement("button", flightText("Select"), "primary emirates-fare-select");
          select.type = "button";
          select.setAttribute("aria-label", flightText("Select {fare}", { fare: fareName(fare) }));
          select.addEventListener("click", () => {
            if (combined) startBooking(match, combined);
            else {
              selectedOutboundFareId = fare.id;
              renderStep(true);
            }
          });
          const terms = emiratesFareTerms(fare);
          if (index === 0) {
            grid.style.setProperty("--fare-benefits", terms.children.length);
            const labels = flightElement("div", "", "emirates-fare-labels");
            labels.setAttribute("aria-hidden", "true");
            labels.append(flightElement("span", flightText("Sample fare benefits per person")),
              ...Array.from(terms.querySelectorAll("dt"), term => flightElement("span", term.textContent)));
            grid.append(labels);
          }
          card.append(label, terms, select);
          grid.append(card);
        }
        section.append(grid);
      }
      if (moveFocus) {
        title.focus({ preventScroll: true });
        section.style.scrollMarginTop = `${$(".results-header").offsetHeight + 12}px`;
        section.scrollIntoView({ block: "start" });
      }
    }
    renderStep();
    return section;
  }

  function fareOptions(match) {
    if (usesEmiratesFareSelection(match, request)) return emiratesFareOptions(match);
    const section = flightElement("section", "", "fare-options");
    const title = flightElement("h3", flightText(match.plans.length === 1 ? "{count} Fare Option" : "{count} Fare Options", {
      count: match.plans.length,
    }) + ` · ${flightText(tripLabels[request.trip])}`);
    title.id = `fare-heading-${match.id}`;
    section.setAttribute("aria-labelledby", title.id);
    const header = flightElement("header", "", "fare-carousel-header");
    const arrows = flightElement("div", "", "fare-carousel-arrows");
    const previous = flightElement("button", "", "fare-previous");
    const next = flightElement("button", "", "fare-next");
    const track = flightElement("div", "", "fare-carousel-track");
    track.id = `fare-track-${match.id}`;
    track.tabIndex = 0;
    track.setAttribute("role", "group");
    track.setAttribute("aria-labelledby", title.id);
    enableMouseDrag(track);
    for (const [button, label, amount] of [[previous, "Previous fares", -1], [next, "Next fares", 1]]) {
      button.type = "button";
      button.setAttribute("aria-label", flightText(label));
      button.setAttribute("aria-controls", track.id);
      button.append(flightIcon("one-way", "ink-icon"));
      button.addEventListener("click", () => {
        const gap = Number.parseFloat(getComputedStyle(track).columnGap);
        const step = track.firstElementChild.getBoundingClientRect().width + gap;
        track.scrollBy({ left: amount * step });
      });
      arrows.append(button);
    }
    track.addEventListener("scroll", () => updateFareArrows(section), { passive: true });
    header.append(title, arrows);
    section.append(header, track);
    previous.disabled = true;
    next.disabled = match.plans.length < 2;
    const count = travelerCount(request.travelers);
    for (const fare of match.plans) {
      const option = flightElement("article", "", "fare-option");
      const summary = flightElement("header", "", "fare-option-header");
      const amount = flightElement("div", "", "fare-option-amount");
      amount.append(flightElement("h3", fareName(fare)), flightElement("strong", money(fare.price)),
        flightElement("small", flightText(count === 1 ? "{count} passenger" : "{count} passengers", { count })));
      const select = flightElement("button", flightText("Select"), "primary fare-select");
      select.type = "button";
      select.addEventListener("click", () => startBooking(match, fare));
      summary.append(amount, select);
      option.append(summary, fareBaggage(fare, match), fareTermsTable(fare));
      track.append(option);
    }
    return section;
  }

  function buildCard(match) {
    const card = flightElement("article", "", "result-flight");
    const body = flightElement("div", "", "result-flight-body");
    const legs = flightElement("div", "", "result-legs");
    const leadFare = match.plans.find(plan => plan.price === match.price) ?? match.plans[0];
    const showDetails = trigger => showFlightDetails(match, trigger);
    legs.append(...match.itinerary.map((flight, index) =>
      buildLeg(flight, leadFare.legs?.[index] ?? leadFare, match.fareType, showDetails)));
    const fare = flightElement("div", "", "result-fare");
    const amount = flightElement("div", "", "fare-amount");
    const singleFare = match.plans.length === 1 && !usesEmiratesFareSelection(match, request) ? match.plans[0] : null;
    const count = travelerCount(request.travelers);
    const priceLabel = singleFare
      ? flightText(count === 1 ? "For {count} traveler" : "For {count} travelers", { count })
      : flightText("From");
    const price = flightElement("strong", money(match.price), "price-accent");
    amount.append(flightElement("span", priceLabel, singleFare ? "visually-hidden" : "result-muted"), price);
    const toggle = flightElement("button", "", "primary result-fare-button");
    toggle.type = "button";
    let openOptions;
    if (singleFare) {
      toggle.textContent = flightText("Book now");
      toggle.addEventListener("click", () => startBooking(match, singleFare));
    } else {
      const toggleLabel = flightElement("span", "", "fare-toggle-label");
      toggleLabel.append(flightElement("span", flightText("View fares"), "fare-view-label"),
        flightElement("span", flightText("Hide fares"), "fare-hide-label"));
      toggle.append(toggleLabel);
      toggle.setAttribute("aria-expanded", "false");
      openOptions = () => {
        if (!card.querySelector(".fare-options")) {
          const options = fareOptions(match);
          options.id = `fare-options-${match.id}`;
          card.append(options);
          toggle.setAttribute("aria-controls", options.id);
        }
        setFareCardOpen(card, true);
      };
      toggle.addEventListener("click", () => {
        const previous = $("#flight-list .result-fare-button[aria-expanded=true]");
        const open = expandedFareId !== match.id;
        expandedFareId = open ? match.id : null;
        selectedOutboundFareId = null;
        const headerBottom = $(".results-header").getBoundingClientRect().bottom;
        const topBefore = toggle.getBoundingClientRect().top;
        if (previous && previous !== toggle) setFareCardOpen(previous.closest(".result-flight"), false);
        if (open && usesEmiratesFareSelection(match, request)) card.querySelector(".fare-options")?.remove();
        if (open) openOptions();
        else setFareCardOpen(card, false);
        if (open && topBefore >= headerBottom && topBefore < innerHeight && toggle.getBoundingClientRect().top < headerBottom) {
          toggle.scrollIntoView({ block: "center" });
        }
      });
    }
    const notes = flightElement("div", "", "result-notes");
    notes.append(flightElement("span", "1F"), flightElement("span", "NDC"));
    const links = flightElement("div", "", "result-footer-links");
    const rules = flightElement("button", flightText("Fare rules"), "result-link accent");
    const details = flightElement("button", flightText("Details"), "result-link accent");
    rules.type = details.type = "button";
    rules.setAttribute("aria-haspopup", "dialog");
    rules.setAttribute("aria-controls", "fare-rules-dialog");
    rules.addEventListener("click", () => showRules(match, rules));
    details.setAttribute("aria-label", flightText("View flight details"));
    details.setAttribute("aria-haspopup", "dialog");
    details.setAttribute("aria-controls", "flight-details-dialog");
    details.addEventListener("click", () => showDetails(details));
    links.append(rules, details);
    const booking = flightElement("div", "", "result-fare-booking");
    booking.append(amount, toggle);
    fare.append(notes, booking, links);
    body.append(legs, fare);
    card.append(body);
    if (openOptions && expandedFareId === match.id) openOptions();
    return card;
  }

  function setFareCardOpen(card, open) {
    const options = $(".fare-options", card);
    if (!open && baggageAnchor && card.contains(baggageAnchor)) hideBaggagePopup();
    $(".result-fare-button", card).setAttribute("aria-expanded", String(open));
    options.hidden = !open;
    if (open && options.isConnected) updateFareArrows(options);
  }

  function updateFareArrows(section) {
    const track = $(".fare-carousel-track", section);
    if (!track) return;
    $(".fare-previous", section).disabled = track.scrollLeft < 1;
    $(".fare-next", section).disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  }

  function updateVisibleFareArrows() {
    $$(".fare-options:not([hidden])").forEach(updateFareArrows);
  }

  function sortMatches(matches) {
    if (sort === "price") return matches.sort((first, second) => first.price - second.price);
    if (sort === "duration") return matches.sort((first, second) => first.duration - second.duration);
    if (!matches.length) return matches;

    const lowestPrice = Math.max(1, Math.min(...matches.map(match => match.price)));
    const shortestDuration = Math.max(1, Math.min(...matches.map(match => match.duration)));
    // Give the same weight to relative increases in fare and travel time.
    const score = match => match.price / lowestPrice + match.duration / shortestDuration;
    return matches.sort((first, second) => score(first) - score(second) || first.price - second.price);
  }

  function renderList() {
    hideBaggagePopup();
    const matches = sortMatches(visibleMatches(request));
    resultAirlines = new Set(matches.map(match => match.code));
    renderFilters();
    $("#result-count").textContent = flightText(matches.length === 1 ? "{count} Available Flight" : "{count} Available Flights", { count: matches.length });
    const list = $("#flight-list");
    list.replaceChildren(...matches.map(buildCard));
    updateVisibleFareArrows();
    if (!matches.length) list.append(flightElement("p", flightText("No sample flights match the selected filters."), "result-empty"));
    for (const button of $$("[data-sort]")) button.setAttribute("aria-pressed", String(button.dataset.sort === sort));
    if (submittedSearch && !searchActivityId) {
      searchActivityId = recordSearchActivity(original, matches.length);
      history.replaceState({ ...history.state, searchActivityId }, "");
    }
    submittedSearch = null;
  }

  function render() {
    renderHeading();
    renderFareCalendar();
    renderAdvancedFilters();
    renderList();
    renderTimer();
  }

  window.addEventListener("resize", updateVisibleFareArrows);
  const fareTable = $("#fare-calendar-table");
  function highlightHoveredFare(button) {
    for (const cell of $$(".fare-calendar-axis-preview", fareTable)) cell.classList.remove("fare-calendar-axis-preview");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    const cell = button.closest("td");
    const row = cell.parentElement;
    fareTable.tHead.rows[0].cells[cell.cellIndex].classList.add("fare-calendar-axis-preview");
    for (const item of row.cells) item.classList.add("fare-calendar-axis-preview");
    for (const item of fareTable.tBodies[0].rows) item.cells[cell.cellIndex].classList.add("fare-calendar-axis-preview");
  }
  fareTable.addEventListener("pointerover", event => {
    if (event.pointerType === "touch") return;
    const button = event.target.closest(".fare-calendar-fare");
    if (button && button.contains(event.relatedTarget)) return;
    highlightHoveredFare(button);
  });
  fareTable.addEventListener("pointerleave", () => highlightHoveredFare(null));

  fareCalendar.addEventListener("toggle", () => {
    if (fareCalendar.open) renderFareCalendar();
  });
  for (const [id, axis, days] of [
    ["earlier-dates", "departure", -1], ["later-dates", "departure", 1],
    ["earlier-returns", "return", -1], ["later-returns", "return", 1],
  ]) {
    $(`#${id}`).addEventListener("click", () => {
      fareCalendarWindow[axis] = shiftFlightDate(fareCalendarWindow[axis], days);
      renderFareCalendar();
    });
  }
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
  const smartForm = $("#smart-filter-form");
  const smartQuery = $("#smart-filter-query");
  const smartSubmit = $("button[type=submit]", smartForm);
  const smartStatus = $("#smart-filter-status");
  let smartFeedback = "";

  function setSmartFeedback(message = "") {
    smartFeedback = message;
    smartStatus.textContent = flightText(message);
  }

  smartQuery.addEventListener("input", () => {
    smartSubmit.disabled = !smartQuery.value.trim();
    setSmartFeedback();
  });
  smartForm.addEventListener("submit", event => {
    event.preventDefault();
    const { values, airlines } = parseSmartFlightFilters(smartQuery.value, $("#currency-button").textContent.trim());
    if (!Object.keys(values).length && !airlines.length) {
      setSmartFeedback("Try a budget, number of stops, airline, or baggage allowance.");
      return;
    }
    const { budget, ...otherFilters } = values;
    Object.assign(filters, otherFilters);
    if (budget !== undefined) filters.budget = { min: null, max: budget };
    if (airlines.length) request.airlines = airlines;
    updateResultFilters();
    setSmartFeedback("Filters applied. Check your selections below.");
  });
  $("#smart-filter-help").addEventListener("click", () => resultDialog("Smart Filters", () =>
    flightElement("p", flightText("Smart Filters reads common requests for price limits, stops, airlines, baggage, and refundable fares. Review and adjust the selections with the filters below."))));

  $("#clear-filters").addEventListener("click", () => {
    request.airlines = [];
    filters = emptyFilters();
    request.directOnly = false;
    $("#find-airline").value = "";
    smartQuery.value = "";
    smartSubmit.disabled = true;
    setSmartFeedback();
    setSearchUrl();
    render();
    const airlineSearch = $("#find-airline");
    (airlineSearch.getClientRects().length ? airlineSearch : $("#toggle-result-filters")).focus({ preventScroll: true });
  });
  for (const button of $$("[data-sort]")) {
    button.addEventListener("click", () => {
      sort = button.dataset.sort;
      renderList();
    });
  }

  const modifyButton = $("#modify-search");
  const modifyDialog = $("#modify-search-dialog");
  const pickerHome = picker.panel.parentElement;
  const toolbar = $(".results-header .toolbar");
  const toolbarHome = toolbar.parentElement;
  const modifyTopbar = $(".modify-search-topbar", modifyDialog);
  const searchEditor = mountFlightSearchForm($("#flight-search"), picker, {
    initialSearch: request,
    onSubmit(search) {
      saveFlightHistory(search);
      location.assign(flightSearchUrl("flight-loading.html", search));
    },
  });
  modifyButton.addEventListener("click", () => {
    picker.close();
    searchEditor.setSearch(request);
    modifyTopbar.append(toolbar);
    modifyDialog.append(picker.panel);
    modifyDialog.showModal();
    modifyDialog.scrollTop = 0;
  });
  modifyDialog.addEventListener("click", event => {
    if (event.target === modifyDialog && event.clientY >= modifyDialog.getBoundingClientRect().bottom) {
      modifyDialog.close();
    }
  });
  modifyDialog.addEventListener("close", () => {
    if (modifyDialog.open) return;
    picker.close();
    toolbarHome.append(toolbar);
    pickerHome.append(picker.panel);
    modifyButton.focus({ preventScroll: true });
  });
  modifyDialog.addEventListener("scroll", () => picker.position(), { passive: true });

  const resultFilters = $(".result-filters");
  const resultsHeader = $(".results-header");
  const stickyFiltersLayout = matchMedia("(min-width: 701px)");
  let lastScroll = Math.max(0, window.scrollY);
  let lastFilterTop = resultFilters.getBoundingClientRect().top;
  let headerEdge = 0;
  let bottomEdge = 0;

  function positionStickyFilters() {
    const currentScroll = Math.max(0, window.scrollY);
    if (stickyFiltersLayout.matches) {
      // Move with the page after a reversal, then stop at the opposite edge.
      const top = Math.min(headerEdge, Math.max(bottomEdge, lastFilterTop + lastScroll - currentScroll));
      resultFilters.style.setProperty("--result-filters-top", `${top}px`);
    }
    lastFilterTop = resultFilters.getBoundingClientRect().top;
    lastScroll = currentScroll;
  }

  function measureStickyFilters() {
    const pinnedToBottom = bottomEdge < headerEdge && Math.abs(lastFilterTop - bottomEdge) < 1;
    headerEdge = resultsHeader.getBoundingClientRect().height + 32;
    bottomEdge = Math.min(headerEdge, window.innerHeight - resultFilters.getBoundingClientRect().height);
    if (pinnedToBottom) lastFilterTop = bottomEdge;
    positionStickyFilters();
  }

  const stickyFiltersObserver = new ResizeObserver(measureStickyFilters);
  stickyFiltersObserver.observe(resultFilters);
  stickyFiltersObserver.observe(resultsHeader);
  window.addEventListener("resize", measureStickyFilters);
  window.addEventListener("scroll", positionStickyFilters, { passive: true });

  buildAdvancedFilters();
  setupFlightWorkspace(picker, {
    title: "Flight Result | Popular Travels & Tours",
    onLanguageChange(format) {
      money = format;
      searchEditor.translate();
      $("#find-airline").placeholder = flightText("Search airlines...");
      smartQuery.placeholder = flightText("What are you looking for? Try something like: I want to see flights with no layover under $300.");
      setSmartFeedback(smartFeedback);
      render();
    },
    onCurrencyChange(format) {
      money = format;
      renderFareCalendar();
      renderAdvancedFilters();
      renderList();
    },
  });
  setSearchUrl();
  window.addEventListener("pageshow", renderTimer);
  setInterval(renderTimer, 1000);
})();
