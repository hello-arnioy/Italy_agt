"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const preview = params.get("preview") === "1";
  const embedded = document.documentElement.classList.contains("is-finding-flights");
  if (!embedded && (!preview || !document.body.classList.contains("flight-loading-page"))) return;

  const map = $("#loading-map");
  map.innerHTML = `
      <svg class="loading-map-graphic" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <image id="world-map" href="assets/images/search-world-map.svg" x="-180" y="-90" width="360" height="180"/>
          <g id="plane-shape" transform="translate(9 12) rotate(90) scale(.031) translate(-480 480)"><path d="M340-80v-60l80-60v-220L80-320v-80l340-200v-220q0-25 17.5-42.5T480-880q25 0 42.5 17.5T540-820v220l340 200v80L540-420v220l80 60v60l-140-40-140 40Z"/></g>
        </defs>
        <g id="world-view">
          <use href="#world-map" x="-360"/><use href="#world-map"/><use href="#world-map" x="360"/>
        </g>
        <g id="country-labels"></g>
        <g id="flight-paths"></g>
        <use id="route-plane" class="map-plane" href="#plane-shape"/>
      </svg>
      <div id="airport-markers"></div>
  `;
  const language = readPreference("popular.language", "en");
  document.documentElement.lang = Object.hasOwn(FLIGHT_LANGUAGES, language) ? language : "en";
  document.documentElement.dataset.theme = readPreference("popular.theme", "light");
  document.title = flightText("Finding flights | Popular Travels & Tours");

  const request = readFlightSearch();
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
    ["Bangladesh", 89, 23.8], ["Myanmar", 96.1, 20.5], ["Afghanistan", 66, 34], ["Iran", 53, 32],
    ["Saudi Arabia", 44, 23], ["Egypt", 29, 28], ["Libya", 18, 27], ["Algeria", 3, 28],
    ["Mauritania", -10, 20], ["Mali", -3, 17], ["Niger", 9, 17], ["Chad", 19, 16],
    ["Sudan", 30, 15], ["Nigeria", 8, 8], ["Ethiopia", 39, 8],
  ];
  const mapSvg = $(".loading-map-graphic");
  const mapPlane = $("#route-plane");
  const pathGroup = $("#flight-paths");
  const markerGroup = $("#airport-markers");
  const countryGroup = $("#country-labels");
  const positions = airports.map(code => FLIGHT_MAP_LOCATIONS[code]).filter(Boolean);
  const wrapLongitude = (lon, reference) => lon + 360 * Math.round((reference - lon) / 360);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const routeDuration = reducedMotion ? 2200 : 4100;
  const arrivalPause = 450;
  let routeIndex = 0;
  let flightPath;
  let elapsed = 0;

  function updatePlane() {
    if (!flightPath) {
      mapPlane.setAttribute("visibility", "hidden");
      return;
    }
    const { path, trail, length } = flightPath;
    if (reducedMotion) {
      mapPlane.setAttribute("visibility", "hidden");
      return;
    }
    const distance = length * Math.min(1, elapsed / (routeDuration - arrivalPause));
    trail.setAttribute("stroke-dasharray", `${distance} ${length + 1}`);
    trail.setAttribute("visibility", distance > 0 ? "visible" : "hidden");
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
    const scale = Math.min(width * .52 / Math.max(spanX, 5), height * .48 / Math.max(spanY, 3.2));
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
    if (startPoint && endPoint && (startPoint[0] !== endPoint[0] || startPoint[1] !== endPoint[1])) {
      const [fromX, fromY] = startPoint;
      const [toX, toY] = endPoint;
      const dx = toX - fromX;
      const dy = toY - fromY;
      const distance = Math.hypot(dx, dy);
      const bend = Math.min(height * .48, distance * .6);
      // Keep the curve above east–west routes and to the right of north–south routes.
      const side = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy);
      const controlX = (fromX + toX) / 2 + side * dy / distance * bend;
      const controlY = (fromY + toY) / 2 - side * dx / distance * bend;
      const path = svgElement("path", {
        class: reducedMotion ? "map-route" : "map-route map-route-ahead",
        d: `M${fromX} ${fromY} Q${controlX} ${controlY} ${toX} ${toY}`,
      });
      const trail = path.cloneNode();
      trail.setAttribute("class", "map-route");
      trail.setAttribute("visibility", "hidden");
      pathGroup.append(path, trail);
      flightPath = { path, trail, length: path.getTotalLength() };
    }

    markerGroup.replaceChildren();
    const labeledAbove = [];
    points.forEach((point, index) => {
      if (!point) return;
      const code = codes[index];
      const [x, y] = point;
      const marker = document.createElement("div");
      marker.className = "airport-marker";
      const hasSpaceBelow = height - y >= 70;
      const wouldOverlap = labeledAbove.some(([left, top]) => Math.abs(left - x) < 110 && Math.abs(top - y) < 62);
      const placeBelow = hasSpaceBelow && (y < 70 || index === 1 || wouldOverlap);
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
    const heading = $("#loading-route");
    if (heading) heading.textContent = title;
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
    } else if (embedded) {
      observer.disconnect();
      document.dispatchEvent(new Event("flight-search-animation-end"));
    }
  }

  requestAnimationFrame(animate);
})();
