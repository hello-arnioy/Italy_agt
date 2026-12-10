"use strict";

(() => {
  const params = new URLSearchParams(location.search);
  const request = readFlightSearch(null);
  const match = request && matchingItineraries(request).find(item => item.id === params.get("offer"));
  const fare = match && resultFarePlans(match, request.travelers.cabin).find(plan => plan.id === params.get("fare"));
  const expiry = Number(params.get("expires"));
  const language = readPreference("popular.language", "en");
  document.documentElement.lang = Object.hasOwn(FLIGHT_LANGUAGES, language) ? language : "en";
  document.documentElement.dataset.theme = readPreference("popular.theme", "light");
  const back = document.querySelector("#back");
  const heading = document.querySelector("#heading");
  const offer = document.querySelector("#offer");
  const form = document.querySelector("#travelers");
  const review = document.querySelector("#review");
  function setHeading(label) {
    heading.textContent = flightText(label);
    document.title = heading.textContent + " | Popular Travels & Tours";
  }
  function available() {
    if (fare && expiry > Date.now()) return true;
    setHeading(fare ? "Offer expired" : "This offer is unavailable.");
    form.hidden = review.hidden = offer.hidden = true;
    return false;
  }

  back.textContent = flightText(request ? "Back to results" : "Flight Search");
  if (request) back.href = flightSearchUrl("flight-result.html", request, expiry);
  if (!available()) return;

  setHeading("Traveler details");
  const currency = readPreference("popular.currency", "EUR");
  const money = sampleCurrencyFormatter(Object.hasOwn(SAMPLE_CURRENCY_RATES, currency) ? currency : "EUR");
  offer.append(flightElement("h2", AIRLINES[match.code]));
  for (const leg of match.itinerary) {
    const date = new Date(leg.date + "T12:00:00").toLocaleDateString(flightLocale(), { dateStyle: "medium" });
    offer.append(flightElement("p", `${leg.from} → ${leg.to} · ${date} · ${flightSchedule(leg).number}`));
  }
  const count = travelerCount(request.travelers);
  const party = flightText(count === 1 ? "For {count} traveler" : "For {count} travelers", { count });
  const fareLabel = flightText(`{cabin} ${fare.detail}`, { cabin: flightText(fare.category) });
  offer.append(flightElement("p", `${fareLabel} · ${party}`), flightElement("strong", money(fare.price)));
  offer.hidden = form.hidden = false;

  for (const [key, label] of [["adults", "Adult"], ["children", "Child"], ["infants", "Infant"]]) {
    for (let index = 1; index <= request.travelers[key]; index++) {
      const group = document.createElement("fieldset");
      group.append(flightElement("legend", `${flightText(label)} ${index}`));
      for (const name of ["Given names", "Surname"]) {
        const field = flightElement("label", flightText(name));
        const input = document.createElement("input");
        input.required = true;
        input.pattern = ".*\\S.*";
        field.append(input);
        group.append(field);
      }
      form.append(group);
    }
  }
  form.append(flightElement("button", flightText("Review travelers")));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!available()) return;
    review.replaceChildren();
    for (const group of form.querySelectorAll("fieldset")) {
      const names = [...group.querySelectorAll("input")].map(input => input.value.trim());
      review.append(flightElement("p", group.querySelector("legend").textContent + " · " + names.join(" ")));
    }
    const edit = flightElement("button", flightText("Edit travelers"));
    edit.addEventListener("click", () => {
      if (!available()) return;
      review.hidden = true;
      form.hidden = false;
      setHeading("Traveler details");
      form.querySelector("input").focus();
    });
    review.append(edit);
    form.hidden = true;
    review.hidden = false;
    setHeading("Traveler review");
    heading.focus();
  });
})();
