/* 地球渲染：几何计算见 globe-geo.js（Natural Earth 110m 陆地/国界）。纯 SVG + 原生 JS，无外部依赖。 */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const D = window.SITE_DATA;
  const CITIES = D.cities;
  const TT = (x) => (window.tt ? window.tt(x) : (x && x.zh) || x);

  function inFilter(c, f) {
    if (f === "all") return true;
    return c.region === f;
  }
  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function createGlobe(opts) {
    const root = opts.root; // container div
    const onSelect = opts.onSelect;
    const onHover = typeof opts.onHover === "function" ? opts.onHover : null;
    const onZoom = typeof opts.onZoom === "function" ? opts.onZoom : null;
    const initRot = Array.isArray(opts.rot) ? opts.rot.slice() : D.centers.all.slice();
    const state = {
      rot: initRot,
      zoom: 1,
      selected: opts.selected,
      filter: opts.filter,
    };
    const rotRef = { current: state.rot };
    let raf = 0;
    let drag = null;
    let moved = false;
    let restoreFocusId = null;
    let hoveredId = null;

    // 预计算城市与大洲三维单位向量，避免每帧重复计算三角函数
    const cityById = new Map();
    const cityVecs = CITIES.map((c) => {
      cityById.set(c.id, c);
      return { c, xyz: toXYZ(c.lng, c.lat) };
    });
    const contVecs = (D.continents || CONTINENTS).map((c) => ({
      name: c.name,
      xyz: toXYZ(c.lon, c.lat),
    }));
    const widthCache = new Map();
    const getTextWidth = (txt, fs) => {
      const key = fs + ":" + txt;
      let w = widthCache.get(key);
      if (w === undefined) {
        w = textWidth(txt, fs) + 4;
        widthCache.set(key, w);
      }
      return w;
    };

    const svg = el("svg", {
      viewBox: "0 0 " + SIZE + " " + SIZE,
      width: "100%",
      role: "group",
      tabindex: "0",
      "aria-label": TT(D.ui.globeAria),
      class: "globe-svg",
      "data-grok-keep-colors": "",
    }, root);
    const defs = el("defs", {}, svg);
    const rg = el("radialGradient", { id: "oceanGrad", cx: "42%", cy: "38%", r: "75%" }, defs);
    el("stop", { offset: "0%", "stop-color": "#07121a" }, rg);
    el("stop", { offset: "100%", "stop-color": "#010305" }, rg);
    const cp = el("clipPath", { id: "globeDisk" }, defs);
    el("circle", { cx: C, cy: C, r: R + 0.5 }, cp);
    el("circle", { cx: C, cy: C, r: R + 3, fill: "none", class: "rim", "stroke-width": 1.2 }, svg);
    el("circle", { cx: C, cy: C, r: R, class: "ocean", "stroke-width": 1 }, svg);
    const disk = el("g", { "clip-path": "url(#globeDisk)" }, svg);
    const gridEl = el("path", { fill: "none", "stroke-width": 0.6, class: "grat" }, disk);
    const landEl = el("path", { class: "land" }, disk);
    const bordEl = el("path", { fill: "none", "stroke-width": 0.5, class: "bord" }, disk);
    const coastGlowEl = el("path", { fill: "none", "stroke-width": 3, class: "coast-glow" }, disk);
    const coastEl = el("path", { fill: "none", "stroke-width": 0.8, class: "coast" }, disk);
    const contG = el("g", { "aria-hidden": "true" }, disk);
    const pinsG = el("g", {}, svg);

    // 经纬网（与视角无关的三维点）
    const grid = [];
    for (let lon = -180; lon < 180; lon += 30) {
      const pts = [];
      for (let lat = -90; lat <= 90; lat += 3) pts.push(toXYZ(lon, lat));
      grid.push(pts);
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const pts = [];
      for (let lon = -180; lon <= 180; lon += 3) pts.push(toXYZ(lon, lat));
      grid.push(pts);
    }

    function setRot(r) {
      state.rot = r;
      rotRef.current = r;
      draw();
    }

    function animateTo(to) {
      cancelAnimationFrame(raf);
      const from = rotRef.current;
      const dl = ((((to[0] - from[0]) % 360) + 540) % 360) - 180;
      const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) { setRot([from[0] + dl, to[1]]); return; }
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / 700);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        setRot([from[0] + dl * e, from[1] + (to[1] - from[1]) * e]);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    function zoomBy(dz) {
      state.zoom = Math.max(1, Math.min(3, Math.round((state.zoom + dz) * 10) / 10));
      draw();
      if (dz !== 0 && onZoom) onZoom(state.zoom);
      return state.zoom;
    }

    function draw() {
      const zoom = state.zoom;
      const Rz = R * zoom;
      const view = makeView(state.rot[0], state.rot[1], C, C, Rz);
      landEl.setAttribute("d", GEO.tris.map((t) => triPath(t.map(view.rot), view)).join(""));
      const coastD = GEO.coast.map((l) => linePath3(l, view)).join("");
      coastEl.setAttribute("d", coastD);
      coastGlowEl.setAttribute("d", coastD);
      bordEl.setAttribute("d", GEO.bord.map((l) => linePath3(l, view)).join(""));
      gridEl.setAttribute("d", grid.map((l) => linePath3(l, view)).join(""));

      contG.textContent = "";
      for (let i = 0; i < contVecs.length; i++) {
        const c = contVecs[i];
        const p = view.rot(c.xyz);
        if (p[0] > 0.35) {
          const t = el("text", {
            x: C + Rz * p[1], y: C - Rz * p[2], "text-anchor": "middle", opacity: 0.85, class: "cont-label",
          }, contG);
          t.textContent = TT(c.name);
        }
      }

      const pins = [];
      for (let i = 0; i < cityVecs.length; i++) {
        const cv = cityVecs[i];
        const p = view.rot(cv.xyz);
        if (p[0] <= 0.02) continue;
        const x = C + Rz * p[1];
        const y = C - Rz * p[2];
        if (zoom > 1 && Math.hypot(x - C, y - C) > R) continue;
        pins.push({ c: cv.c, x, y });
      }
      pins.sort((a, b) => (a.c.id === state.selected ? -1 : b.c.id === state.selected ? 1 : 0));

      const placed = pins.map((o) => ({ x: o.x - 7, y: o.y - 7, w: 14, h: 14 }));
      const labelById = Object.create(null);
      const FS = 12;
      const insideDisk = (b) =>
        [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].every(
          (q) => Math.hypot(q[0] - C, q[1] - C) <= R - 2
        );
      const inFrame = (b) => b.x >= 2 && b.y >= 2 && b.x + b.w <= SIZE - 2 && b.y + b.h <= SIZE - 2;

      for (const o of pins) {
        const w = getTextWidth(TT(o.c.name), FS);
        const h = FS + 3;
        const cands = [
          { x: o.x + 9, y: o.y + 4, anchor: "start", box: { x: o.x + 9, y: o.y + 4 - FS, w, h } },
          { x: o.x - 9, y: o.y + 4, anchor: "end", box: { x: o.x - 9 - w, y: o.y + 4 - FS, w, h } },
          { x: o.x, y: o.y - 11, anchor: "middle", box: { x: o.x - w / 2, y: o.y - 11 - FS, w, h } },
          { x: o.x, y: o.y + 13 + FS - 3, anchor: "middle", box: { x: o.x - w / 2, y: o.y + 10, w, h } },
          { x: o.x + 9, y: o.y - 8, anchor: "start", box: { x: o.x + 9, y: o.y - 8 - FS, w, h } },
          { x: o.x - 9, y: o.y - 8, anchor: "end", box: { x: o.x - 9 - w, y: o.y - 8 - FS, w, h } },
          { x: o.x + 9, y: o.y + 16, anchor: "start", box: { x: o.x + 9, y: o.y + 16 - FS, w, h } },
          { x: o.x - 9, y: o.y + 16, anchor: "end", box: { x: o.x - 9 - w, y: o.y + 16 - FS, w, h } },
        ];
        const sel = o.c.id === state.selected;
        const ok = cands.filter((cd) => inFrame(cd.box) && (zoom > 1 || insideDisk(cd.box)));
        let pick = ok.find((cd) => !placed.some((b) => overlaps(b, cd.box)));
        if (!pick) {
          if (!sel) continue;
          pick = ok.length ? ok[0] : cands[0];
        }
        placed.push(pick.box);
        labelById[o.c.id] = { x: pick.x, y: pick.y, anchor: pick.anchor };
      }

      const frag = document.createDocumentFragment();
      let focusTarget = null;
      for (let i = pins.length - 1; i >= 0; i--) {
        const o = pins[i];
        const sel = o.c.id === state.selected;
        const on = inFilter(o.c, state.filter);
        const lab = labelById[o.c.id];
        const cityName = TT(o.c.name);
        const kindLabel = D.kindLabels && D.kindLabels[o.c.kind] ? TT(D.kindLabels[o.c.kind]) : "";
        const g = el("g", {
          class: "pin k-" + o.c.kind,
          "data-id": o.c.id,
          opacity: on ? 1 : 0.3,
          tabindex: 0,
          role: "button",
          "aria-pressed": sel ? "true" : "false",
          "aria-label": kindLabel ? cityName + " · " + kindLabel : cityName,
        }, frag);
        el("circle", { cx: o.x, cy: o.y, r: 12, fill: "transparent" }, g);
        el("circle", { cx: o.x, cy: o.y, r: 11, class: "pin-glow" }, g);
        if (sel) el("circle", { cx: o.x, cy: o.y, r: 13, fill: "none", "stroke-width": 1.6, class: "pin-ring" }, g);
        el("circle", { cx: o.x, cy: o.y, r: sel ? 6.5 : 5, "stroke-width": 1.2, class: "pin-dot" }, g);
        if (lab) {
          const t = el("text", {
            x: lab.x, y: lab.y, "text-anchor": lab.anchor, "stroke-width": 3.5, "paint-order": "stroke",
            class: "city-label" + (sel ? " sel" : ""),
          }, g);
          t.textContent = cityName;
        }
        if (restoreFocusId && o.c.id === restoreFocusId) focusTarget = g;
      }
      pinsG.textContent = "";
      pinsG.appendChild(frag);
      if (focusTarget) {
        restoreFocusId = null;
        focusTarget.focus({ preventScroll: true });
      }
    }

    // 事件委托：避免每帧重建数百个监听器，同时支持键盘激活后保持焦点
    pinsG.addEventListener("click", (e) => {
      if (moved) return;
      const g = e.target.closest && e.target.closest(".pin");
      if (!g) return;
      const id = g.getAttribute("data-id");
      if (id) onSelect(id);
    });
    pinsG.addEventListener("keydown", (e) => {
      const g = e.target.closest && e.target.closest(".pin");
      if (!g) return;
      const id = g.getAttribute("data-id");
      if (!id) return;
      if (e.key === "Enter") {
        e.preventDefault();
        restoreFocusId = id;
        onSelect(id);
      } else if (e.key === " ") {
        e.preventDefault();
      }
    });
    pinsG.addEventListener("keyup", (e) => {
      if (e.key !== " ") return;
      const g = e.target.closest && e.target.closest(".pin");
      if (!g) return;
      const id = g.getAttribute("data-id");
      if (id) {
        e.preventDefault();
        restoreFocusId = id;
        onSelect(id);
      }
    });

    if (onHover) {
      const updateHover = (id) => {
        if (id === hoveredId) return;
        hoveredId = id;
        onHover(id ? cityById.get(id) || null : null);
      };
      pinsG.addEventListener("pointerover", (e) => {
        const g = e.target.closest && e.target.closest(".pin");
        updateHover(g ? g.getAttribute("data-id") : null);
      });
      pinsG.addEventListener("pointerout", (e) => {
        const next = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(".pin") : null;
        updateHover(next ? next.getAttribute("data-id") : null);
      });
      pinsG.addEventListener("focusin", (e) => {
        const g = e.target.closest && e.target.closest(".pin");
        updateHover(g ? g.getAttribute("data-id") : null);
      });
      pinsG.addEventListener("focusout", (e) => {
        const next = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(".pin") : null;
        updateHover(next ? next.getAttribute("data-id") : null);
      });
    }

    // 聚焦在地球容器上时支持方向键旋转与 +/- 缩放
    svg.addEventListener("keydown", (e) => {
      if (e.target !== svg) return;
      const step = 12 / state.zoom;
      const r = rotRef.current;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        cancelAnimationFrame(raf);
        setRot([r[0] - step, r[1]]);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        cancelAnimationFrame(raf);
        setRot([r[0] + step, r[1]]);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        cancelAnimationFrame(raf);
        setRot([r[0], Math.min(80, r[1] + step)]);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        cancelAnimationFrame(raf);
        setRot([r[0], Math.max(-80, r[1] - step)]);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomBy(0.5);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomBy(-0.5);
      }
    });

    svg.addEventListener("pointerdown", (e) => {
      cancelAnimationFrame(raf);
      // 注意：不在 pointerdown 时捕获指针。鼠标操作下 setPointerCapture 会把之后的 click 事件
      // 改派到 svg，导致城市点上的 click 监听收不到（桌面点击无效）。改为真正开始拖动时再捕获。
      drag = { x: e.clientX, y: e.clientY, r: rotRef.current.slice(), id: e.pointerId };
      moved = false;
    });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 4) {
        moved = true;
        try { svg.setPointerCapture(drag.id); } catch (_) {}
      }
      if (!moved) return; // 阈值内的微小抖动：不旋转、不重绘，避免点击时圆点被重建
      const k = 0.35 / state.zoom;
      setRot([drag.r[0] - dx * k, Math.max(-80, Math.min(80, drag.r[1] + dy * k))]);
    });
    const endDrag = () => { drag = null; };
    svg.addEventListener("pointerup", endDrag);
    svg.addEventListener("pointercancel", endDrag);
    svg.addEventListener("pointerleave", endDrag);

    return {
      draw,
      animateTo,
      setSelected(id, fly) {
        state.selected = id;
        const c = cityById.get(id);
        if (fly && c) animateTo([c.lng, Math.max(-60, Math.min(60, c.lat - 8))]);
        else draw();
      },
      refresh() { svg.setAttribute("aria-label", TT(D.ui.globeAria)); draw(); },
      setFilter(f, opts) {
        state.filter = f;
        if (opts && opts.silent) draw();
        else animateTo(D.centers[f] || D.centers.all);
      },
      zoomBy,
    };
  }
  window.createGlobe = createGlobe;
  window.inFilter = inFilter;
})();
