"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const request = readFlightSearch(null);
  const expires = Number(params.get("expires"));
  const match = request && matchingItineraries(request, { offeredAt: expires - DEMO_OFFER_DURATION }).find(item => item.id === params.get("offer"));
  const fareId = params.get("fare")?.replaceAll("Economy Standard-", "Economy-");
  const fare = match && findBookableFarePlan(match, request, fareId);
  const form = $("#booking-form");
  const picker = new FlightSearchPicker($("#search-picker"), {});
  const outcome = $("#outcome");
  const cards = [];
  const segments = match?.itinerary.flatMap((leg, journeyIndex) => flightDetailTimeline(leg)
    .map(segment => ({ ...segment, code: leg.airline, journeyIndex }))) ?? [];
  const travelDay = segments[0]?.departure.date;
  const lastDay = segments.at(-1)?.arrival.date;
  // The return leg is a trip home, so entry is the arrival at the destination.
  const entryDay = (request?.trip === "round" ? segments.filter(segment => segment.journeyIndex === 0) : segments)
    .at(-1)?.arrival.date;
  const partyCount = request ? travelerCount(request.travelers) : 0;
  const resultPreferences = params.get("resultPreferences");
  const searchActivityId = params.get("activity");
  const searchUrl = request ? flightSearchUrl("flight-search.html", request) : "flight-search.html";
  const resultsUrl = new URL(request ? flightSearchUrl("flight-result.html", request, expires) : searchUrl, location.href);
  if (request && resultPreferences) resultsUrl.searchParams.set("resultPreferences", resultPreferences);
  if (request && searchActivityId) resultsUrl.searchParams.set("activity", searchActivityId);
  const expiryDialog = mountOfferExpiryDialog({
    onSearchAgain: () => refreshFlightSearch(request, resultPreferences),
    onCancel: () => location.replace(searchUrl),
  });
  const showFareRules = mountFareRulesPanel();
  let money, timerId, reference;
  let attempted = false;
  const receiptKey = "popular.demoBooking." + location.search;
  if (fare) {
    try { reference = readBooking(sessionStorage.getItem(receiptKey))?.reference; } catch { /* Storage is optional. */ }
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
    if ($("#info-dialog").open) $("#info-dialog").close();
    if ($("#fare-rules-dialog").open) $("#fare-rules-dialog").close();
    $("#booking-content").hidden = $("#timer").hidden = true;
    outcome.hidden = false;
    const message = reference ? "Demo booking confirmed" : fare ? "Offer expired" : "This offer is unavailable.";
    const link = flightElement("a", flightText("Flight Search"), "outline-action");
    link.href = searchUrl;
    outcome.replaceChildren(flightElement("h2", flightText(message)));
    if (reference) {
      outcome.append(flightElement("p", flightText("Booking reference {reference}", { reference })));
      if (readBooking(reference)) {
        const retrieve = flightElement("a", flightText("Retrieve"), "outline-action");
        retrieve.href = bookingUrl(reference);
        outcome.append(retrieve);
      }
    }
    outcome.append(link);
    if (fare && !reference && !expiryDialog.open) {
      picker.close();
      expiryDialog.showModal();
    }
  }

  function addPassenger(type, birthDate, childAge) {
    const card = $("#passenger-template").content.firstElementChild.cloneNode(true);
    const index = cards.length + 1;
    const fields = Object.fromEntries([...card.querySelectorAll("[data-key]")].map(input => [input.dataset.key, input]));
    const single = $(".single-name input", card);
    const fileInput = $('input[type="file"]', card);
    const note = $(".scan-status", card);
    const scanButton = $(".choose", card);
    const passportTitle = $(".passport-title", card);
    const passportBody = $(".passport-body", card);
    const passportToggle = $(".passport-toggle", card);
    passportTitle.id = "passport-title-" + index;
    passportBody.id = "passport-body-" + index;
    passportToggle.setAttribute("aria-labelledby", passportTitle.id);
    passportToggle.setAttribute("aria-controls", passportBody.id);
    // Not every airline needs a passport, so these fields only count while the switch is on.
    function setPassport(on) {
      passportBody.hidden = !on;
      passportToggle.setAttribute("aria-checked", String(on));
      for (const input of passportBody.querySelectorAll("[data-key]")) input.disabled = !on;
    }
    setPassport(false);
    passportToggle.addEventListener("click", () => {
      if (!invalidFields().length) attempted = false; // New fields stay neutral until the next submit.
      setPassport(passportBody.hidden);
      updateProgress();
      renderErrors();
      saveDraft();
    });
    const dateControls = {};
    const entry = { card, fields, type, index, dateControls, setPassport };
    card.open = index === 1;
    $(".person-icon", card).dataset.type = type.toLowerCase();
    fields.expiry.min = lastDay;
    const today = new Date().toLocaleDateString("sv-SE");
    fields.birth.max = travelDay < today ? travelDay : today;
    const dateBounds = {
      expiry: { title: "Passport Expiry Date", requiredMessage: FIELD_MESSAGES.expiry[0], max: (Number(lastDay.slice(0, 4)) + 30) + "-12-31" },
      birth: { title: "Date of Birth", requiredMessage: FIELD_MESSAGES.birth[0], min: (Number(today.slice(0, 4)) - 120) + "-01-01",
        viewDate: type === "Child" ? flightBirthDateAnniversary(travelDay, childAge ?? 7)
          : (Number(travelDay.slice(0, 4)) - (type === "Adult" ? 30 : 1)) + "-01-01",
        validateDate(date) {
          const age = flightPassengerAge(date, travelDay);
          if ((type === "Adult" && age < 12) ||
            (type === "Child" && !isFlightChildBirthDate(date, travelDay, segments.at(-1).departure.date)) ||
            (type === "Infant" && (age < 0 || age > 1))) {
            return flightText("Check the date of birth for this passenger type.");
          }
          return "";
        },
      },
    };
    for (const [key, bounds] of Object.entries(dateBounds)) {
      const input = fields[key];
      input.id = "passenger-" + index + "-" + key;
      const field = input.closest(".passport-date");
      field.previousElementSibling.htmlFor = input.id;
      dateControls[key] = picker.dateField(input, field, bounds);
    }
    dateControls.birth.write(birthDate);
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
          if (!value || fields[key].value) continue;
          if (dateControls[key]) dateControls[key].write(value);
          else fields[key].value = value;
        }
        if (!scanned.given && !fields.given.value) { single.checked = true; singleName(); }
        setPassport(true);
        note.textContent = flightText("Review the imported details and complete any missing fields.");
        updateProgress();
        renderErrors();
        saveDraft();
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

  function validatePassenger({ fields }) {
    for (const [input, message] of [[fields.given, "Enter the given name shown on the passport."], [fields.surname, "Enter the surname shown on the passport."]]) {
      input.setCustomValidity(input.required && !input.value.trim() ? flightText(message) : "");
    }
    return Object.values(fields).every(input => !input.willValidate || input.validity.valid);
  }
  // Each message sits under its field once the form has been submitted, and clears as the field is fixed.
  const FIELD_MESSAGES = {
    "contact-email": ["Enter an email address.", "Enter a valid email address, such as name@example.com."],
    title: ["Select a title."],
    issuing: ["Select the issuing country."],
    number: ["Enter the passport number.", "Use only letters and numbers."],
    nationality: ["Select a nationality."],
    gender: ["Select a gender."],
    birth: ["Enter a date of birth."],
    expiry: ["Enter the passport expiry date."],
    agree: ["Accept the fare rules to continue."],
  };
  const fieldErrors = new Map();
  function isDateField(input) { return ["birth", "expiry"].includes(input.dataset.key); }
  function validatePhone() {
    const number = contactNumber();
    const valid = /^\+[\d\s().-]+$/.test(number) && /^\d{6,15}$/.test(number.replace(/\D/g, ""));
    $("#contact-phone").setCustomValidity(valid ? "" : flightText("Enter a valid phone number including the country code."));
  }
  function fieldMessage(input) {
    if (!input.willValidate || input.validity.valid) return "";
    if (input.validity.customError) return input.validationMessage;
    const [missing, invalid] = FIELD_MESSAGES[input.dataset.key ?? input.id] ?? [];
    return flightText((input.validity.valueMissing ? missing : invalid) ?? missing);
  }
  function errorSlot(input) {
    if (fieldErrors.has(input)) return fieldErrors.get(input);
    const slot = flightElement("span", "", "field-error");
    slot.id = "field-error-" + (fieldErrors.size + 1);
    const label = input.closest(".booking-fields > label");
    if (input.id === "agree") input.closest(".fare-agreement").after(slot);
    else if (label) {
      const wrapper = flightElement("div", "", "field" + (label.classList.contains("wide") ? " wide" : ""));
      label.replaceWith(wrapper);
      wrapper.append(label, slot);
    } else input.closest(".phone-field").append(slot);
    input.setAttribute("aria-describedby", [input.getAttribute("aria-describedby"), slot.id].filter(Boolean).join(" "));
    fieldErrors.set(input, slot);
    return slot;
  }
  function invalidFields() {
    validatePhone();
    for (const entry of cards) validatePassenger(entry);
    return [...form.elements].filter(input => input.willValidate && !input.validity.valid);
  }
  function renderErrors() {
    if (!attempted) return;
    const invalid = invalidFields();
    for (const input of form.elements) {
      if (!input.required && !fieldErrors.has(input) || isDateField(input)) continue;
      const message = fieldMessage(input);
      if (!message && !fieldErrors.has(input)) continue;
      errorSlot(input).textContent = message;
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
    const summary = $("#form-errors");
    summary.hidden = !invalid.length;
    if (!invalid.length) { summary.replaceChildren(); return; }
    const list = flightElement("ul", "");
    const grouped = new Set();
    for (const input of invalid) {
      const entry = cards.find(({ card }) => card.contains(input));
      if (grouped.has(entry)) continue;
      const passenger = entry && flightText("Passenger {n}", { n: entry.index });
      const count = entry && invalid.filter(field => entry.card.contains(field)).length;
      // A mostly empty passenger gets one line that opens the first missing field.
      if (count > 3) grouped.add(entry);
      const button = flightElement("button", count > 3 ? flightText("{passenger}: {count} fields to complete", { passenger, count })
        : (entry && partyCount > 1 ? passenger + ": " : "") + fieldMessage(input), "inline-link");
      button.type = "button";
      button.addEventListener("click", () => focusField(input));
      const item = document.createElement("li");
      item.append(button);
      list.append(item);
    }
    summary.replaceChildren(flightElement("h2", flightText(invalid.length === 1 ? "1 field needs attention" : "{count} fields need attention", { count: invalid.length })), list);
  }
  function focusField(input) {
    const card = input.closest("details");
    if (card) card.open = true;
    input.focus();
  }

  function updateProgress() {
    let count = 0;
    for (const entry of cards) {
      const { card, fields, index, type } = entry;
      const complete = validatePassenger(entry);
      updatePassportWarning(entry);
      if (complete) count++;
      const started = card.open || Object.values(fields).some(input => input.value);
      $(".passenger-name", card).textContent = flightText("Passenger {n} · {type}", { n: index, type: flightText(type).toUpperCase() });
      card.classList.toggle("has-errors", attempted && !complete);
      $(".passenger-status", card).textContent = flightText(complete ? "Completed" : attempted ? "Needs attention" : started ? "In progress" : "Not started");
      $(".passenger-note", card).textContent = complete ? passengerName(fields) : flightText(started ? "Enter details below" : "Details needed");
    }
    $("#progress").textContent = flightText("{count} of {total} completed", { count, total: partyCount });
  }
  function sixMonthsAfter(value) {
    const [year, month, day] = value.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, month + 6, 0)).getUTCDate();
    return new Date(Date.UTC(year, month + 5, Math.min(day, lastDay))).toISOString().slice(0, 10);
  }
  // Entry rules vary by country, so a short validity warns the agent without blocking the booking.
  function updatePassportWarning({ card, fields }) {
    const expiry = FlightSearchPicker.parseTypedDate(fields.expiry.value);
    const short = expiry && !fields.expiry.disabled && fields.expiry.validity.valid && expiry < sixMonthsAfter(entryDay);
    const date = new Intl.DateTimeFormat(flightLocale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(entryDay));
    const message = short
      ? flightText("This passport expires less than 6 months after arrival on {date}. Check the entry rules before booking.", { date }) : "";
    const warning = $(".passport-warning", card);
    if (warning.textContent !== message) warning.textContent = message;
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
    const selection = $("#booking-fare-selection");
    selection.hidden = !fare.legs;
    if (fare.legs) {
      selection.replaceChildren(...fare.legs.map((plan, index) => flightElement("span",
        flightText("{direction} · {fare}", { direction: flightText(index ? "Return" : "Outbound"), fare: flightText(plan.detail) }))));
    }
    $("#segments").replaceChildren(...segments.map(segment => {
      const row = document.createElement("tr");
      const plan = fare.legs?.[segment.journeyIndex] ?? fare;
      for (const value of [AIRLINES[segment.code], segment.number || "—", flightText(plan.category), plan.baggage + " kg",
        segment.aircraft || "—", airport(segment.from), dateFormat.format(new Date(segment.departure.date)),
        segment.departure.time, airport(segment.to), segment.arrival.time, Math.floor(segment.duration / 60) + "h " + segment.duration % 60 + "m"]) {
        row.append(flightElement("td", value));
      }
      return row;
    }));
  }

  function renderPrice(format) {
    money = format;
    if (!offerActive()) return;
    const currency = $("#currency-button").textContent;
    const amount = new Intl.NumberFormat(flightLocale(), { style: "currency", currency, currencyDisplay: "code" });
    const breakdown = $("#breakdown");
    breakdown.replaceChildren();
    for (const { label, count, subtotal, each, base, tax } of bookingPricing(request.travelers, fare.price, currency).groups) {
      const section = flightElement("section", "", "fare-group");
      const header = flightElement("h3", "", "fare-group-heading");
      const groupLabel = flightText(label) + (count > 1 ? " × " + count : "");
      header.append(flightElement("span", groupLabel), flightElement("span", amount.format(subtotal / 100), "fare-group-amount"));
      section.append(header);
      for (const [caption, value] of [["Base / person", base], ["Tax / person", tax]]) {
        const row = flightElement("div", "", "fare-component");
        row.append(flightElement("span", flightText(caption)), flightElement("span", amount.format(value / 100), "fare-group-amount"));
        section.append(row);
      }
      const unit = flightText("{group} · {amount} each", {
        group: flightText(count === 1 ? label : { Adult: "Adults", Child: "Children", Infant: "Infants" }[label]),
        amount: amount.format(each / 100),
      });
      section.append(flightElement("p", unit, "unit"));
      breakdown.append(section);
    }
    $("#currency-code").textContent = currency;
    $("#party").textContent = flightText(partyCount === 1 ? "For {count} traveler" : "For {count} travelers", { count: partyCount });
    $("#total").textContent = money(fare.price);
  }

  $("#rules").addEventListener("click", event => {
    if (!offerActive()) { showOutcome(); return; }
    const format = fare.legs?.[0]?.seatIncluded !== undefined
      ? new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "USD", currencyDisplay: "code" }).format
      : money;
    showFareRules(match.itinerary, request.trip, event.currentTarget, index => {
      const plan = fare.legs?.[index] ?? fare;
      const penalties = document.createDocumentFragment();
      penalties.append(flightElement("h4", fareName(plan)), renderFareTermList(bookingFareRules(plan, format)));
      return penalties;
    });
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
  // Unfinished forms are kept for this trip only, without passport numbers or expiry dates.
  const DRAFT_KEY = "popular.bookingDraft";
  const DRAFT_SKIP = ["number", "expiry"];
  const draftTrip = request && JSON.stringify([request.legs, request.returnDate, request.travelers]);
  let draftReady = false;
  function saveDraft() {
    if (!draftReady || !offerActive()) return;
    const passengers = cards.map(({ card, fields }) => ({
      single: $(".single-name input", card).checked,
      passport: !fields.number.disabled,
      ...Object.fromEntries(Object.entries(fields).filter(([key]) => !DRAFT_SKIP.includes(key)).map(([key, input]) => [key, input.value])),
    }));
    const draft = { trip: draftTrip, email: $("#contact-email").value, phone: $("#contact-phone").value, code: callingCode.value, passengers };
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* Drafts are optional. */ }
  }
  function clearDraft() {
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* Drafts are optional. */ }
  }
  function restoreDraft() {
    let draft;
    try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY)); } catch { /* Start with an empty form. */ }
    draftReady = true;
    if (draft?.trip !== draftTrip || draft.passengers?.length !== cards.length) return;
    if (!draft.email && !draft.phone && !draft.passengers.some(person => person.given || person.surname)) return;
    $("#contact-email").value = draft.email;
    $("#contact-phone").value = draft.phone;
    callingCode.value = draft.code;
    updateCallingFlag();
    cards.forEach(({ card, fields, dateControls, setPassport }, index) => {
      const { single, birth, passport, ...values } = draft.passengers[index];
      for (const [key, value] of Object.entries(values)) if (fields[key]) fields[key].value = value;
      const date = FlightSearchPicker.parseTypedDate(birth);
      if (date) dateControls.birth.write(date);
      setPassport(Boolean(passport));
      const singleName = $(".single-name input", card);
      if (singleName.checked !== single) singleName.click();
    });
    renderDraftNote(true);
    updateProgress();
  }
  function renderDraftNote(visible = $("#draft-note").childElementCount > 0) {
    if (!visible) { $("#draft-note").replaceChildren(); return; }
    const clear = flightElement("button", flightText("Clear form"), "inline-link");
    clear.type = "button";
    clear.addEventListener("click", () => {
      clearDraft();
      location.reload();
    });
    $("#draft-note").replaceChildren(flightElement("span",
      flightText("Your details were restored. Passport numbers and expiry dates aren’t saved, so enter them again.")), clear);
  }
  form.addEventListener("input", () => { updateProgress(); renderErrors(); saveDraft(); });
  form.addEventListener("change", () => { updateProgress(); renderErrors(); saveDraft(); });
  function readyToBook() {
    if (!offerActive()) { showOutcome(); return false; }
    const invalid = invalidFields();
    if (invalid.length) {
      attempted = true;
      for (const input of invalid.filter(isDateField)) input.checkValidity();
      updateProgress();
      renderErrors();
      const firstCard = cards.find(entry => !validatePassenger(entry));
      if (firstCard) firstCard.card.open = true;
      $("#form-errors").focus();
      return false;
    }
    return true;
  }
  function saveReservation() {
    // Check again: the offer can expire, or a field can change, while the button fills.
    if (!readyToBook()) return false;
    const number = contactNumber();
    const record = {
      created: Date.now(), expires, status: "Booked", request, fare, segments,
      createdBy: POPULAR_TRAVELS_ACCOUNT.username,
      searchActivityId: searchActivityId || undefined,
      pricing: bookingPricing(request.travelers, fare.price, $("#currency-button").textContent),
      contact: { email: $("#contact-email").value.trim(), phone: number },
      passengers: cards.map(({ fields, type, dateControls }) => {
        const values = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.disabled ? "" : input.value.trim()]));
        for (const key of Object.keys(dateControls)) values[key] = FlightSearchPicker.parseTypedDate(values[key]);
        // A birth date chosen in the search still applies when passport details are left out.
        values.birth ||= FlightSearchPicker.parseTypedDate(fields.birth.value);
        return { ...values, type, preferences: {} };
      }),
    };
    try {
      record.reference = createBookingReference();
      saveBooking(record);
    } catch {
      $("#booking-error").textContent = flightText("Could not save the reservation in this tab. Your form is still available.");
      return false;
    }
    reference = record.reference;
    try { sessionStorage.setItem(receiptKey, reference); } catch { /* The reservation was saved. */ }
    clearDraft();
    draftReady = false;
    form.reset();
    location.assign(bookingListUrl({ ref: reference, done: "booked" }));
    return true;
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (readyToBook()) runWithProgress($(".book-submit"), flightText("Booking flight…"), saveReservation);
  });
  if (offerActive()) {
    const childBirthDates = readFlightChildBirthDates(request);
    const childAges = readFlightChildAges(request);
    for (const [key, label] of BOOKING_TRAVELER_GROUPS) {
      for (let n = 0; n < request.travelers[key]; n++) {
        if (key === "children") addPassenger(label, childBirthDates[n], childAges[n]);
        else addPassenger(label);
      }
    }
    $("#booking-content").hidden = $("#timer").hidden = false;
    timerId = setInterval(tick, 1000);
  }
  setupFlightWorkspace(picker, {
    title: "Book Flight | Popular Travels & Tours",
    onLanguageChange(format) {
      tick();
      if (!offerActive()) return;
      for (const input of form.querySelectorAll("[data-placeholder]")) {
        input.placeholder = flightText(input.dataset.placeholder);
      }
      for (const { dateControls } of cards) {
        for (const control of Object.values(dateControls)) control.translate();
      }
      renderRegions();
      renderSegments();
      renderPrice(format);
      renderDraftNote();
      updateProgress();
      renderErrors();
    },
    onCurrencyChange: renderPrice,
  });
  if (offerActive()) restoreDraft();
  window.addEventListener("pageshow", tick);
})();
