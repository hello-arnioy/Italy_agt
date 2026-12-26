"use strict";
$("main").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.page) {
    page = +b.dataset.page;
    render();
  } else if (b.dataset.cat) {
    const c = b.dataset.cat,
      g = GROUPS.find((g) => g.sec === c && !g.hidden);
    changeView(c, g.id);
  } else if (b.dataset.view) {
    changeView(cat, b.dataset.targetGroup || group, b.dataset.view);
    if ($("permission-library").classList.contains("open") && $("permission-library-toggle").getClientRects().length) {
      $("permission-library-toggle").click();
      $("permission-title").focus();
    }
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

$("peopleSearch").oninput = () => {
  page = 1;
  render();
};

$("permissionSearch").oninput = renderMenu;

for (const id of ["peopleFilter", "sort", "perPage"])
  $(id).onchange = () => {
    page = 1;
    render();
  };

$("accessFilter").onchange = () => {
  currentAccessFilter = $("accessFilter").value;
  page = 1;
  render();
};

$("system").onchange = () => changeView(cat, $("system").value);

$("unusedToggle").onclick = () => {
  showUnused = !showUnused;
  if (!showUnused && GROUPS.find((g) => g.id === group).hidden) {
    const g = GROUPS.find((g) => g.sec === cat && !g.hidden);
    changeView(cat, g.id);
  } else renderMenu();
};

$("clearSelection").onclick = () => {
  selected.clear();
  render();
};

$("bulkEdit").onclick = bulk;

$("review").onclick = () => review();

$("discard").onclick = discard;

$("guide").onclick = guide;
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
  currentAccessFilter = "all";
  page = 1;
  render();
};

$("permission-library-toggle").onclick = () => {
  const open = $("permission-library").classList.toggle("open");
  $("permission-library-toggle").setAttribute("aria-expanded", String(open));
};

$("refresh").onclick = () => {
  render();
  toast("View refreshed. Pending edits are retained.");
};

$("reset").onclick = () =>
  openModal(
    "Restore the supplied data?",
    "This clears all preview edits and local saves.",
    "<p>All 24 people and their original permission assignments will be restored exactly.</p>",
    [
      { label: "Cancel", action: close },
      {
        label: "Restore original",
        primary: true,
        action: () => {
          const original = Object.fromEntries(PEOPLE.map((p) => [p.id, new Set(ORIGINAL[p.id])]));
          const touched = Object.fromEntries(PEOPLE.map((p) => [p.id, new Set()]));
          if (!persist({ base: original, draft: original, touched, timestamps: {} })) return;
          for (const { id } of PEOPLE) {
            BASE[id] = original[id];
            DRAFT[id] = new Set(original[id]);
            TOUCHED[id] = touched[id];
          }
          savedAt = {};
          lastSaved = false;
          showUnused = false;
          $("peopleSearch").value = "";
          $("sort").value = "az";
          close();
          changeView("gds", "1A", "stage:search");
          toast("Original data restored.");
        },
      },
    ],
  );

window.addEventListener("beforeunload", (e) => {
  if (changedPeople().length) {
    e.preventDefault();
    e.returnValue = "";
  }
});

const massPermissionPicker = new FlightSearchPicker($("search-picker"), {});
setupFlightWorkspace(massPermissionPicker, {
  title: "Mass Permission | Popular Travels & Tours",
  onLanguageChange: render,
});
