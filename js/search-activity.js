"use strict";

const SEARCH_ACTIVITY_KEY = "popular.searchActivity";

function activityRoute(request) {
  const legs = request?.legs ?? [];
  const route = [];
  for (const { from, to } of legs) {
    if (route.at(-1) !== from) route.push(from);
    route.push(to);
  }
  if (request?.trip === "round" && legs.length) route.push(legs[0].from);
  return route.join(" → ");
}

function readSearchActivity() {
  try {
    const entries = JSON.parse(sessionStorage.getItem(SEARCH_ACTIVITY_KEY));
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

function recordSearchActivity(request, results) {
  const { childDetailsId, ...search } = request;
  const entry = {
    id: crypto.randomUUID(),
    at: Date.now(),
    route: activityRoute(request),
    trip: request.trip,
    departure: request.legs[0].date,
    results,
    search,
  };
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 29);
    cutoff.setHours(0, 0, 0, 0);
    const recent = readSearchActivity().filter(item => item.at >= cutoff.getTime());
    sessionStorage.setItem(SEARCH_ACTIVITY_KEY, JSON.stringify([entry, ...recent]));
    return entry.id;
  } catch {
    // Flight results remain usable if storage is unavailable.
    return null;
  }
}
