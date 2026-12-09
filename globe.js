/* Natural Earth basemap on canvas, with interactive SVG city markers. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const D = window.SITE_DATA;
  const CITIES = D.cities;
  const TT = (x) => (window.tt ? window.tt(x) : (x && x.zh) || x);
  const SIZE = 520;
  const CENTER = SIZE / 2;
  const RADIUS = 236;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 8;
  const { feature, geoDistance, geoGraticule, geoOrthographic, geoPath } = GlobeGeo;
  const topology = window.GLOBE_TOPOLOGY;
  function mapFeatures(source) {
    return {
      land: feature(source, source.objects.land),
      coast: feature(source, source.objects.coastline),
      borders: feature(source, source.objects.borders),
    };
  }
  const detailedMap = mapFeatures(topology);
  const motionMaps = new Map();
  const packedRanks = window.GLOBE_MOTION_RANKS && atob(window.GLOBE_MOTION_RANKS);

  function motionMap(zoom) {
    if (!packedRanks) return detailedMap;
    const rank = zoom < 2 ? 3 : zoom < 4 ? 2 : 1;
    if (!motionMaps.has(rank)) {
      let index = 0;
      const arcs = topology.arcs.map((arc) => {
        // TopoJSON positions are delta-encoded; keep skipped deltas in the next retained vertex.
        let dx = 0, dy = 0;
        const vertices = [];
        for (const [x, y] of arc) {
          dx += x;
          dy += y;
          const weight = (packedRanks.charCodeAt(index >> 2) >> ((index & 3) * 2)) & 3;
          index++;
          if (weight < rank) continue;
          vertices.push([dx, dy]);
          dx = dy = 0;
        }
        return vertices;
      });
      motionMaps.set(rank, mapFeatures({ ...topology, arcs }));
    }
    return motionMaps.get(rank);
  }

  const grid = geoGraticule().step([30, 30])();

  function inFilter(city, filter) {
    return filter === "all" || city.region === filter;
  }

  function el(name, attrs, parent) {
    const element = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    parent.appendChild(element);
    return element;
  }

  function createGlobe({ root, onSelect, onZoom, selected, filter }) {
    const state = { center: D.centers.all.slice(), zoom: MIN_ZOOM, selected, filter };
    let animationFrame = 0;
    let drawFrame = 0;
    let detailTimer = 0;
    let drag = null;
    let pinch = null;
    const touches = new Map();
    let moved = false;
    let basemapView = "";

    const canvas = document.createElement("canvas");
    canvas.className = "globe-basemap";
    canvas.width = canvas.height = SIZE * 2;
    canvas.setAttribute("aria-hidden", "true");
    root.appendChild(canvas);
    const context = canvas.getContext("2d");
    context.scale(2, 2);

    const svg = el("svg", {
      viewBox: `0 0 ${SIZE} ${SIZE}`,
      role: "group",
      "aria-label": TT(D.ui.globeAria),
      class: "globe-svg",
    }, root);
    const continents = el("g", { "aria-hidden": "true", class: "continents" }, svg);
    const pins = el("g", {}, svg);
    const labels = el("g", { "aria-hidden": "true", class: "city-labels" }, svg);
    const secondaryLabels = el("g", {}, labels);
    const label = el("text", { class: "city-label" }, labels);
    const measure = el("text", { class: "city-label-measure", visibility: "hidden" }, labels);
    const labelMetrics = new Map();

    const projection = geoOrthographic().translate([CENTER, CENTER]).precision(0.35);
    const path = geoPath(projection, context);
    const ocean = context.createRadialGradient(168, 130, 12, 236, 232, 300);
    ocean.addColorStop(0, "#1c3849");
    ocean.addColorStop(0.65, "#122636");
    ocean.addColorStop(1, "#080f19");
    const terrain = context.createLinearGradient(90, 72, 405, 462);
    terrain.addColorStop(0, "#365451");
    terrain.addColorStop(1, "#1d3335");
    const atmosphere = context.createRadialGradient(CENTER, CENTER, RADIUS * 0.73, CENTER, CENTER, RADIUS);
    atmosphere.addColorStop(0, "rgba(7, 16, 25, 0)");
    atmosphere.addColorStop(1, "rgba(7, 16, 25, 0.34)");

    function stroke(shape, color, width) {
      context.beginPath();
      path(shape);
      context.strokeStyle = color;
      context.lineWidth = width;
      context.stroke();
    }

    function drawBasemap({ land, coast, borders }) {
      context.clearRect(0, 0, SIZE, SIZE);
      context.save();
      context.beginPath();
      context.arc(CENTER, CENTER, RADIUS, 0, Math.PI * 2);
      context.clip();
      context.fillStyle = ocean;
      context.fillRect(0, 0, SIZE, SIZE);
      context.beginPath();
      path(land);
      context.fillStyle = terrain;
      context.fill();
      stroke(grid, "rgba(159, 200, 209, 0.10)", 0.65);
      stroke(borders, "#58716e", 0.56);
      stroke(coast, "#6a9290", 0.68);
      context.fillStyle = atmosphere;
      context.fillRect(0, 0, SIZE, SIZE);
      context.restore();
      context.beginPath();
      context.arc(CENTER, CENTER, RADIUS, 0, Math.PI * 2);
      context.strokeStyle = "#527180";
      context.lineWidth = 1;
      context.stroke();
    }

    function visiblePoint(location, inset) {
      if (geoDistance(state.center, location) >= Math.PI / 2) return null;
      const point = projection(location);
      return Math.hypot(point[0] - CENTER, point[1] - CENTER) <= RADIUS - inset ? point : null;
    }

    function measureLabel(name) {
      if (!labelMetrics.has(name)) {
        measure.textContent = name;
        const { x, y, width, height } = measure.getBBox();
        labelMetrics.set(name, { left: x - 2, right: x + width + 2, top: y - 2, bottom: y + height + 2 });
      }
      return labelMetrics.get(name);
    }

    function renderLabels(visible, highlighted) {
      const selected = visible.find(({ city }) => city.id === state.selected);
      const primary = highlighted || selected;
      secondaryLabels.replaceChildren();
      label.textContent = "";
      if (state.zoom === MIN_ZOOM && !primary) return;

      const occupied = visible.map(({ city, point: [x, y] }) => {
        const radius = city.id === state.selected ? 8 : 4;
        return { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
      });

      function place({ city, point: [x, y] }, isPrimary = false) {
        const name = TT(city.name);
        const metrics = measureLabel(name);
        const middle = y - (metrics.top + metrics.bottom) / 2;
        const candidates = [
          [x, y - 10 - metrics.bottom],
          [x + 10 - metrics.left, middle],
          [x - 10 - metrics.right, middle],
          [x, y + 10 - metrics.top],
        ];
        const boxAt = ([cx, cy]) => ({
          left: cx + metrics.left, right: cx + metrics.right,
          top: cy + metrics.top, bottom: cy + metrics.bottom,
        });
        let position = candidates.find((candidate) => {
          const box = boxAt(candidate);
          if (box.left < 6 || box.right > SIZE - 6 || box.top < 6 || box.bottom > SIZE - 6) return false;
          return !occupied.some((other) =>
            box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top
          );
        });
        if (!position && isPrimary) {
          position = [
            Math.max(6 - metrics.left, Math.min(SIZE - 6 - metrics.right, x)),
            Math.max(6 - metrics.top, y - 10 - metrics.bottom),
          ];
        }
        if (!position) return;
        const text = isPrimary ? label : el("text", { class: "city-label city-label-secondary" }, secondaryLabels);
        text.setAttribute("x", position[0]);
        text.setAttribute("y", position[1]);
        text.textContent = name;
        occupied.push(boxAt(position));
      }

      if (primary) place(primary, true);
      if (state.zoom === MIN_ZOOM) return;
      if (selected && selected !== primary) place(selected);
      for (const marker of visible) {
        if (marker !== primary && marker !== selected) place(marker);
      }
    }

    function renderBasemap(inMotion) {
      const [longitude, latitude] = state.center;
      const view = `${longitude},${latitude},${state.zoom},${inMotion}`;
      if (view === basemapView) return;
      const scale = RADIUS * state.zoom;
      // Clip just beyond the canvas rim so zoomed views skip off-screen geometry.
      const clipAngle = Math.asin(Math.min(1, (RADIUS + 2) / scale)) * 180 / Math.PI;
      projection.rotate([-longitude, -latitude]).scale(scale).clipAngle(clipAngle);
      drawBasemap(inMotion ? motionMap(state.zoom) : detailedMap);
      basemapView = view;
    }

    function draw(inMotion = false) {
      renderBasemap(inMotion);
      continents.replaceChildren();
      if (state.zoom === MIN_ZOOM) {
        for (const continent of D.continents) {
          const point = visiblePoint([continent.lon, continent.lat], 29);
          if (!point) continue;
          el("text", { x: point[0], y: point[1], class: "cont-label" }, continents).textContent = TT(continent.name);
        }
      }

      const focused = document.activeElement?.dataset.city;
      const ordered = CITIES.filter((city) => inFilter(city, state.filter));
      const selectedIndex = ordered.findIndex((city) => city.id === state.selected);
      if (selectedIndex >= 0) ordered.push(...ordered.splice(selectedIndex, 1));
      const visible = ordered.map(city => ({ city, point: visiblePoint([city.lng, city.lat], 5) }))
        .filter(({ point }) => point);
      let focusTarget;
      pins.replaceChildren();
      for (const visibleMarker of visible) {
        const { city, point } = visibleMarker;
        const [x, y] = point;
        const active = city.id === state.selected;
        const marker = el("g", {
          class: `pin k-${city.kind}`,
          tabindex: 0,
          role: "button",
          "aria-label": TT(city.name),
          "aria-pressed": active,
          "data-city": city.id,
        }, pins);
        if (city.id === focused) focusTarget = marker;
        el("circle", { cx: x, cy: y, r: 7.5, class: "pin-hit" }, marker);
        if (active) {
          el("circle", { cx: x, cy: y, r: 8, class: "pin-ring" }, marker);
        }
        el("circle", { cx: x, cy: y, r: active ? 4.5 : 3.2, class: "pin-dot" }, marker);
        marker.addEventListener("pointerenter", () => { if (!drag && !pinch) renderLabels(visible, visibleMarker); });
        marker.addEventListener("pointerleave", () => renderLabels(visible));
        marker.addEventListener("focus", () => renderLabels(visible, visibleMarker));
        marker.addEventListener("blur", () => renderLabels(visible));
        marker.addEventListener("click", () => { if (!moved) onSelect(city.id); });
        marker.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onSelect(city.id);
        });
      }
      renderLabels(visible);
      focusTarget?.focus({ preventScroll: true });
    }

    function animateTo(target) {
      cancelAnimationFrame(animationFrame);
      cancelAnimationFrame(drawFrame);
      drawFrame = 0;
      clearTimeout(detailTimer);
      const [longitude, latitude] = state.center;
      const delta = ((target[0] - longitude) % 360 + 540) % 360 - 180;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        state.center = [longitude + delta, target[1]];
        draw();
        return;
      }
      const start = performance.now();
      function step(now) {
        const progress = Math.min(1, (now - start) / 550);
        const eased = progress * progress * (3 - 2 * progress);
        state.center = [longitude + delta * eased, latitude + (target[1] - latitude) * eased];
        draw(progress < 1);
        if (progress < 1) animationFrame = requestAnimationFrame(step);
      }
      animationFrame = requestAnimationFrame(step);
    }

    function deferDetail() {
      clearTimeout(detailTimer);
      detailTimer = setTimeout(() => renderBasemap(false), 140);
    }

    function scheduleDraw() {
      cancelAnimationFrame(animationFrame);
      deferDetail();
      if (drawFrame) return;
      drawFrame = requestAnimationFrame(() => {
        drawFrame = 0;
        draw(true);
      });
    }

    function setZoom(value, keepSelected = false) {
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
      if (zoom === state.zoom) return;
      if (keepSelected && zoom > state.zoom) {
        const city = CITIES.find((candidate) => candidate.id === state.selected);
        if (city) {
          const location = [city.lng, city.lat];
          const distance = geoDistance(state.center, location);
          const radius = Math.sin(distance) * RADIUS;
          if (distance < Math.PI / 2 && radius * state.zoom <= RADIUS - 5 && radius * zoom > RADIUS - 18) {
            state.center = location;
          }
        }
      }
      state.zoom = zoom;
      onZoom(zoom, MIN_ZOOM, MAX_ZOOM);
      scheduleDraw();
    }

    root.addEventListener("wheel", (event) => {
      // Keep wheel and trackpad momentum on the globe, including at the zoom limits.
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? root.clientHeight : 1;
      if (drag || pinch || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const scale = Math.exp(-event.deltaY * unit * 0.0025);
      setZoom(state.zoom * scale);
    }, { passive: false });

    function pinchDistance() {
      const [a, b] = Array.from(touches.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function startPinch() {
      pinch = { distance: Math.max(1, pinchDistance()), zoom: state.zoom };
      drag = null;
      moved = true;
      for (const id of touches.keys()) svg.setPointerCapture(id);
    }

    svg.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const point = { x: event.clientX, y: event.clientY };
      if (event.pointerType === "touch") {
        touches.set(event.pointerId, point);
        if (touches.size > 1) {
          cancelAnimationFrame(animationFrame);
          deferDetail();
          startPinch();
          return;
        }
      }
      if (!event.isPrimary) return;
      cancelAnimationFrame(animationFrame);
      deferDetail();
      drag = { ...point, center: state.center, width: svg.clientWidth, id: event.pointerId };
      moved = false;
    });
    svg.addEventListener("pointermove", (event) => {
      if (touches.has(event.pointerId)) {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pinch) {
          const distance = Math.max(1, pinchDistance());
          const zoom = pinch.zoom * distance / pinch.distance;
          setZoom(zoom);
          if (zoom !== state.zoom) pinch = { distance, zoom: state.zoom };
          return;
        }
      }
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 4) {
        moved = true;
        svg.setPointerCapture(drag.id);
      }
      if (!moved) return;
      const speed = 0.35 * SIZE / (drag.width * state.zoom);
      const latitude = Math.max(-85, Math.min(85, drag.center[1] + dy * speed));
      state.center = [drag.center[0] - dx * speed, latitude];
      scheduleDraw();
    });

    function endPointer(event) {
      if (drag?.id === event.pointerId) drag = null;
      if (!touches.delete(event.pointerId) || !pinch) return;
      if (touches.size > 1) {
        startPinch();
        return;
      }
      pinch = null;
      if (touches.size === 1) {
        const [[id, point]] = touches;
        drag = { ...point, center: state.center, width: svg.clientWidth, id };
      }
    }

    svg.addEventListener("pointerup", endPointer);
    svg.addEventListener("pointercancel", endPointer);
    svg.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "touch") endPointer(event);
    });
    onZoom(state.zoom, MIN_ZOOM, MAX_ZOOM);

    return {
      animateTo,
      setSelected(id, fly) {
        state.selected = id;
        const city = CITIES.find((candidate) => candidate.id === id);
        if (fly && city) animateTo([city.lng, city.lat]);
        else draw();
      },
      refresh() { svg.setAttribute("aria-label", TT(D.ui.globeAria)); draw(); },
      setFilter(value) { state.filter = value; animateTo(D.centers[value] || D.centers.all); },
      zoomBy(factor) { setZoom(state.zoom * factor, true); },
    };
  }
  window.createGlobe = createGlobe;
  window.inFilter = inFilter;
})();
