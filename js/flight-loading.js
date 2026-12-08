"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const language = readPreference("popular.language", "en");
  document.documentElement.lang = Object.hasOwn(FLIGHT_LANGUAGES, language) ? language : "en";
  document.documentElement.dataset.theme = readPreference("popular.theme", "light");
  document.title = flightText("Finding flights | Popular Travels & Tours");

  const request = readFlightSearch();
  const preview = new URLSearchParams(location.search).get("preview") === "1";
  const requestedLegs = [...request.legs];
  if (request.trip === "round") {
    const { from, to } = requestedLegs[0];
    requestedLegs.push({ from: to, to: from, date: request.returnDate });
  }
  const matches = matchingItineraries(request).sort((first, second) => first.price - second.price);
  const layovers = flight => flight?.via?.split(",").map(code => code.trim()) ?? [];
  const preferredExampleHubs = { "DAC:FCO": "DXB", "FCO:DAC": "DOH" };
  const city = code => flightText(AIRPORTS[code]?.[0] ?? code);
  const routes = requestedLegs.map((leg, index) => {
    const exampleHub = preferredExampleHubs[`${leg.from}:${leg.to}`];
    const example = exampleHub && matches.find(match => layovers(match.itinerary[index]).includes(exampleHub));
    const flight = (example || matches[0])?.itinerary[index];
    const stops = layovers(flight);
    const transit = flight && stops.length ? flightTransit(flight) : 0;
    return { airports: [leg.from, ...stops, leg.to], transit };
  });
  const airports = [...new Set(routes.flatMap(route => route.airports))];

  function layoverLabel(route) {
    if (!route.transit) return flightText("Layover");
    const time = `${Math.floor(route.transit / 60)}h ${route.transit % 60}m`;
    return flightText(route.airports.length > 3 ? "Total layover time · {time}" : "Layover · {time}", { time });
  }

  function svgElement(tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  const countries = [
    ["France", 2, 46], ["Spain", -4, 40], ["Italy", 13, 41], ["Russia", 58, 58],
    ["Kazakhstan", 67, 48], ["Mongolia", 104, 47], ["China", 105, 34], ["India", 78, 22],
    ["Bangladesh", 90.4, 20], ["Afghanistan", 66, 34], ["Iran", 53, 32],
    ["Saudi Arabia", 44, 23], ["Egypt", 29, 28], ["Libya", 18, 27], ["Algeria", 3, 28],
    ["Mauritania", -10, 20], ["Mali", -3, 17], ["Niger", 9, 17], ["Chad", 19, 16],
    ["Sudan", 30, 15], ["Nigeria", 8, 8], ["Ethiopia", 39, 8],
  ];
  const map = $("#loading-map");
  const mapSvg = $(".loading-map-graphic");
  const mapPlane = $("#route-plane");
  const pathGroup = $("#flight-paths");
  const markerGroup = $("#airport-markers");
  const countryGroup = $("#country-labels");
  const positions = airports.map(code => FLIGHT_MAP_LOCATIONS[code]).filter(Boolean);
  const wrapLongitude = (lon, reference) => lon + 360 * Math.round((reference - lon) / 360);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const routeDuration = reducedMotion ? 2200 : 4100;
  const layoverPause = 700;
  const arrivalPause = 450;
  let routeIndex = 0;
  let paths = [];
  let elapsed = 0;

  function updatePlane() {
    if (reducedMotion || !paths.length) {
      mapPlane.setAttribute("visibility", "hidden");
      return;
    }
    const stopCount = paths.length - 1;
    const flyingTime = (routeDuration - arrivalPause - stopCount * layoverPause) / paths.length;
    const slot = flyingTime + layoverPause;
    const section = Math.min(stopCount, Math.floor(elapsed / slot));
    const { path, length } = paths[section];
    const distance = length * Math.min(1, (elapsed - section * slot) / flyingTime);
    mapPlane.removeAttribute("visibility");
    const point = path.getPointAtLength(distance);
    const before = path.getPointAtLength(Math.max(0, distance - 2));
    const after = path.getPointAtLength(Math.min(length, distance + 2));
    const angle = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
    mapPlane.setAttribute("transform", `translate(${point.x} ${point.y}) rotate(${angle}) translate(-9 -12)`);
  }

  function drawMap() {
    const { width, height } = map.getBoundingClientRect();
    if (!width || !height) return;
    mapSvg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const activeRoute = routes[routeIndex];
    const located = positions;
    const reference = located[0]?.[0] ?? 0;
    const longitudes = located.map(([x]) => wrapLongitude(x, reference));
    const latitudes = located.map(([, y]) => y);
    const centerX = longitudes.length ? (Math.min(...longitudes) + Math.max(...longitudes)) / 2 : 20;
    const centerY = latitudes.length ? (Math.min(...latitudes) + Math.max(...latitudes)) / 2 : -24;
    const spanX = longitudes.length ? Math.max(...longitudes) - Math.min(...longitudes) : 145;
    const spanY = latitudes.length ? Math.max(...latitudes) - Math.min(...latitudes) : 60;
    const scale = Math.min(width * .52 / Math.max(spanX, 8), height * .48 / Math.max(spanY, 5));
    const originX = width / 2 - centerX * scale;
    const originY = height * .58 - centerY * scale;
    const project = ([x, y]) => [originX + wrapLongitude(x, reference) * scale, originY + y * scale];
    $("#world-view").setAttribute("transform", `translate(${originX} ${originY}) scale(${scale})`);

    const points = activeRoute.airports.map(code => {
      const location = FLIGHT_MAP_LOCATIONS[code];
      return location && project(location);
    });
    countryGroup.replaceChildren();
    for (const [name, x, y] of countries) {
      const [left, top] = project([x, -y]);
      if (left < 24 || left > width - 24 || top < 18 || top > height - 10) continue;
      if (points.some(point => point && Math.abs(left - point[0]) < 38 && top > point[1] - 65 && top < point[1] + 10)) continue;
      const label = svgElement("text", { x: left, y: top, "text-anchor": "middle" });
      label.textContent = flightText(name);
      countryGroup.append(label);
    }

    pathGroup.replaceChildren();
    paths = [];
    for (let index = 1; index < points.length; index++) {
      const startPoint = points[index - 1];
      const endPoint = points[index];
      if (!startPoint || !endPoint) continue;
      const [fromX, fromY] = startPoint;
      const [toX, toY] = endPoint;
      const lift = Math.min(height * .32, Math.hypot(toX - fromX, toY - fromY) * .32);
      const path = svgElement("path", {
        class: "map-route",
        d: `M${fromX} ${fromY} Q${(fromX + toX) / 2} ${(fromY + toY) / 2 - lift} ${toX} ${toY}`,
      });
      pathGroup.append(path);
      paths.push({ path, length: path.getTotalLength() });
    }

    markerGroup.replaceChildren();
    const labeledAbove = [];
    points.forEach((point, index) => {
      if (!point) return;
      const code = activeRoute.airports[index];
      const isLayover = index > 0 && index < activeRoute.airports.length - 1;
      const [x, y] = point;
      const marker = document.createElement("div");
      marker.className = "airport-marker";
      marker.classList.toggle("is-layover", isLayover);
      const placeBelow = labeledAbove.some(([left, top]) => Math.abs(left - x) < 85 && Math.abs(top - y) < 52);
      if (!placeBelow) labeledAbove.push(point);
      marker.classList.toggle("tag-below", placeBelow);
      marker.style.setProperty("--x", `${x}px`);
      marker.style.setProperty("--y", `${y}px`);
      const tag = document.createElement("span");
      tag.className = "airport-tag";
      const airportCode = document.createElement("strong");
      airportCode.textContent = code;
      const name = document.createElement("small");
      name.textContent = city(code);
      tag.append(airportCode, name);
      if (isLayover) {
        const detail = document.createElement("span");
        detail.className = "layover-time";
        detail.textContent = index === 1 ? layoverLabel(activeRoute) : flightText("Layover");
        tag.append(detail);
      }
      marker.append(tag);
      markerGroup.append(marker);
    });
    updatePlane();
  }

  function showRoute() {
    const route = routes[routeIndex];
    const title = route.airports.map(city).join(" → ");
    $("#loading-route").textContent = title;
    const detail = route.airports.length > 2 ? ` · ${layoverLabel(route)}` : "";
    $("#loading-status").textContent = `${flightText("Finding flights…")} ${title}${detail}`;
    elapsed = 0;
    drawMap();
  }

  const observer = new ResizeObserver(drawMap);
  observer.observe(map);
  showRoute();

  let startedAt;
  function animate(time) {
    startedAt ??= time;
    elapsed = Math.min(routeDuration, time - startedAt);
    updatePlane();
    if (elapsed < routeDuration) {
      requestAnimationFrame(animate);
    } else if (routeIndex < routes.length - 1) {
      routeIndex++;
      startedAt = undefined;
      showRoute();
      requestAnimationFrame(animate);
    } else if (!preview) {
      observer.disconnect();
      location.replace(flightSearchUrl("flight-result.html", request, Date.now() + DEMO_OFFER_DURATION));
    }
  }

  requestAnimationFrame(animate);
})();
