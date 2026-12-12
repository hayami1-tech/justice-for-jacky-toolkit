/* 页面内容与交互：所有文字与活动数据来自 data.js（由 data.json 生成）。
   每个可显示的字符串要么是普通字符串（各语言相同），要么是 {zh,en,ko} 对象。 */
(function () {
  "use strict";
  const D = window.SITE_DATA;
  const UI = D.ui;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const LANGS = [["zh", "中文", "zh-Hans"], ["en", "English", "en"], ["ko", "한국어", "ko"]];
  let lang = "zh";
  try { const saved = localStorage.getItem("lang"); if (saved === "en" || saved === "ko" || saved === "zh") lang = saved; } catch (_) {}
  const tt = (x) => (x && typeof x === "object" && !Array.isArray(x) ? (x[lang] != null ? x[lang] : x.zh) : x);
  window.tt = tt;
  const u = (k) => tt(UI[k]);
  const E = (x) => esc(tt(x));

  const state = { filter: "all", selected: "london", listFilter: "all", listPage: 1 };
  const PAGE_SIZE = 10;
  const countFor = (f) => D.cities.filter((c) => window.inFilter(c, f)).length;
  const cityById = (id) => D.cities.find((c) => c.id === id);

  function seg(container, get, set) {
    container.textContent = "";
    D.filterOptions.forEach((o) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "seg-btn" + (get() === o.value ? " active" : "");
      b.setAttribute("aria-pressed", get() === o.value ? "true" : "false");
      b.textContent = tt(o.label) + " " + countFor(o.value);
      b.addEventListener("click", () => set(o.value));
      container.appendChild(b);
    });
  }
  const pill = (kind) => '<span class="pill k-' + esc(kind) + '">' + E(D.kindLabels[kind]) + "</span>";
  const propsHtml = (items) => '<dl class="props">' + items.map(([k, v]) => "<dt>" + E(k) + "</dt><dd>" + v + "</dd>").join("") + "</dl>";
  const linksHtml = (links) => {
    if (!links || !links.length) return "";
    // Keep the normal link layout unless a source opts into a local image preview.
    const picture = (s) => s.preview === "image" && /^assets\/[a-z0-9_/-]+\.(?:png|webp|jpe?g)$/i.test(s.href || "");
    const layout = links.some(picture) ? ' style="display:flex;flex-wrap:wrap"' : "";
    return '<ul class="links"' + layout + '>' + links.map((s) => {
      const inner = '<span class="link-title">' + E(s.title) + '</span><span class="link-site">' + E(s.site) + "</span>";
      if (picture(s)) {
        // Pair images on wide screens and stack them when space is limited.
        const size = s.portrait ? "1 1 max(265px, 34%)" : "2 1 max(340px, 50%)";
        const src = esc(s.href);
        return '<li style="min-width:0;flex:' + size + '"><a href="' + src + '" target="_blank" rel="noopener noreferrer">' +
          inner + '<img src="' + src + '" alt="' + E(s.alt) + '" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:' + (s.portrait && s.alt ? '760px' : '420px') + ';object-fit:contain;margin-top:8px"></a></li>';
      }
      if (layout && !s.href) return '<li style="flex:1 0 100%"><div class="link-nolink">' + inner + "</div></li>";
      return s.href
        ? '<li><a href="' + esc(s.href) + '" target="_blank" rel="noopener noreferrer">' + inner + "</a></li>"
        : '<li><div class="link-nolink">' + inner + "</div></li>";
    }).join("") + "</ul>";
  };

  const globe = window.createGlobe({
    root: $("globe-wrap"),
    selected: state.selected,
    filter: state.filter,
    onSelect: (id) => selectCity(id, false),
  });

  function selectCity(id, fly) {
    state.selected = id;
    globe.setSelected(id, fly);
    renderCitySelect();
    renderCityPanel();
  }
  function renderCitySelect() {
    const sel = $("city-select");
    sel.textContent = "";
    D.cities.filter((c) => window.inFilter(c, state.filter)).forEach((c) => {
      const o = document.createElement("option");
      o.value = c.id;
      o.textContent = tt(c.name) + " · " + tt(D.kindLabels[c.kind]);
      sel.appendChild(o);
    });
    sel.value = state.selected;
  }
  function renderCityPanel() {
    const city = cityById(state.selected) || D.cities[0];
    const dupRegion = city.region === "uk" || ["zh", "en", "ko"].some((l) => city.country[l] === D.regionLabels[city.region][l]);
    const place = tt(city.name) + (lang === "zh" ? "（" : " (") + tt(city.country) + (dupRegion ? "" : " · " + tt(D.regionLabels[city.region])) + (lang === "zh" ? "）" : ")");
    const head = [[UI.lblCity, esc(place)], [UI.lblStatus, pill(city.kind)]];
    if (city.community) head.push([UI.lblCommunity, E(city.community)]);
    let html = '<div class="card">' + propsHtml(head) + "</div>";
    city.events.forEach((e) => {
      const rows = [[UI.lblEvent, E(e.title)], [UI.lblDate, E(e.date)], [UI.lblTime, E(e.time)], [UI.lblVenue, E(e.venue)], [UI.lblOrg, E(e.org)], [UI.lblJoin, E(e.join)]];
      if (e.note) rows.push([UI.lblNote, E(e.note)]);
      html += '<div class="card">' + propsHtml(rows) + "</div>";
    });
    html += linksHtml(city.sources);
    $("city-panel").innerHTML = html;
  }
  function renderTable() {
    const rows = D.cities.filter((c) => window.inFilter(c, state.listFilter)).flatMap((c) =>
      c.events.map((e) => [tt(c.name), tt(e.date), tt(e.time), tt(e.venue), tt(e.org), e.kind || c.kind])
    );
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (state.listPage > pages) state.listPage = pages;
    if (state.listPage < 1) state.listPage = 1;
    const start = (state.listPage - 1) * PAGE_SIZE;
    $("list-body").innerHTML = rows.slice(start, start + PAGE_SIZE).map((r) =>
      "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td><td>" + esc(r[2]) + "</td><td>" + esc(r[3]) + "</td><td>" + esc(r[4]) + "</td><td>" + pill(r[5]) + "</td></tr>"
    ).join("");
    renderPager(pages, rows.length);
  }
  function renderPager(pages, total) {
    const nav = $("list-pager");
    nav.textContent = "";
    nav.setAttribute("aria-label", u("pagerAria"));
    nav.hidden = pages <= 1;
    if (pages <= 1) return;
    const mk = (label, page, opts) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn pg-btn" + (opts && opts.active ? " active" : "");
      b.textContent = label;
      if (opts && opts.aria) b.setAttribute("aria-label", opts.aria);
      if (opts && opts.active) b.setAttribute("aria-current", "page");
      if (opts && opts.disabled) b.disabled = true;
      b.addEventListener("click", () => goPage(page));
      return b;
    };
    const cur = state.listPage;
    nav.appendChild(mk(u("prevPage"), cur - 1, { disabled: cur <= 1 }));
    for (let p = 1; p <= pages; p++) nav.appendChild(mk(String(p), p, { active: p === cur, aria: u("pageN").replace("{n}", p) }));
    nav.appendChild(mk(u("nextPage"), cur + 1, { disabled: cur >= pages }));
    const info = document.createElement("div");
    info.className = "pager-info";
    info.textContent = u("pageInfo").replace("{p}", cur).replace("{n}", pages).replace("{t}", total);
    nav.appendChild(info);
  }
  function goPage(p) {
    state.listPage = p;
    renderTable();
  }

  const STATUS = { ok: "st_ok", partial: "st_partial", unverified: "st_unv", plan: "st_plan" };
  function blockHtml(b) {
    let h = "";
    if (b.heading) h += "<h3>" + E(b.heading) + "</h3>";
    if (b.type === "timeline") {
      h += '<ol class="timeline">' + b.items.map((it) =>
        '<li class="tl st-' + esc(it.status) + '"><div class="tl-date">' + E(it.date) + '</div><div class="tl-body"><div class="tl-title">' + E(it.title) +
        ' <span class="st">' + E(UI[STATUS[it.status]]) + "</span></div><p>" + E(it.text) + "</p>" + linksHtml(it.links) + "</div></li>"
      ).join("") + "</ol>";
    } else if (b.type === "props") {
      h += propsHtml(b.props.map(([k, v]) => [k, E(v)])) + linksHtml(b.links);
    } else if (b.type === "table") {
      h += '<div class="table-scroll"><table class="plain"><thead><tr>' + b.cols.map((c) => "<th>" + E(c) + "</th>").join("") + "</tr></thead><tbody>" +
        b.rows.map((r) => "<tr>" + r.map((c) => "<td>" + E(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
      if (b.note) h += '<p class="note">' + E(b.note) + "</p>";
      h += linksHtml(b.links);
    } else if (b.type === "bullets") {
      h += "<ul>" + b.items.map((t) => "<li>" + E(t) + "</li>").join("") + "</ul>" + linksHtml(b.links);
    }
    return h;
  }
  function renderSections() {
    let html = "";
    D.sections.forEach((s) => {
      html += '<section id="' + esc(s.id) + '"><h2>' + E(s.heading) + "</h2>";
      if (s.caption) html += '<p class="caption">' + E(s.caption) + "</p>";
      if (s.intro) html += '<p class="caption">' + E(s.intro) + "</p>";
      if (s.type === "bullets") {
        html += "<ul>" + s.items.map((t) => "<li>" + E(t) + "</li>").join("") + "</ul>" + linksHtml(s.links);
      } else if (s.type === "links") {
        if (s.text) html += '<div class="callout">' + E(s.text) + "</div>";
        html += linksHtml(s.links);
      } else if (s.type === "props") {
        html += propsHtml(s.props.map(([k, v]) => [k, E(v)])) + linksHtml(s.links);
      } else if (s.type === "languages") {
        s.groups.forEach((g) => {
          html += "<h3>" + E(g.heading) + "</h3>" + propsHtml(g.props.map(([k, v]) => [k, E(v)])) + linksHtml(g.links);
        });
        if (s.note) html += '<p class="note">' + E(s.note) + "</p>";
      } else if (s.type === "flyers") {
        // compact flyer picker: one preview thumbnail + small language chips (PDF), tiny PNG links
        const zh = s.flyers.find((f) => f.code === "zh") || s.flyers[0];
        const pick =
          '<div class="flyer-pick">' +
            '<a class="flyer-thumb" href="' + esc(zh.pdf) + '" download aria-label="' + esc(tt(s.previewCaption)) + '">' +
              '<img src="' + esc(zh.png) + '" alt="' + esc(tt(s.previewCaption)) + '" width="1075" height="1521" loading="lazy">' +
              '<span class="thumb-cap">' + E(s.previewCaption) + "</span></a>" +
            '<div class="flyer-langs">' +
              '<p class="chips-label">' + E(s.langLabel) + "</p>" +
              '<ul class="chips">' + s.flyers.map((f) =>
                '<li><a href="' + esc(f.pdf) + '" download lang="' + esc(f.code) + '" aria-label="' + esc(f.name + " · PDF") + '">' + esc(f.name) + "</a></li>").join("") + "</ul>" +
            "</div>" +
          "</div>";
        html += '<ol class="todo">' + s.items.map((it, idx) =>
          "<li><h3>" + E(it.title) + "</h3><p>" + E(it.text) + "</p>" +
          (idx === 0 ? (s.printNote ? '<p class="print-note">' + E(s.printNote) + "</p>" : "") + pick : "") +
          linksHtml(it.links) + "</li>").join("") + "</ol>";
      } else if (s.type === "composite") {
        s.blocks.forEach((b) => { html += blockHtml(b); });
      }
      html += "</section>";
    });
    $("sections").innerHTML = html;
  }
  function renderChangelog() {
    const box = $("changelog");
    if (!box) return;
    const items = D.changelog || [];
    box.hidden = !items.length && !D.changelogHeading;
    setText("h-changelog", tt(D.changelogHeading) || "");
    $("changelog-list").innerHTML = items.map((c) =>
      '<li class="tl"><div class="tl-date">' + E(c.time) + '</div><div class="tl-body"><p>' + E(c) + "</p></div></li>"
    ).join("");
  }
  const renderLegend = () => {
    $("legend").innerHTML = D.legend.map((l) => '<span class="legend-item k-' + esc(l.k) + '"><i></i>' + E(l.label) + "</span>").join("");
  };

  function renderDonations() {
    const box = $("donations");
    const dn = D.donations;
    if (!box) return;
    box.hidden = !dn || dn.amount == null;
    if (box.hidden) return;
    const L = dn.labels || {};
    const sym = dn.currency === "USD" ? "$" : (dn.currency ? dn.currency + " " : "");
    const num = (n) => Number(n).toLocaleString("en-US");
    setText("don-title", tt(L.title) || "");
    setText("don-amount", sym + num(dn.amount));
    setText("don-donors", dn.donors != null ? num(dn.donors) + " " + (tt(L.donors) || "") : "");
    setText("don-asof", dn.asOf ? (tt(L.asOf) || "{t}").replace("{t}", dn.asOf) : "");
    const link = $("don-link");
    link.textContent = tt(L.button) || "GoFundMe";
    if (dn.url) link.href = dn.url; else link.removeAttribute("href");
  }

  function setMapFilter(f) {
    state.filter = f;
    const city = cityById(state.selected);
    const first = D.cities.find((c) => window.inFilter(c, f));
    if (first && city && !window.inFilter(city, f)) state.selected = first.id;
    globe.setFilter(f);
    globe.setSelected(state.selected, false);
    seg($("map-seg"), () => state.filter, setMapFilter);
    renderCitySelect();
    renderCityPanel();
  }
  function setListFilter(f) {
    state.listFilter = f;
    state.listPage = 1;
    seg($("list-seg"), () => state.listFilter, setListFilter);
    renderTable();
  }

  function setText(id, v) { $(id).textContent = v; }
  function renderStatic() {
    const cur = LANGS.find((l) => l[0] === lang);
    document.documentElement.lang = cur[2];
    document.title = tt(D.siteTitleShort);
    const setMeta = (sel, v) => { const m = document.querySelector(sel); if (m) m.setAttribute("content", v); };
    setMeta('meta[name="description"]', u("metaDesc"));
    setMeta('meta[property="og:title"]', tt(D.siteTitle));
    setMeta('meta[name="twitter:title"]', tt(D.siteTitle));
    setMeta('meta[property="og:description"]', u("metaDesc"));
    setText("title-zh", D.titleLines[0]); setText("title-en", D.titleLines[1]); setText("title-ko", D.titleLines[2]);
    setText("brand", tt(D.siteTitleShort));
    setText("intro", tt(D.intro));
    setText("updated", tt(D.lastUpdated));
    setText("notice-lead", tt(D.notice.lead)); setText("notice-text", tt(D.notice.text));
    setText("map-caption", tt(D.mapCaption));
    setText("footer", tt(D.footer));
    $("poster").alt = tt(D.posterAlt);
    setText("h-map", u("map")); setText("h-list", u("list"));
    $("map-seg").setAttribute("aria-label", u("regionAria")); $("list-seg").setAttribute("aria-label", u("listRegionAria"));
    document.querySelectorAll("[data-fly]").forEach((b) => { b.textContent = u(b.getAttribute("data-fly")); });
    setText("zoom-out", u("zoomOut")); setText("zoom-in", u("zoomIn"));
    setText("lbl-city", u("selectCity"));
    $("list-head").innerHTML = UI.cols.map((c) => "<th>" + E(c) + "</th>").join("");
    const lw = $("lang");
    lw.setAttribute("aria-label", u("lang"));
    lw.textContent = "";
    LANGS.forEach(([code, label, hl]) => {
      const b = document.createElement("button");
      b.type = "button"; b.lang = hl;
      b.className = "lang-btn" + (code === lang ? " active" : "");
      b.setAttribute("aria-pressed", code === lang ? "true" : "false");
      b.textContent = label;
      b.addEventListener("click", () => setLang(code));
      lw.appendChild(b);
    });
  }
  function renderAll() {
    renderStatic();
    seg($("map-seg"), () => state.filter, setMapFilter);
    seg($("list-seg"), () => state.listFilter, setListFilter);
    renderDonations();
    renderCitySelect(); renderCityPanel(); renderTable(); renderSections(); renderChangelog(); renderLegend();
    globe.refresh();
  }
  function setLang(code) {
    lang = code;
    try { localStorage.setItem("lang", code); } catch (_) {}
    renderAll();
  }

  $("poster").src = D.poster;
  $("city-select").addEventListener("change", (e) => selectCity(e.target.value, true));
  const fly = { na: [-96, 40], eu: [10, 50], asia: [105, 35] };
  document.querySelectorAll("[data-fly]").forEach((b) => b.addEventListener("click", () => globe.animateTo(fly[b.getAttribute("data-fly")])));
  const syncZoom = () => {
    const z = globe.zoomBy(0);
    $("zoom-out").disabled = z <= 1;
    $("zoom-in").disabled = z >= 3;
  };
  $("zoom-out").addEventListener("click", () => { globe.zoomBy(-0.5); syncZoom(); });
  $("zoom-in").addEventListener("click", () => { globe.zoomBy(0.5); syncZoom(); });

  renderAll();
  syncZoom();
})();
