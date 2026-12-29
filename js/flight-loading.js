"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const language = readPreference("popular.language", "en");
  document.documentElement.lang = Object.hasOwn(FLIGHT_LANGUAGES, language) ? language : "en";
  document.documentElement.dataset.theme = readPreference("popular.theme", "light");
  document.title = flightText("Finding flights | Popular Travels & Tours");

  const request = readFlightSearch();
  const params = new URLSearchParams(location.search);
  const preview = params.get("preview") === "1";
  const routes = [...request.legs];
  if (request.trip === "round") {
    const { from, to } = routes[0];
    routes.push({ from: to, to: from, date: request.returnDate });
  }
  const airports = [...new Set(routes.flatMap(({ from, to }) => [from, to]))];
  const city = code => flightText(AIRPORTS[code][0]);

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
  // The whole animation takes two seconds, however many flights the trip has.
  const routeDuration = (reducedMotion ? 1000 : 2000) / routes.length;
  const arrivalPause = routeDuration * .12;
  let routeIndex = 0;
  let flightPath;
  let elapsed = 0;

  function updatePlane() {
    if (reducedMotion || !flightPath) {
      mapPlane.setAttribute("visibility", "hidden");
      return;
    }
    const { path, length } = flightPath;
    const distance = length * Math.min(1, elapsed / (routeDuration - arrivalPause));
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
    const { from, to } = routes[routeIndex];
    const codes = [from, to];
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

    const points = codes.map(code => {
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
    flightPath = null;
    const [startPoint, endPoint] = points;
    if (startPoint && endPoint) {
      const [fromX, fromY] = startPoint;
      const [toX, toY] = endPoint;
      const lift = Math.min(height * .32, Math.hypot(toX - fromX, toY - fromY) * .32);
      const path = svgElement("path", {
        class: "map-route",
        d: `M${fromX} ${fromY} Q${(fromX + toX) / 2} ${(fromY + toY) / 2 - lift} ${toX} ${toY}`,
      });
      pathGroup.append(path);
      flightPath = { path, length: path.getTotalLength() };
    }

    markerGroup.replaceChildren();
    const labeledAbove = [];
    points.forEach((point, index) => {
      if (!point) return;
      const code = codes[index];
      const [x, y] = point;
      const marker = document.createElement("div");
      marker.className = "airport-marker";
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
      marker.append(tag);
      markerGroup.append(marker);
    });
    updatePlane();
  }

  function showRoute() {
    const { from, to } = routes[routeIndex];
    const title = `${city(from)} → ${city(to)}`;
    $("#loading-route").textContent = title;
    $("#loading-status").textContent = `${flightText("Finding flights…")} ${title}`;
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
      const target = new URL(flightSearchUrl("flight-result.html", request), location.href);
      const preferences = params.get("resultPreferences");
      if (preferences) target.searchParams.set("resultPreferences", preferences);
      location.replace(target);
    }
  }

  requestAnimationFrame(animate);
})();
