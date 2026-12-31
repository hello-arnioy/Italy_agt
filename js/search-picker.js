"use strict";

class FlightSearchPicker {
  static dateFeedbackCount = 0;

  constructor(panel, airports) {
    this.panel = panel;
    this.heading = panel.querySelector(".picker-header h2");
    this.heading.tabIndex = -1;
    this.body = panel.querySelector("[data-picker-body], #picker-body");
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

    panel.querySelector(".picker-header button").addEventListener("click", () => this.close(true));
    document.addEventListener("pointerdown", event => {
      if (!this.anchor || panel.contains(event.target) || this.anchor.contains(event.target)) return;
      this.close();
    });
    document.addEventListener("keydown", event => {
      if (!this.anchor || this.secondaryCalendar?.anchor || event.defaultPrevented || event.key !== "Escape") return;
      event.preventDefault();
      this.close(true);
    });
    document.addEventListener("focusin", event => {
      if (this.anchor && !panel.contains(event.target) && !this.anchor.contains(event.target)) this.close();
    });
    window.addEventListener("resize", () => this.position());
    window.addEventListener("scroll", () => this.position(), { passive: true, capture: true });
    window.visualViewport?.addEventListener("resize", () => this.position());
    window.visualViewport?.addEventListener("scroll", () => this.position());
  }

  show(anchor, kind, title, content) {
    this.secondaryCalendar?.close();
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

  // Hands the open picker to the next field without closing it.
  moveTo(anchor) {
    this.anchor?.setAttribute("aria-expanded", "false");
    this.anchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    this.position();
  }

  close(restoreFocus = false) {
    if (!this.anchor) return;
    const anchor = this.anchor;
    this.secondaryCalendar?.close();
    this.anchor = null;
    anchor.setAttribute("aria-expanded", "false");
    this.panel.hidePopover();
    if (restoreFocus) anchor.focus({ preventScroll: true });
  }

  position() {
    if (!this.anchor) return;
    const anchor = (this.anchor.closest("[data-calendar-anchor]") ?? this.anchor).getBoundingClientRect();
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
    const preferAbove = this.anchor.dataset.pickerPlacement === "above";
    const displayAbove = (preferAbove && above >= preferred) || (below < preferred && above > below);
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
    const apply = button(flightText("Continue"), "primary");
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

  calendarPickerFor(control) {
    const dialog = control.closest("dialog");
    const insidePicker = this.panel.contains(control);
    if (!insidePicker && (!dialog || dialog.contains(this.panel))) return this;

    if (!this.secondaryCalendar) {
      const panel = FlightSearchPicker.make("div", "", "secondary-date-picker");
      panel.id = this.panel.id + "-date";
      panel.popover = "manual";
      panel.setAttribute("role", "dialog");
      const header = FlightSearchPicker.make("div", "", "picker-header");
      const heading = FlightSearchPicker.make("h2", "");
      heading.id = panel.id + "-heading";
      panel.setAttribute("aria-labelledby", heading.id);
      const close = FlightSearchPicker.button("", "symbol-action");
      close.setAttribute("aria-label", flightText("Close picker"));
      close.append(flightIcon("close", "ink-icon"));
      header.append(heading, close);
      const body = FlightSearchPicker.make("div", "");
      body.dataset.pickerBody = "";
      panel.append(header, body);
      this.secondaryCalendar = new FlightSearchPicker(panel, {});
    }
    (insidePicker ? this.panel : dialog).append(this.secondaryCalendar.panel);
    return this.secondaryCalendar;
  }

  calendar(anchor, options) {
    const { content, render, focusDay } = this.calendarContent(options);
    this.show(anchor, "calendar", options.title, content);
    render();
    focusDay();
  }

  calendarContent({
    value, start = value, end, min, max, viewDate, openOnToday = false,
    twoMonths = false, selectReturn = false, onRangeStart, onRangeSelect, onSelect,
    rangeStartPrompt = "Select departure date", rangeEndPrompt = "Select return date", showRangePrompt = true,
  }) {
    const { make, button, dateKey, dateObject } = FlightSearchPicker;
    const content = make("div", "", "calendar-picker");
    content.classList.toggle("calendar-two-months", twoMonths);
    const rangePrompt = make("p", "", "calendar-range-prompt");
    rangePrompt.classList.toggle("visually-hidden", !showRangePrompt);
    rangePrompt.setAttribute("role", "status");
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
    let choosingReturn = Boolean(onRangeSelect && selectReturn && start && isAllowed(start));
    const today = dateKey(new Date());
    let active = dateObject(openOnToday ? today : value || viewDate || min || today);
    active = clampDate(active);
    let firstMonth = new Date(active.getFullYear(), active.getMonth(), 1, 12);
    const mondayFirst = document.documentElement.lang === "it";
    const weekStart = mondayFirst ? 1 : 0;
    const weekdayLabels = mondayFirst ? ["Lu", "Ma", "Me", "Gi", "Ve", "Sa", "Do"] : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    const monthLabel = new Intl.DateTimeFormat(flightLocale(), { month: "long", year: "numeric" });
    const dayLabel = new Intl.DateTimeFormat(flightLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    previous.setAttribute("aria-label", flightText("Previous month"));
    next.setAttribute("aria-label", flightText("Next month"));
    heading.setAttribute("aria-live", "polite");
    navigation.append(previous, heading, next);
    const monthSelect = make("select", "");
    const yearSelect = make("select", "");
    const jump = make("div", "", "calendar-jump");
    const name = new Intl.DateTimeFormat(flightLocale(), { month: "long" });
    for (let month = 0; month < 12; month++) monthSelect.add(new Option(name.format(new Date(2024, month, 1)), month));
    const currentYear = Number(today.slice(0, 4));
    monthSelect.setAttribute("aria-label", flightText("Month"));
    yearSelect.setAttribute("aria-label", flightText("Year"));
    jump.append(monthSelect, yearSelect);
    navigation.insertBefore(jump, next);
    jump.addEventListener("change", () => setMonth(new Date(Number(yearSelect.value), Number(monthSelect.value), 1, 12)));
    if (onRangeSelect) content.append(rangePrompt);
    content.append(navigation, months);

    const previewRange = date => {
      const previewEnd = choosingReturn && !end && date > start ? date : "";
      for (const day of months.querySelectorAll("[data-day]")) {
        day.classList.toggle("calendar-range-preview", day.dataset.day > start && day.dataset.day <= previewEnd);
      }
    };
    months.addEventListener("pointerleave", () => previewRange(""));

    function chooseDay(date) {
      if (!onRangeSelect) {
        onSelect(date);
        return;
      }
      if (choosingReturn && date >= start) {
        onRangeSelect(start, date);
        return;
      }
      start = date;
      end = "";
      choosingReturn = true;
      active = dateObject(date);
      onRangeStart?.(date);
      render();
      focusDay();
    }

    const render = () => {
      months.replaceChildren();
      previous.disabled = Boolean(firstAllowed && firstMonth <= new Date(firstAllowed.getFullYear(), firstAllowed.getMonth(), 1, 12));
      next.disabled = Boolean(lastAllowed && new Date(firstMonth.getFullYear(), firstMonth.getMonth() + 1, 1, 12) > lastAllowed);
      const year = firstMonth.getFullYear();
      const initialYear = firstAllowed?.getFullYear() ?? Math.min(year, currentYear - 120);
      const finalYear = lastAllowed?.getFullYear() ?? Math.max(year, currentYear + 30);
      if (yearSelect.options[0]?.value !== String(initialYear) || yearSelect.options[yearSelect.length - 1]?.value !== String(finalYear)) {
        yearSelect.replaceChildren(...Array.from({ length: finalYear - initialYear + 1 }, (_, index) => {
          const optionYear = initialYear + index;
          return new Option(optionYear, optionYear);
        }));
      }
      monthSelect.value = firstMonth.getMonth();
      yearSelect.value = year;
      for (const option of monthSelect.options) {
        const month = Number(option.value);
        option.disabled = Boolean(
          (firstAllowed && new Date(year, month + 1, 0, 12) < firstAllowed)
          || (lastAllowed && new Date(year, month, 1, 12) > lastAllowed)
        );
      }
      if (onRangeSelect) {
        rangePrompt.textContent = flightText(choosingReturn ? rangeEndPrompt : rangeStartPrompt);
      }
      const labels = [];
      for (let offset = 0; offset < (twoMonths ? 2 : 1); offset++) {
        const month = new Date(year, firstMonth.getMonth() + offset, 1, 12);
        const label = monthLabel.format(month);
        labels.push(label);
        const section = make("section", "", "calendar-month");
        const grid = make("div", "", "calendar-days");
        section.setAttribute("aria-label", label);
        if (twoMonths) section.append(make("h3", label, "calendar-month-title"));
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
          choice.setAttribute("aria-pressed", String(onRangeSelect ? key === start || key === end : key === value));
          if (openOnToday && key === today) choice.setAttribute("aria-current", "date");
          if (key === start || key === end) choice.classList.add("calendar-endpoint");
          if (start && end && key > start && key < end) choice.classList.add("calendar-in-range");
          choice.addEventListener("focus", () => {
            months.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
            active = date;
            choice.tabIndex = 0;
            if (onRangeSelect) previewRange(key);
          });
          choice.addEventListener("click", () => chooseDay(key));
          if (onRangeSelect) choice.addEventListener("pointerenter", () => previewRange(key));
          grid.append(choice);
        }
        section.append(grid);
        months.append(section);
      }
      heading.textContent = labels.join(" – ");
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
    return { content, render, focusDay };
  }

  dateFilter(button, clearButton, title, onChange) {
    const label = FlightSearchPicker.make("span", "");
    button.replaceChildren(label, flightIcon("calendar-month", "ink-icon"));
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", this.panel.id);
    button.setAttribute("aria-expanded", "false");
    let value = "";

    function translate() {
      const name = flightText(title);
      label.textContent = value ? FlightSearchPicker.formatTypedDate(value) : name;
      button.setAttribute("aria-label", value ? `${name}, ${label.textContent}` : name);
      button.toggleAttribute("data-date-selected", Boolean(value));
      clearButton.hidden = !value;
    }

    const clear = () => {
      if (this.anchor === button) this.close();
      value = "";
      translate();
    };

    button.addEventListener("click", () => {
      if (this.anchor === button) {
        this.close(true);
        return;
      }
      this.calendar(button, {
        title: flightText(title),
        value,
        onSelect: date => {
          value = date;
          translate();
          this.close(true);
          onChange?.();
        },
      });
    });
    clearButton.addEventListener("click", () => {
      clear();
      button.focus();
      onChange?.();
    });
    translate();
    return { get value() { return value; }, clear, translate };
  }

  dateField(input, field, {
    title, min, max, viewDate,
    calendarOptions = () => ({}), validateDate = () => "", onDate, onPick,
    feedbackAnchor = field, requiredMessage = "Enter a date.",
  }) {
    const { make, dateKey, parseTypedDate, formatTypedDate } = FlightSearchPicker;
    const maxDigits = 8;
    const digitCount = value => value.replace(/\D/g, "").length;
    let previousText = input.value;
    let edited = false;
    let showIncomplete = false;
    let showMissing = false;
    const control = FlightSearchPicker.button("", "date-calendar-trigger");
    control.disabled = Boolean(input.min && input.max && input.min > input.max);
    control.setAttribute("aria-expanded", "false");
    control.append(flightIcon("calendar-month", "ink-icon"));
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.maxLength = maxDigits + 2;
    field.classList.add("styled-date-field");
    field.dataset.calendarAnchor = "";
    control.setAttribute("aria-haspopup", "dialog");
    control.setAttribute("aria-controls", this.panel.id);
    field.append(control);
    const feedback = make("span", "", "date-field-error");
    feedback.id = `date-field-error-${++FlightSearchPicker.dateFeedbackCount}`;
    feedback.setAttribute("role", "status");
    feedbackAnchor.after(feedback);
    input.setAttribute("aria-describedby", [input.getAttribute("aria-describedby"), feedback.id].filter(Boolean).join(" "));

    function settings() {
      return { min: input.min || min, max: input.max || max, ...calendarOptions() };
    }

    function translate() {
      const format = flightText("DD/MM/YYYY");
      input.placeholder = input.dataset.datePlaceholder && document.activeElement !== input
        ? flightText(input.dataset.datePlaceholder) : format;
      input.setAttribute("aria-description", flightText("Type a date ({format})", { format }));
      control.setAttribute("aria-label", flightText("Open calendar for {field}", { field: flightText(title) }));
      return validate();
    }

    const validate = () => {
      const date = parseTypedDate(input.value);
      const { min, max } = settings();
      const complete = digitCount(input.value) === maxDigits || input.value.length === input.maxLength;
      let message = "";
      if (input.value && !date) {
        message = complete ? flightText("Enter a valid date.")
          : flightText("Enter a valid date in {format} format.", { format: flightText("DD/MM/YYYY") });
      } else if (date) {
        message = validateDate(date);
        if (!message && min && date < min) message = flightText("Enter a date on or after {date}.", { date: formatTypedDate(min) });
        if (!message && max && date > max) message = flightText("Enter a date on or before {date}.", { date: formatTypedDate(max) });
      }
      input.setCustomValidity(message);
      const showError = showIncomplete || (edited && (date || complete));
      const missingMessage = showMissing && input.validity.valueMissing ? flightText(requiredMessage) : "";
      const visibleMessage = missingMessage || (showError ? message : "");
      if (visibleMessage) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
      if (feedback.textContent !== visibleMessage) {
        feedback.textContent = visibleMessage;
        if (this.panel.contains(feedback)) this.position();
      }
      return date;
    };

    function write(date) {
      input.value = formatTypedDate(date);
      previousText = input.value;
      edited = showIncomplete = showMissing = false;
      validate();
    }

    const close = (restoreFocus = false) => {
      const calendar = this.secondaryCalendar?.anchor === control ? this.secondaryCalendar : this;
      if (calendar.anchor === control) calendar.close(restoreFocus);
    };

    input.addEventListener("focus", translate);
    input.addEventListener("beforeinput", event => {
      const text = event.data ?? event.dataTransfer?.getData("text/plain");
      if (!text) return;
      const replacement = input.value.slice(0, input.selectionStart) + text + input.value.slice(input.selectionEnd);
      if (digitCount(replacement) > maxDigits) event.preventDefault();
    });
    input.addEventListener("input", event => {
      if (digitCount(input.value) > maxDigits) {
        input.value = previousText;
        return;
      }
      if (event.isComposing) return;
      FlightSearchPicker.insertDateSeparators(input, event);
      previousText = input.value;
      edited = true;
      showIncomplete = showMissing = false;
      const date = validate();
      if (input.validity.valid) onDate?.(date);
    });
    input.addEventListener("blur", () => {
      showIncomplete = true;
      const date = translate();
      if (date && input.validity.valid) input.value = formatTypedDate(date);
      previousText = input.value;
    });
    input.addEventListener("invalid", () => {
      showIncomplete = showMissing = true;
      validate();
    });
    control.addEventListener("click", () => {
      if (this.anchor === control || this.secondaryCalendar?.anchor === control) {
        close(true);
        return;
      }
      const value = parseTypedDate(input.value);
      const options = {
        title: flightText(title), value, viewDate: value || viewDate || dateKey(new Date()),
        ...settings(),
        onSelect: date => {
          write(date);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          close(true);
          this.position();
          onPick?.(date);
        },
      };
      const calendar = this.calendarPickerFor(control);
      control.setAttribute("aria-controls", calendar.panel.id);
      calendar.calendar(control, options);
    });
    translate();
    return { write, translate, close };
  }

  travelers(anchor, travelers, childAges, onDone, { focusInvalid = false } = {}) {
    const { make, button } = FlightSearchPicker;
    const draft = { ...travelers };
    const content = make("form", "", "traveler-picker");
    const rows = [
      ["adults", "Adult", "12 years and above"],
      ["children", "Child", "2–11 years"],
      ["infants", "Infant", "Below 2 years"],
    ];
    const refreshRows = [];
    const childSection = make("div", "", "child-age-section");
    const childFields = make("div", "", "child-age-fields");
    childSection.append(childFields);

    const renderChildFields = (initialAges = []) => {
      while (childFields.childElementCount > draft.children) childFields.lastElementChild.remove();
      while (childFields.childElementCount < draft.children) {
        const index = childFields.childElementCount;
        const entry = make("div", "", "child-age-entry");
        const label = make("label", flightText("CHILD {number} · Age", { number: index + 1 }));
        const select = document.createElement("select");
        select.id = "child-age-" + (index + 1);
        select.required = true;
        label.htmlFor = select.id;
        const placeholder = new Option(flightText("Select age"), "");
        placeholder.disabled = true;
        select.append(placeholder, ...FLIGHT_CHILD_AGES.map(age =>
          new Option(flightText("{age} years", { age }), String(age))));
        select.value = initialAges[index] ?? "";
        entry.append(label, select);
        childFields.append(entry);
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
    const done = button(flightText("Done"), "traveler-done primary");
    done.type = "submit";
    footer.append(done);
    content.append(footer);
    content.addEventListener("submit", event => {
      event.preventDefault();
      onDone(draft, [...childFields.querySelectorAll("select")].map(select => Number(select.value)));
    });
    refreshRows.forEach(refresh => refresh());
    renderChildFields(childAges);
    this.show(anchor, "travelers", flightText("Traveler"), content);
    const firstInvalid = focusInvalid && childFields.querySelector("select:invalid");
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

  static formatTypedDate(date) {
    return date ? date.split("-").reverse().join("/") : "";
  }

  static insertDateSeparators(input, event) {
    const raw = input.value;
    const pasted = event.inputType === "insertFromPaste" || event.data?.length > 1;
    if (pasted || /^\s*\d{4}-\d{2}-\d{2}\s*$/.test(raw)) {
      const date = FlightSearchPicker.parseTypedDate(raw);
      if (date) {
        const formatted = FlightSearchPicker.formatTypedDate(date);
        if (formatted !== raw) input.value = formatted;
        return;
      }
    }
    if (!/^[\d/]*$/.test(raw)) return;
    if (event.data === "/" && input.selectionStart === raw.length && /^(?:\d{2}\/)?\d\/$/.test(raw)) {
      input.value = raw.slice(0, -2) + "0" + raw.slice(-2);
      return;
    }

    const digits = raw.replaceAll("/", "");
    const deleting = event.inputType?.startsWith("delete");
    const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean);
    let formatted = parts.join("/");
    if (!deleting && (digits.length === 2 || digits.length === 4)) formatted += "/";
    if (formatted === raw) return;

    const digitEnds = [...formatted.matchAll(/\d/g)].map(match => match.index + 1);
    const caret = position => {
      const count = raw.slice(0, position).replaceAll("/", "").length;
      const end = digitEnds[count - 1] ?? 0;
      return formatted[end] === "/" && event.inputType !== "deleteContentBackward" ? end + 1 : end;
    };
    const start = caret(input.selectionStart);
    const end = caret(input.selectionEnd);
    input.value = formatted;
    input.setSelectionRange(start, end);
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
