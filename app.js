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
    return '<ul class="links">' + links.map((s) => {
      const inner = '<span class="link-title">' + E(s.title) + '</span><span class="link-site">' + E(s.site) + "</span>";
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
    onZoom: syncZoom,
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
  function renderCase() {
    const details = D.case;
    setText("h-case", tt(details.heading));
    setText("case-intro", tt(details.intro));
    setText("case-family", tt(details.family));
    setText("poster-link", tt(details.posterLink));
    $("poster-link").href = D.poster;
    $("events").innerHTML = details.timeline.map((item) =>
      '<li class="tl st-' + esc(item.status) + '"><div class="tl-date">' + E(item.date) +
      '</div><div class="tl-body"><div class="tl-title">' + E(item.title) +
      ' <span class="st">' + E(UI[STATUS[item.status]]) + "</span></div><p>" + E(item.text) +
      "</p>" + linksHtml(item.links) + "</div></li>"
    ).join("");
  }

  function renderActions() {
    const { heading, flyers, share } = D.actions;
    setText("h-support", tt(heading));
    setText("h-flyers", tt(flyers.heading));
    setText("flyers-caption", tt(flyers.caption));
    const flyerAction = window.location.protocol === "file:" ? ' target="_blank" rel="noopener"' : " download";
    $("flyer-list").innerHTML = flyers.files.map(({ code, name, pdf }) =>
      '<li><a href="' + esc(pdf) + '"' + flyerAction + ' lang="' + esc(code) +
      '" aria-label="' + esc(name + " · PDF") + '">' + esc(name) + "</a></li>"
    ).join("");
    setText("h-share", tt(share.heading));
    setText("share-copy", tt(share.button));
    setText("share-status", "");
    $("share-address").setAttribute("aria-label", tt(share.urlLabel));
    $("share-address").hidden = true;
    renderDonations();
  }

  async function copyPageLink() {
    const { share } = D.actions;
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    const address = url.protocol === "file:" ? share.publicUrl : url.href;
    const input = $("share-address");
    try {
      await navigator.clipboard.writeText(address);
      if (document.activeElement === input) $("share-copy").focus();
      input.hidden = true;
      setText("share-status", tt(share.copied));
    } catch {
      input.value = address;
      input.hidden = false;
      input.focus();
      input.select();
      setText("share-status", tt(share.manual));
    }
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
    const donation = D.donations;
    $("donations").hidden = !donation?.url;
    if (!donation?.url) return;
    const labels = donation.labels;
    const locale = document.documentElement.lang;
    const amount = new Intl.NumberFormat(locale, {
      style: "currency", currency: donation.currency, maximumFractionDigits: 0,
    });
    const donors = new Intl.NumberFormat(locale);
    setText("don-title", tt(labels.title));
    $("don-link").href = donation.url;
    setText("don-link", tt(labels.button));
    $("don-snapshot").hidden = donation.amount == null;
    setText("don-amount", donation.amount == null ? "" : amount.format(donation.amount));
    setText("don-donors", donation.donors == null ? "" : " · " + donors.format(donation.donors) + " " + tt(labels.donors));
    setText("don-asof", donation.asOf ? tt(labels.asOf).replace("{t}", donation.asOf) : "");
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
    document.title = tt(D.siteTitle);
    const setMeta = (sel, v) => { const m = document.querySelector(sel); if (m) m.setAttribute("content", v); };
    setMeta('meta[name="description"]', u("metaDesc"));
    setMeta('meta[property="og:title"]', tt(D.siteTitle));
    setMeta('meta[name="twitter:title"]', tt(D.siteTitle));
    setMeta('meta[property="og:description"]', u("metaDesc"));
    setMeta('meta[name="twitter:description"]', u("metaDesc"));
    setMeta('meta[property="og:image:alt"]', tt(D.posterAlt));
    setMeta('meta[name="twitter:image:alt"]', tt(D.posterAlt));
    setText("brand", tt(D.siteTitleShort));
    LANGS.forEach(([code], index) => setText("title-" + code, D.titleLines[index]));
    $("poster").alt = tt(D.posterAlt);
    setText("intro", tt(D.intro));
    setText("updated", tt(D.lastUpdated));
    setText("notice-text", tt(D.notice));
    setText("map-caption", tt(D.mapCaption));
    setText("footer", tt(D.footer));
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
    renderCitySelect(); renderCityPanel(); renderTable();
    renderActions(); renderCase(); renderChangelog(); renderLegend();
    globe.refresh();
  }
  function setLang(code) {
    lang = code;
    try { localStorage.setItem("lang", code); } catch (_) {}
    renderAll();
  }

  $("poster").src = D.poster;
  $("share-copy").addEventListener("click", copyPageLink);
  $("city-select").addEventListener("change", (e) => selectCity(e.target.value, true));
  const fly = { na: [-96, 40], eu: [10, 50], asia: [105, 35] };
  document.querySelectorAll("[data-fly]").forEach((b) => b.addEventListener("click", () => globe.animateTo(fly[b.getAttribute("data-fly")])));
  function syncZoom(zoom, min, max) {
    $("zoom-out").disabled = zoom <= min;
    $("zoom-in").disabled = zoom >= max;
  }
  $("zoom-out").addEventListener("click", () => globe.zoomBy(1 / Math.SQRT2));
  $("zoom-in").addEventListener("click", () => globe.zoomBy(Math.SQRT2));

  renderAll();
})();
