"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const request = readFlightSearch(null);
  const match = request && matchingItineraries(request).find(item => item.id === params.get("offer"));
  const fare = match && resultFarePlans(match, request.travelers.cabin).find(item => item.id === params.get("fare"));
  const expires = Number(params.get("expires"));
  const form = $("#booking-form");
  const outcome = $("#outcome");
  const review = $("#review");
  const groups = [["adults", "Adult", 1], ["children", "Child", .75], ["infants", "Infant", .1]];
  const cards = [];
  const segments = match?.itinerary.flatMap(leg => flightDetailTimeline(leg).map(segment => ({ ...segment, code: leg.airline }))) ?? [];
  const travelDay = segments[0]?.departure.date;
  const lastDay = segments.at(-1)?.arrival.date;
  const partyCount = request ? travelerCount(request.travelers) : 0;
  const resultsUrl = request ? flightSearchUrl("flight-result.html", request, expires) : "flight-search.html";
  let money, timerId, reference;
  const receiptKey = "popular.demoBooking." + location.search;
  if (fare) {
    try { reference = sessionStorage.getItem(receiptKey); } catch { /* Storage is optional. */ }
  }
  $("#back").href = $("#change-flight").href = resultsUrl;
  function offerActive() { return Boolean(fare && expires > Date.now() && !reference); }
  function tick() {
    const seconds = Math.max(0, Math.ceil((expires - Date.now()) / 1000));
    $("#mins").textContent = String(Math.floor(seconds / 60)).padStart(2, "0");
    $("#secs").textContent = String(seconds % 60).padStart(2, "0");
    if (!offerActive()) showOutcome();
  }
  function showOutcome() {
    clearInterval(timerId);
    if (review.open) review.close();
    if ($("#info-dialog").open) $("#info-dialog").close();
    $("#booking-content").hidden = $("#timer").hidden = true;
    outcome.hidden = false;
    const message = reference ? "Demo booking confirmed" : fare ? "Offer expired" : "This offer is unavailable.";
    const link = flightElement("a", flightText("Flight Search"), "outline-action");
    link.href = "flight-search.html";
    outcome.replaceChildren(flightElement("h2", flightText(message)));
    if (reference) outcome.append(flightElement("p", flightText("Booking reference {reference}", { reference })),
      flightElement("p", flightText("This demo does not issue a ticket or take payment.")));
    outcome.append(link);
  }

  function addPassenger(type) {
    const card = $("#passenger-template").content.firstElementChild.cloneNode(true);
    const index = cards.length + 1;
    const fields = Object.fromEntries([...card.querySelectorAll("[data-key]")].map(input => [input.dataset.key, input]));
    const single = $(".single-name input", card);
    const fileInput = $('input[type="file"]', card);
    const note = $(".scan-status", card);
    const scanButton = $(".choose", card);
    const entry = { card, fields, type, index };
    card.open = index === 1;
    $(".person-icon", card).dataset.type = type.toLowerCase();
    fields.expiry.min = lastDay;
    const today = new Date().toLocaleDateString("sv-SE");
    fields.birth.max = travelDay < today ? travelDay : today;
    function singleName() {
      fields.given.required = !single.checked;
      fields.given.disabled = single.checked;
      fields.given.closest("label").hidden = single.checked;
    }
    single.addEventListener("change", singleName);
    scanButton.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files[0];
      if (!file) return;
      fileInput.value = "";
      scanButton.disabled = true;
      note.textContent = flightText("Reading the photo page…");
      try {
        if (file.size > 20 * 1024 * 1024) throw new Error();
        const scanned = await readPassportFile(file, travelDay);
        if (!scanned) throw new Error();
        if (!offerActive()) return;
        for (const [key, value] of Object.entries(scanned)) {
          if (value && !fields[key].value) fields[key].value = value;
        }
        if (!scanned.given && !fields.given.value) { single.checked = true; singleName(); }
        note.textContent = flightText("Review the imported details and complete any missing fields.");
        updateProgress();
      } catch {
        note.textContent = flightText("Could not read the passport. Enter the details manually or choose another file.");
      } finally {
        scanButton.disabled = false;
      }
    });
    card.addEventListener("toggle", updateProgress);
    $("#passengers").append(card);
    cards.push(entry);
  }

  function validatePassenger({ fields, type }) {
    for (const input of [fields.expiry, fields.birth]) {
      input.toggleAttribute("data-empty", !input.value);
    }
    for (const input of [fields.given, fields.surname]) {
      input.setCustomValidity(input.required && !input.value.trim() ? flightText("Enter the name shown on the passport.") : "");
    }
    let ageMessage = "";
    if (fields.birth.value) {
      const birth = fields.birth.value;
      const age = Number(travelDay.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(travelDay.slice(5) < birth.slice(5));
      if ((type === "Adult" && age < 12) || (type === "Child" && (age < 2 || age > 11)) || (type === "Infant" && (age < 0 || age > 1))) {
        ageMessage = flightText("Check the date of birth for this passenger type.");
      }
    }
    fields.birth.setCustomValidity(ageMessage);
    return Object.values(fields).every(input => !input.willValidate || input.validity.valid);
  }
  function updateProgress() {
    let count = 0;
    for (const entry of cards) {
      const { card, fields, index, type } = entry;
      const complete = validatePassenger(entry);
      if (complete) count++;
      const started = card.open || Object.values(fields).some(input => input.value);
      $(".passenger-name", card).textContent = flightText("Passenger {n} · {type}", { n: index, type: flightText(type).toUpperCase() });
      $(".passenger-status", card).textContent = flightText(complete ? "Completed" : started ? "In progress" : "Not started");
      $(".passenger-note", card).textContent = complete ? passengerName(fields) : flightText(started ? "Enter details below" : "Details needed");
    }
    $("#progress").textContent = flightText("{count} of {total} completed", { count, total: partyCount });
  }
  function passengerName(fields) {
    return [fields.title.value, fields.given.disabled ? "" : fields.given.value.trim(), fields.surname.value.trim()].filter(Boolean).join(" ");
  }
  function renderRegions() {
    const names = new Intl.DisplayNames([flightLocale()], { type: "region" });
    const regions = [...new Set(passportRegions.values())].map(code => [code, names.of(code)])
      .sort((a, b) => a[1].localeCompare(b[1], flightLocale()));
    const options = document.createDocumentFragment();
    for (const [code, name] of regions) options.append(new Option(name, code));
    for (const { fields } of cards) {
      for (const field of [fields.issuing, fields.nationality]) {
        const value = field.value;
        const placeholder = field === fields.issuing ? "Select country" : "Select nationality";
        field.replaceChildren(new Option(flightText(placeholder), ""), options.cloneNode(true));
        field.value = value;
      }
    }
  }

  const airport = code => flightText(AIRPORTS[code][0]) + " (" + code + ")";
  function renderSegments() {
    const dateFormat = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeZone: "UTC" });
    $("#segments").replaceChildren(...segments.map(segment => {
      const row = document.createElement("tr");
      for (const value of [AIRLINES[segment.code], segment.number || "—", flightText(fare.category), fare.baggage + " kg",
        segment.aircraft || "—", airport(segment.from), dateFormat.format(new Date(segment.departure.date)),
        segment.departure.time, airport(segment.to), segment.arrival.time, Math.floor(segment.duration / 60) + "h " + segment.duration % 60 + "m"]) {
        row.append(flightElement("td", value));
      }
      return row;
    }));
  }

  function fareName() { return flightText("{cabin} " + fare.detail, { cabin: flightText(fare.category) }); }
  function renderPrice(format) {
    money = format;
    if (!offerActive()) return;
    const currency = $("#currency-button").textContent;
    const rate = SAMPLE_CURRENCY_RATES[currency];
    const totalCents = Math.round(fare.price * rate * 100);
    const amount = new Intl.NumberFormat(flightLocale(), { style: "currency", currency, currencyDisplay: "code" });
    const active = groups.filter(([key]) => request.travelers[key]);
    const weights = active.reduce((sum, [key,, weight]) => sum + weight * request.travelers[key], 0);
    let remaining = totalCents;
    const breakdown = $("#breakdown");
    breakdown.replaceChildren();
    for (const [i, [key, label, weight]] of active.entries()) {
      const count = request.travelers[key];
      const cents = i === active.length - 1 ? remaining : Math.round(totalCents * weight * count / weights);
      remaining -= cents;
      const section = flightElement("section", "", "fare-group");
      const header = flightElement("h3", "", "fare-group-heading");
      const groupLabel = flightText(label) + (count > 1 ? " × " + count : "");
      header.append(flightElement("span", groupLabel), flightElement("span", amount.format(cents / 100), "fare-group-amount"));
      section.append(header);
      const farePerPerson = Math.round(cents / count);
      // Demo fares are tax-inclusive. Allocate 20% of each fare to sample taxes.
      const taxPerPerson = Math.round(farePerPerson * .20);
      for (const [caption, value] of [["Base / person", farePerPerson - taxPerPerson], ["Tax / person", taxPerPerson]]) {
        const row = flightElement("div", "", "fare-component");
        row.append(flightElement("span", flightText(caption)), flightElement("span", amount.format(value / 100), "fare-group-amount"));
        section.append(row);
      }
      const unit = flightText("{group} · {amount} each", {
        group: flightText(count === 1 ? label : { Adult: "Adults", Child: "Children", Infant: "Infants" }[label]),
        amount: amount.format(farePerPerson / 100),
      });
      section.append(flightElement("p", unit, "unit"));
      breakdown.append(section);
    }
    $("#currency-code").textContent = currency;
    $("#party").textContent = flightText(partyCount === 1 ? "For {count} traveler" : "For {count} travelers", { count: partyCount });
    $("#total").textContent = money(fare.price);
  }

  $("#rules").addEventListener("click", () => {
    $("#info-title").textContent = flightText("Fare rules");
    const rows = [["Baggage", fare.baggage + " kg"], ["Refund", flightText(fare.refundable ? "Partially refundable" : "Non-refundable")],
      ["Flight changes", fare.changes ? flightText("From {amount}", { amount: money(fare.changes) }) : flightText("No change fee")],
      ["Cancellation", flightText("From {amount}", { amount: money(fare.cancellation) })]];
    $("#info-body").replaceChildren(flightElement("h3", fareName()), ...rows.map(([label,value]) => flightElement("p", flightText(label) + " · " + value)));
    $("#info-dialog").showModal();
  });
  const callingCode = $("#calling-code");
  function updateCallingFlag() {
    $("#calling-flag").textContent = callingCode.selectedOptions[0]?.dataset.flag ?? "";
  }
  callingCode.addEventListener("change", updateCallingFlag);
  function contactNumber() {
    const value = $("#contact-phone").value.trim();
    return value.startsWith("+") ? value : ($("#calling-code").value + " " + value).trim();
  }
  $("#contact-phone").addEventListener("change", event => {
    const value = event.target.value.trim();
    if (!value.startsWith("+")) return;
    const prefix = [...callingCode.options].find(option => option.value && value.startsWith(option.value));
    callingCode.value = prefix?.value ?? "";
    updateCallingFlag();
    if (prefix) event.target.value = value.slice(prefix.value.length).trim();
  });
  form.addEventListener("input", updateProgress);
  form.addEventListener("change", updateProgress);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!offerActive()) { showOutcome(); return; }
    updateProgress();
    const phone = $("#contact-phone");
    const number = contactNumber();
    const validPhone = /^\+[\d\s().-]+$/.test(number) && /^\d{6,15}$/.test(number.replace(/\D/g, ""));
    phone.setCustomValidity(validPhone ? "" : flightText("Enter a valid phone number including the country code."));
    const invalid = [...form.elements].find(input => input.willValidate && !input.validity.valid);
    if (invalid) {
      const card = invalid.closest("details");
      if (card) card.open = true;
      invalid.focus();
      invalid.reportValidity();
      return;
    }
    $("#review-details").replaceChildren(flightElement("strong", fareName() + " · " + money(fare.price)),
      ...cards.map(({ fields }) => flightElement("p", passengerName(fields))),
      flightElement("p", $("#contact-email").value + " · " + number));
    review.showModal();
  });
  $("#confirm").addEventListener("click", () => {
    if (!offerActive()) { showOutcome(); return; }
    reference = "DEMO-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    try { sessionStorage.setItem(receiptKey, reference); } catch { /* The confirmation still works in memory. */ }
    form.reset();
    $("#review-details").replaceChildren();
    showOutcome();
    outcome.focus();
  });
  if (offerActive()) {
    for (const [key, label] of groups) for (let n = 0; n < request.travelers[key]; n++) addPassenger(label);
    $("#booking-content").hidden = $("#timer").hidden = false;
    timerId = setInterval(tick, 1000);
  }
  setupFlightWorkspace(new FlightSearchPicker($("#search-picker"), {}), {
    title: "Book Flight | Popular Travels & Tours",
    onLanguageChange(format) {
      tick();
      if (!offerActive()) return;
      for (const input of form.querySelectorAll("[data-placeholder]")) {
        input.placeholder = flightText(input.dataset.placeholder);
      }
      renderRegions();
      renderSegments();
      renderPrice(format);
      updateProgress();
    },
    onCurrencyChange: renderPrice,
  });
})();
