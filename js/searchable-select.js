"use strict";

function mountSearchableSelect(input, value, { emptyMessage, invalidMessage }) {
  const list = document.getElementById(input.getAttribute("aria-controls"));
  const status = list.nextElementSibling;
  let choices = [];
  let matches = [];
  let active = -1;
  let selected = null;

  function normalize(text) {
    return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(flightLocale());
  }

  function close() {
    list.hidden = true;
    status.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  }

  function highlight(index) {
    list.children[active]?.setAttribute("aria-selected", "false");
    active = index;
    const option = list.children[active];
    option.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  }

  function render() {
    const terms = selected ? [] : normalize(input.value.trim()).split(/\s+/).filter(Boolean);
    matches = choices.filter(({ label, searchText }) => {
      const text = normalize(searchText ?? label);
      return terms.every(term => text.includes(term));
    });
    list.replaceChildren(...matches.map(({ label }, index) => {
      const option = document.createElement("div");
      option.id = list.id + "-" + index;
      option.dataset.index = index;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.textContent = label;
      return option;
    }));
    active = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", "true");
    list.hidden = false;
    status.hidden = matches.length > 0;
    status.textContent = matches.length ? "" : flightText(emptyMessage);
  }

  function choose(choice) {
    selected = choice;
    input.value = choice?.label ?? "";
    value.value = choice?.value ?? "";
    input.setCustomValidity("");
    close();
  }

  input.addEventListener("focus", () => {
    if (selected) input.select();
  });
  input.addEventListener("click", render);
  input.addEventListener("input", () => {
    selected = null;
    value.value = "";
    input.setCustomValidity(input.value ? flightText(invalidMessage) : "");
    render();
  });
  input.addEventListener("blur", close);
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    const open = input.getAttribute("aria-expanded") === "true";
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) render();
      if (!matches.length) return;
      const next = event.key === "ArrowDown" ? Math.min(active + 1, matches.length - 1)
        : active < 0 ? matches.length - 1 : Math.max(active - 1, 0);
      highlight(next);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (matches.length) choose(matches[Math.max(active, 0)]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  });

  list.addEventListener("mousedown", event => {
    if (event.target.closest('[role="option"]')) event.preventDefault();
  });
  list.addEventListener("click", event => {
    const option = event.target.closest('[role="option"]');
    if (option) choose(matches[Number(option.dataset.index)]);
  });
  input.closest("dialog").addEventListener("close", close);

  return {
    reset(options, initialValue) {
      choices = options;
      choose(choices.find(choice => choice.value === initialValue));
    },
  };
}
