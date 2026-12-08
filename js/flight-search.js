"use strict";

const FLIGHT_HISTORY_KEY = "popular.flight-search.history.v1";

function readFlightHistory() {
  return readPreference(FLIGHT_HISTORY_KEY, INITIAL_HISTORY).map(({ airline, ...item }) => ({
    ...item,
    travelers: normalizeFlightTravelers(item.travelers) ?? { ...DEFAULT_SEARCH.travelers },
    airlines: (item.airlines ?? (airline ? [airline] : [])).filter(code => Object.hasOwn(AIRLINES, code)),
    directOnly: item.directOnly ?? DEFAULT_SEARCH.directOnly,
  }));
}
function saveFlightHistory(request) {
  const key = JSON.stringify(request);
  const previous = readFlightHistory().filter(item => JSON.stringify(item) !== key);
  savePreference(FLIGHT_HISTORY_KEY, [request, ...previous].slice(0, 4));
}

function newFlightSearchDraft() {
  const draft = structuredClone(DEFAULT_SEARCH);
  draft.legs = [{ from: "FCO", to: "DAC", date: FlightSearchPicker.dateKey(new Date()) }];
  draft.returnDate = "";
  return draft;
}

function mountFlightSearchForm(form, picker, { initialSearch, onSubmit }) {
  const $ = (selector, root = form) => root.querySelector(selector);
  const $$ = (selector, root = form) => [...root.querySelectorAll(selector)];
  const controls = form.elements;
  let search = structuredClone(initialSearch);
  let currentError = ["", {}];

  function localDate(value) {
    return new Date(`${value}T12:00:00`);
  }

  function shortDate(value) {
    return localDate(value).toLocaleDateString(flightLocale(), { day: "2-digit", month: "short" });
  }

  function airportName(code) {
    return `${code} · ${AIRPORTS[code][2]}`;
  }

  function travelerLabel(travelers) {
    const count = travelerCount(travelers);
    return flightText(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
  }

  function renderDates() {
    for (const field of $$("[data-date]", form)) {
      const index = Number(field.dataset.leg || 0);
      const date = field.dataset.date === "return" ? search.returnDate : search.legs[index].date;
      const value = date ? `${shortDate(date)} ‘${date.slice(2, 4)}` : flightText("Select date");
      $("strong", field).textContent = value;
      const weekday = $("small", field);
      if (weekday) weekday.textContent = date ? localDate(date).toLocaleDateString(flightLocale(), { weekday: "long" }) : "";
    }
  }

  function renderAirports() {
    for (const button of $$("[data-airport]", form)) {
      const index = Number(button.dataset.leg || 0);
      const code = search.legs[index][button.dataset.airport];
      $("strong", button).textContent = airportName(code);
      const details = $("small", button);
      const [city, country, , countryCode] = AIRPORTS[code];
      if (details) details.textContent = `${flightText(city)}, ${flightCountry(country, countryCode)}`;
    }
  }

  function renderTravelers() {
    const button = $("#travelers");
    $("strong", button).textContent = travelerLabel(search.travelers);
    $("small", button).textContent = flightText(search.travelers.cabin);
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

  function renderAdditionalFlights() {
    const container = $("#additional-flights");
    container.replaceChildren();
    if (search.trip !== "multi") return;

    search.legs.slice(1).forEach((_, offset) => {
      const index = offset + 1;
      const row = flightElement("div", "", "leg-row");
      row.append(flightElement("strong", flightText("Flight {number}", { number: index + 1 })));

      for (const key of ["from", "to"]) {
        const button = legTrigger(index, key === "from" ? "From" : "To");
        button.dataset.airport = key;
        row.append(button);
      }

      const date = legTrigger(index, "Departure");
      date.dataset.date = "departure";
      row.append(date);

      if (search.legs.length > 2) {
        const remove = flightElement("button", flightText("Remove"), "plain-link");
        remove.type = "button";
        remove.setAttribute("aria-label", flightText("Remove flight {number}", { number: index + 1 }));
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
    const button = flightElement("button", "", "search-field leg-field");
    button.type = "button";
    button.dataset.leg = index;
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", "search-picker");
    button.setAttribute("aria-expanded", "false");
    button.append(flightElement("span", flightText(label), "field-label"), flightElement("strong", ""));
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
      const returning = button.dataset.date === "return";
      const roundTrip = search.trip === "round";
      const today = FlightSearchPicker.dateKey(new Date());
      const preceding = returning ? search.legs[0].date : search.legs[index - 1]?.date;
      picker.calendar(button, {
        title: flightText(returning ? "Select return date" : "Select departure date"),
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
      showError("Choose different departure and destination airports for flight {number}.", { number: duplicate + 1 });
      $$(`[data-airport="to"]`, form)[duplicate].focus();
      return;
    }
    const invalidDate = request.legs.findIndex((leg, index) => !leg.date || leg.date < (request.legs[index - 1]?.date ?? ""));
    if (invalidDate !== -1) {
      showError("Choose a valid departure date for flight {number}.", { number: invalidDate + 1 });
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
    search = newFlightSearchDraft();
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

  renderForm();
  return {
    setSearch(request) {
      search = structuredClone(request);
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
  let history = readFlightHistory();

  function historyDate(value) {
    return new Date(`${value}T12:00:00`).toLocaleDateString(flightLocale(), { day: "2-digit", month: "short" });
  }

  function historyTravelers(travelers) {
    const count = travelerCount(travelers);
    return flightText(count === 1 ? "{count} Traveler" : "{count} Travelers", { count });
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
      const button = flightElement("button", "", "history-card");
      button.type = "button";
      const route = flightElement("span", first.from, "history-route");
      route.append(flightIcon(mode, "ink-icon"), document.createTextNode(last.to));
      const dates = end ? `${historyDate(first.date)} – ${historyDate(end)}` : historyDate(first.date);
      button.append(
        flightElement("strong", flightText(AIRPORTS[last.to][0])),
        flightIcon("open", "open-icon ink-icon"),
        route,
        flightElement("small", `${dates} · ${historyTravelers(item.travelers).toLowerCase()}`),
      );
      button.addEventListener("click", () => {
        searchForm.setSearch(item);
        $("[data-airport='from']").focus();
      });
      container.append(button);
    }
  }

  $("#clear-history").addEventListener("click", () => {
    history = [];
    savePreference(FLIGHT_HISTORY_KEY, history);
    renderHistory();
    $("#recent-heading").tabIndex = -1;
    $("#recent-heading").focus();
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
