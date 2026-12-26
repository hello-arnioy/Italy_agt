"use strict";

class FlightSearchPicker {
  constructor(panel, airports) {
    this.panel = panel;
    this.heading = panel.querySelector("#picker-heading");
    this.heading.tabIndex = -1;
    this.body = panel.querySelector("#picker-body");
    this.anchor = null;
    this.airportsBySearch = Object.entries(airports).map(([code, [city, country, airport, countryCode]]) => {
      const italianCity = flightText(city, {}, "it");
      const italianCountry = flightCountry(country, countryCode, "it");
      return {
        code, city, country, airport, countryCode,
        cities: [city, italianCity].map(FlightSearchPicker.searchText),
        search: FlightSearchPicker.searchText(`${code} ${city} ${country} ${airport} ${italianCity} ${italianCountry}`),
      };
    });
    this.compact = matchMedia("(max-width: 700px)");

    panel.querySelector("#close-picker").addEventListener("click", () => this.close(true));
    document.addEventListener("pointerdown", event => {
      if (!this.anchor || panel.contains(event.target) || this.anchor.contains(event.target)) return;
      this.close();
    });
    document.addEventListener("keydown", event => {
      if (!this.anchor || event.defaultPrevented || event.key !== "Escape") return;
      event.preventDefault();
      this.close(true);
    });
    document.addEventListener("focusin", event => {
      if (this.anchor && !panel.contains(event.target) && !this.anchor.contains(event.target)) this.close();
    });
    window.addEventListener("resize", () => this.position());
    window.addEventListener("scroll", () => this.position(), { passive: true });
    window.visualViewport?.addEventListener("resize", () => this.position());
    window.visualViewport?.addEventListener("scroll", () => this.position());
  }

  show(anchor, kind, title, content) {
    this.calendarResize?.abort();
    this.inlineDateClose = null;
    this.anchor?.setAttribute("aria-expanded", "false");
    this.anchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    this.panel.dataset.picker = kind;
    this.heading.textContent = title;
    this.body.replaceChildren(content);
    if (!this.panel.matches(":popover-open")) this.panel.showPopover();
    this.body.scrollTop = 0;
    this.position();
  }

  close(restoreFocus = false) {
    if (!this.anchor) return;
    const anchor = this.anchor;
    this.calendarResize?.abort();
    this.inlineDateClose = null;
    this.anchor = null;
    anchor.setAttribute("aria-expanded", "false");
    this.panel.hidePopover();
    if (restoreFocus) anchor.focus({ preventScroll: true });
  }

  position() {
    if (!this.anchor) return;
    const anchor = this.anchor.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? document.documentElement.clientHeight);
    const styles = getComputedStyle(this.panel);
    const edge = Number.parseFloat(styles.getPropertyValue("--selection-inset"));
    const gap = Number.parseFloat(styles.getPropertyValue("--picker-gap"));
    if (anchor.bottom < viewportTop || anchor.top > document.documentElement.clientHeight) {
      this.close();
      return;
    }

    this.panel.style.setProperty("--picker-available-width", `${viewportWidth - edge * 2}px`);
    this.panel.style.setProperty("--picker-anchor-width", `${anchor.width}px`);
    const panelWidth = this.panel.offsetWidth;
    const alignEnd = styles.getPropertyValue("--picker-align").trim() === "end";
    const anchorLeft = alignEnd ? anchor.right - panelWidth : anchor.left;
    const left = Math.min(Math.max(anchorLeft, edge), viewportWidth - panelWidth - edge);
    const below = Math.max(0, viewportBottom - anchor.bottom - gap - edge);
    const above = Math.max(0, Math.min(anchor.top, viewportBottom) - viewportTop - gap - edge);
    const borderHeight = this.panel.offsetHeight - this.panel.clientHeight;
    const bodyLimit = Number.parseFloat(getComputedStyle(this.body).maxHeight) || Infinity;
    const preferred = this.panel.querySelector(".picker-header").offsetHeight
      + Math.min(this.body.scrollHeight, bodyLimit) + borderHeight;
    const displayAbove = below < preferred && above > below;
    const height = Math.min(preferred, displayAbove ? above : below);

    this.panel.style.left = `${left}px`;
    this.panel.style.top = `${displayAbove ? Math.min(anchor.top, viewportBottom) - height - gap : anchor.bottom + gap}px`;
    this.panel.style.maxHeight = `${height}px`;
  }

  airports(anchor, { title, selected, excluded, onSelect }) {
    const { make, button, searchText } = FlightSearchPicker;
    const content = make("div", "", "airport-picker");
    const field = make("label", "", "airport-filter");
    const input = document.createElement("input");
    const options = make("div", "", "airport-options");
    const more = button(flightText("Show more airports"), "airport-more");
    const pageSize = 24;
    let matches = [];
    let rendered = 0;

    input.type = "search";
    input.autocomplete = "off";
    input.placeholder = flightText("City, airport, or code");
    input.setAttribute("aria-label", flightText("Search by city, airport, or code"));
    field.append(input);
    content.append(field, options);

    const appendOptions = (focusFirst = false) => {
      more.remove();
      const page = document.createDocumentFragment();
      for (const { code, city, country, airport, countryCode } of matches.slice(rendered, rendered + pageSize)) {
        const cityLabel = flightText(city);
        const countryLabel = flightCountry(country, countryCode);
        const option = button("", "airport-option");
        option.dataset.code = code;
        option.setAttribute("aria-pressed", String(code === selected));
        option.title = `${code} · ${cityLabel} · ${countryLabel}, ${airport}`;
        const details = make("span", "", "airport-details");
        details.append(make("strong", cityLabel, "airport-city"), make("small", `${countryLabel}, ${airport}`, "airport-location"));
        option.append(make("span", code, "airport-code"), details);
        option.addEventListener("click", () => onSelect(code));
        page.append(option);
      }
      const firstNewOption = page.firstElementChild;
      rendered += page.childElementCount;
      options.append(page);
      if (rendered < matches.length) options.append(more);
      if (focusFirst) firstNewOption?.focus();
      this.position();
    };

    const update = () => {
      const query = searchText(input.value);
      const terms = query.split(" ").filter(Boolean);
      matches = this.airportsBySearch.filter(item => item.code !== excluded && terms.every(term => item.search.includes(term)));
      if (query) {
        const priority = item => {
          const code = item.code.toLowerCase();
          if (code === query) return 0;
          if (item.cities.includes(query)) return 1;
          if (code.startsWith(query) || item.cities.some(city => city.startsWith(query))) return 2;
          return 3;
        };
        matches.sort((first, second) => priority(first) - priority(second));
      }
      options.replaceChildren();
      rendered = 0;
      this.body.scrollTop = 0;
      if (matches.length) {
        appendOptions();
      } else {
        const empty = make("p", flightText("No matching airports."), "airport-empty");
        empty.setAttribute("role", "status");
        options.append(empty);
        this.position();
      }
    };

    more.addEventListener("click", () => appendOptions(true));
    input.addEventListener("input", update);
    content.addEventListener("keydown", event => {
      const buttons = [...options.querySelectorAll("button")];
      if (!buttons.length) return;
      const index = buttons.indexOf(event.target);
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          buttons[Math.min(index + 1, buttons.length - 1)].focus();
          break;
        case "ArrowUp":
          event.preventDefault();
          (buttons[index - 1] ?? input).focus();
          break;
        case "Enter":
          if (event.target === input) {
            event.preventDefault();
            buttons[0].click();
          }
          break;
      }
    });
    this.show(anchor, "airport", title, content);
    update();
    input.focus({ preventScroll: true });
  }

  airlines(anchor, { airlines, logos, selected, onContinue }) {
    const { make, button, searchText } = FlightSearchPicker;
    const content = make("form", "", "airline-picker");
    const controls = make("div", "", "airline-picker-header");
    const field = make("label", "", "airline-filter");
    const summary = make("div", "", "airline-summary");
    const count = make("span", "");
    const input = document.createElement("input");
    const list = make("div", "", "airline-options");
    const empty = make("p", flightText("No matching airlines."), "airline-empty");
    const footer = make("div", "", "airline-footer");
    const clear = button(flightText("Clear all"), "plain-link airline-clear");
    const apply = button(flightText("Continue"), "yellow-action");
    const draft = new Set(selected);
    const rows = [];

    input.type = "search";
    input.autocomplete = "off";
    input.placeholder = flightText("Search airlines");
    input.setAttribute("aria-label", flightText("Search airlines"));
    field.append(input);
    empty.setAttribute("role", "status");
    empty.hidden = true;
    count.setAttribute("role", "status");
    summary.append(count, clear);
    controls.append(field, summary);
    apply.type = "submit";
    footer.append(apply);

    function updateSummary() {
      const value = draft.size;
      const label = ["All Airlines", "{count} airline selected"][value] ?? "{count} airlines selected";
      count.textContent = flightText(label, { count: value });
      clear.disabled = value === 0;
    }
    updateSummary();

    for (const [code, name] of Object.entries(airlines)) {
      const row = make("label", "", "airline-option");
      const checkbox = document.createElement("input");
      const logo = make("span", "", "airline-logo");
      logo.setAttribute("aria-hidden", "true");
      if (logos[code]) {
        const image = document.createElement("img");
        image.alt = "";
        image.src = `assets/airlines/${logos[code]}`;
        logo.append(image);
      } else {
        logo.textContent = code;
      }

      checkbox.type = "checkbox";
      checkbox.name = "airline";
      checkbox.value = code;
      checkbox.className = "selection-box";
      checkbox.checked = draft.has(code);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) draft.add(code);
        else draft.delete(code);
        updateSummary();
      });
      row.append(logo, make("span", name), checkbox);
      rows.push({ row, checkbox, query: searchText(`${code} ${name}`) });
      list.append(row);
    }

    clear.addEventListener("click", () => {
      draft.clear();
      for (const { checkbox } of rows) checkbox.checked = false;
      updateSummary();
      apply.focus({ preventScroll: true });
    });
    input.addEventListener("input", () => {
      const query = searchText(input.value);
      for (const entry of rows) entry.row.hidden = !entry.query.includes(query);
      empty.hidden = rows.some(entry => !entry.row.hidden);
      this.body.scrollTop = 0;
      this.position();
    });
    content.addEventListener("submit", event => {
      event.preventDefault();
      onContinue(Object.keys(airlines).filter(code => draft.has(code)));
    });
    content.append(controls, list, empty, footer);
    this.show(anchor, "airlines", flightText("Select airlines"), content);
    input.focus({ preventScroll: true });
  }

  preferences(anchor, title, options, selected, onSelect) {
    const { make, button } = FlightSearchPicker;
    const list = make("div", "", "preference-options");
    for (const { value, label, flag, symbol } of options) {
      const choice = button("", "preference-option");
      choice.dataset.preference = value;
      choice.setAttribute("aria-pressed", String(value === selected));
      const adornment = make("span", symbol ?? "", "preference-icon");
      adornment.setAttribute("aria-hidden", "true");
      if (flag) {
        const image = document.createElement("img");
        image.src = `assets/icons/${flag}.svg`;
        image.alt = "";
        adornment.append(image);
      }
      const check = make("span", "", "preference-check");
      check.setAttribute("aria-hidden", "true");
      choice.append(adornment, make("span", label, "preference-label"), check);
      choice.addEventListener("click", () => onSelect(value));
      list.append(choice);
    }
    this.show(anchor, "preferences", title, list);
    const focusTarget = this.heading.getClientRects().length ? this.heading : list.querySelector("button");
    focusTarget?.focus({ preventScroll: true });
  }

  calendar(anchor, options) {
    const { content, render, focusDay, focusEntry } = this.calendarContent(options);
    this.show(anchor, options.quick ? "document-calendar" : "calendar", options.title, content);
    render();
    if (options.quick || matchMedia("(pointer: coarse)").matches) focusDay();
    else focusEntry();
    this.calendarResize = new AbortController();
    this.compact.addEventListener("change", render, { signal: this.calendarResize.signal });
  }

  calendarContent({ value, start = value, end, min, max, viewDate, quick = false, singleMonth = false, openOnToday = false, onSelect }) {
    const { make, button, dateKey, dateObject } = FlightSearchPicker;
    const content = make("div", "", "calendar-picker");
    const calendar = make("div", "", "calendar-grid");
    const navigation = make("div", "", "calendar-navigation");
    const months = make("div", "", "calendar-months");
    const heading = make("span", "", "visually-hidden");
    const previous = button("", "calendar-arrow calendar-previous");
    const next = button("", "calendar-arrow");
    for (const arrow of [previous, next]) arrow.append(make("span", "", "calendar-chevron"));
    const firstAllowed = min ? dateObject(min) : null;
    const lastAllowed = max ? dateObject(max) : null;
    const clampDate = date => firstAllowed && date < firstAllowed ? firstAllowed : lastAllowed && date > lastAllowed ? lastAllowed : date;
    const isAllowed = key => (!min || key >= min) && (!max || key <= max);
    const today = dateKey(new Date());
    let active = dateObject(openOnToday ? today : value || viewDate || min || today);
    active = clampDate(active);
    let firstMonth = new Date(active.getFullYear(), active.getMonth(), 1, 12);
    const mondayFirst = document.documentElement.lang === "it";
    const weekStart = mondayFirst ? 1 : 0;
    const weekdayLabels = mondayFirst ? ["Lu", "Ma", "Me", "Gi", "Ve", "Sa", "Do"] : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    const monthLabel = new Intl.DateTimeFormat(flightLocale(), { month: "long", year: "numeric" });
    const dayLabel = new Intl.DateTimeFormat(flightLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const entry = make("div", "", "calendar-date-entry");
    const dateInput = make("input", "", "calendar-date-input");
    const submitDate = button(flightText("Use date"), "calendar-date-submit");
    const dateError = make("p", "", "calendar-date-error");
    const format = flightText("DD/MM/YYYY");
    dateInput.type = "text";
    dateInput.inputMode = "numeric";
    dateInput.autocomplete = "off";
    dateInput.placeholder = format;
    dateInput.value = value ? value.split("-").reverse().join("/") : "";
    dateInput.setAttribute("aria-label", flightText("Type a date ({format})", { format }));
    dateError.id = "calendar-date-error";
    dateError.setAttribute("aria-live", "polite");
    dateInput.setAttribute("aria-describedby", dateError.id);
    entry.append(dateInput, submitDate, dateError);

    const setDateError = message => {
      dateError.textContent = message;
      if (message) dateInput.setAttribute("aria-invalid", "true");
      else dateInput.removeAttribute("aria-invalid");
      this.position();
    };
    const applyDate = () => {
      const key = FlightSearchPicker.parseTypedDate(dateInput.value);
      if (key && isAllowed(key)) {
        onSelect(key);
        return;
      }
      let message = flightText("Enter a valid date in {format} format.", { format });
      if (key) {
        const tooEarly = min && key < min;
        const limit = tooEarly ? min : max;
        const date = limit.split("-").reverse().join("/");
        message = flightText(tooEarly ? "Enter a date on or after {date}." : "Enter a date on or before {date}.", { date });
      }
      setDateError(message);
      dateInput.focus({ preventScroll: true });
    };
    submitDate.addEventListener("click", applyDate);
    dateInput.addEventListener("input", () => {
      if (dateError.textContent) setDateError("");
    });
    dateInput.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      applyDate();
    });

    previous.setAttribute("aria-label", flightText("Previous month"));
    next.setAttribute("aria-label", flightText("Next month"));
    heading.setAttribute("aria-live", "polite");
    navigation.append(previous, heading, next);
    const monthSelect = make("select", "");
    const yearSelect = make("select", "");
    if (quick) {
      content.classList.add("calendar-quick");
      const jump = make("div", "", "calendar-jump");
      const name = new Intl.DateTimeFormat(flightLocale(), { month: "long" });
      for (let month = 0; month < 12; month++) monthSelect.add(new Option(name.format(new Date(2024, month, 1)), month));
      for (let year = firstAllowed.getFullYear(); year <= lastAllowed.getFullYear(); year++) yearSelect.add(new Option(year, year));
      monthSelect.setAttribute("aria-label", flightText("Month"));
      yearSelect.setAttribute("aria-label", flightText("Year"));
      jump.append(monthSelect, yearSelect);
      navigation.insertBefore(jump, next);
      jump.addEventListener("change", () => setMonth(new Date(Number(yearSelect.value), Number(monthSelect.value), 1, 12)));
    }
    if (singleMonth) content.classList.add("calendar-single-month");
    calendar.append(navigation, months);
    content.append(entry, calendar);

    const render = () => {
      const monthCount = quick || singleMonth || this.compact.matches ? 1 : 2;
      months.replaceChildren();
      previous.disabled = Boolean(firstAllowed && firstMonth <= new Date(firstAllowed.getFullYear(), firstAllowed.getMonth(), 1, 12));
      next.disabled = Boolean(lastAllowed && new Date(firstMonth.getFullYear(), firstMonth.getMonth() + 1, 1, 12) > lastAllowed);
      if (quick) {
        monthSelect.value = firstMonth.getMonth();
        yearSelect.value = firstMonth.getFullYear();
        for (const option of monthSelect.options) {
          const month = Number(option.value);
          const year = firstMonth.getFullYear();
          option.disabled = new Date(year, month + 1, 0, 12) < firstAllowed || new Date(year, month, 1, 12) > lastAllowed;
        }
      }
      const labels = [];

      for (let offset = 0; offset < monthCount; offset++) {
        const month = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1, 12);
        const label = monthLabel.format(month);
        labels.push(label);
        const section = make("section", "", "calendar-month");
        const grid = make("div", "", "calendar-days");
        section.setAttribute("aria-label", label);
        if (!quick) section.append(make("h3", label));

        for (const weekday of weekdayLabels) {
          const caption = make("span", weekday, "calendar-weekday");
          caption.setAttribute("aria-hidden", "true");
          grid.append(caption);
        }
        for (let index = 0; index < (month.getDay() - weekStart + 7) % 7; index++) grid.append(make("span", ""));
        const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        for (let day = 1; day <= days; day++) {
          const date = new Date(month.getFullYear(), month.getMonth(), day, 12);
          const key = dateKey(date);
          const choice = button(String(day), "calendar-day");
          choice.dataset.day = key;
          choice.disabled = !isAllowed(key);
          choice.tabIndex = key === dateKey(active) ? 0 : -1;
          choice.setAttribute("aria-label", dayLabel.format(date));
          choice.setAttribute("aria-pressed", String(key === value));
          if (openOnToday && key === today) choice.setAttribute("aria-current", "date");
          if (key === start || key === end) choice.classList.add("calendar-endpoint");
          if (start && end && key > start && key < end) choice.classList.add("calendar-in-range");
          choice.addEventListener("focus", () => {
            months.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
            active = date;
            choice.tabIndex = 0;
          });
          choice.addEventListener("click", () => onSelect(key));
          grid.append(choice);
        }
        section.append(grid);
        months.append(section);
      }
      heading.textContent = labels.join(flightText(" and "));
      this.position();
    };

    const focusDay = () => months.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    const setMonth = date => {
      active = clampDate(date);
      firstMonth = new Date(active.getFullYear(), active.getMonth(), 1, 12);
      render();
    };
    const shiftMonth = offset => {
      setMonth(new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1, 12));
      if (offset < 0 ? previous.disabled : next.disabled) focusDay();
    };
    previous.addEventListener("click", () => shiftMonth(-1));
    next.addEventListener("click", () => shiftMonth(1));
    months.addEventListener("keydown", event => {
      if (!event.target.matches("[data-day]")) return;
      const weekday = (active.getDay() - weekStart + 7) % 7;
      const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      const date = new Date(active.getFullYear(), active.getMonth(), active.getDate() + offsets[event.key], 12);
      if (!isAllowed(dateKey(date))) return;
      active = date;
      if (!months.querySelector(`[data-day="${dateKey(date)}"]`)) {
        firstMonth = new Date(active.getFullYear(), active.getMonth(), 1, 12);
        render();
      }
      const target = months.querySelector(`[data-day="${dateKey(date)}"]`);
      if (target) {
        months.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
        target.tabIndex = 0;
        target.focus();
      }
    });
    const focusEntry = () => {
      dateInput.focus({ preventScroll: true });
      dateInput.select();
    };
    return { content, render, focusDay, focusEntry };
  }

  dateField(input, field, { title, min, max, viewDate, inline = false, quick = true }) {
    const { make, dateKey } = FlightSearchPicker;
    const control = FlightSearchPicker.button("", "date-calendar-trigger");
    control.disabled = Boolean(input.min && input.max && input.min > input.max);
    control.setAttribute("aria-label", flightText("Open calendar for {field}", { field: flightText(title) }));
    control.setAttribute("aria-expanded", "false");
    control.append(flightIcon("calendar-month", "ink-icon"));
    field.classList.add("styled-date-field");
    const region = inline ? make("div", "", "inline-date-calendar") : null;
    if (region) {
      region.hidden = true;
      field.after(region);
    }
    field.append(control);

    function closeInline(restoreFocus = false) {
      region.hidden = true;
      region.replaceChildren();
      control.setAttribute("aria-expanded", "false");
      if (restoreFocus) control.focus();
    }

    control.addEventListener("click", () => {
      const value = input.value;
      const options = {
        title: flightText(title), value, min: input.min || min, max: input.max || max,
        viewDate: value || viewDate || dateKey(new Date()), quick, singleMonth: true,
        onSelect: date => {
          input.value = date;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          if (inline) {
            closeInline(true);
            this.position();
          } else this.close(true);
        },
      };
      if (!inline) {
        if (this.anchor === control) this.close(true);
        else this.calendar(control, options);
        return;
      }
      if (!region.hidden) {
        closeInline(true);
        this.position();
        return;
      }
      this.inlineDateClose?.();
      this.inlineDateClose = closeInline;
      const { content, render, focusDay, focusEntry } = this.calendarContent(options);
      region.replaceChildren(content);
      region.hidden = false;
      control.setAttribute("aria-expanded", "true");
      render();
      region.scrollIntoView({ block: "nearest" });
      if (quick || matchMedia("(pointer: coarse)").matches) focusDay();
      else focusEntry();
    });
    if (region) region.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeInline(true);
      this.position();
    });
    return region ? closeInline : undefined;
  }

  travelers(anchor, travelers, childBirthDates, departure, onDone, { focusInvalid = false, lastDate, trip } = {}) {
    const { make, button } = FlightSearchPicker;
    const draft = { ...travelers };
    const content = make("form", "", "traveler-picker");
    const rows = [
      ["adults", "Adult", "12 years and above"],
      ["children", "Child", "2–11 years"],
      ["infants", "Infant", "Below 2 years"],
    ];
    const refreshRows = [];
    const childSection = make("div", "", "child-birth-section");
    const childFields = make("div", "", "child-birth-fields");
    const childHint = make("p", flightText("Enter DOB exactly as it appears on passport."), "child-birth-hint");
    childHint.id = "child-birth-hint";
    childSection.append(childFields, childHint);
    const { min, max } = flightChildBirthDateRange(departure, lastDate);

    const renderChildFields = (initialDates = []) => {
      while (childFields.childElementCount > draft.children) childFields.lastElementChild.remove();
      while (childFields.childElementCount < draft.children) {
        const index = childFields.childElementCount;
        const entry = make("div", "", "child-birth-entry");
        const label = make("label", "");
        const control = make("span", "", "child-birth-control");
        const display = make("span", "", "child-birth-display");
        display.setAttribute("aria-hidden", "true");
        const feedback = make("p", "", "child-birth-feedback");
        const input = document.createElement("input");
        input.type = "date";
        input.id = "child-birth-date-" + (index + 1);
        feedback.id = input.id + "-feedback";
        label.htmlFor = input.id;
        input.required = true;
        input.min = min;
        input.max = max;
        input.value = initialDates[index] ?? "";
        function updateDate(showRequired = false) {
          display.textContent = input.value ? input.value.split("-").reverse().join("/") : "DD/MM/YYYY";
          let message = "";
          if (input.value && !isFlightChildBirthDate(input.value, departure)) {
            message = "Children must be 2–11 years old on the departure date.";
          } else if (input.value && input.value < min) {
            message = trip === "round" ? "Children must be under 12 on the return date."
              : "Children must be under 12 on the last flight.";
          } else if (!input.value && showRequired) {
            message = "Enter a date of birth.";
          }
          const invalidAge = Boolean(input.value && message);
          input.setCustomValidity(invalidAge ? flightText(message) : "");
          feedback.textContent = flightText(message);
          feedback.hidden = !message;
          if (message) input.setAttribute("aria-invalid", "true");
          else input.removeAttribute("aria-invalid");
          input.setAttribute("aria-describedby", message ? `${feedback.id} ${childHint.id}` : childHint.id);
        }
        input.addEventListener("input", () => updateDate());
        input.addEventListener("invalid", () => updateDate(true));
        control.append(input, display);
        label.append(make("span", flightText("CHILD {number} · Date of Birth", { number: index + 1 })));
        entry.append(label, control, feedback);
        childFields.append(entry);
        const departureYear = Number(departure.slice(0, 4));
        this.dateField(input, control, {
          title: label.firstElementChild.textContent,
          viewDate: (departureYear - 6) + departure.slice(4),
          inline: true,
        });
        updateDate(focusInvalid);
      }
      childSection.hidden = !draft.children;
    };

    for (const [key, label, age] of rows) {
      const row = make("div", "", "traveler-row");
      const badge = make("span", "", `traveler-badge traveler-badge-${key}`);
      badge.setAttribute("aria-hidden", "true");
      const info = make("span", "", "traveler-description");
      const steps = make("span", "", "traveler-stepper");
      const minus = button("", "traveler-step");
      const plus = button("", "traveler-step traveler-step-add");
      const count = make("output", String(draft[key]), "traveler-count");
      minus.setAttribute("aria-label", flightText("Remove one from {group}", { group: flightText(label).toLowerCase() }));
      plus.setAttribute("aria-label", flightText("Add one to {group}", { group: flightText(label).toLowerCase() }));
      count.setAttribute("aria-label", flightText(label));
      info.append(make("strong", flightText(label)), make("small", flightText(age)));
      steps.append(minus, count, plus);
      row.append(badge, info, steps);
      content.append(row);
      if (key === "children") content.append(childSection);

      const changeCount = (delta, control) => {
        if (control.disabled) return;
        draft[key] += delta;
        refreshRows.forEach(refresh => refresh());
        if (key === "children") {
          renderChildFields();
          this.position();
        }
        if (control.disabled) (delta > 0 ? minus : plus).focus({ preventScroll: true });
      };
      minus.addEventListener("click", () => changeCount(-1, minus));
      plus.addEventListener("click", () => changeCount(1, plus));
      refreshRows.push(() => {
        count.value = draft[key];
        minus.disabled = draft[key] <= (key === "adults" ? Math.max(1, draft.infants) : 0);
        plus.disabled = travelerCount(draft) >= 9 || (key === "infants" && draft.infants >= draft.adults);
      });
    }

    const footer = make("div", "", "traveler-footer");
    const done = button(flightText("Done"), "traveler-done yellow-action");
    done.type = "submit";
    footer.append(done);
    content.append(footer);
    content.addEventListener("submit", event => {
      event.preventDefault();
      onDone(draft, [...childFields.querySelectorAll("input")].map(input => input.value));
    });
    refreshRows.forEach(refresh => refresh());
    renderChildFields(childBirthDates);
    this.show(anchor, "travelers", flightText("Traveler"), content);
    const firstInvalid = focusInvalid && childFields.querySelector('[aria-invalid="true"]');
    if (firstInvalid) firstInvalid.focus();
    else this.heading.focus({ preventScroll: true });
  }

  static searchText(text) {
    return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  static dateKey(date) {
    return [
      String(date.getFullYear()).padStart(4, "0"),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  }

  static dateObject(date) {
    return new Date(`${date}T12:00:00`);
  }

  static parseTypedDate(value) {
    const text = value.trim();
    let key = text;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      const parts = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ?? text.match(/^(\d{2})(\d{2})(\d{4})$/);
      if (!parts) return "";
      const [, day, month, year] = parts;
      key = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
    }
    if (key.startsWith("0000-")) return "";
    return isFlightDate(key) ? key : "";
  }

  static make(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    return element;
  }

  static button(text, className) {
    const button = FlightSearchPicker.make("button", text, className);
    button.type = "button";
    return button;
  }
}
