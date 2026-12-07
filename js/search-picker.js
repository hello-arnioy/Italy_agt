"use strict";

class FlightSearchPicker {
  constructor(panel) {
    this.panel = panel;
    this.heading = panel.querySelector("#picker-heading");
    this.heading.tabIndex = -1;
    this.body = panel.querySelector("#picker-body");
    this.anchor = null;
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
    const edge = 12;
    const gap = 8;
    if (anchor.bottom < viewportTop || anchor.top > document.documentElement.clientHeight) {
      this.close();
      return;
    }

    this.panel.style.setProperty("--picker-available-width", `${viewportWidth - edge * 2}px`);
    const panelWidth = this.panel.offsetWidth;
    const left = Math.min(Math.max(anchor.left, edge), viewportWidth - panelWidth - edge);
    const below = Math.max(0, viewportBottom - anchor.bottom - gap - edge);
    const above = Math.max(0, Math.min(anchor.top, viewportBottom) - viewportTop - gap - edge);
    const borderHeight = this.panel.offsetHeight - this.panel.clientHeight;
    const preferred = this.panel.querySelector(".picker-header").offsetHeight + this.body.scrollHeight + borderHeight;
    const displayAbove = below < preferred && above > below;
    const height = Math.min(preferred, displayAbove ? above : below);

    this.panel.style.left = `${left}px`;
    this.panel.style.top = `${displayAbove ? Math.min(anchor.top, viewportBottom) - height - gap : anchor.bottom + gap}px`;
    this.panel.style.maxHeight = `${height}px`;
  }

  airports(anchor, { title, airports, selected, excluded, onSelect }) {
    const content = FlightSearchPicker.make("div", "", "airport-picker");
    const field = FlightSearchPicker.make("label", "", "airport-filter");
    const input = document.createElement("input");
    const options = FlightSearchPicker.make("div", "", "airport-options");
    input.type = "search";
    input.autocomplete = "off";
    input.placeholder = "City, airport, or code";
    input.setAttribute("aria-label", "Search by city, airport, or code");
    field.append(input);
    content.append(field, options);

    const update = () => {
      const query = input.value.trim().toLowerCase().split(/\s+/);
      options.replaceChildren();
      for (const [code, [city, country, airport]] of Object.entries(airports)) {
        const name = `${code} ${city} ${country} ${airport}`.toLowerCase();
        if (code === excluded || !query.every(term => name.includes(term))) continue;

        const option = FlightSearchPicker.button("", "airport-option");
        option.dataset.code = code;
        option.setAttribute("aria-pressed", String(code === selected));
        const symbol = FlightSearchPicker.make("span", "✈", "airport-symbol");
        symbol.setAttribute("aria-hidden", "true");
        const details = FlightSearchPicker.make("span", "", "airport-details");
        const nameLine = FlightSearchPicker.make("span", "", "airport-name");
        nameLine.append(FlightSearchPicker.make("strong", airport), FlightSearchPicker.make("span", code, "airport-code"));
        details.append(nameLine, FlightSearchPicker.make("small", `${city}, ${country}`));
        option.append(symbol, details);
        option.addEventListener("click", () => onSelect(code));
        options.append(option);
      }
      if (!options.children.length) {
        const empty = FlightSearchPicker.make("p", "No matching airports.", "airport-empty");
        empty.setAttribute("role", "status");
        options.append(empty);
      }
    };

    input.addEventListener("input", () => {
      update();
      this.position();
    });
    content.addEventListener("keydown", event => {
      const matches = [...options.querySelectorAll("button")];
      if (!matches.length) return;
      const index = matches.indexOf(event.target);
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          matches[Math.min(index + 1, matches.length - 1)].focus();
          break;
        case "ArrowUp":
          event.preventDefault();
          (matches[index - 1] ?? input).focus();
          break;
        case "Enter":
          if (event.target === input) {
            event.preventDefault();
            matches[0].click();
          }
          break;
      }
    });
    update();
    this.show(anchor, "airport", title, content);
    input.focus({ preventScroll: true });
  }

  calendar(anchor, { title, value, start, end, min, viewDate, onSelect }) {
    const { make, button, dateKey, dateObject } = FlightSearchPicker;
    const content = make("div", "", "calendar-picker");
    const navigation = make("div", "", "calendar-navigation");
    const months = make("div", "", "calendar-months");
    const heading = make("span", "", "visually-hidden");
    const previous = button("‹", "calendar-arrow");
    const next = button("›", "calendar-arrow");
    const firstAllowed = min ? dateObject(min) : null;
    let active = dateObject(viewDate || value || min || dateKey(new Date()));
    if (firstAllowed && active < firstAllowed) active = firstAllowed;
    let firstMonth = new Date(active.getFullYear(), active.getMonth(), 1, 12);
    const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
    const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

    previous.setAttribute("aria-label", "Previous month");
    next.setAttribute("aria-label", "Next month");
    heading.setAttribute("aria-live", "polite");
    navigation.append(previous, heading, next);
    content.append(navigation, months);

    const render = () => {
      const monthCount = this.compact.matches ? 1 : 2;
      months.replaceChildren();
      previous.disabled = Boolean(firstAllowed && firstMonth <= new Date(firstAllowed.getFullYear(), firstAllowed.getMonth(), 1, 12));
      const labels = [];

      for (let offset = 0; offset < monthCount; offset++) {
        const month = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1, 12);
        const label = monthLabel.format(month);
        labels.push(label);
        const section = make("section", "", "calendar-month");
        const grid = make("div", "", "calendar-days");
        section.setAttribute("aria-label", label);
        section.append(make("h3", label));

        for (const weekday of ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]) {
          const caption = make("span", weekday, "calendar-weekday");
          caption.setAttribute("aria-hidden", "true");
          grid.append(caption);
        }
        for (let index = 0; index < month.getDay(); index++) grid.append(make("span", ""));
        const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        for (let day = 1; day <= days; day++) {
          const date = new Date(month.getFullYear(), month.getMonth(), day, 12);
          const key = dateKey(date);
          const choice = button(String(day), "calendar-day");
          choice.dataset.day = key;
          choice.disabled = Boolean(min && key < min);
          choice.tabIndex = key === dateKey(active) ? 0 : -1;
          choice.setAttribute("aria-label", dayLabel.format(date));
          choice.setAttribute("aria-pressed", String(key === value));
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
      heading.textContent = labels.join(" and ");
      this.position();
    };

    const shiftMonth = offset => {
      firstMonth = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1, 12);
      active = firstAllowed && firstMonth < firstAllowed ? firstAllowed : firstMonth;
      render();
      if (offset < 0 && previous.disabled) months.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    };
    previous.addEventListener("click", () => shiftMonth(-1));
    next.addEventListener("click", () => shiftMonth(1));
    months.addEventListener("keydown", event => {
      if (!event.target.matches("[data-day]")) return;
      const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -active.getDay(), End: 6 - active.getDay() };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      const date = new Date(active.getFullYear(), active.getMonth(), active.getDate() + offsets[event.key], 12);
      if (firstAllowed && date < firstAllowed) return;
      active = date;
      if (!months.querySelector(`[data-day="${dateKey(date)}"]`)) {
        firstMonth = new Date(active.getFullYear(), active.getMonth(), 1, 12);
        render();
      }
      months.querySelector(`[data-day="${dateKey(date)}"]`)?.focus();
    });
    this.show(anchor, "calendar", title, content);
    render();
    months.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });

    this.calendarResize = new AbortController();
    this.compact.addEventListener("change", render, { signal: this.calendarResize.signal });
  }

  travelers(anchor, travelers, cabins, onDone) {
    const { make, button } = FlightSearchPicker;
    const draft = { ...travelers };
    const content = make("form", "", "traveler-picker");
    const rows = [
      ["adults", "Adult", "12 years and above"],
      ["children", "Child", "5–11 years"],
      ["kids", "Kid", "2–4 years"],
      ["infants", "Infant", "Below 2 years"],
    ];
    const refreshRows = [];

    for (const [key, label, age] of rows) {
      const row = make("div", "", "traveler-row");
      const badge = make("span", "", `traveler-badge traveler-badge-${key}`);
      badge.setAttribute("aria-hidden", "true");
      const info = make("span", "", "traveler-description");
      const steps = make("span", "", "traveler-stepper");
      const minus = button("", "traveler-step");
      const plus = button("", "traveler-step traveler-step-add");
      const count = make("output", String(draft[key]), "traveler-count");
      minus.setAttribute("aria-label", `Remove one from ${label.toLowerCase()}`);
      plus.setAttribute("aria-label", `Add one to ${label.toLowerCase()}`);
      count.setAttribute("aria-label", label);
      info.append(make("strong", label), make("small", age));
      steps.append(minus, count, plus);
      row.append(badge, info, steps);
      content.append(row);

      const changeCount = (delta, control) => {
        draft[key] += delta;
        refreshRows.forEach(refresh => refresh());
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

    const fieldset = make("fieldset", "", "cabin-options");
    const choices = make("div", "", "cabin-choices");
    fieldset.append(make("legend", "Cabin class"), choices);
    const cabinLabels = { "Economy Standard": "Economy", Business: "Business Class", First: "First Class" };
    for (const cabin of cabins) {
      const label = make("label", "");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "cabin";
      radio.value = cabin;
      radio.checked = cabin === draft.cabin;
      label.append(radio, make("span", cabinLabels[cabin] ?? cabin));
      choices.append(label);
    }
    const footer = make("div", "", "traveler-footer");
    const done = button("Done", "traveler-done");
    done.type = "submit";
    footer.append(done);
    content.append(fieldset, footer);
    content.addEventListener("submit", event => {
      event.preventDefault();
      draft.cabin = content.elements.cabin.value;
      onDone(draft);
    });
    refreshRows.forEach(refresh => refresh());
    this.show(anchor, "travelers", "Traveler & Class", content);
    this.heading.focus({ preventScroll: true });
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
