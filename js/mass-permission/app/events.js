"use strict";
$("main").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.page) {
    page = +b.dataset.page;
    $("permission-table").scrollTop = 0;
    render();
    $("permission-pages").querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
  } else if (b.dataset.cat) {
    const c = b.dataset.cat,
      g = GROUPS.find((g) => g.sec === c && !g.hidden);
    changeView(c, g.id);
  } else if (b.dataset.view) {
    changeView(cat, b.dataset.targetGroup || group, b.dataset.view);
    if ($("permission-library").classList.contains("open") && $("permission-library-toggle").getClientRects().length) {
      $("permission-library-toggle").click();
      $("permission-title").focus({ preventScroll: true });
    } else $("menu").querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
  } else if (b.dataset.perm) {
    changeSingle(+b.dataset.id, b.dataset.perm);
  } else if (b.dataset.help) {
    columnHelp(b.dataset.help);
  } else if (b.dataset.rowReview) {
    review([+b.dataset.rowReview], true);
  } else if (b.dataset.repair) {
    repair(+b.dataset.repair);
  }
});

$("main").addEventListener("change", (e) => {
  if (e.target.dataset.flow)
    changeFlow(+e.target.dataset.id, e.target.dataset.flow, +e.target.value);
  if (e.target.dataset.select) {
    const id = +e.target.dataset.select;
    e.target.checked ? selected.add(id) : selected.delete(id);
    render();
  }
});

function applyPermissionFilters() {
  page = 1;
  $("permission-table").scrollTop = 0;
  render();
}

$("permission-filters").addEventListener("submit", (event) => {
  event.preventDefault();
  appliedAudience = {
    query: $("peopleSearch").value.trim().toLowerCase(),
    people: $("peopleFilter").value,
    access: currentAccessFilter,
  };
  massPermissionPicker.close();
  applyPermissionFilters();
});

$("permissionSearch").oninput = renderMenu;

for (const id of ["sort", "perPage"])
  $(id).onchange = applyPermissionFilters;

$("peopleFilter").onchange = updatePermissionFilterLabels;
$("accessFilter").onchange = () => {
  currentAccessFilter = $("accessFilter").value;
  updatePermissionFilterLabels();
};

$("system").onchange = () => changeView(cat, $("system").value);

$("clearSelection").onclick = () => {
  selected.clear();
  render();
};

$("bulkEdit").onclick = bulk;

$("review").onclick = () => review();

$("discard").onclick = discard;

$("mass-permission-guide").onclick = guide;

$("closeModal").onclick = close;

$("modal").addEventListener("click", (e) => {
  if (e.target === $("modal")) {
    const r = $("modal").getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      close();
  }
});

$("clearFilters").onclick = () => {
  $("peopleSearch").value = "";
  $("peopleFilter").value = "all";
  currentAccessFilter = $("accessFilter").value = "all";
  updatePermissionFilterLabels();
  $("peopleSearch").focus();
};

$("permission-library-toggle").onclick = () => {
  const open = $("permission-library").classList.toggle("open");
  $("permission-library-toggle").setAttribute("aria-expanded", String(open));
};

window.addEventListener("beforeunload", (e) => {
  if (changedPeople().length) {
    e.preventDefault();
    e.returnValue = "";
  }
});

const massPermissionPicker = new FlightSearchPicker($("search-picker"), {});
for (const button of document.querySelectorAll("[data-permission-select]")) {
  const select = $(button.dataset.permissionSelect);
  button.addEventListener("click", () => {
    if (massPermissionPicker.anchor === button) {
      massPermissionPicker.close(true);
      return;
    }
    const options = [...select.options].map((option) => ({
      value: option.value,
      label: flightText(option.textContent),
    }));
    const title = button.dataset.filterLabel ?? "Per page";
    massPermissionPicker.preferences(button, flightText(title), options, select.value, (value) => {
      massPermissionPicker.close(true);
      select.value = value;
      select.dispatchEvent(new Event("change"));
    });
    massPermissionPicker.body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });
}
const permissionTableObserver = new ResizeObserver(updatePermissionTableHint);
permissionTableObserver.observe($("permission-table"));
permissionTableObserver.observe($("permission-table").querySelector("table"));
const permissionLibraryObserver = new ResizeObserver(([entry]) => {
  $("main").style.setProperty("--permission-library-width", `${entry.target.getBoundingClientRect().width}px`);
});
permissionLibraryObserver.observe($("permission-library"), { box: "border-box" });
const permissionBottomSections = {
  "--permission-controls-height": $("permission-bottom-controls"),
  "--permission-pagination-height": $("permission-pagination"),
};
const permissionControlsObserver = new ResizeObserver(() => {
  for (const [property, element] of Object.entries(permissionBottomSections)) {
    document.documentElement.style.setProperty(property, `${element.getBoundingClientRect().height}px`);
  }
});
for (const element of Object.values(permissionBottomSections)) {
  permissionControlsObserver.observe(element, { box: "border-box" });
}
setupFlightWorkspace(massPermissionPicker, {
  title: "Mass Permission | Popular Travels & Tours",
  organization: MASS_PERMISSION_PREVIEW,
  onLanguageChange() {
    const canOpen = hasMassPermission("PERMISSION_ASSIGN");
    $("permission-layout").hidden = !canOpen;
    $("permission-library-toggle").hidden = !canOpen;
    $("permission-access-denied").hidden = canOpen;
    $("main").setAttribute("aria-labelledby", canOpen ? "permission-title" : "permission-access-denied");
    if (canOpen) render();
  },
});
