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

function newFlightSearchDraft() {
  const draft = structuredClone(DEFAULT_SEARCH);
  draft.legs = [{ from: "FCO", to: "DAC", date: FlightSearchPicker.dateKey(new Date()) }];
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
  const childBirthWarning = $("#child-birth-warning");
  let search = structuredClone(initialSearch);
  let childBirthDates = readFlightChildBirthDates(search);
  let automaticReturn = !search.returnDate;
  let currentError = ["", {}];
  const dateFields = new WeakMap();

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

  function dateInputFor(field) {
    if (dateFields.has(field)) return dateFields.get(field);
    const index = Number(field.dataset.leg || 0);
    const returning = field.dataset.date === "return";
    const title = returning ? "Return" : "Departure";
    const input = flightElement("input", "", "search-date-input");
    const display = flightElement("span", "", "search-date-display");
    display.setAttribute("aria-hidden", "true");
    const entry = flightElement("span", "", "search-date-entry");
    entry.append(input, display);
    $("small", field).before(entry);
    const control = picker.dateField(input, entry, {
      title,
      calendarOptions() {
        const today = FlightSearchPicker.dateKey(new Date());
        const preceding = returning ? search.legs[0].date : search.legs.slice(0, index).findLast(flight => flight.date)?.date;
        const roundTrip = search.trip === "round";
        return {
          title: flightText(returning ? "Select return date" : "Select departure date"),
          min: preceding && preceding > today ? preceding : today,
          start: roundTrip ? search.legs[0].date : "",
          end: roundTrip ? search.returnDate : "",
        };
      },
      onDate(date) {
        if (!date) return;
        if (returning) {
          const wasOneWay = search.trip === "one";
          search.returnDate = date;
          automaticReturn = false;
          search.trip = "round";
          if (wasOneWay) renderTrip();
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
      },
      onPick() {
        if (returning) return;
        if (search.trip === "round") {
          focusDate("#return-field");
        } else if (search.trip === "multi" && index + 1 < search.legs.length) {
          advanceTo(legSelector("airport", "from", index + 1));
        } else {
          advanceTo("#travelers");
        }
      },
    });
    const dateField = { control, input, display, renderedDate: null };
    dateFields.set(field, dateField);
    return dateField;
  }

  function renderDates(reset = false) {
    for (const field of $$("[data-date]", form)) {
      const index = Number(field.dataset.leg || 0);
      const returning = field.dataset.date === "return";
      const optional = returning && search.trip !== "round";
      const date = returning ? (optional ? "" : search.returnDate) : search.legs[index].date;
      const dateField = dateInputFor(field);
      const { input, control, display } = dateField;
      input.required = !optional;
      input.setAttribute("aria-label", flightText(returning ? "Return" : "Departure"));
      control.translate();
      if (reset || (date !== dateField.renderedDate && document.activeElement !== input)) control.write(date);
      dateField.renderedDate = date;
      const dateLabel = date ? localDate(date).toLocaleDateString(flightLocale(), { day: "numeric", month: "short" }) : "";
      display.textContent = date ? `${dateLabel} ’${date.slice(2, 4)}` : "";
      field.classList.toggle("empty-field", !date);
      $("small", field).textContent = date ? localDate(date).toLocaleDateString(flightLocale(), { weekday: "long" }) : "";
    }
    renderChildBirthWarning();
  }

  function focusDate(selector) {
    dateInputFor($(selector)).input.focus();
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
    renderChildBirthWarning();
  }

  function lastFlightDate() {
    if (search.trip === "round") return search.returnDate;
    if (search.trip === "multi") return search.legs.findLast(leg => leg.date)?.date;
    return search.legs[0].date;
  }

  function childrenNeedingBirthDates() {
    const children = [];
    const lastDate = lastFlightDate();
    for (let index = 0; index < search.travelers.children; index++) {
      if (!isFlightChildBirthDate(childBirthDates[index], search.legs[0].date, lastDate)) children.push(index + 1);
    }
    return children;
  }

  function renderChildBirthWarning() {
    const children = childrenNeedingBirthDates();
    const names = new Intl.ListFormat(flightLocale()).format(
      children.map(number => flightText("Child {number}", { number })),
    );
    const message = names ? flightText("Check the date of birth for {children} before searching.", { children: names }) : "";
    if (childBirthWarning.textContent !== message) childBirthWarning.textContent = message;
    if (message) travelerButton.setAttribute("aria-describedby", childBirthWarning.id);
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
    renderTrip(true);
    renderTravelers();
    renderAirlineLabel();
  }

  function syncRoundTripReturn() {
    const departure = search.legs[0].date;
    if (search.trip !== "round" || (!automaticReturn && search.returnDate >= departure)) return;
    const date = localDate(departure);
    date.setDate(date.getDate() + 7);
    search.returnDate = FlightSearchPicker.dateKey(date);
    automaticReturn = true;
  }

  function renderTrip(resetDates = false) {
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
    renderDates(resetDates);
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
      const date = flightElement("div", "", "search-field date-field leg-field");
      date.dataset.leg = index;
      date.dataset.date = "departure";
      date.append(flightElement("span", flightText("Departure"), "field-label"), flightElement("small", ""));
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
          if (from) advanceTo(legSelector("airport", "to", index));
          else {
            picker.close();
            focusDate(legSelector("date", "departure", index));
          }
        },
      });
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

    picker.travelers(button, search.travelers, childBirthDates, search.legs[0].date, (travelers, dates) => {
      search.travelers = travelers;
      childBirthDates = dates;
      renderTravelers();
      showError();
      picker.close(true);
    }, { focusInvalid, lastDate: lastFlightDate(), trip: search.trip });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const request = structuredClone(search);
    delete request.displayEnd;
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
    const invalidDate = request.legs.findIndex((leg, index) => !leg.date || leg.date < (request.legs[index - 1]?.date ?? ""));
    if (invalidDate !== -1) {
      showError("Choose a valid departure date for flight {number}.", { number: invalidDate + 1 });
      focusDate(legSelector("date", "departure", invalidDate));
      return;
    }
    if (request.trip === "round" && (!request.returnDate || request.returnDate < request.legs[0].date)) {
      showError("Choose a return date on or after departure.");
      focusDate("#return-field");
      return;
    }
    if (renderChildBirthWarning()) {
      showError();
      openPicker(travelerButton, { focusInvalid: true });
      return;
    }
    request.childDetailsId = saveFlightChildBirthDates(childBirthDates);
    picker.close();
    showError();
    onSubmit(request);
  });

  form.addEventListener("change", event => {
    showError();
    if (event.target.name === "trip") {
      picker.close();
      search.trip = controls.trip.value;
      renderTrip(true);
    }
  });

  form.addEventListener("reset", event => {
    event.preventDefault();
    picker.close();
    search = newFlightSearchDraft();
    childBirthDates = [];
    automaticReturn = true;
    renderForm();
    showError();
  });

  form.addEventListener("click", event => {
    const button = event.target.closest(".swap, [data-airport], #travelers, #cabin-select, #airline-select");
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
      childBirthDates = readFlightChildBirthDates(search);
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

function mountRecentFlightSearches(section, restoreSearch) {
  const heading = section.querySelector("h2");
  const container = section.querySelector(".history");
  const empty = section.querySelector(".history-empty");
  const clear = section.querySelector(".text-link");

  function historyDate(value) {
    return new Date(`${value}T12:00:00`).toLocaleDateString(flightLocale(), { day: "2-digit", month: "short" });
  }

  function render() {
    const history = readFlightHistory();
    container.replaceChildren();
    empty.hidden = history.length > 0;
    clear.hidden = history.length === 0;

    for (const item of history) {
      const first = item.legs[0];
      const last = item.legs.at(-1);
      const end = item.displayEnd || (item.trip === "round" ? item.returnDate : item.trip === "multi" ? last.date : "");
      const mode = item.trip === "round" ? "round-trip" : "one-way";
      const card = flightElement(restoreSearch ? "button" : "a", "", "history-card");
      if (restoreSearch) {
        card.type = "button";
        card.addEventListener("click", () => restoreSearch(item));
      } else card.href = flightSearchUrl("flight-search.html", item);
      const route = flightElement("span", first.from, "history-route");
      route.append(flightIcon(mode, "ink-icon"), document.createTextNode(last.to));
      const dates = end ? `${historyDate(first.date)} – ${historyDate(end)}` : historyDate(first.date);
      const count = travelerCount(item.travelers);
      const travelers = flightText(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
      card.append(
        flightElement("strong", flightText(AIRPORTS[last.to][0])),
        flightIcon("open", "open-icon ink-icon"),
        route,
        flightElement("small", `${dates} · ${travelers.toLowerCase()}`),
      );
      container.append(card);
    }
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
