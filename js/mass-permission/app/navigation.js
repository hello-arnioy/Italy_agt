"use strict";
function changeView(newCat, newGroup, newView) {
  cat = newCat;
  group = newGroup;
  view = newView || pagesFor(group)[0].key;
  page = 1;
  selected.clear();
  currentAccessFilter = "all";
  $("peopleFilter").value = "all";
  appliedAudience.people = appliedAudience.access = "all";
  $("permissionSearch").value = "";
  lastSaved = false;
  render();
}
