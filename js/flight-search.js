"use strict";

const FLIGHT_HISTORY_KEY = "popular.flight-search.history.v1";

function readFlightHistory(fallback = INITIAL_HISTORY) {
  return readPreference(FLIGHT_HISTORY_KEY, fallback).map(({ airline, ...item }) => ({
    ...item,
    travelers: normalizeFlightTravelers(item.travelers) ?? { ...DEFAULT_SEARCH.travelers },
    airlines: (item.airlines ?? (airline ? [airline] : [])).filter(code => Object.hasOwn(AIRLINES, code)),
    directOnly: item.directOnly ?? DEFAULT_SEARCH.directOnly,
  }));
}
function saveFlightHistory({ childDetailsId, ...request }) {
  const key = JSON.stringify(request);
  const previous = readFlightHistory().filter(item => JSON.stringify(item) !== key);
  savePreference(FLIGHT_HISTORY_KEY, [request, ...previous].slice(0, 4));
}

// Reopening a past search keeps its trip length but moves it to start tomorrow.
function upcomingFlightSearch(item) {
  if (item.legs[0].date >= flightToday()) return item;
  const days = daysBetween(item.legs[0].date, flightTomorrow());
  const { displayEnd, ...search } = item;
  return {
    ...search,
    legs: item.legs.map(leg => ({ ...leg, date: shiftDate(leg.date, days) })),
    returnDate: item.returnDate ? shiftDate(item.returnDate, days) : item.returnDate,
  };
}

function newFlightSearchDraft(trip = DEFAULT_SEARCH.trip) {
  const draft = structuredClone(DEFAULT_SEARCH);
  draft.trip = trip;
  draft.legs = [{ from: "FCO", to: "DAC", date: flightToday() }];
  draft.returnDate = "";
  draft.flexible = false;
  draft.travelers.adults = 1;
  return draft;
}

function mountFlightSearchForm(form, picker, { initialSearch, onSubmit }) {
  const $ = (selector, root = form) => root.querySelector(selector);
  const $$ = (selector, root = form) => [...root.querySelectorAll(selector)];
  const controls = form.elements;
  const legActions = $("#multi-city-actions");
  const addFlight = $("#add-flight");
  const removeFlight = $("#remove-flight");
  const travelerButton = $("#travelers");
  const childAgeWarning = $("#child-age-warning");
  let search = structuredClone(initialSearch);
  let childAges = readFlightChildAges(search);
  let automaticReturn = !search.returnDate;
  let currentError = ["", {}];

  function localDate(value) {
    return new Date(`${value}T12:00:00`);
  }

  function airportName(code) {
    return `${code} · ${AIRPORTS[code][2]}`;
  }

  function travelerLabel(travelers) {
    const count = travelerCount(travelers);
    return flightText(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
  }

  function openFlightDate(field, index) {
    const returning = field.dataset.date === "return";
    const roundTrip = search.trip === "round";
    const today = FlightSearchPicker.dateKey(new Date());
    if (roundTrip) {
      picker.calendar(field, {
        title: flightText("Select travel dates"),
        twoMonths: true,
        selectReturn: returning,
        showRangePrompt: false,
        value: returning ? search.returnDate : search.legs[0].date,
        start: search.legs[0].date,
        end: search.returnDate,
        min: today,
        onRangeStart(departure) {
          search.legs[0].date = departure;
          syncRoundTripReturn();
          renderDates();
          showError();
          picker.moveTo($("#return-field"));
        },
        onRangeSelect(departure, returnDate) {
          search.legs[0].date = departure;
          search.returnDate = returnDate;
          automaticReturn = false;
          renderDates();
          showError();
          picker.close(true);
        },
      });
      return;
    }
    const preceding = returning ? search.legs[0].date : search.legs.slice(0, index).findLast(flight => flight.date)?.date;
    picker.calendar(field, {
      title: flightText(returning ? "Select return date" : "Select departure date"),
      twoMonths: true,
      value: returning ? "" : search.legs[index].date,
      min: preceding && preceding > today ? preceding : today,
      onSelect(date) {
        if (returning) {
          search.returnDate = date;
          automaticReturn = false;
          search.trip = "round";
          renderTrip();
        } else {
          search.legs[index].date = date;
          syncRoundTripReturn();
          if (search.trip === "multi") {
            for (const following of search.legs.slice(index + 1)) {
              if (following.date < date) following.date = "";
            }
          }
        }
        renderDates();
        showError();
        picker.close(true);
        if (returning) return;
        if (search.trip === "multi" && index + 1 < search.legs.length) {
          advanceTo(legSelector("airport", "from", index + 1));
        } else {
          advanceTo("#travelers");
        }
      },
    });
  }

  function renderDates() {
    for (const field of $$("[data-date]", form)) {
      const index = Number(field.dataset.leg || 0);
      const date = field.dataset.date === "return"
        ? (search.trip === "round" ? search.returnDate : "")
        : search.legs[index].date;
      const dateLabel = date ? localDate(date).toLocaleDateString(flightLocale(), { day: "numeric", month: "short" }) : "";
      $("strong", field).textContent = date ? `${dateLabel} ’${date.slice(2, 4)}` : flightText("Select date");
      field.classList.toggle("empty-field", !date);
      $("small", field).textContent = date ? localDate(date).toLocaleDateString(flightLocale(), { weekday: "long" }) : "";
    }
  }

  function renderAirports() {
    for (const button of $$("[data-airport]", form)) {
      const index = Number(button.dataset.leg || 0);
      const code = search.legs[index][button.dataset.airport];
      button.classList.toggle("empty-field", !code);
      $("strong", button).textContent = code ? airportName(code) : flightText("Select a city");
      const details = $("small", button);
      if (details) {
        if (code) {
          const [city, country, , countryCode] = AIRPORTS[code];
          details.textContent = `${flightText(city)}, ${flightCountry(country, countryCode)}`;
        } else {
          details.textContent = flightText("Click to choose an airport");
        }
      }
    }
  }

  function renderTravelers() {
    const button = travelerButton;
    $("strong", button).textContent = travelerLabel(search.travelers);
    const groups = [
      ["adults", "{count} adult", "{count} adults"],
      ["children", "{count} child", "{count} children"],
      ["infants", "{count} infant", "{count} infants"],
    ];
    $("small", button).textContent = groups.flatMap(([key, single, plural]) => {
      const count = search.travelers[key];
      return count ? [flightText(count === 1 ? single : plural, { count })] : [];
    }).join(" · ");
    const cabin = $("#cabin-select");
    const label = flightText(search.travelers.cabin);
    $("span", cabin).textContent = label;
    cabin.setAttribute("aria-label", flightText("Cabin class, {label}", { label }));
    renderChildAgeWarning();
  }

  function childrenNeedingAges() {
    const children = [];
    for (let index = 0; index < search.travelers.children; index++) {
      if (!FLIGHT_CHILD_AGES.includes(childAges[index])) children.push(index + 1);
    }
    return children;
  }

  function renderChildAgeWarning() {
    const children = childrenNeedingAges();
    const names = new Intl.ListFormat(flightLocale()).format(
      children.map(number => flightText("Child {number}", { number })),
    );
    const message = names ? flightText("Select the age for {children} before searching.", { children: names }) : "";
    if (childAgeWarning.textContent !== message) childAgeWarning.textContent = message;
    if (message) travelerButton.setAttribute("aria-describedby", childAgeWarning.id);
    else travelerButton.removeAttribute("aria-describedby");
    return children.length > 0;
  }

  function showError(message = "", values = {}) {
    currentError = [message, values];
    const error = $("#search-error");
    error.textContent = flightText(message, values);
    error.hidden = !message;
  }

  function renderAirlineLabel() {
    const [first, ...others] = search.airlines;
    const label = first
      ? (others.length ? flightText("{count} airlines selected", { count: search.airlines.length }) : AIRLINES[first])
      : flightText("All Airlines");
    const button = $("#airline-select");
    $("span", button).textContent = label;
    button.setAttribute("aria-label", flightText("Airline preference, {label}", { label }));
  }

  function renderForm() {
    controls.flexible.checked = search.flexible;
    controls.directOnly.checked = search.directOnly;
    renderTrip();
    renderTravelers();
    renderAirlineLabel();
  }

  function syncRoundTripReturn() {
    const departure = search.legs[0].date;
    if (search.trip !== "round" || (!automaticReturn && search.returnDate >= departure)) return;
    const date = localDate(departure);
    date.setDate(date.getDate() + 5);
    search.returnDate = FlightSearchPicker.dateKey(date);
    automaticReturn = true;
  }

  function renderTrip() {
    syncRoundTripReturn();
    const multiCity = search.trip === "multi";
    controls.trip.value = search.trip;
    $("#search-fields").dataset.trip = search.trip;
    $("#return-field").hidden = multiCity;
    $("#date-separator").hidden = multiCity;
    $("#multi-city").hidden = !multiCity;
    if (multiCity && search.legs.length === 1) appendLeg();
    renderAdditionalFlights();
    renderAirports();
    renderDates();
  }

  function appendLeg() {
    search.legs.push({ from: "", to: "", date: "" });
  }

  function renderAdditionalFlights() {
    const container = $("#additional-flights");
    container.replaceChildren();
    if (search.trip !== "multi") {
      $("#multi-city").append(legActions);
      return;
    }

    search.legs.slice(1).forEach((_, offset) => {
      const index = offset + 1;
      const row = flightElement("div", "", "leg-row");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", flightText("Flight {number}", { number: index + 1 }));

      const airports = flightElement("div", "", "airport-pair");
      const from = legTrigger(index, "From");
      from.dataset.airport = "from";
      const swap = flightElement("button", "", "swap");
      swap.type = "button";
      swap.dataset.leg = index;
      swap.setAttribute("aria-label", flightText("Swap airports for flight {number}", { number: index + 1 }));
      swap.append(flightIcon("swap"));
      const to = legTrigger(index, "To");
      to.dataset.airport = "to";
      airports.append(from, swap, to);

      const dates = flightElement("div", "", "date-pair");
      const date = legTrigger(index, "Departure");
      date.classList.add("date-field");
      date.dataset.date = "departure";
      dates.append(date);
      row.append(airports, dates);
      container.append(row);
    });
    container.lastElementChild.append(legActions);
    addFlight.disabled = search.legs.length >= 5;
    removeFlight.disabled = search.legs.length <= 2;
  }

  function legTrigger(index, label) {
    const button = flightElement("button", "", "search-field leg-field");
    button.type = "button";
    button.dataset.leg = index;
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", "search-picker");
    button.setAttribute("aria-expanded", "false");
    button.append(flightElement("span", flightText(label), "field-label"), flightElement("strong", ""), flightElement("small", ""));
    return button;
  }

  function advanceTo(selector) {
    const next = $(selector, form);
    if (!next) return;
    const bounds = next.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > document.documentElement.clientHeight) {
      next.scrollIntoView({ block: "center" });
    }
    openPicker(next);
  }

  function legSelector(field, value, index) {
    const leg = index ? `[data-leg="${index}"]` : ":not([data-leg])";
    return `[data-${field}="${value}"]${leg}`;
  }

  function openPicker(button, { focusInvalid = false } = {}) {
    const index = Number(button.dataset.leg || 0);
    const leg = search.legs[index];

    if (button.dataset.airport) {
      const key = button.dataset.airport;
      const from = key === "from";
      picker.airports(button, {
        title: flightText(from ? "Select departure airport" : "Select destination airport"),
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
      openFlightDate(button, index);
      return;
    }

    if (button.id === "cabin-select") {
      const options = FLIGHT_CABINS.map(value => ({ value, label: flightText(value) }));
      picker.preferences(button, flightText("Cabin class"), options, search.travelers.cabin, cabin => {
        search.travelers.cabin = cabin;
        renderTravelers();
        showError();
        picker.close(true);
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

    picker.travelers(button, search.travelers, childAges, (travelers, ages) => {
      search.travelers = travelers;
      childAges = ages;
      renderTravelers();
      showError();
      picker.close(true);
    }, { focusInvalid });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const request = structuredClone(search);
    delete request.displayEnd;
    delete request.exactDates;
    if (request.trip !== "multi") request.legs = request.legs.slice(0, 1);
    if (request.trip !== "round") request.returnDate = "";
    request.flexible = controls.flexible.checked;
    request.directOnly = controls.directOnly.checked;
    const missingAirport = request.legs.findIndex(leg => !leg.from || !leg.to);
    if (missingAirport !== -1) {
      const { from } = request.legs[missingAirport];
      showError("Choose departure and destination airports for flight {number}.", { number: missingAirport + 1 });
      $(legSelector("airport", from ? "to" : "from", missingAirport)).focus();
      return;
    }
    const duplicate = request.legs.findIndex(leg => leg.from === leg.to);
    if (duplicate !== -1) {
      showError("Choose different departure and destination airports for flight {number}.", { number: duplicate + 1 });
      $$(`[data-airport="to"]`, form)[duplicate].focus();
      return;
    }
    const today = FlightSearchPicker.dateKey(new Date());
    const invalidDate = request.legs.findIndex((leg, index) => !leg.date || leg.date < today || leg.date < (request.legs[index - 1]?.date ?? ""));
    if (invalidDate !== -1) {
      showError("Choose a valid departure date for flight {number}.", { number: invalidDate + 1 });
      $(legSelector("date", "departure", invalidDate)).focus();
      return;
    }
    if (request.trip === "round" && (!request.returnDate || request.returnDate < request.legs[0].date)) {
      showError("Choose a return date on or after departure.");
      $("#return-field").focus();
      return;
    }
    if (renderChildAgeWarning()) {
      showError();
      openPicker(travelerButton, { focusInvalid: true });
      return;
    }
    delete request.childDetailsId;
    delete request.childAges;
    if (request.travelers.children) request.childAges = [...childAges];
    picker.close();
    showError();
    onSubmit(request);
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
    search = newFlightSearchDraft(search.trip);
    childAges = [];
    automaticReturn = true;
    renderForm();
    showError();
  });

  form.addEventListener("click", event => {
    const button = event.target.closest(".swap, [data-airport], [data-date], #travelers, #cabin-select, #airline-select");
    if (!button) return;
    if (button.classList.contains("swap")) {
      const leg = search.legs[Number(button.dataset.leg || 0)];
      picker.close();
      [leg.from, leg.to] = [leg.to, leg.from];
      renderAirports();
      showError();
    } else if (button === picker.anchor) {
      picker.close(true);
    } else {
      openPicker(button);
    }
  });

  function updateLegRows() {
    renderAdditionalFlights();
    renderAirports();
    renderDates();
    showError();
  }

  addFlight.addEventListener("click", () => {
    picker.close();
    appendLeg();
    updateLegRows();
    (addFlight.disabled ? removeFlight : addFlight).focus();
  });

  removeFlight.addEventListener("click", () => {
    picker.close();
    search.legs.pop();
    updateLegRows();
    (removeFlight.disabled ? addFlight : removeFlight).focus();
  });

  renderForm();
  return {
    setSearch(request) {
      search = structuredClone(request);
      childAges = readFlightChildAges(search);
      automaticReturn = !search.returnDate;
      renderForm();
      showError();
    },
    translate() {
      renderAdditionalFlights();
      renderAirports();
      renderDates();
      renderTravelers();
      renderAirlineLabel();
      showError(...currentError);
    },
  };
}

function recentFlightSearchCard(item, { restoreSearch, targetPage = "flight-search.html" } = {}) {
  function historyDate(value) {
    return new Date(`${value}T12:00:00`).toLocaleDateString(flightLocale(), { day: "2-digit", month: "short" });
  }

  const first = item.legs[0];
  const last = item.legs.at(-1);
  const multiCity = item.trip === "multi";
  const end = item.displayEnd || (item.trip === "round" ? item.returnDate : multiCity ? last.date : "");
  const card = flightElement(restoreSearch ? "button" : "a", "", "history-card");
  if (restoreSearch) {
    card.type = "button";
    card.addEventListener("click", () => restoreSearch(upcomingFlightSearch(item)));
  } else {
    card.href = flightSearchUrl(targetPage, upcomingFlightSearch(item));
  }
  const route = flightElement("span", "", "history-route");
  if (multiCity) {
    route.classList.add("history-route-multi");
    route.append(...item.legs.map(({ from, to }) => flightElement("span", `${from} → ${to}`)));
  } else {
    const mode = item.trip === "round" ? "round-trip" : "one-way";
    route.textContent = first.from;
    route.append(flightIcon(mode, "ink-icon"), document.createTextNode(last.to));
  }
  const dates = end ? `${historyDate(first.date)} – ${historyDate(end)}` : historyDate(first.date);
  const count = travelerCount(item.travelers);
  const travelers = flightText(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
  card.append(
    flightElement("strong", flightText(multiCity ? "Multi-city" : AIRPORTS[last.to][0])),
    flightIcon("open", "open-icon ink-icon"),
    route,
    flightElement("small", `${dates} · ${travelers.toLowerCase()}`),
  );
  return card;
}

function mountRecentFlightSearches(section, restoreSearch) {
  const heading = section.querySelector("h2");
  const container = section.querySelector(".history");
  const empty = section.querySelector(".history-empty");
  const clear = section.querySelector(".text-link");

  function render() {
    const history = readFlightHistory();
    container.replaceChildren(...history.map(item => recentFlightSearchCard(item, { restoreSearch })));
    empty.hidden = history.length > 0;
    clear.hidden = history.length === 0;
  }

  clear.addEventListener("click", () => {
    savePreference(FLIGHT_HISTORY_KEY, []);
    render();
    heading.tabIndex = -1;
    heading.focus();
  });
  window.addEventListener("storage", event => {
    if (event.key === FLIGHT_HISTORY_KEY || event.key === null) render();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  return render;
}

(() => {
  const historyList = document.querySelector("#history");
  if (!historyList) return;

  const $ = selector => document.querySelector(selector);
  const picker = new FlightSearchPicker($("#search-picker"), AIRPORTS);
  const initialSearch = readFlightSearch(newFlightSearchDraft());
  const previewAirlines = new URLSearchParams(location.search).get("preview") === "airlines";
  const searchForm = mountFlightSearchForm($("#flight-search"), picker, {
    initialSearch,
    onSubmit(request) {
      saveFlightHistory(request);
      renderHistory();
      location.assign(flightSearchUrl("flight-loading.html", request));
    },
  });
  const renderHistory = mountRecentFlightSearches(historyList.closest(".recent"), item => {
    searchForm.setSearch(item);
    $("[data-airport='from']").focus();
  });

  setupFlightWorkspace(picker, {
    title: "Flight Search | Popular Travels & Tours",
    onLanguageChange() {
      searchForm.translate();
      renderHistory();
    },
  });
  if (previewAirlines) $("#airline-select").click();
})();
