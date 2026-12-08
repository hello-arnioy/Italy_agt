"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const language = readPreference("popular.language", "en");
  document.documentElement.lang = Object.hasOwn(FLIGHT_LANGUAGES, language) ? language : "en";
  document.documentElement.dataset.theme = readPreference("popular.theme", "light");
  document.title = flightText("Finding flights | Popular Travels & Tours");

  const request = readFlightSearch();
  const route = [request.legs[0].from, ...request.legs.map(leg => leg.to)];
  const city = code => flightText(AIRPORTS[code][0]);
  $("#loading-route").textContent = route.map(city).join(" → ");

  const stages = [
    ["Fares", "Checking available fares…"],
    ["Routes & layovers", "Comparing routes and layovers…"],
    ["Best prices", "Comparing ticket prices…"],
    ["Ranking options", "Sorting available flights…"],
  ];
  const stageList = $(".loading-stages");
  stageList.setAttribute("aria-label", flightText("Search progress"));
  const steps = [...stageList.children];
  steps.forEach((step, index) => { step.querySelector("strong").textContent = flightText(stages[index][0]); });

  function setStage(index) {
    for (const step of steps) step.removeAttribute("aria-current");
    steps[index].setAttribute("aria-current", "step");
    $("#loading-status").textContent = flightText(stages[index][1]);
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
  const positions = route.map(code => FLIGHT_MAP_LOCATIONS[code]);
  const wrapLongitude = (lon, reference) => lon + 360 * Math.round((reference - lon) / 360);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = reducedMotion ? 1450 : 2850;
  let paths = [];
  let progress = 0;

  function updatePlane() {
    if (reducedMotion || !paths.length) {
      mapPlane.setAttribute("visibility", "hidden");
      return;
    }
    const section = Math.min(paths.length - 1, Math.floor(progress * paths.length));
    const { path, length } = paths[section];
    mapPlane.removeAttribute("visibility");
    const distance = length * (progress * paths.length - section);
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
    const located = positions.filter(Boolean);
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

    const points = positions.map(point => point && project(point));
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
      if (!points[index - 1] || !points[index]) continue;
      const [fromX, fromY] = points[index - 1];
      const [toX, toY] = points[index];
      const lift = Math.min(height * .46, Math.hypot(toX - fromX, toY - fromY) * .32);
      const path = svgElement("path", { class: "map-route",
        d: `M${fromX} ${fromY} Q${(fromX + toX) / 2} ${(fromY + toY) / 2 - lift} ${toX} ${toY}` });
      pathGroup.append(path);
      paths.push({ path, length: path.getTotalLength() });
    }

    markerGroup.replaceChildren();
    const shown = new Set();
    points.forEach((point, index) => {
      if (!point || shown.has(route[index])) return;
      const code = route[index];
      const [x, y] = point;
      const marker = document.createElement("div");
      marker.className = "airport-marker";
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
      shown.add(code);
    });
    updatePlane();
  }

  const observer = new ResizeObserver(drawMap);
  observer.observe(map);
  const start = performance.now();
  let frame;
  function animate(time) {
    progress = Math.max(0, Math.min(.97, (time - start) / duration));
    updatePlane();
    frame = requestAnimationFrame(animate);
  }

  setStage(0);
  if (!reducedMotion) frame = requestAnimationFrame(animate);
  stages.slice(1).forEach((_, index) => setTimeout(() => setStage(index + 1), duration * (index + 1) / stages.length));
  setTimeout(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    location.replace(flightSearchUrl("flight-result.html", request, Date.now() + DEMO_OFFER_DURATION));
  }, duration);
})();
