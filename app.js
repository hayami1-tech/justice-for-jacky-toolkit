/* 页面内容与交互：所有文字与活动数据来自 data.js（由 data.json 生成）。
   每个可显示的字符串要么是普通字符串（各语言相同），要么是 {zh,en,ko} 对象。 */
(function () {
  "use strict";
  const D = window.SITE_DATA;
  const UI = D.ui;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeHref = (href) => {
    if (!href) return "";
    const s = String(href).trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) && !s.startsWith("//")) return s;
    return "";
  };
  const LANGS = [["zh", "中文", "zh-Hans"], ["en", "English", "en"], ["ko", "한국어", "ko"]];
  const EXTRA_UI = {
    skipToMain: { zh: "跳到主要内容", en: "Skip to main content", ko: "본문으로 건너뛰기" },
    searchPlaceholder: { zh: "搜索城市、国家、地点或主办方…", en: "Search city, country, venue, or organizer…", ko: "도시, 국가, 장소, 주최 검색…" },
    searchLabel: { zh: "搜索活动", en: "Search events", ko: "행사 검색" },
    statusFilterLabel: { zh: "按状态筛选", en: "Filter by status", ko: "상태별 필터" },
    allStatuses: { zh: "全部状态", en: "All statuses", ko: "전체 상태" },
    noMatches: { zh: "没有找到匹配的活动", en: "No matching events found", ko: "일치하는 행사가 없습니다" },
    countEvents: { zh: "共 {n} 条", en: "{n} events", ko: "총 {n}건" },
    viewOnMap: { zh: "查看 {c} 活动详情与地图定位", en: "View {c} details and locate on map", ko: "{c} 상세 정보 및 지도 위치 보기" },
    copyCityLink: { zh: "复制此城市链接", en: "Copy city link", ko: "도시 링크 복사" },
    copySiteLink: { zh: "复制网站链接", en: "Copy site link", ko: "사이트 링크 복사" },
    copied: { zh: "已复制", en: "Copied", ko: "복사됨" },
    flyerPreviewAlt: { zh: "{name} 传单示意", en: "{name} flyer preview", ko: "{name} 전단 미리보기" },
    selectedCityAnnounce: { zh: "已选择 {c}", en: "Selected {c}", ko: "{c} 선택됨" },
  };

  let lang = "zh";
  try { const saved = localStorage.getItem("lang"); if (saved === "en" || saved === "ko" || saved === "zh") lang = saved; } catch (_) {}

  const params = new URLSearchParams(window.location.search);
  const urlLang = params.get("lang");
  if (urlLang === "zh" || urlLang === "en" || urlLang === "ko") lang = urlLang;

  const tt = (x) => (x && typeof x === "object" && !Array.isArray(x) ? (x[lang] != null ? x[lang] : x.zh) : x);
  window.tt = tt;
  const u = (k) => tt(UI[k] || EXTRA_UI[k]);
  const E = (x) => esc(tt(x));
  const richTextHtml = (x) => {
    const str = String(tt(x) == null ? "" : tt(x));
    const re = /https?:\/\/[^\s<>()]+/g;
    let out = "";
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      out += esc(str.slice(last, m.index));
      const rawUrl = m[0].replace(/[.,;:!?。，；：！？]+$/, "");
      const trail = m[0].slice(rawUrl.length);
      const safe = safeHref(rawUrl);
      out += safe
        ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(rawUrl) + "</a>"
        : esc(rawUrl);
      out += esc(trail);
      last = m.index + m[0].length;
    }
    return out + esc(str.slice(last));
  };

  const cityById = (id) => D.cities.find((c) => c.id === id);
  const hashCity = window.location.hash.startsWith("#city=") ? decodeURIComponent(window.location.hash.slice(6)) : "";
  const urlCity = params.get("city") || hashCity;
  const initialCity = cityById(urlCity) ? urlCity : (cityById("london") ? "london" : (D.cities[0] && D.cities[0].id));

  const state = { filter: "all", selected: initialCity, listFilter: "all", listKind: "all", listQuery: "", listPage: 1 };
  const PAGE_SIZE = 10;
  const countFor = (f) => D.cities.filter((c) => window.inFilter(c, f)).length;
  const prefersReducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const announce = (msg) => {
    const el = $("live-status");
    if (!el) return;
    el.textContent = "";
    window.setTimeout(() => { el.textContent = msg; }, 20);
  };

  function syncUrl() {
    if (window.location.protocol === "file:") return;
    try {
      const next = new URL(window.location.href);
      next.searchParams.set("city", state.selected);
      next.searchParams.set("lang", lang);
      window.history.replaceState(null, "", next.pathname + next.search + next.hash);
    } catch (_) {}
  }

  function buildShareUrl(cityId) {
    if (window.location.protocol === "file:") {
      return "https://hayami1-tech.github.io/justice-for-jacky-toolkit/?city=" + encodeURIComponent(cityId) + "&lang=" + encodeURIComponent(lang) + "#globe";
    }
    const next = new URL(window.location.href);
    next.searchParams.set("city", cityId);
    next.searchParams.set("lang", lang);
    next.hash = "globe";
    return next.toString();
  }

  function copyText(text, btn) {
    const orig = btn.getAttribute("data-orig") || btn.textContent;
    btn.setAttribute("data-orig", orig);
    const done = () => {
      btn.textContent = u("copied");
      announce(u("copied"));
      window.clearTimeout(btn._t);
      btn._t = window.setTimeout(() => { btn.textContent = orig; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (_) {}
    document.body.removeChild(ta);
  }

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
  const pill = (kind) => '<span class="pill k-' + esc(kind) + '">' + E(D.kindLabels[kind] || kind) + "</span>";
  const propsHtml = (items) => '<dl class="props">' + items.map(([k, v]) => "<dt>" + E(k) + "</dt><dd>" + v + "</dd>").join("") + "</dl>";
  const linksHtml = (links) => {
    if (!links || !links.length) return "";
    return '<ul class="links">' + links.map((s) => {
      const inner = '<span class="link-title">' + E(s.title) + '</span><span class="link-site">' + E(s.site) + "</span>";
      const href = safeHref(s.href);
      return href
        ? '<li><a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + inner + "</a></li>"
        : '<li><div class="link-nolink">' + inner + "</div></li>";
    }).join("") + "</ul>";
  };

  const initCity = cityById(state.selected);
  const initRot = urlCity && initCity ? [initCity.lng, Math.max(-60, Math.min(60, initCity.lat - 8))] : undefined;
  let globe = null;
  function syncZoom(val) {
    if (!globe) return;
    const z = val !== undefined ? val : globe.zoomBy(0);
    $("zoom-out").disabled = z <= 1;
    $("zoom-in").disabled = z >= 3;
  }

  globe = window.createGlobe({
    root: $("globe-wrap"),
    selected: state.selected,
    filter: state.filter,
    rot: initRot,
    onSelect: (id) => selectCity(id, false),
    onHover: (city) => {
      const el = $("globe-hover");
      if (!el) return;
      el.textContent = city ? tt(city.name) + " · " + tt(D.kindLabels[city.kind]) : "";
    },
    onZoom: (z) => syncZoom(z),
  });

  function selectCity(id, fly, opts) {
    const city = cityById(id);
    if (!city) return;
    if (!window.inFilter(city, state.filter)) {
      state.filter = "all";
      globe.setFilter("all", { silent: true });
      seg($("map-seg"), () => state.filter, setMapFilter);
    }
    state.selected = id;
    globe.setSelected(id, fly);
    renderCitySelect();
    renderCityPanel();
    syncUrl();
    announce(u("selectedCityAnnounce").replace("{c}", tt(city.name)));
    if (opts && opts.scrollToPanel) {
      const target = $("city-panel") || $("globe");
      if (target) target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
    }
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
    const regLabel = D.regionLabels && D.regionLabels[city.region];
    const dupRegion = !regLabel || city.region === "uk" || ["zh", "en", "ko"].some((l) => city.country && city.country[l] === regLabel[l]);
    const place = tt(city.name) + (lang === "zh" ? "（" : " (") + tt(city.country) + (dupRegion ? "" : " · " + tt(regLabel)) + (lang === "zh" ? "）" : ")");
    const head = [[UI.lblCity, esc(place)], [UI.lblStatus, pill(city.kind)]];
    if (city.community) head.push([UI.lblCommunity, E(city.community)]);
    let html = '<div class="card">' + propsHtml(head) +
      '<div class="card-actions"><button type="button" class="btn copy-btn" data-copy-city="' + esc(city.id) + '">' + esc(u("copyCityLink")) + "</button></div></div>";
    city.events.forEach((e) => {
      const rows = [[UI.lblEvent, E(e.title)], [UI.lblDate, E(e.date)], [UI.lblTime, E(e.time)], [UI.lblVenue, E(e.venue)], [UI.lblOrg, E(e.org)], [UI.lblJoin, E(e.join)]];
      if (e.note) rows.push([UI.lblNote, E(e.note)]);
      html += '<div class="card">' + propsHtml(rows) + "</div>";
    });
    html += linksHtml(city.sources);
    const panel = $("city-panel");
    panel.innerHTML = html;
    const copyBtn = panel.querySelector("[data-copy-city]");
    if (copyBtn) copyBtn.addEventListener("click", () => copyText(buildShareUrl(city.id), copyBtn));
  }

  function matchValues(val, q) {
    if (!val) return false;
    if (typeof val === "string") return val.toLowerCase().includes(q);
    if (typeof val === "object") return ["zh", "en", "ko"].some((l) => typeof val[l] === "string" && val[l].toLowerCase().includes(q));
    return false;
  }

  function renderKindFilter() {
    const sel = $("list-kind");
    if (!sel) return;
    sel.textContent = "";
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = u("allStatuses");
    sel.appendChild(allOpt);
    Object.keys(D.kindLabels || {}).forEach((k) => {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = tt(D.kindLabels[k]);
      sel.appendChild(o);
    });
    sel.value = state.listKind;
  }

  function renderTable() {
    const q = state.listQuery.trim().toLowerCase();
    const rows = D.cities
      .filter((c) => window.inFilter(c, state.listFilter))
      .flatMap((c) =>
        c.events
          .map((e) => ({ c, e, kind: e.kind || c.kind }))
          .filter(({ c: city, e: ev, kind }) => {
            if (state.listKind !== "all" && kind !== state.listKind) return false;
            if (!q) return true;
            return (
              matchValues(city.name, q) ||
              matchValues(city.country, q) ||
              matchValues(ev.title, q) ||
              matchValues(ev.date, q) ||
              matchValues(ev.venue, q) ||
              matchValues(ev.org, q)
            );
          })
      );
    const countEl = $("list-count");
    if (countEl) countEl.textContent = u("countEvents").replace("{n}", rows.length);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (state.listPage > pages) state.listPage = pages;
    if (state.listPage < 1) state.listPage = 1;
    const start = (state.listPage - 1) * PAGE_SIZE;
    const body = $("list-body");
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty-row">' + esc(u("noMatches")) + "</td></tr>";
    } else {
      body.innerHTML = rows.slice(start, start + PAGE_SIZE).map(({ c, e, kind }) => {
        const name = tt(c.name);
        return "<tr><td><button type=\"button\" class=\"city-link\" data-city-id=\"" + esc(c.id) + "\" aria-label=\"" +
          esc(u("viewOnMap").replace("{c}", name)) + "\">" + esc(name) + "</button></td><td>" + E(e.date) + "</td><td>" + E(e.time) +
          "</td><td>" + E(e.venue) + "</td><td>" + E(e.org) + "</td><td>" + pill(kind) + "</td></tr>";
      }).join("");
    }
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
  function blockHtml(b, fallbackLabel) {
    let h = "";
    if (b.heading) h += "<h3>" + E(b.heading) + "</h3>";
    if (b.type === "timeline") {
      h += '<ol class="timeline">' + b.items.map((it) => {
        const stKey = STATUS[it.status];
        const stBadge = stKey && UI[stKey] ? ' <span class="st">' + E(UI[stKey]) + "</span>" : "";
        return '<li class="tl st-' + esc(it.status) + '"><div class="tl-date">' + E(it.date) + '</div><div class="tl-body"><div class="tl-title">' +
          E(it.title) + stBadge + "</div><p>" + E(it.text) + "</p>" + linksHtml(it.links) + "</div></li>";
      }).join("") + "</ol>";
    } else if (b.type === "props") {
      h += propsHtml(b.props.map(([k, v]) => [k, E(v)])) + linksHtml(b.links);
    } else if (b.type === "table") {
      const cap = b.heading ? tt(b.heading) : fallbackLabel;
      h += '<div class="table-scroll" tabindex="0" role="region" aria-label="' + esc(cap) + '"><table class="plain"><caption class="visually-hidden">' +
        esc(cap) + '</caption><thead><tr>' + b.cols.map((c) => '<th scope="col">' + E(c) + "</th>").join("") + "</tr></thead><tbody>" +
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
        const preview = s.flyers.find((f) => f.code === lang) || s.flyers.find((f) => f.code === "zh") || s.flyers[0];
        const previewCap = preview.code === "zh" ? tt(s.previewCaption) : u("flyerPreviewAlt").replace("{name}", preview.name);
        const pick =
          '<div class="flyer-pick">' +
            '<a class="flyer-thumb" href="' + esc(safeHref(preview.pdf)) + '" download aria-label="' + esc(previewCap) + '">' +
              '<img src="' + esc(safeHref(preview.png)) + '" alt="' + esc(previewCap) + '" width="1075" height="1521" loading="lazy" decoding="async">' +
              '<span class="thumb-cap">' + esc(previewCap) + "</span></a>" +
            '<div class="flyer-langs">' +
              '<p class="chips-label">' + E(s.langLabel) + "</p>" +
              '<ul class="chips">' + s.flyers.map((f) =>
                '<li><a href="' + esc(safeHref(f.pdf)) + '" download lang="' + esc(f.code) + '" aria-label="' + esc(f.name + " · PDF") + '">' + esc(f.name) + "</a></li>").join("") + "</ul>" +
            "</div>" +
          "</div>";
        html += '<ol class="todo">' + s.items.map((it, idx) => {
          const shareAction = idx === 1
            ? '<div class="card-actions"><button type="button" class="btn copy-btn" data-copy-site="1">' + esc(u("copySiteLink")) + "</button></div>"
            : "";
          return "<li><h3>" + E(it.title) + "</h3><p>" + richTextHtml(it.text) + "</p>" + shareAction +
            (idx === 0 ? (s.printNote ? '<p class="print-note">' + E(s.printNote) + "</p>" : "") + pick : "") +
            linksHtml(it.links) + "</li>";
        }).join("") + "</ol>";
      } else if (s.type === "composite") {
        const secLabel = tt(s.heading);
        s.blocks.forEach((b) => { html += blockHtml(b, secLabel); });
      }
      html += "</section>";
    });
    const container = $("sections");
    container.innerHTML = html;
    const copySiteBtn = container.querySelector("[data-copy-site]");
    if (copySiteBtn) {
      copySiteBtn.addEventListener("click", () => {
        const url = window.location.protocol === "file:"
          ? "https://hayami1-tech.github.io/justice-for-jacky-toolkit/"
          : window.location.origin + window.location.pathname;
        copyText(url, copySiteBtn);
      });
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
    const href = safeHref(dn.url);
    if (href) link.href = href; else link.removeAttribute("href");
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
    syncUrl();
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
    setText("skip-link", u("skipToMain"));
    setText("title-zh", D.titleLines[0]); setText("title-en", D.titleLines[1]); setText("title-ko", D.titleLines[2]);
    setText("brand", tt(D.siteTitleShort));
    setText("intro", tt(D.intro));
    setText("updated", tt(D.lastUpdated));
    setText("notice-lead", tt(D.notice.lead)); setText("notice-text", tt(D.notice.text));
    setText("map-caption", tt(D.mapCaption));
    setText("footer", tt(D.footer));
    $("poster").alt = tt(D.posterAlt);
    setText("h-map", u("map")); setText("h-list", u("list"));
    setText("list-caption", u("list"));
    setText("lbl-list-search", u("searchLabel"));
    $("list-search-input").placeholder = u("searchPlaceholder");
    setText("lbl-list-kind", u("statusFilterLabel"));
    $("map-seg").setAttribute("aria-label", u("regionAria")); $("list-seg").setAttribute("aria-label", u("listRegionAria"));
    document.querySelectorAll("[data-fly]").forEach((b) => { b.textContent = u(b.getAttribute("data-fly")); });
    setText("zoom-out", u("zoomOut")); setText("zoom-in", u("zoomIn"));
    setText("lbl-city", u("selectCity"));
    $("list-head").innerHTML = UI.cols.map((c) => '<th scope="col">' + E(c) + "</th>").join("");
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
    renderKindFilter();
    renderDonations();
    renderCitySelect(); renderCityPanel(); renderTable(); renderSections(); renderChangelog(); renderLegend();
    globe.refresh();
  }
  function setLang(code) {
    lang = code;
    try { localStorage.setItem("lang", code); } catch (_) {}
    syncUrl();
    renderAll();
  }

  $("poster").src = D.poster;
  $("city-select").addEventListener("change", (e) => selectCity(e.target.value, true));
  $("list-body").addEventListener("click", (e) => {
    const btn = e.target.closest && e.target.closest("[data-city-id]");
    if (!btn) return;
    const id = btn.getAttribute("data-city-id");
    if (id) selectCity(id, true, { scrollToPanel: true });
  });
  $("list-search-input").addEventListener("input", (e) => {
    state.listQuery = e.target.value;
    state.listPage = 1;
    renderTable();
  });
  $("list-kind").addEventListener("change", (e) => {
    state.listKind = e.target.value;
    state.listPage = 1;
    renderTable();
  });

  const fly = { na: [-96, 40], eu: [10, 50], asia: [105, 35] };
  document.querySelectorAll("[data-fly]").forEach((b) => b.addEventListener("click", () => globe.animateTo(fly[b.getAttribute("data-fly")])));
  $("zoom-out").addEventListener("click", () => { syncZoom(globe.zoomBy(-0.5)); });
  $("zoom-in").addEventListener("click", () => { syncZoom(globe.zoomBy(0.5)); });

  renderAll();
  syncZoom();
})();
