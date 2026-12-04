const API = "";
let movies = [];
let seriesData = [];
let currentMovie = null;
let subsOn = true;
let currentSub = null;
let pollTimer = null;
let currentTab = "movies";
let currentCategory = "movie";

const $ = (id) => document.getElementById(id);

function catFromTab(tab) {
  if (tab === "series") return "series";
  return "movie";
}

function fmtTime(sec) {
  if (!sec || isNaN(sec)) return "0:00";
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  return `${m}:${String(s).padStart(2,"0")}`;
}

async function api(path, opts) {
  const res = await fetch(API + path, opts);
  if (!res.ok) throw new Error(res.statusText);
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json();
  return res;
}

function imgUrl(m, field) {
  const local = field === "poster" ? m.poster_local : m.backdrop_local;
  if (local) return `/api/file?path=${encodeURIComponent(local)}`;
  const remote = field === "poster" ? (m.poster_url || m._poster) : (m.backdrop_url || m._backdrop);
  return remote || "";
}

function showView(name) {
  $("libraryView").classList.add("hidden");
  $("detailView").classList.add("hidden");
  $("streamingView").classList.add("hidden");
  $("collectionView").classList.add("hidden");
  $("seriesView").classList.add("hidden");
  if (name === "library") $("libraryView").classList.remove("hidden");
  else if (name === "detail") $("detailView").classList.remove("hidden");
  else if (name === "streaming") $("streamingView").classList.remove("hidden");
  else if (name === "collection") $("collectionView").classList.remove("hidden");
  else if (name === "series") $("seriesView").classList.remove("hidden");
}

function switchTab(tab) {
  currentTab = tab;
  $("mediaCounter")?.setAttribute("data-active", tab);
  document.querySelectorAll(".source-switch").forEach((unit) => {
    const active = unit.dataset.tab === tab;
    unit.classList.toggle("is-active", active);
    const input = unit.querySelector("input");
    if (input) input.checked = active;
  });
  if (tab === "streaming") {
    currentCategory = "streaming";
    showView("streaming");
    loadWishlist();
    loadTmdbList();
    if (!vidsrcLoadedOnce) loadVidsrcLatest();
  } else {
    currentCategory = catFromTab(tab);
    showView("library");
    loadFilterOptions();
    loadMovies();
  }
  mpResumeFromMedia();
}

const STORE_THEMES = new Set(["blockbuster", "walnut", "glass"]);
const VALID_THEMES = new Set(["blockbuster", "walnut", "glass", "cinema", "terminal", "spotlight", "pulpfiction", "default"]);

function applyTheme(name) {
  const link = $("themeCss");
  const theme = VALID_THEMES.has(name) ? name : "blockbuster";
  document.body.dataset.theme = theme;
  if (link) link.href = `/static/theme-${theme}.css?v=12`;
  const grid = $("grid");
  if (grid) grid.classList.remove("shelf-layout", "cinema-layout", "terminal-layout", "spotlight-layout");
  return theme;
}

function updateCabaClock() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone:"America/Argentina/Buenos_Aires", day:"2-digit", month:"2-digit", year:"numeric",
    hour:"2-digit", minute:"2-digit", hour12:false,
  }).formatToParts(now).reduce((out, part) => { out[part.type] = part.value; return out; }, {});
  $("weatherDate").textContent = `${parts.day}/${parts.month}/${parts.year}`;
  $("weatherTime").textContent = `${parts.hour}:${parts.minute}`;
}

function weatherVisual(code, isDay) {
  if ([1,2].includes(code)) return isDay ? "🌤️" : "☁️";
  if ([3,45,48].includes(code)) return "☁️";
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return "🌧️";
  if ([71,73,75,77,85,86].includes(code)) return "🌨️";
  if ([95,96,99].includes(code)) return "⛈️";
  return isDay ? "☀️" : "🌙";
}

async function loadCabaWeather() {
  try {
    const url = "https://api.open-meteo.com/v1/forecast?latitude=-34.6037&longitude=-58.3816&current=temperature_2m,weather_code,is_day&timezone=America%2FArgentina%2FBuenos_Aires";
    const data = await fetch(url).then((res) => res.ok ? res.json() : Promise.reject(new Error("weather")));
    const current = data.current || {};
    $("weatherTemp").textContent = `${Math.round(Number(current.temperature_2m))} °C`;
    $("weatherIcon").textContent = weatherVisual(Number(current.weather_code), Number(current.is_day) === 1);
  } catch (e) {
    $("weatherTemp").textContent = "-- °C";
  }
}

updateCabaClock();
setInterval(updateCabaClock, 1000);
loadCabaWeather();
setInterval(loadCabaWeather, 10 * 60 * 1000);

const FONT_MAP = {
  system: '"Verdana", "Tahoma", sans-serif',
  standard: '"Verdana", "Tahoma", sans-serif',
  sans: 'Helvetica, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Consolas", "Courier New", monospace',
};

function applyUiPrefs() {
  const size = parseInt($("sFontSize")?.value) || 15;
  const fam = $("sFontFamily")?.value || "system";
  document.documentElement.style.setProperty("--fs-base", size + "px");
  document.documentElement.style.setProperty("--font-ui", FONT_MAP[fam] || FONT_MAP.system);
  // persist locally for player.html subtitle prefs
  try { localStorage.setItem("mp_ui_font_size", String(size)); } catch (e) {}
}

const DEFAULT_STREAM_PROVIDERS = {
  vidsrc_to: "https://vidsrc.to",
  vidsrc_sh: "https://vidsrc.sh",
  yapgrid: "https://yapgrid.com",
  vidlink: "https://vidlink.pro",
  embedwave: "https://embedwave.cc",
  autoembed: "https://autoembed.co",
  twoembed: "https://www.2embed.cc",
  torrentio: "https://torrentio.strem.fun",
  mediafusion: "https://mediafusion.elfhosted.com",
  yts: "https://ww9.yts-official.to",
};
window._streamProviders = { ...DEFAULT_STREAM_PROVIDERS };

async function loadConfig() {
  const cfg = await api("/api/config");
  $("sHost").value = cfg.host || "127.0.0.1";
  $("sPort").value = cfg.port || 8765;
  $("sSkip").value = cfg.skip_seconds || 10;
  $("sTmdbKey").value = cfg.tmdb_api_key || "";
  $("sTmdbSession").value = cfg.tmdb_session_id || "";
  const selectedTheme = applyTheme(cfg.theme);
  $("sTheme").value = selectedTheme;
  $("sKiosk").checked = !!cfg.kiosk_mode;
  $("sFullscreen").checked = cfg.fullscreen !== false;
  if ($("sDebug")) $("sDebug").checked = cfg.debug_mode !== false;
  $("sFontSize").value = cfg.ui_font_size || 15;
  $("sFontFamily").value = cfg.ui_font_family || "system";
  $("sMusicDir").value = cfg.music_dir || "";
  $("sScreensaver").value = cfg.screensaver_timeout || 5;
  $("sSubSize").value = cfg.sub_size || 28;
  $("sSubColor").value = cfg.sub_color || "#ffffff";
  const sp = { ...DEFAULT_STREAM_PROVIDERS, ...(cfg.stream_providers || {}) };
  window._streamProviders = sp;
  if ($("spVidsrcTo")) $("spVidsrcTo").value = sp.vidsrc_to || "";
  if ($("spVidsrcSh")) $("spVidsrcSh").value = sp.vidsrc_sh || "";
  if ($("spYapgrid")) $("spYapgrid").value = sp.yapgrid || "";
  if ($("spVidlink")) $("spVidlink").value = sp.vidlink || "";
  if ($("spEmbedwave")) $("spEmbedwave").value = sp.embedwave || "";
  if ($("spAutoembed")) $("spAutoembed").value = sp.autoembed || "";
  if ($("spTwoembed")) $("spTwoembed").value = sp.twoembed || "";
  if ($("spTorrentio")) $("spTorrentio").value = sp.torrentio || "";
  if ($("spMediafusion")) $("spMediafusion").value = sp.mediafusion || "";
  if ($("spYts")) $("spYts").value = sp.yts || "";
  applyUiPrefs();
  refreshLibLists();
  populateLibSelect();
}

async function refreshLibLists() {
  for (const cat of ["movie", "series"]) {
    const key = cat;
    const data = await api(`/api/libraries?category=${key}`);
    const listId = cat === "movie" ? "movieLibList" : "seriesLibList";
    const list = $(listId);
    if (!list) continue;
    list.innerHTML = "";
    (data.media_dirs || []).forEach((d) => {
      const div = document.createElement("div");
      div.className = "lib-item";
      div.innerHTML = `<span>${d}</span><button class="btn small" data-dir="${d}">Remove</button>`;
      div.querySelector("button").onclick = async () => {
        await api("/api/libraries", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({action:"remove", dir:d, category:key}) });
        refreshLibLists();
      };
      list.appendChild(div);
    });
  }
}

async function populateLibSelect() {
  // no-op placeholder; library select removed from header
}

async function updateCounter() {
  try {
    const d = await api("/api/counts");
    $("mediaCounter").innerHTML = `<span class="counter-item counter-movies">Movies: ${d.movies}</span><span class="counter-separator"> · </span><span class="counter-item counter-series">Series: ${d.series}</span>`;
  } catch (e) {}
}
async function loadFilterOptions() {
  try {
    const data = await api(`/api/filter_options?category=${currentCategory}`);
    const fill = (id, arr, label) => {
      const sel = $(id);
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = `<option value="">All ${label}</option>`;
      (arr || []).forEach((v) => {
        const o = document.createElement("option");
        o.value = v; o.textContent = v;
        sel.appendChild(o);
      });
      sel.value = cur;
    };
    fill("fGenre", data.genres, "genres");
    fill("fCountry", data.countries, "countries");
    fill("fDirector", data.directors, "directors");
    fill("fActor", data.actors, "actors");
    fill("fYear", data.years, "years");
  } catch (e) {}
}

let viewMode = "grid";
let panelSideRight = true;

async function loadMovies() {
  const params = new URLSearchParams();
  params.set("category", currentCategory);
  const q = ($("searchBox").value || "").trim();
  if (q) params.set("q", q);
  const g = $("fGenre").value; if (g) params.set("genre", g);
  const c = $("fCountry").value; if (c) params.set("country", c);
  const d = $("fDirector").value; if (d) params.set("director", d);
  const a = $("fActor").value; if (a) params.set("actor", a);
  const y = $("fYear").value; if (y) params.set("year", y);
  if ($("fSetsOnly")?.checked) params.set("sets", "1");
  params.set("sort", $("sortSelect").value || "title_asc");
  if (currentCategory === "series") {
    const data = await api("/api/series?" + params.toString());
    seriesData = data.series || [];
    if (viewMode === "grid") {
      $("grid").classList.remove("hidden");
      $("splitView").classList.add("hidden");
      renderSeriesGrid();
    } else {
      $("grid").classList.add("hidden");
      $("splitView").classList.remove("hidden");
      renderSplitView();
    }
    return;
  }
  const data = await api("/api/movies?" + params.toString());
  movies = data.movies || [];
  if (viewMode === "grid") {
    $("grid").classList.remove("hidden");
    $("splitView").classList.add("hidden");
    renderGrid();
  } else {
    $("grid").classList.add("hidden");
    $("splitView").classList.remove("hidden");
    renderSplitView();
  }
}

async function scan() {
  const btn = $("scanBtn");
  const orig = btn.textContent;
  btn.textContent = "Scanning...";
  btn.disabled = true;
  try {
    const url = `/api/scan?category=${encodeURIComponent(currentCategory)}`;
    await api(url);
    await loadFilterOptions();
    await loadMovies();
    updateCounter();
  } finally {
    btn.textContent = orig;
    btn.disabled = false;
  }
}

function groupKey(m, setsMode) {
  if (m.collection) {
    const cname = String(m.collection).toLowerCase();
    const isAnthology = cname.includes("anthology");
    if (isAnthology && !setsMode) return null;
    return m.collection.split(/[\\/]/).pop() || m.collection;
  }
  const name = (m.title || m.name || "").trim();
  // series episode: "Series Name S01E02 ..."
  let mm = name.match(/^(.+?)[\s._-]+S\d+E\d+/i);
  if (mm) return mm[1].replace(/[._]/g, " ").trim();
  // "Cap N" / "Cap. N" episodes
  mm = name.match(/^(.+?)[\s._-]*\[?Cap\.?\s*\d+/i);
  if (mm) return mm[1].replace(/[._]/g, " ").replace(/\s*\[.*$/, "").trim();
  // "01. Title" style
  mm = name.match(/^\d+[._\s-]+(.+)$/);
  // only group if there's a common prefix? skip; standalone
  return null;
}

function renderGrid() {
  const grid = $("grid");
  grid.innerHTML = "";
  $("emptyState").classList.toggle("hidden", movies.length > 0);
  // group movies
  const setsMode = !!($("fSetsOnly")?.checked);
  const groups = new Map();
  movies.forEach((m) => {
    const k = groupKey(m, setsMode);
    if (!k) {
      if (!groups.has("__single__" + m.path)) groups.set("__single__" + m.path, [m]);
      else groups.get("__single__" + m.path).push(m);
    } else {
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(m);
    }
  });
  const cards = [];
  groups.forEach((items, key) => {
    const card = document.createElement("div");
    card.className = "card";
    const isGroup = items.length > 1 && !key.startsWith("__single__");
    const first = items[0];
    let posterUrl = imgUrl(first, "poster");
    if (isGroup) {
      const cp = first.collection_poster_local || first.collection_poster_url;
      if (cp) posterUrl = first.collection_poster_local ? `/api/file?path=${encodeURIComponent(first.collection_poster_local)}` : first.collection_poster_url;
    }
    const title = isGroup ? key : (first.title || first.name);
    const year = isGroup ? `${items.length} items` : (first.year || "");
    card.innerHTML = `
      <img class="poster" src="${posterUrl}" alt="" loading="lazy" onerror="this.style.background='#000'" />
      <div class="card-title">${escapeHtml(title)}</div>
      <div class="card-year">${year}</div>`;
    card.onclick = () => {
      if (isGroup) openCollection(key, items);
      else openDetail(first);
    };
    cards.push({ card, item: first });
  });
  const entries = cards.map((c, idx) => {
    const first = c.item;
    const isColl = c.card.querySelector(".card-year")?.textContent?.includes("items");
    const title = c.card.querySelector(".card-title")?.textContent || first.title || first.name || "";
    const sub = c.card.querySelector(".card-year")?.textContent || first.year || "";
    const poster = c.card.querySelector("img.poster")?.getAttribute("src") || "";
    const backdrop = imgUrl(first, "backdrop") || poster;
    return { ...c, index: idx, title, sub, poster, backdrop, isCollection: !!isColl, onOpen: () => c.card.click() };
  });
  renderThemedCollection(grid, cards, entries);
}

function renderSeriesGrid() {
  const grid = $("grid");
  grid.innerHTML = "";
  $("emptyState").classList.toggle("hidden", seriesData.length > 0);
  const cards = [];
  seriesData.forEach((s) => {
    const card = document.createElement("div");
    card.className = "card";
    let posterUrl = s.poster_local ? `/api/file?path=${encodeURIComponent(s.poster_local)}` : (s.poster_url || "");
    const seasons = (s.seasons || []).length;
    const eps = (s.seasons || []).reduce((a, x) => a + (x.episodes || []).length, 0);
    card.innerHTML = `
      <img class="poster" src="${posterUrl}" alt="" loading="lazy" onerror="this.style.background='#000'" />
      <div class="card-title">${escapeHtml(s.name || s.key)}</div>
      <div class="card-year">${s.year || ""} · ${seasons} season(s) · ${eps} ep</div>`;
    card.onclick = () => openSeries(s);
    cards.push({ card, item: s });
  });
  const entries = cards.map((c, idx) => {
    const first = c.item;
    const isColl = c.card.querySelector(".card-year")?.textContent?.includes("items");
    const title = c.card.querySelector(".card-title")?.textContent || first.title || first.name || "";
    const sub = c.card.querySelector(".card-year")?.textContent || first.year || "";
    const poster = c.card.querySelector("img.poster")?.getAttribute("src") || "";
    const backdrop = imgUrl(first, "backdrop") || poster;
    return { ...c, index: idx, title, sub, poster, backdrop, isCollection: !!isColl, onOpen: () => c.card.click() };
  });
  renderThemedCollection(grid, cards, entries);
}

function itemGenres(item) {
  const genres = Array.isArray(item?.genres) ? item.genres.filter(Boolean) : [];
  return genres.length ? genres : ["Sin género"];
}

function appendShelf(container, label, entries) {
  if (!entries.length) return;
  const section = document.createElement("section");
  section.className = "genre-shelf";
  section.innerHTML = `<div class="shelf-header"><span class="shelf-label">${escapeHtml(label)}</span><span class="shelf-count">${entries.length} títulos</span></div><div class="shelf-row"></div>`;
  const row = section.querySelector(".shelf-row");
  entries.forEach(({ card }) => {
    const clone = card.cloneNode(true);
    clone.onclick = () => card.click();
    row.appendChild(clone);
  });
  container.appendChild(section);
}

function renderSingleShelf(container, cards, label) {
  const isStoreTheme = STORE_THEMES.has(document.body.dataset.theme);
  container.classList.toggle("shelf-layout", isStoreTheme);
  if (isStoreTheme) appendShelf(container, label, cards);
  else cards.forEach(({ card }) => container.appendChild(card));
}

function renderGenreShelves(container, cards) {
  if (!cards.length) return;
  const shelves = new Map();
  cards.forEach((entry) => {
    itemGenres(entry.item).forEach((genre) => {
      if (!shelves.has(genre)) shelves.set(genre, []);
      shelves.get(genre).push(entry);
    });
  });
  [...shelves.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "es"))
    .forEach(([genre, entries]) => appendShelf(container, genre, entries));
}

const _regionNamesEs = (typeof Intl !== "undefined" && Intl.DisplayNames)
  ? new Intl.DisplayNames(["es"], { type: "region" })
  : null;

function _fullCountryName(codeOrName) {
  const s = (codeOrName || "").trim();
  if (!s) return "Desconocido";
  if (/^[A-Za-z]{2}$/.test(s)) {
    const upper = s.toUpperCase() === "UK" ? "GB" : s.toUpperCase();
    try {
      const full = _regionNamesEs ? _regionNamesEs.of(upper) : null;
      if (full && full !== upper) return full;
    } catch (e) {}
  }
  return s;
}

function renderCountryShelves(container, cards) {
  if (!cards.length) return;
  const shelves = new Map();
  cards.forEach((entry) => {
    const raw = (entry.item?.country || "").trim();
    const countries = raw
      ? raw.split(",").map((c) => _fullCountryName(c)).filter(Boolean)
      : ["Desconocido"];
    (countries.length ? countries : ["Desconocido"]).forEach((country) => {
      if (!shelves.has(country)) shelves.set(country, []);
      shelves.get(country).push(entry);
    });
  });
  [...shelves.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "es"))
    .forEach(([country, entries]) => appendShelf(container, country, entries));
}

function escapeHtml(s){ return String(s ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

async function openDetail(m) {
  currentMovie = m;
  showView("detail");
  $("dTitle").textContent = m.custom_title || m.title || m.name;
  $("dTagline").textContent = "";
  $("dEpisode").textContent = "";
  $("dYear").textContent = m.year || "";
  $("dPath").textContent = m.path;
  $("dPoster").src = imgUrl(m, "poster");
  $("dOverview").textContent = "";
  $("dRating").textContent = "";
  $("dRuntime").textContent = "";
  $("dRes").textContent = "";
  $("dCountry").textContent = "";
  $("dGenres").textContent = "";
  $("dDirector").textContent = "";
  $("dCast").textContent = "";
  $("dFileInfo").textContent = "";
  $("dResume").textContent = "";
  // startOver button removed
  const backdrop = imgUrl(m, "backdrop");
  $("dBackdrop").style.backgroundImage = backdrop ? `url(${backdrop})` : "";
  try {
    const data = await api(`/api/movie?path=${encodeURIComponent(m.path)}`);
    const dm = data.movie;
    if (dm) {
      if (dm.poster_local || dm.poster_url) $("dPoster").src = imgUrl(dm, "poster");
      if (dm.title) $("dTitle").textContent = dm.custom_title || dm.title;
      if (dm.season || dm.episode) {
        $("dEpisode").innerHTML = `<strong>Episode:</strong> S${String(dm.season||1).padStart(2,"0")}E${String(dm.episode||0).padStart(2,"0")}${dm.episode_title ? " · " + escapeHtml(dm.episode_title) : ""}`;
      }
      if (dm.backdrop_local || dm.backdrop_url) {
        const b = imgUrl(dm, "backdrop");
        if (b) $("dBackdrop").style.backgroundImage = `url(${b})`;
      }
      $("dOverview").textContent = dm.overview || "";
      $("dTagline").textContent = dm.tagline || "";
      const hasResume = !!(dm.resume_position && dm.resume_position > 10);
      // startOver removed
      $("dRating").textContent = dm.rating ? `★ ${Number(dm.rating).toFixed(1)}` : "";
      $("dYear").textContent = dm.year || m.year || "";
      $("dRuntime").textContent = dm.runtime ? `${dm.runtime} min` : (m._duration ? fmtTime(m._duration) : "");
      $("dCountry").textContent = dm.country || "";
      $("dGenres").textContent = (dm.genres || []).join(", ");
      $("dDirector").innerHTML = dm.director ? `<strong>Director:</strong> ${escapeHtml(dm.director)}` : "";
      $("dCast").innerHTML = (dm.cast && dm.cast.length) ? `<strong>Cast:</strong> ${escapeHtml(dm.cast.join(", "))}` : "";
      $("dFileInfo").innerHTML = dm.file_info ? `<strong>File:</strong> ${escapeHtml(dm.file_info)}` : "";
      if (dm.resume_position && dm.resume_position > 0) {
        $("dResume").innerHTML = `<strong>Resume:</strong> ${fmtTime(dm.resume_position)} (auto-resumes on Play)`;
      }
      // trailer
      const tr = $("dTrailer");
      tr.innerHTML = "";
      if (dm.trailer_key) {
        const iframe = document.createElement("iframe");
        iframe.src = `https://www.youtube.com/embed/${dm.trailer_key}`;
        iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
        iframe.allowFullscreen = true;
        tr.appendChild(iframe);
      }
      // cast photos
      const cp = $("dCastPhotos");
      cp.innerHTML = "";
      (dm.cast_full || []).forEach((c) => {
        if (!c.profile) return;
        const d = document.createElement("div");
        d.className = "cp";
        d.innerHTML = `<img src="${c.profile}" alt="" /><div>${escapeHtml(c.name)}</div>`;
        cp.appendChild(d);
      });
      // similar
      const sim = $("dSimilar");
      sim.innerHTML = "";
      (dm.similar || []).forEach((s) => {
        if (!s.poster) return;
        const card = document.createElement("div");
        card.className = "sc";
        card.style.cursor = "pointer";
        card.innerHTML = `<img src="${s.poster}" alt="" /><div class="t">${escapeHtml(s.title)}</div>`;
        card.onclick = () => {
          const base = currentCategory === "series" ? "https://www.themoviedb.org/tv/" : "https://www.themoviedb.org/movie/";
          if (s.id) window.open(base + s.id, "_blank");
        };
        sim.appendChild(card);
      });
      m._duration = dm.duration || m._duration;
    }
  } catch (e) {}
  try {
    const info = await api(`/api/probe?path=${encodeURIComponent(m.path)}`);
    if (info.width) $("dRes").textContent = `${info.width}×${info.height}`;
    if (!m._duration && info.duration) { $("dRuntime").textContent = fmtTime(info.duration); m._duration = info.duration; }
  } catch (e) {}
  // subtitles
  const subSel = $("subSelect");
  subSel.innerHTML = `<option value="">No subtitles</option>`;
  try {
    const sdata = await api(`/api/subtitles?path=${encodeURIComponent(m.path)}`);
    (sdata.subtitles || []).forEach((s) => {
      const o = document.createElement("option");
      o.value = s.path; o.textContent = s.label;
      subSel.appendChild(o);
    });
    if (sdata.subtitles && sdata.subtitles.length) {
      subSel.value = sdata.subtitles[0].path;
    }
  } catch (e) {}
  currentSub = subSel.value || null;
  subSel.onchange = () => { currentSub = subSel.value || null; };
}

$("backBtn").onclick = () => { showView("library"); mpResumeFromMedia(); };
$("collBackBtn").onclick = () => { showView("library"); mpResumeFromMedia(); };

// ---- Edit media modal ----
let editTarget = "movie";

function setEditStatus(msg, isError) {
  const el = $("editStatus");
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("error", !!isError);
}

function parseSearchQuery(raw) {
  let q = (raw || "").trim();
  let year = "";
  if (!q) return { title: "", year: "" };
  let m = q.match(/^(.*?)\s*[\(\[]\s*(\d{4})\s*[\)\]]\s*$/);
  if (m) {
    q = m[1].trim();
    year = m[2];
  } else {
    m = q.match(/^(.*?)[\s,–-]+(\d{4})\s*$/);
    if (m) {
      q = m[1].trim();
      year = m[2];
    }
  }
  return { title: q, year };
}

function parseTmdbRef(input) {
  const raw = (input || "").trim();
  if (!raw) return { id: null, language: null, mediaType: null };
  let language = null;
  const lm = raw.match(/[?&]language=([A-Za-z-]+)/);
  if (lm) language = lm[1];
  let mediaType = null;
  if (/(?:themoviedb\.org|\/)\/tv\//i.test(raw)) mediaType = "tv";
  else if (/(?:themoviedb\.org|\/)\/movie\//i.test(raw)) mediaType = "movie";
  const m = raw.match(/(\d+)/);
  return { id: m ? parseInt(m[1], 10) : null, language, mediaType };
}

function refreshOpenDetail() {
  if (currentMovie && !$("detailView").classList.contains("hidden")) {
    return openDetail(currentMovie);
  }
  if (currentMovie && !$("splitView").classList.contains("hidden")) {
    renderSplitDetail(currentMovie, $("splitDetail"));
  }
  return Promise.resolve();
}

async function applyTmdbToMovie(id, language, mediaType) {
  if (!currentMovie || !currentMovie.path) throw new Error("no movie selected");
  setEditStatus("Applying TMDB metadata…");
  const body = { path: currentMovie.path, tmdb_id: id, category: currentCategory, media_type: mediaType || "movie" };
  if (language) body.language = language;
  const ad = await api("/api/movie/apply_tmdb", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body) });
  if (!ad || ad.error) throw new Error((ad && ad.error) || "TMDB lookup failed");
  if (ad.movie) currentMovie = ad.movie;
  $("editNameInput").value = currentMovie.custom_title || currentMovie.title || currentMovie.name || "";
  setEditStatus(`Applied: ${currentMovie.title || currentMovie.name || ""}${currentMovie.year ? " (" + currentMovie.year + ")" : ""} — art and metadata updated.`);
  await loadMovies();
  await refreshOpenDetail();
  return currentMovie;
}

async function applyTmdbToCollection(id, language, mediaType) {
  const type = mediaType === "tv" ? "tv" : "movie";
  const qs = `?id=${encodeURIComponent(id)}&type=${type}${language ? "&language=" + encodeURIComponent(language) : ""}`;
  const data = await api(`/api/tmdb/details${qs}`);
  const d = data.details;
  if (!d) throw new Error("TMDB lookup failed");
  await api("/api/collection/art", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ collection: currentCollection, poster_url: d.poster_url, backdrop_url: d.backdrop_url }) });
  setEditStatus(`Applied art for ${d.title || ""}${d.year ? " (" + d.year + ")" : ""}.`);
  await loadMovies();
  if (!$("seriesView").classList.contains("hidden") && currentSeries) {
    openSeries(currentSeries);
  } else if (!$("collectionView").classList.contains("hidden") && currentCollectionItems) {
    openCollection($("collTitle").textContent, currentCollectionItems);
  }
  return d;
}

async function applyTmdbToSeries(id, language, mediaType) {
  if (!currentSeries) throw new Error("no series selected");
  setEditStatus("Applying TMDB metadata…");
  const body = { collection: currentSeries.key, tmdb_id: id, media_type: mediaType || "tv" };
  if (language) body.language = language;
  const ad = await api("/api/series/apply_tmdb", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body) });
  if (!ad || ad.error) throw new Error((ad && ad.error) || "TMDB lookup failed");
  const d = ad.details || {};
  $("editNameInput").value = d.title || currentSeries.name || "";
  setEditStatus(`Applied: ${d.title || ""}${d.year ? " (" + d.year + ")" : ""} — art and metadata updated.`);
  await loadMovies();
  const updated = (seriesData || []).find((s) => s.key === currentSeries.key);
  if (updated) openSeries(updated);
  return ad;
}

async function openEditModal(target) {
  editTarget = (target === "collection" || target === "series") ? target : "movie";
  const isMovie = editTarget === "movie";
  const isSeries = editTarget === "series";
  $("artModal").classList.remove("hidden");
  $("artResults").innerHTML = "";
  $("artPreview").innerHTML = "";
  $("artTmdbInput").value = "";
  $("artGoogleQuery").value = "";
  $("artUrlInput").value = "";
  $("editNameRow").classList.toggle("hidden", editTarget === "collection");
  $("artFrameBtn").classList.toggle("hidden", !isMovie);
  setEditStatus("");
  if (isMovie && currentMovie) {
    $("editNameInput").value = currentMovie.custom_title || currentMovie.title || currentMovie.name || "";
    $("artQuery").value = currentMovie.title || currentMovie.name || "";
  } else if (isSeries && currentSeries) {
    $("editNameInput").value = currentSeries.name || currentSeries.key || "";
    $("artQuery").value = currentSeries.name || "";
  } else {
    $("editNameInput").value = "";
    $("artQuery").value = currentSeries ? (currentSeries.name || "") : ((currentCollection || "").split(/[\\/]/).pop() || "");
  }
  if ($("artQuery").value) await doArtSearch();
}

$("changeArtBtn").onclick = () => openEditModal("movie");
$("artClose").onclick = () => $("artModal").classList.add("hidden");
$("artSaveCloseBtn").onclick = async () => {
  $("artModal").classList.add("hidden");
  await loadMovies();
  await refreshOpenDetail();
};
$("saveNameBtn").onclick = async () => {
  const name = ($("editNameInput").value || "").trim();
  if (!name) return;
  if (editTarget === "series") {
    if (!currentSeries) return;
    try {
      await api("/api/series/rename", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ collection: currentSeries.key, title: name }) });
      currentSeries.name = name;
      $("seriesTitle").textContent = name;
      setEditStatus("Name saved. TMDB art and metadata unchanged.");
      await loadMovies();
      const updated = (seriesData || []).find((s) => s.key === currentSeries.key);
      if (updated) openSeries(updated);
    } catch (e) {
      setEditStatus("Rename failed: " + e.message, true);
    }
    return;
  }
  if (!currentMovie) return;
  try {
    await api("/api/movie/rename", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: currentMovie.path, title: name }) });
    currentMovie.custom_title = name;
    currentMovie.title = name;
    setEditStatus("Name saved. TMDB art and metadata unchanged.");
    await loadMovies();
    await refreshOpenDetail();
  } catch (e) {
    setEditStatus("Rename failed: " + e.message, true);
  }
};
$("artFrameBtn").onclick = async () => {
  if (!currentMovie) return;
  try {
    await api("/api/movie/art", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: currentMovie.path }) });
    setEditStatus("Applied a frame from the movie.");
    await loadMovies();
    await refreshOpenDetail();
  } catch (e) {
    setEditStatus("Could not use a frame: " + e.message, true);
  }
};
$("artSearchBtn").onclick = doArtSearch;
$("artQuery").addEventListener("keydown", (e) => { if (e.key === "Enter") doArtSearch(); });

$("artGoogleBtn").onclick = () => {
  const q = ($("artGoogleQuery").value || "").trim() || (currentMovie ? (currentMovie.title || currentMovie.name || "") : "");
  if (!q) return;
  window.open("https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(q + " movie poster"), "_blank");
};

$("artUrlBtn").onclick = async () => {
  const url = ($("artUrlInput").value || "").trim();
  if (!url) return;
  try {
    if (editTarget === "collection") {
      await api("/api/collection/art", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ collection: currentCollection, poster_url: url, backdrop_url: url }) });
      setEditStatus("Applied the image URL.");
      await loadMovies();
    } else {
      await api("/api/movie/art", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: currentMovie.path, poster_url: url, backdrop_url: url }) });
      currentMovie.poster_url = url;
      currentMovie.backdrop_url = url;
      setEditStatus("Applied the image URL.");
      await loadMovies();
      await refreshOpenDetail();
    }
  } catch (e) {
    setEditStatus("Could not apply the image URL: " + e.message, true);
  }
};

$("artFetchBtn").onclick = async () => {
  const ref = parseTmdbRef($("artTmdbInput").value);
  if (!ref.id) {
    setEditStatus("Paste a TMDB URL or numeric ID first.", true);
    return;
  }
  const mediaType = ref.mediaType || (editTarget === "series" ? "tv" : "movie");
  try {
    if (editTarget === "collection") await applyTmdbToCollection(ref.id, ref.language, mediaType);
    else if (editTarget === "series") await applyTmdbToSeries(ref.id, ref.language, mediaType);
    else await applyTmdbToMovie(ref.id, ref.language, mediaType);
  } catch (e) {
    setEditStatus("TMDB lookup failed: " + e.message, true);
  }
};

async function doArtSearch() {
  const raw = ($("artQuery").value || "").trim();
  if (!raw) {
    setEditStatus("Type a title to search TMDB.", true);
    return;
  }
  const parsed = parseSearchQuery(raw);
  const year = parsed.year || "";
  $("artResults").innerHTML = "";
  $("artPreview").innerHTML = "";
  setEditStatus("Searching TMDB (movies and series)…");
  let data;
  try {
    data = await api(`/api/tmdb/results?title=${encodeURIComponent(parsed.title)}&year=${encodeURIComponent(year)}`);
  } catch (e) {
    setEditStatus("TMDB search failed: " + e.message, true);
    return;
  }
  const results = data.results || [];
  if (!results.length) {
    setEditStatus(`No TMDB results for “${parsed.title}”${year ? " (" + year + ")" : ""}. Try the TMDB URL or ID below.`, true);
    return;
  }
  setEditStatus(`${results.length} result(s). Click one to apply its art and metadata.`);
  const container = $("artResults");
  results.forEach((r) => {
    const card = document.createElement("div");
    card.className = "stream-card";
    const kind = r.media_type === "tv" ? "Series" : "Movie";
    card.innerHTML = `
      ${r.poster ? `<img src="${r.poster}" alt="" />` : ""}
      <div class="t">${escapeHtml(r.title)}</div>
      <div class="y">${r.year || ""} · ${kind}</div>`;
    card.style.cursor = "pointer";
    card.onclick = async () => {
      try {
        if (editTarget === "collection") await applyTmdbToCollection(r.id, null, r.media_type);
        else if (editTarget === "series") await applyTmdbToSeries(r.id, null, r.media_type || "tv");
        else await applyTmdbToMovie(r.id, null, r.media_type || "movie");
      } catch (e) {
        setEditStatus("Apply failed: " + e.message, true);
      }
    };
    container.appendChild(card);
  });
}

let currentCollection = null;
let currentCollectionItems = null;
let currentSeries = null;
let currentSeason = null;

function openSeries(s) {
  currentSeries = s;
  currentSeason = null;
  showView("series");
  $("seriesTitle").textContent = s.name || s.key;
  $("seriesSeasons").classList.remove("hidden");
  $("seasonEpisodes").classList.add("hidden");
  const seasonsGrid = $("seriesSeasons");
  seasonsGrid.innerHTML = "";
  const seasonCards = [];
  (s.seasons || []).forEach((sn) => {
    const card = document.createElement("div");
    card.className = "card";
    let posterUrl = sn.poster_local ? `/api/file?path=${encodeURIComponent(sn.poster_local)}` : (sn.poster || "");
    if (!posterUrl) posterUrl = s.poster_local ? `/api/file?path=${encodeURIComponent(s.poster_local)}` : (s.poster_url || "");
    card.innerHTML = `
      <img class="poster" src="${posterUrl}" alt="" loading="lazy" onerror="this.style.background='#000'" />
      <div class="card-title">Season ${sn.season}${sn.name ? " - " + escapeHtml(sn.name) : ""}</div>
      <div class="card-year">${(sn.episodes || []).length} episodes</div>`;
    card.onclick = () => openSeason(sn);
    seasonCards.push({ card, item: sn });
  });
  renderSingleShelf(seasonsGrid, seasonCards, "Temporadas");
  // change art target collection = series key
  window._seriesArtCollection = s.key;
}

function openSeason(sn) {
  currentSeason = sn;
  $("seriesSeasons").classList.add("hidden");
  const epGrid = $("seasonEpisodes");
  epGrid.classList.remove("hidden");
  epGrid.innerHTML = "";
  const episodeCards = [];
  (sn.episodes || []).forEach((m) => {
    const card = document.createElement("div");
    card.className = "card";
    const posterUrl = imgUrl(m, "poster");
    const epTitle = m.episode_title || m.title || m.name;
    card.innerHTML = `
      <img class="poster" src="${posterUrl}" alt="" loading="lazy" onerror="this.style.background='#000'" />
      <div class="card-title">E${String(m.episode || "").padStart(2,"0")} ${escapeHtml(epTitle)}</div>
      <div class="card-year">${m.year || ""}</div>`;
    card.onclick = () => openDetail(m);
    episodeCards.push({ card, item: m });
  });
  renderSingleShelf(epGrid, episodeCards, "Episodios");
}

$("seriesBackBtn").onclick = () => {
  if (currentSeason) {
    currentSeason = null;
    $("seasonEpisodes").classList.add("hidden");
    $("seriesSeasons").classList.remove("hidden");
  } else {
    showView("library");
    loadMovies();
    mpResumeFromMedia();
  }
};

$("seriesChangeArtBtn").onclick = () => {
  if (!currentSeries) return;
  currentCollection = currentSeries.key;
  currentCollectionItems = (currentSeries.seasons || []).flatMap((s) => s.episodes || []);
  openEditModal("series");
};

function openCollection(title, items) {
  currentCollection = items && items[0] ? (items[0].collection || title) : title;
  currentCollectionItems = items;
  showView("collection");
  $("collTitle").textContent = title;
  const grid = $("collGrid");
  grid.innerHTML = "";
  const collectionCards = [];
  items.forEach((m) => {
    const card = document.createElement("div");
    card.className = "card";
    const posterUrl = imgUrl(m, "poster");
    card.innerHTML = `
      <img class="poster" src="${posterUrl}" alt="" loading="lazy" onerror="this.style.background='#000'" />
      <div class="card-title">${escapeHtml(m.title || m.name)}${m.year ? " (" + escapeHtml(m.year) + ")" : ""}</div>
      <div class="card-year">${m.file_info || ""}</div>`;
    card.onclick = () => openDetail(m);
    collectionCards.push({ card, item: m });
  });
  renderSingleShelf(grid, collectionCards, title);
}

$("collChangeArtBtn").onclick = () => openEditModal("collection");
$("playBtn").onclick = async () => {
  if (!currentMovie) return;
  mpPauseForMedia();
  const sub = $("subSelect").value || null;
  currentSub = sub;
  subsOn = !!sub;
  await api("/api/play", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: currentMovie.path, sub: subsOn ? sub : null }) });
  showPlayerBar(currentMovie);
  startPolling();
};
$("browserPlayBtn").onclick = () => {
  if (!currentMovie) return;
  window.open(`/player.html?path=${encodeURIComponent(currentMovie.path)}&sub=${encodeURIComponent($("subSelect").value||"")}`, "_blank");
};

function showPlayerBar(m) {
  $("playerBar").classList.remove("hidden");
  $("pbTitle").textContent = m.title || m.name;
  $("pbPoster").src = imgUrl(m, "poster");
  $("pbVol").value = 80;
}

async function refreshStatus() {
  try {
    const st = await api("/api/status");
    const playing = st.playing;
    const paused = st.paused;
    if (!playing && !paused) {
      $("playerBar").classList.add("hidden");
      mpResumeFromMedia();
    } else {
      $("playerBar").classList.remove("hidden");
    }
    $("pbPlayPause").textContent = (playing && !paused) ? "⏸" : "▶";
    $("pbCur").textContent = fmtTime(st.position);
    $("pbDur").textContent = fmtTime(st.duration);
    const seek = $("pbSeek");
    if (st.duration > 0) {
      seek.max = st.duration;
      if (document.activeElement !== seek) seek.value = st.position;
    }
    $("pbStatus").textContent = paused ? "Paused" : (playing ? "Playing" : "Stopped");
    $("pbSubToggle").textContent = `Subs: ${currentSub && subsOn ? "on" : "off"}`;
  } catch (e) {}
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(refreshStatus, 1000);
  refreshStatus();
}

$("pbPlayPause").onclick = async () => {
  const st = await api("/api/status");
  if (st.playing && !st.paused) {
    await api("/api/pause", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" });
  } else if (st.paused) {
    await api("/api/resume", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" });
  } else if (currentMovie) {
    const sub = subsOn ? currentSub : null;
    await api("/api/play", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: currentMovie.path, sub }) });
  }
  refreshStatus();
};
$("pbStop").onclick = async () => {
  await api("/api/stop", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" });
  refreshStatus();
};
$("pbBack").onclick = async () => {
  const sk = parseInt($("sSkip")?.value) || 10;
  await api("/api/skip", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ delta: -sk }) });
  refreshStatus();
};
$("pbFwd").onclick = async () => {
  const sk = parseInt($("sSkip")?.value) || 10;
  await api("/api/skip", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ delta: sk }) });
  refreshStatus();
};
$("pbRew").onclick = async () => {
  await api("/api/skip", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ delta: -30 }) });
  refreshStatus();
};
$("pbFf").onclick = async () => {
  await api("/api/skip", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ delta: 30 }) });
  refreshStatus();
};
$("pbSeek").addEventListener("change", async (e) => {
  await api("/api/seek", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ pos: parseFloat(e.target.value) }) });
  refreshStatus();
});
$("pbVol").addEventListener("change", async (e) => {
  await api("/api/volume", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ volume: parseInt(e.target.value) }) });
});
$("pbSubToggle").onclick = async () => {
  subsOn = !subsOn;
  const st = await api("/api/status");
  await api("/api/stop", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" });
  const sub = subsOn ? currentSub : null;
  await api("/api/play", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: currentMovie.path, sub, ss: st.position }) });
  refreshStatus();
};

// settings
function setUtilityState(id, active) {
  $(id)?.classList.toggle("is-pressed", !!active);
}
$("settingsBtn").onclick = async () => {
  $("settingsModal").classList.remove("hidden");
  setUtilityState("settingsBtn", true);
  await refreshLibLists();
  browseTo("");
};
$("sClose").onclick = () => { $("settingsModal").classList.add("hidden"); setUtilityState("settingsBtn", false); };
$("rescanBtn").onclick = async () => {
  const btn = $("rescanBtn");
  const orig = btn.textContent;
  btn.textContent = "Rescanning...";
  btn.disabled = true;
  try {
    for (const cat of ["movie", "series"]) {
      await api(`/api/scan?category=${cat}&force=1`);
    }
    await loadFilterOptions();
    await loadMovies();
    updateCounter();
  } finally {
    btn.textContent = orig;
    btn.disabled = false;
  }
};

$("serverBtn").onclick = () => { $("serverModal").classList.remove("hidden"); setUtilityState("serverBtn", true); };
$("serverModalClose").onclick = () => { $("serverModal").classList.add("hidden"); setUtilityState("serverBtn", false); };
$("serverCloseBrowserBtn").onclick = () => window.close();
$("serverRestartBtn").onclick = async () => {
  if (!confirm("Restart the MediaLibrary server?")) return;
  $("serverModal").classList.add("hidden");
  try { await api("/api/restart", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" }); } catch (err) {}
  document.body.innerHTML = "<div style='text-align:center;padding:60px;color:#fff;font-family:sans-serif'><h1>Restarting…</h1><p>Reload this page in a few seconds.</p></div>";
};
$("serverStopBtn").onclick = async () => {
  if (!confirm("Stop the MediaLibrary server and close the browser?")) return;
  $("serverModal").classList.add("hidden");
  try { await api("/api/shutdown", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" }); } catch (err) {}
  setTimeout(() => window.close(), 800);
  document.body.innerHTML = "<div style='text-align:center;padding:60px;color:#fff;font-family:sans-serif'><h1>Server stopped.</h1><p>You can close this tab.</p></div>";
};
$("sSave").onclick = async () => {
  const cfg = {
    tmdb_api_key: $("sTmdbKey").value.trim(),
    tmdb_session_id: $("sTmdbSession").value.trim(),
    host: $("sHost").value.trim(),
    port: parseInt($("sPort").value),
    skip_seconds: parseInt($("sSkip").value),
    theme: $("sTheme").value,
    kiosk_mode: $("sKiosk").checked,
    fullscreen: $("sFullscreen").checked,
    debug_mode: $("sDebug") ? $("sDebug").checked : true,
    ui_font_size: parseInt($("sFontSize").value) || 15,
    ui_font_family: $("sFontFamily").value,
    music_dir: $("sMusicDir").value.trim(),
    screensaver_timeout: parseInt($("sScreensaver").value) || 5,
    sub_size: parseInt($("sSubSize").value) || 28,
    sub_color: $("sSubColor").value || "#ffffff",
    stream_providers: {
      vidsrc_to: ($("spVidsrcTo")?.value || DEFAULT_STREAM_PROVIDERS.vidsrc_to).trim().replace(/\/+$/, ""),
      vidsrc_sh: ($("spVidsrcSh")?.value || DEFAULT_STREAM_PROVIDERS.vidsrc_sh).trim().replace(/\/+$/, ""),
      yapgrid: ($("spYapgrid")?.value || DEFAULT_STREAM_PROVIDERS.yapgrid).trim().replace(/\/+$/, ""),
      vidlink: ($("spVidlink")?.value || DEFAULT_STREAM_PROVIDERS.vidlink).trim().replace(/\/+$/, ""),
      embedwave: ($("spEmbedwave")?.value || DEFAULT_STREAM_PROVIDERS.embedwave).trim().replace(/\/+$/, ""),
      autoembed: ($("spAutoembed")?.value || DEFAULT_STREAM_PROVIDERS.autoembed).trim().replace(/\/+$/, ""),
      twoembed: ($("spTwoembed")?.value || DEFAULT_STREAM_PROVIDERS.twoembed).trim().replace(/\/+$/, ""),
      torrentio: ($("spTorrentio")?.value || DEFAULT_STREAM_PROVIDERS.torrentio).trim().replace(/\/+$/, ""),
      mediafusion: ($("spMediafusion")?.value || DEFAULT_STREAM_PROVIDERS.mediafusion).trim().replace(/\/+$/, ""),
      yts: ($("spYts")?.value || DEFAULT_STREAM_PROVIDERS.yts).trim().replace(/\/+$/, ""),
    },
  };
  window._streamProviders = cfg.stream_providers;
  await api("/api/config", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(cfg) });
  try { localStorage.setItem("mp_sub_size", String(cfg.sub_size)); localStorage.setItem("mp_sub_color", cfg.sub_color); } catch(e){}
  applyTheme(cfg.theme);
  if (currentCategory === "movie" || currentCategory === "series") await loadMovies();
  applyUiPrefs();
  $("settingsModal").classList.add("hidden");
  window._ssTimeout = parseInt($("sScreensaver").value) || 5;
  if (typeof ssReset === "function") ssReset();
};

// folder browser
let selectedDir = null;
async function browseTo(p) {
  selectedDir = p || null;
  $("fbPath").value = p || "";
  const url = p ? `/api/browse?path=${encodeURIComponent(p)}` : "/api/browse";
  const data = await api(url);
  const container = $("fbDirs");
  container.innerHTML = "";
  if (p) {
    const parent = p.replace(/[\\\/][^\\\/]*$/, "") || (p.includes(":") ? p.split(":")[0]+":" : "");
    const up = document.createElement("div");
    up.className = "dir";
    up.textContent = "⬆ ..";
    up.onclick = () => browseTo(parent || "");
    container.appendChild(up);
  }
  (data.dirs || []).forEach((d) => {
    const div = document.createElement("div");
    div.className = "dir" + (d === selectedDir ? " sel" : "");
    div.title = d;
    const name = document.createElement("span");
    name.className = "dirname";
    name.textContent = "📁 " + (d.split(/[\\\/]/).pop() || d);
    name.onclick = () => { selectedDir = d; browseTo(d); };
    const addBtn = document.createElement("button");
    addBtn.className = "btn small";
    addBtn.textContent = "Add";
    addBtn.onclick = (e) => { e.stopPropagation(); selectedDir = d; $("fbPath").value = d; addFolder(d); };
    div.appendChild(name);
    div.appendChild(addBtn);
    container.appendChild(div);
  });
}
async function addFolder(d, cat) {
  if (!d) return;
  if (cat === "music") {
    $("sMusicDir").value = d;
    return;
  }
  await api("/api/libraries", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({action:"add", dir:d, category:cat}) });
  refreshLibLists();
}
$("fbGo").onclick = () => browseTo($("fbPath").value.trim());
$("fbPath").addEventListener("keydown", (e) => { if (e.key === "Enter") browseTo($("fbPath").value.trim()); });
$("fbAddMovie").onclick = async () => {
  const typed = $("fbPath").value.trim();
  const d = typed || selectedDir;
  if (!d) return;
  await addFolder(d, "movie");
};
$("fbAddSeries").onclick = async () => {
  const typed = $("fbPath").value.trim();
  const d = typed || selectedDir;
  if (!d) return;
  await addFolder(d, "series");
};
$("fbAddMusic").onclick = async () => {
  const typed = $("fbPath").value.trim();
  const d = typed || selectedDir;
  if (!d) return;
  await addFolder(d, "music");
};

// filters
$("filtersToggle").onclick = () => $("filtersPanel").classList.toggle("hidden");

$("sortSelect").addEventListener("change", loadMovies);

$("viewToggle").onclick = () => {
  viewMode = viewMode === "grid" ? "split" : "grid";
  $("viewToggle").textContent = viewMode === "grid" ? "Split view" : "Grid view";
  $("panelSideToggle").classList.toggle("hidden", viewMode !== "split");
  loadMovies();
};

$("panelSideToggle").onclick = () => {
  panelSideRight = !panelSideRight;
  $("panelSideToggle").textContent = panelSideRight ? "Panel: right" : "Panel: left";
  const sv = $("splitView");
  sv.classList.toggle("right", !panelSideRight);
  renderSplitView();
};

function renderSplitView() {
  const list = $("splitList");
  const detail = $("splitDetail");
  list.innerHTML = "";
  detail.innerHTML = "<p style='color:var(--muted)'>Select a movie from the list.</p>";
  let items = movies;
  if (currentCategory === "series" && seriesData.length) {
    items = seriesData.flatMap((s) => (s.seasons || []).flatMap((sn) => (sn.episodes || [])));
  }
  items.forEach((m) => {
    const item = document.createElement("div");
    item.className = "split-item";
    item.textContent = (m.title || m.name) + (m.year ? " (" + m.year + ")" : "");
    item.onclick = () => {
      document.querySelectorAll(".split-item").forEach((x) => x.classList.remove("active"));
      item.classList.add("active");
      renderSplitDetail(m, detail);
    };
    list.appendChild(item);
  });
  if (items.length) {
    const firstItem = list.querySelector(".split-item");
    if (firstItem) firstItem.click();
  }
}

function renderSplitDetail(m, detail) {
  detail.innerHTML = "<p style='color:var(--muted)'>Loading…</p>";
  currentMovie = m;
  api(`/api/movie?path=${encodeURIComponent(m.path)}`).then((data) => {
    const dm = (data && data.movie) || m;
    currentMovie = dm;
    const poster = imgUrl(dm, "poster");
    const backdrop = imgUrl(dm, "backdrop");
    if (backdrop) {
      detail.style.backgroundImage = `url(${backdrop})`;
      detail.style.backgroundSize = "cover";
      detail.style.backgroundPosition = "center";
    } else {
      detail.style.backgroundImage = "";
    }
    const div = document.createElement("div");
    div.style.background = "rgba(15,17,21,.75)";
    div.style.padding = "16px";
    div.style.borderRadius = "8px";
    div.innerHTML = `
      <img class="sd-poster" src="${poster}" alt="" />
      <div class="sd-title">${escapeHtml(dm.custom_title || dm.title || m.title || m.name)}</div>
      <div class="sd-meta">${dm.year || m.year || ""} ${dm.file_info ? "· " + escapeHtml(dm.file_info) : ""}</div>
      <div class="sd-meta">${escapeHtml((dm.genres || m.genres || []).join(", "))}</div>
      <div class="sd-meta">${dm.director ? "Director: " + escapeHtml(dm.director) : ""}</div>
      <div class="sd-meta">${dm.country ? "Country: " + escapeHtml(dm.country) : ""}</div>
      <div class="sd-meta">${dm.rating ? "★ " + Number(dm.rating).toFixed(1) : ""}</div>
      <p class="tagline">${escapeHtml(dm.tagline || "")}</p>
      <p class="overview">${escapeHtml(dm.overview || "")}</p>
      ${dm.trailer_key ? `<div class="sd-meta"><a href="https://www.youtube.com/watch?v=${dm.trailer_key}" target="_blank" style="color:var(--accent2)">▶ Trailer</a></div>` : ""}
      <div class="sd-actions">
        <button class="btn primary" id="sdPlay">▶ Play</button>
        <button class="btn" id="sdBrowser">Browser play</button>
        <button class="btn" id="sdArt">✎ Edit</button>
      </div>`;
    detail.innerHTML = "";
    detail.appendChild(div);
    div.querySelector("#sdPlay").onclick = async () => {
      const sub = (dm.subtitles && dm.subtitles.length) ? dm.subtitles[0].path : (m.subtitles && m.subtitles[0] ? m.subtitles[0].path : null);
      currentSub = sub; subsOn = !!sub; currentMovie = dm;
      await api("/api/play", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ path: dm.path, sub: subsOn ? sub : null }) });
      showPlayerBar(dm); startPolling();
    };
    div.querySelector("#sdBrowser").onclick = () => {
      window.open(`/player.html?path=${encodeURIComponent(dm.path)}&sub=${encodeURIComponent((dm.subtitles&&dm.subtitles[0])?dm.subtitles[0].path:"")}`, "_blank");
    };
    div.querySelector("#sdArt").onclick = () => {
      currentMovie = dm;
      openEditModal("movie");
    };
  }).catch(() => {
    detail.innerHTML = "<p style='color:var(--muted)'>Failed to load details.</p>";
  });
}
$("fClear").onclick = () => {
  ["fGenre","fCountry","fDirector","fActor","fYear"].forEach((id) => { $(id).value = ""; });
  if ($("fSetsOnly")) $("fSetsOnly").checked = false;
  loadMovies();
};
["fGenre","fCountry","fDirector","fActor","fYear"].forEach((id) => {
  $(id).addEventListener("change", loadMovies);
});
if ($("fSetsOnly")) $("fSetsOnly").addEventListener("change", loadMovies);
$("searchBox").addEventListener("input", () => { clearTimeout(window._searchTimer); window._searchTimer = setTimeout(loadMovies, 300); toggleSearchClear(); });
function clearSearch() { $("searchBox").value = ""; toggleSearchClear(); loadMovies(); }
const _sc = $("searchClear"); if (_sc) _sc.onclick = clearSearch;
const _scb = $("searchClearBtn"); if (_scb) _scb.onclick = clearSearch;
toggleSearchClear();
function toggleSearchClear() { $("searchClear").classList.toggle("hidden", !($("searchBox").value || "").trim()); }
toggleSearchClear();

// source console: one physical switch can be ON at a time
document.querySelectorAll(".source-switch input").forEach((input) => {
  input.addEventListener("change", () => {
    const unit = input.closest(".source-switch");
    if (!unit) return;
    switchTab(unit.dataset.tab);
  });
});

// scan
$("scanBtn").onclick = scan;

// auto load
loadConfig().then(() => {
  loadFilterOptions();
  loadMovies();
  updateCounter();
  if (typeof mpLoadTracks === "function") mpLoadTracks();
  window._ssTimeout = parseInt($("sScreensaver").value) || 5;
  if (typeof ssLoadImages === "function") { ssLoadImages().then(() => { if (typeof ssReset === "function") ssReset(); }); }
});

// streaming
async function renderStreamCards(container, items, onPlay, onFav) {
  container.innerHTML = "";
  items.forEach((it) => {
    const card = document.createElement("div");
    card.className = "stream-card";
    const title = it.title || it.name;
    const year = it.year || (it.release_date || it.first_air_date || "").slice(0,4);
    const poster = it.poster || (it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : "");
    card.innerHTML = `
      ${poster ? `<img src="${poster}" alt="" />` : ""}
      <div class="t">${escapeHtml(title)}</div>
      <div class="y">${year || ""}</div>`;
    card.style.cursor = "pointer";
    if (onPlay) {
      card.querySelector("img")?.addEventListener("click", (ev) => { ev.stopPropagation(); onPlay(it, title, year); });
      card.querySelector(".t")?.addEventListener("click", (ev) => { ev.stopPropagation(); onPlay(it, title, year); });
    }
    if (onFav) {
      const btn = document.createElement("button");
      btn.className = "btn small fav-btn";
      btn.textContent = "✕ Remove";
      btn.addEventListener("click", async (ev) => { ev.stopPropagation(); await onFav(it); loadWishlist(); });
      card.appendChild(btn);
    }
    container.appendChild(card);
  });
}

async function loadWishlist() {
  try {
    const favData = await api("/api/streaming/favorites");
    const wlData = await api("/api/streaming/watchlist");
    const favItems = (favData.favorites || []).map((f) => ({ id: f.tmdb_id, title: f.title, year: f.year, poster: f.poster, _type: f.media_type || "movie", _fav: true }));
    const wlItems = (wlData.watchlist || []).map((w) => ({ id: w.id, title: w.title, year: w.year, poster: w.poster, _type: w.media_type || "movie", _wl: true }));
    renderStreamCards($("wishlistResults"), favItems, (it, title, year) => {
      $("streamQuery").value = title;
      doStreamSearch();
    }, async (it) => {
      await api("/api/streaming/unfavorite", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ tmdb_id: it.id, media_type: it._type }) });
    });
    // watchlist is shown in the TMDB lists section
  } catch (e) {}
}

function renderSiteList(container, sites, removable) {
  container.innerHTML = "";
  if (!sites.length) {
    container.innerHTML = `<div class="empty">${removable ? "No custom sites added yet." : "Could not load the FMHY list."}</div>`;
    return;
  }
  let currentCategory = null;
  sites.forEach((site) => {
    if (!removable && site.category && site.category !== currentCategory) {
      currentCategory = site.category;
      const heading = document.createElement("h4");
      heading.className = "stream-site-category";
      heading.textContent = currentCategory;
      container.appendChild(heading);
    }
    const row = document.createElement("div");
    row.className = "site";
    const info = document.createElement("div");
    info.className = "site-info";
    if (site.rank) {
      const rank = document.createElement("span");
      rank.className = "site-rank";
      rank.textContent = site.rank;
      info.appendChild(rank);
    }
    const link = document.createElement("a");
    link.href = site.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = site.name || site.url;
    link.style.fontWeight = "700";
    info.appendChild(link);
    (site.alternates || []).forEach((alternate, index) => {
      const separator = document.createTextNode(index === 0 ? " · " : ", ");
      const alt = document.createElement("a");
      alt.href = alternate.url;
      alt.target = "_blank";
      alt.rel = "noopener noreferrer";
      alt.textContent = alternate.label || String(index + 2);
      info.append(separator, alt);
    });
    const url = document.createElement("div");
    url.className = "site-url";
    url.textContent = site.description || (removable ? site.url : "");
    if (url.textContent) info.appendChild(url);
    row.appendChild(info);
    if (removable) {
      const remove = document.createElement("button");
      remove.className = "btn small site-remove";
      remove.textContent = "Remove";
      remove.onclick = async () => {
        await api("/api/streaming/custom-sites", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ action:"remove", url:site.url }) });
        loadStreamingSites();
      };
      row.appendChild(remove);
    }
    container.appendChild(row);
  });
}

async function loadStreamingSites(refresh = false) {
  try {
    const query = refresh ? "?refresh=1" : "";
    const official = await api(`/api/streaming/sites${query}`);
    renderSiteList($("streamSites"), official.sites || [], false);
  } catch (e) {
    renderSiteList($("streamSites"), [], false);
  }
  try {
    const custom = await api("/api/streaming/custom-sites");
    renderSiteList($("customStreamSites"), custom.sites || [], true);
  } catch (e) {
    renderSiteList($("customStreamSites"), [], true);
  }
}

let vidsrcKind = "movies";
let vidsrcPage = 1;
let vidsrcLoadedOnce = false;
let p2pKind = "movies";
let p2pPage = 1;
let p2pLoadedOnce = false;
let iptvLoadedOnce = false;
let p2pHasLibtorrent = null;

function switchStreamSubtab(tab) {
  const map = { discover: "streamTabDiscover", p2p: "streamTabP2p", iptv: "streamTabIptv", tmdb: "streamTabTmdb", sites: "streamTabSites" };
  document.querySelectorAll(".stream-subtab").forEach((btn) => {
    const active = btn.dataset.streamTab === tab;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("is-on", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  Object.entries(map).forEach(([key, id]) => {
    const el = $(id);
    if (el) el.classList.toggle("hidden", key !== tab);
  });
  if (tab === "p2p") {
    loadP2pWishlist();
    loadP2pCache();
    if (!p2pLoadedOnce) loadP2pLatest();
  }
  if (tab === "iptv" && !iptvLoadedOnce) initIptvTab();
}

document.querySelectorAll(".stream-subtab").forEach((btn) => {
  btn.addEventListener("click", () => switchStreamSubtab(btn.dataset.streamTab));
});

function formatSE(season, episode) {
  const s = String(season).padStart(2, "0");
  return episode != null ? `S${s}E${String(episode).padStart(2, "0")}` : `S${s}`;
}

function buildVidsrcEmbedUrl({ tmdbId, imdbId, type, season = null, episode = null, subUrl = "" }) {
  const provider = $("streamProvider")?.value || "vidsrc.to";
  const sp = window._streamProviders || DEFAULT_STREAM_PROVIDERS;
  const baseOf = (key, fallback) => (sp[key] || fallback).replace(/\/+$/, "");
  const id = tmdbId || imdbId;
  let url = "";
  if (provider === "vidsrc.sh") {
    const base = baseOf("vidsrc_sh", "https://vidsrc.sh");
    const param = tmdbId ? `tmdb=${encodeURIComponent(tmdbId)}` : `imdb=${encodeURIComponent(imdbId)}`;
    if (type === "tv") {
      url = `${base}/embed/tv?${param}`;
      if (season != null) url += `&season=${season}`;
      if (season != null && episode != null) url += `&episode=${episode}`;
    } else {
      url = `${base}/embed/movie?${param}`;
    }
  } else if (provider === "yapgrid.com") {
    const base = baseOf("yapgrid", "https://yapgrid.com");
    const yId = tmdbId || id;
    if (type === "tv") {
      url = `${base}/embed/tv/${encodeURIComponent(yId)}`;
      if (season != null) url += `/${season}`;
      if (season != null && episode != null) url += `/${episode}`;
    } else {
      url = `${base}/embed/movie/${encodeURIComponent(yId)}`;
    }
  } else if (provider === "vidlink.pro") {
    const base = baseOf("vidlink", "https://vidlink.pro");
    const vId = tmdbId || id;
    if (type === "tv") {
      url = `${base}/tv/${encodeURIComponent(vId)}/${season || 1}/${episode || 1}`;
    } else {
      url = `${base}/movie/${encodeURIComponent(vId)}`;
    }
  } else if (provider === "embedwave.cc") {
    const base = baseOf("embedwave", "https://embedwave.cc");
    if (type === "tv") {
      url = `${base}/embed/tv/${encodeURIComponent(id)}`;
      if (season != null) url += `/${season}`;
      if (season != null && episode != null) url += `/${episode}`;
    } else {
      url = `${base}/embed/movie/${encodeURIComponent(id)}`;
    }
  } else if (provider === "autoembed.co") {
    const base = baseOf("autoembed", "https://autoembed.co");
    const aId = tmdbId || id;
    if (type === "tv") {
      url = `${base}/tv/tmdb/${encodeURIComponent(aId)}-${season || 1}-${episode || 1}`;
    } else {
      url = `${base}/movie/tmdb/${encodeURIComponent(aId)}`;
    }
  } else if (provider === "2embed.cc") {
    const base = baseOf("twoembed", "https://www.2embed.cc");
    if (type === "tv") {
      url = `${base}/embedtv/${encodeURIComponent(id)}&s=${season || 1}&e=${episode || 1}`;
    } else {
      url = `${base}/embed/${encodeURIComponent(id)}`;
    }
  } else {
    const base = baseOf("vidsrc_to", "https://vidsrc.to");
    if (type === "tv") {
      url = `${base}/embed/tv/${encodeURIComponent(id)}`;
      if (season != null) url += `/${season}`;
      if (season != null && episode != null) url += `/${episode}`;
    } else {
      url = `${base}/embed/movie/${encodeURIComponent(id)}`;
    }
  }
  if (subUrl && /^https?:\/\//i.test(subUrl)) {
    url += (url.includes("?") ? "&" : "?") + `sub.info=${encodeURIComponent(subUrl)}`;
  }
  return url;
}

async function doStreamSearch() {
  const q = ($("streamQuery").value || "").trim();
  if (!q) return;
  const progress = $("streamProgress");
  const results = $("streamResults");
  const resultsWrap = $("streamResultsWrap");
  const player = $("streamPlayer");
  const explorer = $("tvExplorer");
  const reqType = $("streamSearchType")?.value || "all";
  const sVal = ($("streamSeasonInput")?.value || "").trim();
  const eVal = ($("streamEpisodeInput")?.value || "").trim();

  progress.classList.add("active");
  results.innerHTML = "";
  resultsWrap?.classList.add("hidden");
  player.classList.add("hidden");
  player.innerHTML = "";
  explorer?.classList.add("hidden");

  let data;
  try {
    const params = new URLSearchParams({ q, type: reqType });
    if (sVal) params.set("season", sVal);
    if (eVal) params.set("episode", eVal);
    data = await api(`/api/streaming/search?${params.toString()}`);
  } finally {
    progress.classList.remove("active");
  }

  const parsed = data.parsed || {};
  const season = parsed.season ?? (sVal ? parseInt(sVal, 10) : null);
  const episode = parsed.episode ?? (eVal ? parseInt(eVal, 10) : null);
  if (parsed.season != null && $("streamSeasonInput")) $("streamSeasonInput").value = parsed.season;
  if (parsed.episode != null && $("streamEpisodeInput")) $("streamEpisodeInput").value = parsed.episode;

  const movies = (data.tmdb?.movies || []).map((m) => ({ ...m, _type: "movie" }));
  const tv = (data.tmdb?.tv || []).map((t) => ({ ...t, _type: "tv" }));
  const all = [...movies, ...tv];

  resultsWrap?.classList.remove("hidden");
  if (!all.length) {
    results.innerHTML = `<div class="empty">No results found for "${escapeHtml(q)}".</div>`;
    return;
  }

  all.forEach((it) => {
    const card = document.createElement("div");
    card.className = "stream-card";
    const title = it.title || it.name;
    const year = (it.release_date || it.first_air_date || "").slice(0, 4);
    const poster = it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : "";
    const seBadge = it._type === "tv" && season != null ? formatSE(season, episode) : "";
    card.innerHTML = `
      ${poster ? `<img src="${poster}" alt="" />` : `<div class="stream-no-poster">No Poster</div>`}
      <div class="t">${escapeHtml(title)}</div>
      <div class="y">${year} ${it._type === "tv" ? "· TV" : "· Movie"}</div>
      <div class="stream-card-actions">
        ${seBadge ? `<button class="btn small primary quick-se-btn">▶ ${seBadge}</button>` : ""}
        ${it._type === "tv" ? `<button class="btn small browse-tv-btn">Episodes</button>` : ""}
        <button class="btn small fav-btn">♥ Favorite</button>
      </div>`;
    card.style.cursor = "pointer";
    const openItem = () => {
      if (it._type === "tv") {
        openTvExplorer(it, title, year, season, episode);
      } else {
        openStreamPlayer(it, title, year);
      }
    };
    card.querySelector("img, .stream-no-poster")?.addEventListener("click", (ev) => { ev.stopPropagation(); openItem(); });
    card.querySelector(".t")?.addEventListener("click", (ev) => { ev.stopPropagation(); openItem(); });
    card.querySelector(".browse-tv-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openTvExplorer(it, title, year, season, episode);
    });
    card.querySelector(".quick-se-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openStreamPlayer(it, title, year, season, episode);
    });
    card.querySelector(".fav-btn").addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await api("/api/streaming/favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tmdb_id: it.id,
          title,
          year,
          poster: it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : null,
          media_type: it._type,
        }),
      });
      loadWishlist();
    });
    results.appendChild(card);
  });
}

async function openTvExplorer(it, title, year, preSeason = null, preEpisode = null) {
  const explorer = $("tvExplorer");
  if (!explorer) return;
  const tmdbId = it.tmdb_id || it.id;
  explorer.classList.remove("hidden");
  explorer.innerHTML = `<div class="tv-explorer-loading">Loading seasons &amp; episodes for ${escapeHtml(title)}…</div>`;
  explorer.scrollIntoView({ behavior: "smooth", block: "nearest" });

  let info;
  try {
    info = await api(`/api/streaming/tv_details?id=${encodeURIComponent(tmdbId)}`);
  } catch (e) {
    info = { error: e.message };
  }
  if (info.error || !info.seasons?.length) {
    explorer.innerHTML = `
      <div class="tv-explorer-head">
        <div>
          <h4>${escapeHtml(title)} ${year ? `(${year})` : ""}</h4>
          <p class="muted">${escapeHtml(info.error || "No season metadata found. You can still play directly:")}</p>
        </div>
        <button class="btn small" id="tvExpClose">✕ Close</button>
      </div>
      <div class="tv-explorer-actions">
        <button class="btn primary small" id="tvExpPlayShow">▶ Play Show</button>
        ${preSeason != null ? `<button class="btn small" id="tvExpPlayPre">▶ Play ${formatSE(preSeason, preEpisode)}</button>` : ""}
      </div>`;
    explorer.querySelector("#tvExpClose").onclick = () => explorer.classList.add("hidden");
    explorer.querySelector("#tvExpPlayShow").onclick = () => openStreamPlayer(it, title, year);
    explorer.querySelector("#tvExpPlayPre")?.addEventListener("click", () => openStreamPlayer(it, title, year, preSeason, preEpisode));
    return;
  }

  const seasons = info.seasons;
  let activeSeason = preSeason && seasons.some((s) => s.season_number === preSeason)
    ? preSeason
    : seasons[0].season_number;

  explorer.innerHTML = `
    <div class="tv-explorer-head">
      <div>
        <h4>${escapeHtml(info.name || title)} ${year ? `(${year})` : ""}</h4>
        ${info.overview ? `<p class="tv-explorer-overview">${escapeHtml(info.overview)}</p>` : ""}
      </div>
      <button class="btn small" id="tvExpClose">✕ Close</button>
    </div>
    <div class="tv-explorer-toolbar">
      <button class="btn primary small" id="tvExpPlayShow">▶ Play Full Show</button>
      <button class="btn small" id="tvExpPlaySeason">▶ Play Season ${activeSeason}</button>
      <input id="tvSubUrl" type="url" placeholder="Optional .vtt subtitle URL..." class="tv-sub-input" />
    </div>
    <div class="tv-season-pills" id="tvSeasonPills"></div>
    <div class="tv-episodes-list" id="tvEpisodesList"></div>`;

  explorer.querySelector("#tvExpClose").onclick = () => explorer.classList.add("hidden");
  explorer.querySelector("#tvExpPlayShow").onclick = () => {
    const subUrl = ($("tvSubUrl")?.value || "").trim();
    openStreamPlayer({ ...it, imdb_id: info.imdb_id, _type: "tv" }, info.name || title, year, null, null, subUrl);
  };

  async function renderSeasonEpisodes(sNum) {
    activeSeason = sNum;
    const playSeasonBtn = explorer.querySelector("#tvExpPlaySeason");
    playSeasonBtn.textContent = `▶ Play Season ${sNum}`;
    playSeasonBtn.onclick = () => {
      const subUrl = ($("tvSubUrl")?.value || "").trim();
      openStreamPlayer({ ...it, imdb_id: info.imdb_id, _type: "tv" }, info.name || title, year, sNum, null, subUrl);
    };
    explorer.querySelectorAll(".tv-season-pill").forEach((p) => {
      p.classList.toggle("is-active", Number(p.dataset.season) === sNum);
    });
    const epList = explorer.querySelector("#tvEpisodesList");
    epList.innerHTML = `<div class="muted">Loading Season ${sNum} episodes…</div>`;
    try {
      const sData = await api(`/api/streaming/tv_details?id=${encodeURIComponent(tmdbId)}&season=${sNum}`);
      const eps = sData.episodes || [];
      if (!eps.length) {
        epList.innerHTML = `<div class="muted">No episodes found for Season ${sNum}.</div>`;
        return;
      }
      epList.innerHTML = "";
      eps.forEach((ep) => {
        const row = document.createElement("div");
        const isTarget = preSeason === sNum && preEpisode === ep.episode_number;
        row.className = `tv-episode-row${isTarget ? " is-highlighted" : ""}`;
        const code = formatSE(sNum, ep.episode_number);
        row.innerHTML = `
          <div class="tv-ep-meta">
            <span class="tv-ep-code">${code}</span>
            <span class="tv-ep-name">${escapeHtml(ep.name)}</span>
            ${ep.air_date ? `<span class="tv-ep-date">${escapeHtml(ep.air_date)}</span>` : ""}
          </div>
          <button class="btn small primary">▶ Play</button>`;
        row.querySelector("button").onclick = () => {
          const subUrl = ($("tvSubUrl")?.value || "").trim();
          openStreamPlayer({ ...it, imdb_id: info.imdb_id, _type: "tv" }, info.name || title, year, sNum, ep.episode_number, subUrl);
        };
        epList.appendChild(row);
      });
    } catch (e) {
      epList.innerHTML = `<div class="muted">Failed to load episodes: ${escapeHtml(e.message)}</div>`;
    }
  }

  const pills = explorer.querySelector("#tvSeasonPills");
  seasons.forEach((s) => {
    const btn = document.createElement("button");
    btn.className = "btn small tv-season-pill";
    btn.dataset.season = s.season_number;
    btn.textContent = `Season ${s.season_number}${s.episode_count ? ` (${s.episode_count})` : ""}`;
    btn.onclick = () => renderSeasonEpisodes(s.season_number);
    pills.appendChild(btn);
  });

  renderSeasonEpisodes(activeSeason);
}

function openStreamPlayer(it, title, year, season = null, episode = null, subUrl = "") {
  const player = $("streamPlayer");
  player.classList.remove("hidden");
  const tmdbId = it.tmdb_id || it.id;
  const imdbId = it.imdb_id || null;
  const type = it._type === "tv" ? "tv" : "movie";
  const embedUrl = buildVidsrcEmbedUrl({ tmdbId, imdbId, type, season, episode, subUrl });
  const labelSuffix = type === "tv" && season != null ? ` · ${formatSE(season, episode)}` : "";
  const safeMode = Boolean($("streamSafeMode")?.checked);

  if (!safeMode) {
    window.open(embedUrl, "_blank", "noopener,noreferrer");
  }

  player.innerHTML = `
    <div class="player-bar-row">
      <strong style="color:#fff">${escapeHtml(title)}${year ? " (" + year + ")" : ""}${escapeHtml(labelSuffix)}</strong>
      <span style="color:var(--muted);margin-left:12px;">${safeMode ? "Sandboxed player (popups &amp; redirects blocked)." : "Opened in a new tab (noopener, noreferrer)."}</span>
      <button type="button" class="btn small" id="streamToggleSandbox" style="margin-left:auto;">${safeMode ? "Open in New Tab" : "Play in Safe Sandbox"}</button>
      <a href="${escapeHtml(embedUrl)}" target="_blank" rel="noopener noreferrer nofollow" style="color:var(--accent2);">Re-open</a>
      <button type="button" class="btn small" id="streamClosePlayer">✕</button>
    </div>
    ${safeMode ? `<iframe src="${escapeHtml(embedUrl)}" sandbox="allow-scripts allow-same-origin allow-forms allow-presentation" referrerpolicy="no-referrer" allow="fullscreen; encrypted-media" allowfullscreen></iframe>` : ""}`;

  player.querySelector("#streamClosePlayer").onclick = () => {
    player.classList.add("hidden");
    player.innerHTML = "";
  };
  player.querySelector("#streamToggleSandbox").onclick = () => {
    if ($("streamSafeMode")) $("streamSafeMode").checked = !safeMode;
    openStreamPlayer(it, title, year, season, episode, subUrl);
  };
  player.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function loadVidsrcLatest(force = false) {
  vidsrcLoadedOnce = true;
  const progress = $("vidsrcLatestProgress");
  const container = $("vidsrcLatestResults");
  if (!container) return;
  if ($("vidsrcPageLabel")) $("vidsrcPageLabel").textContent = `Page ${vidsrcPage}`;
  if ($("vidsrcPrevPage")) $("vidsrcPrevPage").disabled = vidsrcPage <= 1;

  progress?.classList.add("active");
  container.innerHTML = "";
  let data;
  try {
    data = await api(`/api/streaming/vidsrc/latest?kind=${encodeURIComponent(vidsrcKind)}&page=${vidsrcPage}&refresh=${force ? 1 : 0}`);
  } catch (e) {
    data = { items: [], error: e.message };
  } finally {
    progress?.classList.remove("active");
  }

  if (data.error) {
    container.innerHTML = `<div class="empty">Could not load VidSrc latest feed: ${escapeHtml(data.error)}</div>`;
    return;
  }
  const items = data.items || [];
  if (!items.length) {
    container.innerHTML = `<div class="empty">No items returned on page ${vidsrcPage}.</div>`;
    return;
  }

  items.forEach((it) => {
    const card = document.createElement("div");
    card.className = "stream-card";
    const isEp = vidsrcKind === "episodes";
    const isTv = vidsrcKind === "tvshows" || isEp;
    const rawTitle = it.clean_title || it.show_title || it.title || "Untitled";
    const year = (it.release_date || "").slice(0, 4);
    const poster = it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : "";
    const seCode = isEp && it.season ? formatSE(it.season, it.episode) : "";
    const qualityBadge = it.quality ? `<span class="stream-badge">${escapeHtml(it.quality)}</span>` : "";
    const seBadge = seCode ? `<span class="stream-badge accent">${escapeHtml(seCode)}</span>` : "";
    const addedStr = it.time_added ? it.time_added.slice(0, 10) : "";

    card.innerHTML = `
      ${poster ? `<img src="${poster}" alt="" />` : `<div class="stream-no-poster">${isTv ? "TV" : "Movie"}</div>`}
      <div class="stream-badges">${seBadge}${qualityBadge}</div>
      <div class="t">${escapeHtml(rawTitle)}</div>
      <div class="y">${year || addedStr}${addedStr && year ? " · " + addedStr : ""}</div>
      <div class="stream-card-actions">
        ${isTv ? `<button class="btn small browse-tv-btn">Episodes</button>` : ""}
        ${it.tmdb_id ? `<button class="btn small fav-btn">♥</button>` : ""}
      </div>`;

    const playAction = () => {
      const payload = { id: it.tmdb_id || it.imdb_id, tmdb_id: it.tmdb_id, imdb_id: it.imdb_id, _type: isTv ? "tv" : "movie" };
      if (isEp) {
        openStreamPlayer(payload, rawTitle, year, Number(it.season), Number(it.episode));
      } else if (isTv) {
        openTvExplorer(payload, rawTitle, year);
      } else {
        openStreamPlayer(payload, rawTitle, year);
      }
    };
    card.querySelector("img, .stream-no-poster")?.addEventListener("click", (ev) => { ev.stopPropagation(); playAction(); });
    card.querySelector(".t")?.addEventListener("click", (ev) => { ev.stopPropagation(); playAction(); });
    card.querySelector(".browse-tv-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const payload = { id: it.tmdb_id || it.imdb_id, tmdb_id: it.tmdb_id, imdb_id: it.imdb_id, _type: "tv" };
      openTvExplorer(payload, rawTitle, year, it.season ? Number(it.season) : null, it.episode ? Number(it.episode) : null);
    });
    card.querySelector(".fav-btn")?.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await api("/api/streaming/favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tmdb_id: Number(it.tmdb_id),
          title: rawTitle,
          year,
          poster: poster || null,
          media_type: isTv ? "tv" : "movie",
        }),
      });
      loadWishlist();
    });
    container.appendChild(card);
  });
}

document.querySelectorAll(".vidsrc-kind-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    vidsrcKind = btn.dataset.vidsrcKind;
    vidsrcPage = 1;
    document.querySelectorAll(".vidsrc-kind-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    loadVidsrcLatest();
  });
});
$("vidsrcPrevPage")?.addEventListener("click", () => { if (vidsrcPage > 1) { vidsrcPage--; loadVidsrcLatest(); } });
$("vidsrcNextPage")?.addEventListener("click", () => { vidsrcPage++; loadVidsrcLatest(); });
$("vidsrcRefreshBtn")?.addEventListener("click", () => loadVidsrcLatest(true));

// ---- P2P & Direct (Stremio Torrentio / MediaFusion / YTS) ----
function getP2pDownloadedMap() {
  try {
    return JSON.parse(localStorage.getItem("ml_p2p_downloaded") || "{}") || {};
  } catch (e) {
    return {};
  }
}
function isP2pDownloaded(key) {
  return Boolean(key && getP2pDownloadedMap()[key]);
}
function setP2pDownloaded(key, flag = true) {
  if (!key) return;
  try {
    const map = getP2pDownloadedMap();
    if (flag) map[key] = Date.now();
    else delete map[key];
    localStorage.setItem("ml_p2p_downloaded", JSON.stringify(map));
  } catch (e) {}
}
function p2pTitleKey(type, id, season = null, episode = null) {
  if (!id) return "";
  return `t:${type}:${id}${season != null ? `:s${season}e${episode ?? 1}` : ""}`;
}

async function loadP2pWishlist() {
  try {
    const data = await api("/api/streaming/p2p/favorites");
    const items = (data.favorites || []).map((f) => ({
      id: f.tmdb_id || f.imdb_id || f.item_key,
      item_key: f.item_key,
      imdb_id: f.imdb_id,
      tmdb_id: f.tmdb_id,
      title: f.title,
      year: f.year,
      poster: f.poster,
      _type: f.media_type || "movie",
    }));
    renderStreamCards(
      $("p2pWishlistResults"),
      items,
      (it, title, year) => {
        if (it._type === "tv") {
          openP2pTvExplorer(it, title, year);
        } else {
          openP2pStreams(it, title, year);
        }
      },
      async (it) => {
        await api("/api/streaming/p2p/unfavorite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_key: it.item_key || it.id, media_type: it._type }),
        });
        loadP2pWishlist();
      }
    );
  } catch (e) {}
}

let _p2pPollTimer = null;

async function ensureP2pCapabilities() {
  if (p2pHasLibtorrent !== null) return p2pHasLibtorrent;
  try {
    const d = await api("/api/streaming/p2p/capabilities");
    p2pHasLibtorrent = Boolean(d.libtorrent);
  } catch (e) {
    p2pHasLibtorrent = false;
  }
  return p2pHasLibtorrent;
}

async function startP2pPlayback(magnet, title, mode = "ffplay", meta = {}) {
  const player = $("p2pPlayer");
  if (!magnet) return;
  if (_p2pPollTimer) { clearInterval(_p2pPollTimer); _p2pPollTimer = null; }
  if (player) {
    player.classList.remove("hidden");
    player.innerHTML = `<div class="player-bar-row"><strong style="color:#fff">Connecting peers &amp; buffering first pieces + subtitles for ${escapeHtml(title)}…</strong></div>`;
    player.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const endpoint = mode === "ffplay" ? "/api/streaming/p2p/play_ffplay" : "/api/streaming/p2p/start";
  let res;
  try {
    res = await api(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        magnet,
        title,
        imdb_id: meta.imdb_id || "",
        type: meta.type || "movie",
        season: meta.season ?? null,
        episode: meta.episode ?? null,
      }),
    });
  } catch (e) {
    res = { error: e.message };
  }
  if (res.error) {
    if (player) {
      player.innerHTML = `
        <div class="player-bar-row">
          <strong style="color:#ff6262">${escapeHtml(res.error)}</strong>
          <button type="button" class="btn small" id="p2pErrClose" style="margin-left:auto;">✕</button>
        </div>`;
      player.querySelector("#p2pErrClose").onclick = () => { player.classList.add("hidden"); player.innerHTML = ""; };
    }
    return;
  }

  const sid = res.stream_id;
  let curFfPos = res.ffplay_pos || 0;
  let curFfPaused = Boolean(res.ffplay_paused);

  const renderStatsText = (st) => `${st.progress}% · ↓ ${st.download_kbps} KB/s · ↑ ${st.upload_kbps ?? 0} KB/s · ${st.seeds ?? 0} seeds · ${st.peers} peers`;
  const subs = res.subs || [];
  const subSelectHtml = subs.length
    ? `<select id="p2pSubSelect" title="Select subtitle" style="max-width:260px;">${subs.map((s) => `<option value="${s.idx}" ${s.idx === (res.sub_idx || 0) ? "selected" : ""}>${escapeHtml(s.label)}</option>`).join("")}</select>`
    : `<span class="muted" style="font-size:12px;">No subs found</span>`;

  const isBrowserNative = /\.(mp4|m4v|webm)$/i.test(res.filename || "");
  const browserVideoUrl = isBrowserNative ? res.stream_url : (res.web_stream_url || res.stream_url);

  if (player) {
    player.innerHTML = `
      <div class="player-bar-row">
        <strong style="color:#fff">${escapeHtml(res.filename || title)}</strong>
        <span id="p2pStreamStats" class="p2p-stats-pill" style="margin-left:12px;">${renderStatsText(res)}</span>
        <span style="margin-left:10px;">${subSelectHtml}</span>
      </div>
      ${mode === "browser" ? `<video id="p2pVideoEl" controls autoplay playsinline src="${escapeHtml(browserVideoUrl)}" style="width:100%;max-height:480px;background:#000;display:block;">${subs.map((s) => `<track kind="subtitles" srclang="${escapeHtml(s.lang || "es")}" label="${escapeHtml(s.label)}" src="${escapeHtml(s.vtt_url)}" ${s.idx === (res.sub_idx || 0) ? "default" : ""} />`).join("")}</video>` : ""}
      <div class="p2p-player-controls">
        <button type="button" class="btn small primary" id="p2pCtrlPlayPause">${mode === "ffplay" && !curFfPaused ? "⏸ Pause" : "▶ Play"}</button>
        <button type="button" class="btn small" id="p2pCtrlBack">⏪ -30s</button>
        <button type="button" class="btn small" id="p2pCtrlFwd">⏩ +30s</button>
        <button type="button" class="btn small" id="p2pCtrlSwitch">${mode === "ffplay" ? "Switch to Browser" : "Switch to ffplay"}</button>
        <button type="button" class="btn small" id="p2pStopStream" style="margin-left:auto;">⏹ Stop Torrent</button>
      </div>`;

    const videoEl = player.querySelector("#p2pVideoEl");
    const subSel = player.querySelector("#p2pSubSelect");
    if (subSel) {
      subSel.onchange = async () => {
        const idx = parseInt(subSel.value, 10) || 0;
        if (mode === "browser" && videoEl && videoEl.textTracks) {
          for (let i = 0; i < videoEl.textTracks.length; i++) {
            videoEl.textTracks[i].mode = (i === idx) ? "showing" : "disabled";
          }
        } else {
          const r = await api("/api/streaming/p2p/ffplay_control", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: sid, action: "set_sub", sub_idx: idx }),
          });
          curFfPos = r.ffplay_pos || curFfPos;
        }
      };
    }
    const ppBtn = player.querySelector("#p2pCtrlPlayPause");
    if (mode === "browser" && videoEl) {
      ppBtn.onclick = () => { if (videoEl.paused) { videoEl.play(); ppBtn.textContent = "⏸ Pause"; } else { videoEl.pause(); ppBtn.textContent = "▶ Play"; } };
      player.querySelector("#p2pCtrlBack").onclick = () => { videoEl.currentTime = Math.max(0, (videoEl.currentTime || 0) - 30); };
      player.querySelector("#p2pCtrlFwd").onclick = () => { videoEl.currentTime = (videoEl.currentTime || 0) + 30; };
    } else {
      ppBtn.onclick = async () => {
        const act = curFfPaused ? "resume" : "pause";
        const r = await api("/api/streaming/p2p/ffplay_control", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sid, action: act }) });
        curFfPaused = Boolean(r.ffplay_paused);
        curFfPos = r.ffplay_pos || curFfPos;
        ppBtn.textContent = curFfPaused ? "▶ Resume" : "⏸ Pause";
      };
      player.querySelector("#p2pCtrlBack").onclick = async () => {
        const r = await api("/api/streaming/p2p/ffplay_control", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sid, action: "seek", pos: Math.max(0, curFfPos - 30) }) });
        curFfPos = r.ffplay_pos || 0;
        curFfPaused = false;
        ppBtn.textContent = "⏸ Pause";
      };
      player.querySelector("#p2pCtrlFwd").onclick = async () => {
        const r = await api("/api/streaming/p2p/ffplay_control", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sid, action: "seek", pos: curFfPos + 30 }) });
        curFfPos = r.ffplay_pos || 0;
        curFfPaused = false;
        ppBtn.textContent = "⏸ Pause";
      };
    }

    player.querySelector("#p2pCtrlSwitch").onclick = () => {
      startP2pPlayback(magnet, title, mode === "ffplay" ? "browser" : "ffplay", meta);
    };
    player.querySelector("#p2pStopStream").onclick = async () => {
      if (_p2pPollTimer) { clearInterval(_p2pPollTimer); _p2pPollTimer = null; }
      await api("/api/streaming/p2p/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sid }) });
      player.classList.add("hidden");
      player.innerHTML = "";
      loadP2pCache();
    };
    loadP2pCache();
  }

  _p2pPollTimer = setInterval(async () => {
    try {
      const st = await api(`/api/streaming/p2p/status?id=${encodeURIComponent(sid)}`);
      const el = $("p2pStreamStats");
      if (st.error || !el) { clearInterval(_p2pPollTimer); _p2pPollTimer = null; return; }
      el.textContent = renderStatsText(st);
      curFfPos = st.ffplay_pos || curFfPos;
      curFfPaused = Boolean(st.ffplay_paused);
    } catch (e) {}
  }, 2000);
}

async function openP2pStreams(it, title, year, season = null, episode = null) {
  const panel = $("p2pStreamsPanel");
  if (!panel) return;
  const hasLt = await ensureP2pCapabilities();
  const tmdbId = it.tmdb_id || it.id || "";
  const imdbId = it.imdb_id || "";
  const type = it._type === "tv" ? "tv" : "movie";
  const addon = $("p2pAddonSelect")?.value || "all";
  const suffix = type === "tv" && season != null ? ` · ${formatSE(season, episode ?? 1)}` : "";

  panel.classList.remove("hidden");
  panel.innerHTML = `<div class="tv-explorer-loading">Querying P2P sources for ${escapeHtml(title)}${escapeHtml(suffix)}…</div>`;
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });

  let data;
  try {
    const params = new URLSearchParams({ type, addon });
    if (tmdbId && /^\d+$/.test(String(tmdbId))) params.set("tmdb_id", tmdbId);
    if (imdbId) params.set("imdb_id", imdbId);
    if (title) params.set("title", title);
    if (year) params.set("year", year);
    if (season != null) params.set("season", season);
    if (episode != null) params.set("episode", episode);
    data = await api(`/api/streaming/p2p/streams?${params.toString()}`);
  } catch (e) {
    data = { streams: [], errors: [e.message] };
  }

  const streams = data.streams || [];
  const errs = data.errors || [];
  const resolvedImdb = data.imdb_id || imdbId || "";
  const titleKey = p2pTitleKey(type, tmdbId || resolvedImdb, season, episode);
  const pickBestStream = () => {
    const withMag = streams.filter((s) => s.magnet);
    if (!withMag.length) return null;
    return withMag.find((s) => s.quality === "1080p")
      || withMag.find((s) => s.quality === "720p")
      || withMag[0];
  };
  const bestStream = pickBestStream();
  let activeQuality = "all";

  panel.innerHTML = `
    <div class="tv-explorer-head">
      <div>
        <h4>${escapeHtml(title)}${year ? ` (${year})` : ""}${escapeHtml(suffix)}</h4>
        <p class="muted">${resolvedImdb ? `IMDb: ${escapeHtml(resolvedImdb)} · ` : ""}${streams.length} torrent(s) found${errs.length ? ` · Warnings: ${escapeHtml(errs.join("; "))}` : ""}</p>
        ${!hasLt ? `<p class="muted" style="color:var(--accent2);margin-top:4px;">Tip: install <code>libtorrent</code> for on-the-fly streaming (Ubuntu: <code>sudo apt install python3-libtorrent</code> · Windows: <code>pip install libtorrent</code>).</p>` : ""}
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
        ${bestStream && hasLt ? `<button type="button" class="btn small primary" id="p2pQuickPlayBtn">▶ Quick Play (${escapeHtml((bestStream.quality || "best").toUpperCase())})</button>` : ""}
        <button type="button" class="btn small" id="p2pFavMatchBtn">♥ Favorite</button>
        <button type="button" class="btn small ${isP2pDownloaded(titleKey) ? "is-downloaded" : ""}" id="p2pToggleTitleDl">${isP2pDownloaded(titleKey) ? "✓ Downloaded" : "Mark Downloaded"}</button>
        <button type="button" class="btn small" id="p2pPanelClose">✕ Close</button>
      </div>
    </div>
    <div class="p2p-quality-bar">
      <span class="muted" style="font-size:12px;">Quality:</span>
      <button type="button" class="btn small p2p-q-btn is-active" data-q="all">All</button>
      <button type="button" class="btn small p2p-q-btn" data-q="4k">4K</button>
      <button type="button" class="btn small p2p-q-btn" data-q="1080p">1080p</button>
      <button type="button" class="btn small p2p-q-btn" data-q="720p">720p</button>
      <button type="button" class="btn small p2p-q-btn" data-q="sd">SD</button>
    </div>
    <div class="tv-episodes-list" id="p2pStreamsList"></div>`;

  panel.querySelector("#p2pPanelClose").onclick = () => {
    panel.classList.add("hidden");
    panel.innerHTML = "";
  };
  panel.querySelector("#p2pQuickPlayBtn")?.addEventListener("click", () => {
    const mode = $("p2pPlayerMode")?.value || "ffplay";
    if (bestStream?.infoHash) setP2pDownloaded(`ih:${bestStream.infoHash}`, true);
    if (titleKey) setP2pDownloaded(titleKey, true);
    startP2pPlayback(bestStream.magnet, `${title}${suffix}`, mode, { imdb_id: resolvedImdb, type, season, episode });
  });
  panel.querySelector("#p2pFavMatchBtn").onclick = async () => {
    const btn = panel.querySelector("#p2pFavMatchBtn");
    await api("/api/streaming/p2p/favorite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        item_key: tmdbId || resolvedImdb || title,
        tmdb_id: tmdbId || "",
        imdb_id: resolvedImdb,
        title,
        year,
        poster: it.poster || (it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : null),
        media_type: type,
      }),
    });
    btn.textContent = "♥ Saved!";
    loadP2pWishlist();
  };
  const titleDlBtn = panel.querySelector("#p2pToggleTitleDl");
  if (titleDlBtn) {
    titleDlBtn.onclick = () => {
      const next = !isP2pDownloaded(titleKey);
      setP2pDownloaded(titleKey, next);
      titleDlBtn.classList.toggle("is-downloaded", next);
      titleDlBtn.textContent = next ? "✓ Downloaded" : "Mark Downloaded";
    };
  }

  const list = panel.querySelector("#p2pStreamsList");
  const renderRows = () => {
    const filtered = activeQuality === "all" ? streams : streams.filter((s) => (s.quality || "sd") === activeQuality);
    if (!filtered.length) {
      list.innerHTML = `<div class="muted">No torrents found for quality filter "${escapeHtml(activeQuality.toUpperCase())}".</div>`;
      return;
    }
    list.innerHTML = "";
    filtered.forEach((st) => {
      const row = document.createElement("div");
      const ihKey = st.infoHash ? `ih:${st.infoHash}` : "";
      const dlDone = isP2pDownloaded(ihKey);
      const qBadge = `<span class="stream-badge">${escapeHtml((st.quality || "sd").toUpperCase())}</span>`;
      row.className = `p2p-stream-row${dlDone ? " is-downloaded" : ""}`;
      row.innerHTML = `
        <div class="p2p-stream-info">
          <div class="p2p-stream-name">${escapeHtml(st.name || st.provider)} ${qBadge} ${dlDone ? `<span class="stream-badge dl">✓ Downloaded</span>` : ""}</div>
          <div class="p2p-stream-title">${escapeHtml(st.title)}</div>
        </div>
        <div class="p2p-stream-actions">
          ${st.magnet && hasLt ? `<button type="button" class="btn small primary p2p-play-btn">▶ Play</button>` : ""}
          ${st.direct_url ? `<a class="btn small primary" href="${escapeHtml(st.direct_url)}" target="_blank" rel="noopener noreferrer nofollow">▶ Direct</a>` : ""}
          ${st.magnet ? `<a class="btn small ${hasLt ? "" : "primary"} magnet-link-btn" href="${escapeHtml(st.magnet)}">🧲</a><button type="button" class="btn small copy-magnet-btn">Copy</button>` : ""}
        </div>`;
      const markRowDownloaded = () => {
        if (ihKey) setP2pDownloaded(ihKey, true);
        if (titleKey) setP2pDownloaded(titleKey, true);
        row.classList.add("is-downloaded");
        if (titleDlBtn) {
          titleDlBtn.classList.add("is-downloaded");
          titleDlBtn.textContent = "✓ Downloaded";
        }
        const nameEl = row.querySelector(".p2p-stream-name");
        if (nameEl && !nameEl.querySelector(".stream-badge.dl")) {
          nameEl.insertAdjacentHTML("beforeend", ` <span class="stream-badge dl">✓ Downloaded</span>`);
        }
      };
      const meta = { imdb_id: resolvedImdb, type, season, episode };
      row.querySelector(".p2p-play-btn")?.addEventListener("click", () => {
        markRowDownloaded();
        startP2pPlayback(st.magnet, `${title}${suffix}`, $("p2pPlayerMode")?.value || "ffplay", meta);
      });
      row.querySelector(".magnet-link-btn")?.addEventListener("click", markRowDownloaded);
      row.querySelector(".copy-magnet-btn")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(st.magnet);
          const btn = row.querySelector(".copy-magnet-btn");
          btn.textContent = "Copied!";
          setTimeout(() => { btn.textContent = "Copy"; }, 1200);
        } catch (e) {}
      });
      list.appendChild(row);
    });
  };

  panel.querySelectorAll(".p2p-q-btn").forEach((qb) => {
    qb.onclick = () => {
      activeQuality = qb.dataset.q;
      panel.querySelectorAll(".p2p-q-btn").forEach((b) => b.classList.toggle("is-active", b === qb));
      renderRows();
    };
  });
  renderRows();
}

async function openP2pTvExplorer(it, title, year, preSeason = null, preEpisode = null) {
  const explorer = $("p2pTvExplorer");
  if (!explorer) return;
  const tmdbId = it.tmdb_id || it.id;
  explorer.classList.remove("hidden");
  explorer.innerHTML = `<div class="tv-explorer-loading">Loading seasons &amp; episodes for ${escapeHtml(title)}…</div>`;
  explorer.scrollIntoView({ behavior: "smooth", block: "nearest" });

  let info;
  try {
    info = await api(`/api/streaming/tv_details?id=${encodeURIComponent(tmdbId)}`);
  } catch (e) {
    info = { error: e.message };
  }
  if (info.error || !info.seasons?.length) {
    explorer.innerHTML = `
      <div class="tv-explorer-head">
        <div>
          <h4>${escapeHtml(title)} ${year ? `(${year})` : ""}</h4>
          <p class="muted">${escapeHtml(info.error || "No season metadata found.")}</p>
        </div>
        <button type="button" class="btn small" id="p2pExpClose">✕ Close</button>
      </div>`;
    explorer.querySelector("#p2pExpClose").onclick = () => explorer.classList.add("hidden");
    return;
  }

  const seasons = info.seasons;
  const activeSeason = preSeason && seasons.some((s) => s.season_number === preSeason)
    ? preSeason
    : seasons[0].season_number;

  explorer.innerHTML = `
    <div class="tv-explorer-head">
      <div>
        <h4>${escapeHtml(info.name || title)} ${year ? `(${year})` : ""} — Select Episode for P2P</h4>
      </div>
      <button type="button" class="btn small" id="p2pExpClose">✕ Close</button>
    </div>
    <div class="tv-season-pills" id="p2pSeasonPills"></div>
    <div class="tv-episodes-list" id="p2pEpisodesList"></div>`;

  explorer.querySelector("#p2pExpClose").onclick = () => explorer.classList.add("hidden");

  async function renderSeason(sNum) {
    explorer.querySelectorAll("#p2pSeasonPills .tv-season-pill").forEach((p) => {
      p.classList.toggle("is-active", Number(p.dataset.season) === sNum);
    });
    const epList = explorer.querySelector("#p2pEpisodesList");
    epList.innerHTML = `<div class="muted">Loading Season ${sNum} episodes…</div>`;
    try {
      const sData = await api(`/api/streaming/tv_details?id=${encodeURIComponent(tmdbId)}&season=${sNum}`);
      const eps = sData.episodes || [];
      if (!eps.length) {
        epList.innerHTML = `<div class="muted">No episodes found for Season ${sNum}.</div>`;
        return;
      }
      epList.innerHTML = "";
      eps.forEach((ep) => {
        const row = document.createElement("div");
        const isTarget = preSeason === sNum && preEpisode === ep.episode_number;
        row.className = `tv-episode-row${isTarget ? " is-highlighted" : ""}`;
        const code = formatSE(sNum, ep.episode_number);
        row.innerHTML = `
          <div class="tv-ep-meta">
            <span class="tv-ep-code">${code}</span>
            <span class="tv-ep-name">${escapeHtml(ep.name)}</span>
            ${ep.air_date ? `<span class="tv-ep-date">${escapeHtml(ep.air_date)}</span>` : ""}
          </div>
          <button type="button" class="btn small primary">🧲 Find P2P</button>`;
        row.querySelector("button").onclick = () => {
          openP2pStreams({ ...it, imdb_id: info.imdb_id, _type: "tv" }, info.name || title, year, sNum, ep.episode_number);
        };
        epList.appendChild(row);
      });
    } catch (e) {
      epList.innerHTML = `<div class="muted">Failed to load episodes: ${escapeHtml(e.message)}</div>`;
    }
  }

  const pills = explorer.querySelector("#p2pSeasonPills");
  seasons.forEach((s) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn small tv-season-pill";
    btn.dataset.season = s.season_number;
    btn.textContent = `Season ${s.season_number}${s.episode_count ? ` (${s.episode_count})` : ""}`;
    btn.onclick = () => renderSeason(s.season_number);
    pills.appendChild(btn);
  });

  renderSeason(activeSeason);
}

async function doP2pSearch() {
  const q = ($("p2pQuery").value || "").trim();
  if (!q) return;
  const progress = $("p2pProgress");
  const results = $("p2pResults");
  const resultsWrap = $("p2pResultsWrap");
  const panel = $("p2pStreamsPanel");
  const explorer = $("p2pTvExplorer");
  const reqType = $("p2pSearchType")?.value || "all";
  const sVal = ($("p2pSeasonInput")?.value || "").trim();
  const eVal = ($("p2pEpisodeInput")?.value || "").trim();

  progress.classList.add("active");
  results.innerHTML = "";
  resultsWrap?.classList.add("hidden");
  panel?.classList.add("hidden");
  explorer?.classList.add("hidden");

  let data;
  try {
    const params = new URLSearchParams({ q, type: reqType });
    if (sVal) params.set("season", sVal);
    if (eVal) params.set("episode", eVal);
    data = await api(`/api/streaming/search?${params.toString()}`);
  } finally {
    progress.classList.remove("active");
  }

  const parsed = data.parsed || {};
  const season = parsed.season ?? (sVal ? parseInt(sVal, 10) : null);
  const episode = parsed.episode ?? (eVal ? parseInt(eVal, 10) : null);
  if (parsed.season != null && $("p2pSeasonInput")) $("p2pSeasonInput").value = parsed.season;
  if (parsed.episode != null && $("p2pEpisodeInput")) $("p2pEpisodeInput").value = parsed.episode;

  const movies = (data.tmdb?.movies || []).map((m) => ({ ...m, _type: "movie" }));
  const tv = (data.tmdb?.tv || []).map((t) => ({ ...t, _type: "tv" }));
  const all = [...movies, ...tv];

  resultsWrap?.classList.remove("hidden");
  if (!all.length) {
    results.innerHTML = `<div class="empty">No results found for "${escapeHtml(q)}".</div>`;
    return;
  }

  all.forEach((it) => {
    const card = document.createElement("div");
    card.className = "stream-card";
    const title = it.title || it.name;
    const year = (it.release_date || it.first_air_date || "").slice(0, 4);
    const poster = it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : "";
    const seBadge = it._type === "tv" && season != null ? formatSE(season, episode ?? 1) : "";
    const tKey = p2pTitleKey(it._type, it.id, it._type === "tv" ? season : null, it._type === "tv" ? episode : null);
    const isDl = isP2pDownloaded(tKey);
    card.innerHTML = `
      ${poster ? `<img src="${poster}" alt="" />` : `<div class="stream-no-poster">No Poster</div>`}
      <div class="stream-badges">${isDl ? `<span class="stream-badge dl">✓ Downloaded</span>` : ""}</div>
      <div class="t">${escapeHtml(title)}</div>
      <div class="y">${year} ${it._type === "tv" ? "· TV" : "· Movie"}</div>
      <div class="stream-card-actions">
        ${seBadge ? `<button type="button" class="btn small primary quick-p2p-btn">🧲 ${seBadge}</button>` : ""}
        ${it._type === "tv" ? `<button type="button" class="btn small browse-tv-btn">Episodes</button>` : `<button type="button" class="btn small primary fetch-p2p-btn">🧲 Find P2P</button>`}
        <button type="button" class="btn small fav-btn">♥ Favorite</button>
      </div>`;
    card.style.cursor = "pointer";
    const openAction = () => {
      if (it._type === "tv") {
        openP2pTvExplorer(it, title, year, season, episode);
      } else {
        openP2pStreams(it, title, year);
      }
    };
    card.querySelector("img, .stream-no-poster")?.addEventListener("click", (ev) => { ev.stopPropagation(); openAction(); });
    card.querySelector(".t")?.addEventListener("click", (ev) => { ev.stopPropagation(); openAction(); });
    card.querySelector(".browse-tv-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openP2pTvExplorer(it, title, year, season, episode);
    });
    card.querySelector(".fetch-p2p-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openP2pStreams(it, title, year);
    });
    card.querySelector(".quick-p2p-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openP2pStreams(it, title, year, season, episode ?? 1);
    });
    card.querySelector(".fav-btn")?.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await api("/api/streaming/p2p/favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_key: it.id,
          tmdb_id: it.id,
          title,
          year,
          poster: poster || null,
          media_type: it._type,
        }),
      });
      loadP2pWishlist();
    });
    results.appendChild(card);
  });
}

async function loadP2pLatest(force = false) {
  p2pLoadedOnce = true;
  await ensureP2pCapabilities();
  const progress = $("p2pLatestProgress");
  const container = $("p2pLatestResults");
  if (!container) return;
  if ($("p2pPageLabel")) $("p2pPageLabel").textContent = `Page ${p2pPage}`;
  if ($("p2pPrevPage")) $("p2pPrevPage").disabled = p2pPage <= 1;

  progress?.classList.add("active");
  container.innerHTML = "";
  let data;
  try {
    data = await api(`/api/streaming/p2p/latest?kind=${encodeURIComponent(p2pKind)}&page=${p2pPage}&refresh=${force ? 1 : 0}`);
  } catch (e) {
    data = { items: [], error: e.message };
  } finally {
    progress?.classList.remove("active");
  }

  if (data.error) {
    container.innerHTML = `<div class="empty">Could not load P2P catalog: ${escapeHtml(data.error)}</div>`;
    return;
  }
  const items = data.items || [];
  if (!items.length) {
    container.innerHTML = `<div class="empty">No items returned on page ${p2pPage}.</div>`;
    return;
  }

  items.forEach((it) => {
    const card = document.createElement("div");
    card.className = "stream-card";
    const isEp = p2pKind === "episodes";
    const isTv = p2pKind === "tvshows" || isEp;
    const rawTitle = it.title || "Untitled";
    const year = it.year || "";
    const poster = it.poster || "";
    const seCode = isEp && it.season ? formatSE(it.season, it.episode) : "";
    const seBadge = seCode ? `<span class="stream-badge accent">${escapeHtml(seCode)}</span>` : "";
    const seedBadge = isEp && it.seeds != null ? `<span class="stream-badge">${it.seeds} seeds</span>` : "";
    const tKey = p2pTitleKey(isTv ? "tv" : "movie", it.imdb_id, isEp ? Number(it.season) : null, isEp ? Number(it.episode) : null);
    const dlBadge = isP2pDownloaded(tKey) ? `<span class="stream-badge dl">✓ Downloaded</span>` : "";

    card.innerHTML = `
      ${poster ? `<img src="${poster}" alt="" />` : `<div class="stream-no-poster">${isTv ? "TV" : "Movie"}</div>`}
      <div class="stream-badges">${seBadge}${seedBadge}${dlBadge}</div>
      <div class="t">${escapeHtml(rawTitle)}</div>
      <div class="y">${year || (it.size_mb ? `${it.size_mb} MB` : "")}</div>
      <div class="stream-card-actions">
        ${isEp && it.magnet && p2pHasLibtorrent ? `<button type="button" class="btn small primary ep-stream-btn">▶ Stream</button>` : ""}
        ${isEp && it.magnet ? `<a class="btn small ${p2pHasLibtorrent ? "" : "primary"} ep-mag-btn" href="${escapeHtml(it.magnet)}">🧲</a>` : ""}
        <button type="button" class="btn small primary fetch-p2p-btn">${isEp ? "More" : (isTv ? "Episodes" : "🧲 Torrents")}</button>
        ${it.imdb_id ? `<button type="button" class="btn small fav-btn">♥</button>` : ""}
      </div>`;

    const payload = { id: it.imdb_id, imdb_id: it.imdb_id, poster, _type: isTv ? "tv" : "movie" };
    const clickAction = () => {
      if (isEp) {
        openP2pStreams(payload, rawTitle, year, Number(it.season), Number(it.episode));
      } else if (isTv) {
        openP2pTvExplorer(payload, rawTitle, year);
      } else {
        openP2pStreams(payload, rawTitle, year);
      }
    };
    card.querySelector("img, .stream-no-poster")?.addEventListener("click", (ev) => { ev.stopPropagation(); clickAction(); });
    card.querySelector(".t")?.addEventListener("click", (ev) => { ev.stopPropagation(); clickAction(); });
    card.querySelector(".fetch-p2p-btn")?.addEventListener("click", (ev) => { ev.stopPropagation(); clickAction(); });
    card.querySelector(".ep-stream-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setP2pDownloaded(tKey, true);
      startP2pPlayback(it.magnet, `${rawTitle} ${seCode}`, "ffplay", { imdb_id: it.imdb_id, type: "tv", season: Number(it.season), episode: Number(it.episode) });
    });
    card.querySelector(".ep-mag-btn")?.addEventListener("click", () => {
      setP2pDownloaded(tKey, true);
    });
    card.querySelector(".fav-btn")?.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await api("/api/streaming/p2p/favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_key: it.imdb_id,
          imdb_id: it.imdb_id,
          title: rawTitle,
          year,
          poster: poster || null,
          media_type: isTv ? "tv" : "movie",
        }),
      });
      loadP2pWishlist();
    });
    container.appendChild(card);
  });
}

$("p2pSearchBtn")?.addEventListener("click", doP2pSearch);
$("p2pQuery")?.addEventListener("keydown", (e) => { if (e.key === "Enter") doP2pSearch(); });
document.querySelectorAll(".p2p-kind-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    p2pKind = btn.dataset.p2pKind;
    p2pPage = 1;
    document.querySelectorAll(".p2p-kind-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    loadP2pLatest();
  });
});
$("p2pPrevPage")?.addEventListener("click", () => { if (p2pPage > 1) { p2pPage--; loadP2pLatest(); } });
$("p2pNextPage")?.addEventListener("click", () => { p2pPage++; loadP2pLatest(); });
$("p2pRefreshBtn")?.addEventListener("click", () => loadP2pLatest(true));

async function loadP2pCache() {
  const sum = $("p2pCacheSummary");
  const list = $("p2pCacheList");
  if (!sum || !list) return;
  try {
    const d = await api("/api/streaming/p2p/cache");
    const active = d.active || [];
    const files = d.files || [];
    sum.textContent = `Total: ${d.total_mb} MB · Videos: ${d.video_mb} MB (${d.video_count}) · Subtitles: ${d.sub_mb} MB (${d.sub_count}) · Active/Sharing: ${active.length}`;
    list.innerHTML = "";
    active.forEach((a) => {
      const row = document.createElement("div");
      row.className = "tv-episode-row is-highlighted";
      row.innerHTML = `
        <div class="tv-ep-meta">
          <span class="stream-badge dl">ACTIVE / SHARING</span>
          <span class="tv-ep-name">${escapeHtml(a.filename)}</span>
          <span class="tv-ep-date">${a.progress}% · ↑ ${a.upload_kbps ?? 0} KB/s · ↓ ${a.download_kbps} KB/s · ${a.seeds ?? 0} seeds / ${a.peers} peers</span>
        </div>
        <button type="button" class="btn small danger">⏹ Stop</button>`;
      row.querySelector("button").onclick = async () => {
        await api("/api/streaming/p2p/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.stream_id }) });
        loadP2pCache();
      };
      list.appendChild(row);
    });
    if (!active.length && !files.length) {
      list.innerHTML = `<div class="muted">P2P cache is empty.</div>`;
      return;
    }
    files.forEach((f) => {
      const row = document.createElement("div");
      row.className = "tv-episode-row";
      row.innerHTML = `
        <div class="tv-ep-meta">
          <span class="stream-badge">${escapeHtml(f.kind.toUpperCase())}</span>
          <span class="tv-ep-name">${escapeHtml(f.name)}</span>
          <span class="tv-ep-date">${f.size_mb} MB${f.active ? " · Active" : ""}</span>
        </div>`;
      list.appendChild(row);
    });
  } catch (e) {
    sum.textContent = "Could not load P2P cache status.";
  }
}

async function cleanP2pCache(scope) {
  if (scope === "all" && !confirm("Stop all active/sharing torrents and delete all cached P2P files & subtitles?")) return;
  await api("/api/streaming/p2p/cache/clean", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope }),
  });
  if (scope === "all") {
    if (_p2pPollTimer) { clearInterval(_p2pPollTimer); _p2pPollTimer = null; }
    $("p2pPlayer")?.classList.add("hidden");
    if ($("p2pPlayer")) $("p2pPlayer").innerHTML = "";
  }
  loadP2pCache();
}

$("p2pCacheRefreshBtn")?.addEventListener("click", loadP2pCache);
$("p2pCleanSubsBtn")?.addEventListener("click", () => cleanP2pCache("subs"));
$("p2pCleanStoppedBtn")?.addEventListener("click", () => cleanP2pCache("stopped"));
$("p2pCleanAllBtn")?.addEventListener("click", () => cleanP2pCache("all"));

// ---- IPTV (Free-TV / iptv-org / Custom M3U8) ----
const IPTV_COUNTRIES = [
  ["ar", "Argentina (ar)"], ["es", "Spain (es)"], ["us", "United States (us)"],
  ["uk", "United Kingdom (uk)"], ["mx", "Mexico (mx)"], ["br", "Brazil (br)"],
  ["cl", "Chile (cl)"], ["co", "Colombia (co)"], ["uy", "Uruguay (uy)"],
  ["fr", "France (fr)"], ["de", "Germany (de)"], ["it", "Italy (it)"], ["jp", "Japan (jp)"],
];
const IPTV_CATEGORIES = [
  "movies", "news", "sports", "music", "documentary", "entertainment",
  "kids", "science", "comedy", "classic", "animation", "culture",
];
const IPTV_LANGUAGES = [
  ["spa", "Spanish (spa)"], ["eng", "English (eng)"], ["por", "Portuguese (por)"],
  ["fra", "French (fra)"], ["ita", "Italian (ita)"], ["deu", "German (deu)"],
];
let iptvAllChannels = [];
let iptvHls = null;

async function populateIptvParams() {
  const src = $("iptvSourceSelect")?.value || "freetv";
  const paramSel = $("iptvParamSelect");
  const customForm = $("iptvCustomForm");
  const removeBtn = $("iptvCustomRemoveBtn");
  if (!paramSel) return;

  customForm?.classList.toggle("hidden", src !== "custom");
  removeBtn?.classList.toggle("hidden", src !== "custom");

  if (src === "freetv" || src === "iptvorg_sfw") {
    paramSel.classList.add("hidden");
    paramSel.innerHTML = "";
    return;
  }
  paramSel.classList.remove("hidden");
  if (src === "iptvorg_country") {
    paramSel.innerHTML = IPTV_COUNTRIES.map(([c, lbl]) => `<option value="${c}">${lbl}</option>`).join("");
  } else if (src === "iptvorg_cat") {
    paramSel.innerHTML = IPTV_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("");
  } else if (src === "iptvorg_lang") {
    paramSel.innerHTML = IPTV_LANGUAGES.map(([c, lbl]) => `<option value="${c}">${lbl}</option>`).join("");
  } else if (src === "custom") {
    try {
      const d = await api("/api/iptv/custom");
      const lists = d.lists || [];
      paramSel.innerHTML = lists.length
        ? lists.map((l) => `<option value="${escapeHtml(l.url)}">${escapeHtml(l.name)}</option>`).join("")
        : `<option value="">No custom playlists yet</option>`;
    } catch (e) {
      paramSel.innerHTML = `<option value="">No custom playlists yet</option>`;
    }
  }
}

function renderIptvChannels() {
  const grid = $("iptvChannelsGrid");
  if (!grid) return;
  const q = ($("iptvSearchFilter")?.value || "").trim().toLowerCase();
  const grp = $("iptvGroupFilter")?.value || "";
  const filtered = iptvAllChannels.filter((ch) => {
    if (grp && ch.group !== grp) return false;
    if (q && !(ch.name || "").toLowerCase().includes(q) && !(ch.group || "").toLowerCase().includes(q)) return false;
    return true;
  });
  if ($("iptvCount")) $("iptvCount").textContent = `${filtered.length} channels`;
  grid.innerHTML = "";
  if (!filtered.length) {
    grid.innerHTML = `<div class="empty">No channels match the current filter.</div>`;
    return;
  }
  filtered.slice(0, 300).forEach((ch) => {
    const card = document.createElement("div");
    card.className = "iptv-card";
    card.innerHTML = `
      <div class="iptv-card-head">
        ${ch.logo ? `<img class="iptv-logo" src="${escapeHtml(ch.logo)}" alt="" onerror="this.style.display='none'" />` : `<div class="iptv-logo-fallback">TV</div>`}
        <div class="iptv-meta">
          <div class="iptv-name" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}</div>
          <div class="iptv-group">${escapeHtml(ch.group || "General")}</div>
        </div>
      </div>
      <div class="iptv-actions">
        <button type="button" class="btn small primary iptv-ffplay-btn">▶ ffplay</button>
        <button type="button" class="btn small iptv-browser-btn">▶ Browser</button>
      </div>`;
    card.querySelector(".iptv-ffplay-btn").onclick = async () => {
      const r = await api("/api/iptv/play_ffplay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: ch.url, title: ch.name }),
      });
      if (r.error) alert(r.error);
    };
    card.querySelector(".iptv-browser-btn").onclick = () => playIptvInBrowser(ch);
    grid.appendChild(card);
  });
}

function playIptvInBrowser(ch) {
  const player = $("iptvPlayer");
  if (!player) return;
  if (iptvHls) { try { iptvHls.destroy(); } catch (e) {} iptvHls = null; }
  player.classList.remove("hidden");
  player.innerHTML = `
    <div class="player-bar-row">
      <strong style="color:#fff">${escapeHtml(ch.name)}</strong>
      <span style="color:var(--muted);margin-left:12px;">${escapeHtml(ch.group || "")}</span>
      <button type="button" class="btn small" id="iptvPlayerClose" style="margin-left:auto;">✕ Close</button>
    </div>
    <video id="iptvVideo" controls autoplay playsinline style="width:100%;max-height:480px;background:#000;display:block;"></video>`;
  player.querySelector("#iptvPlayerClose").onclick = () => {
    if (iptvHls) { try { iptvHls.destroy(); } catch (e) {} iptvHls = null; }
    player.classList.add("hidden");
    player.innerHTML = "";
  };
  const video = player.querySelector("#iptvVideo");
  if (window.Hls && window.Hls.isSupported() && /\.m3u8(\?|$)/i.test(ch.url)) {
    iptvHls = new window.Hls();
    iptvHls.loadSource(ch.url);
    iptvHls.attachMedia(video);
  } else {
    video.src = ch.url;
  }
  player.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function loadIptvChannels(force = false) {
  iptvLoadedOnce = true;
  const src = $("iptvSourceSelect")?.value || "freetv";
  const param = $("iptvParamSelect")?.value || "";
  const progress = $("iptvProgress");
  const grid = $("iptvChannelsGrid");
  if (!grid) return;

  progress?.classList.add("active");
  grid.innerHTML = "";
  let data;
  try {
    const qs = new URLSearchParams({ source: src, param, refresh: force ? "1" : "0" });
    data = await api(`/api/iptv/channels?${qs.toString()}`);
  } catch (e) {
    data = { channels: [], error: e.message };
  } finally {
    progress?.classList.remove("active");
  }

  if (data.error) {
    iptvAllChannels = [];
    if ($("iptvCount")) $("iptvCount").textContent = "0 channels";
    grid.innerHTML = `<div class="empty">${escapeHtml(data.error)}</div>`;
    return;
  }

  iptvAllChannels = data.channels || [];
  const groups = [...new Set(iptvAllChannels.map((c) => c.group).filter(Boolean))].sort();
  const grpSel = $("iptvGroupFilter");
  if (grpSel) {
    grpSel.innerHTML = `<option value="">All groups</option>` + groups.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("");
  }
  renderIptvChannels();
}

async function initIptvTab() {
  await populateIptvParams();
  await loadIptvChannels();
}

$("iptvSourceSelect")?.addEventListener("change", async () => { await populateIptvParams(); await loadIptvChannels(); });
$("iptvParamSelect")?.addEventListener("change", () => loadIptvChannels());
$("iptvGroupFilter")?.addEventListener("change", () => renderIptvChannels());
$("iptvSearchFilter")?.addEventListener("input", () => renderIptvChannels());
$("iptvRefreshBtn")?.addEventListener("click", () => loadIptvChannels(true));
$("iptvCustomForm")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const name = ($("iptvCustomName")?.value || "").trim();
  const url = ($("iptvCustomUrl")?.value || "").trim();
  if (!name || !url) return;
  await api("/api/iptv/custom", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "add", name, url }) });
  if ($("iptvCustomName")) $("iptvCustomName").value = "";
  if ($("iptvCustomUrl")) $("iptvCustomUrl").value = "";
  await populateIptvParams();
  await loadIptvChannels();
});
$("iptvCustomRemoveBtn")?.addEventListener("click", async () => {
  const url = $("iptvParamSelect")?.value || "";
  if (!url) return;
  await api("/api/iptv/custom", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "remove", url }) });
  await populateIptvParams();
  await loadIptvChannels();
});
$("streamSearchBtn").onclick = doStreamSearch;
$("streamQuery").addEventListener("keydown", (e) => { if (e.key === "Enter") doStreamSearch(); });
$("refreshStreamSites").onclick = () => loadStreamingSites(true);
$("customSiteForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const name = $("customSiteName").value.trim();
  const url = $("customSiteUrl").value.trim();
  if (!name || !/^https?:\/\//i.test(url)) return;
  await api("/api/streaming/custom-sites", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ name, url }) });
  $("customSiteName").value = "";
  $("customSiteUrl").value = "";
  loadStreamingSites();
});
loadStreamingSites();
// ---- Mini MP3 player ----
const mpAudio = new Audio();
let mpSavedVol = 50;
try { mpSavedVol = parseInt(localStorage.getItem("mp_volume") || "50", 10); } catch (e) {}
if (isNaN(mpSavedVol)) mpSavedVol = 50;
mpAudio.volume = mpSavedVol / 100;
try { const sl = document.getElementById("mpVolume"); if (sl) sl.value = mpSavedVol; } catch (e) {}
let mpTracks = [];
let mpIndex = -1;
let mpPausedByMedia = false;
let mpUserPaused = false;
let mpAutoplayArmed = false;

function mpArmAutoplayRetry() {
  if (mpAutoplayArmed) return;
  mpAutoplayArmed = true;
  const resumeOnGesture = () => {
    mpAutoplayArmed = false;
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) =>
      window.removeEventListener(ev, resumeOnGesture, true)
    );
    if (!mpUserPaused && !mpPausedByMedia && mpAudio.paused && mpTracks.length) {
      mpAudio.play().catch(() => {});
    }
  };
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) =>
    window.addEventListener(ev, resumeOnGesture, { capture: true, passive: true })
  );
}

function mpTryPlay() {
  if (!mpTracks.length) return;
  const p = mpAudio.play();
  if (p && typeof p.catch === "function") {
    p.catch(() => {
      if (!mpUserPaused && !mpPausedByMedia) mpArmAutoplayRetry();
    });
  }
}

function mpPauseForMedia() {
  if (!mpAudio.paused) {
    mpAudio.pause();
    mpPausedByMedia = true;
  }
}
function mpResumeFromMedia() {
  if (mpPausedByMedia) {
    mpPausedByMedia = false;
    if (mpTracks.length) mpAudio.play().catch(() => {});
  }
}

function mpSetTrack(name) {
  const text = document.querySelector("#mpTrack .mp-track-text");
  if (text) text.textContent = name;
  const track = $("mpTrack");
  if (track) {
    // toggle scroll if overflow
    requestAnimationFrame(() => {
      const inner = track.querySelector(".mp-track-text");
      if (inner && inner.scrollWidth > track.clientWidth) track.classList.add("scrolling");
      else track.classList.remove("scrolling");
    });
  }
}
function mpPickRandom() {
  if (!mpTracks.length) return null;
  let i = Math.floor(Math.random() * mpTracks.length);
  if (mpTracks.length > 1 && i === mpIndex) i = (i + 1) % mpTracks.length;
  mpIndex = i;
  return mpTracks[i];
}

async function mpLoadTracks() {
  try {
    const data = await api("/api/music/list");
    mpTracks = data.tracks || [];
  } catch (e) {
    mpTracks = [];
  }
  if (!mpTracks.length) {
    mpSetTrack("No tracks");
    return;
  }
  const t = mpPickRandom();
  mpAudio.src = `/api/file?path=${encodeURIComponent(t.path)}`;
  mpSetTrack(t.name);
  mpTryPlay();
}

$("mpPlayPause").onclick = () => {
  if (mpAudio.paused) { mpUserPaused = false; mpTryPlay(); $("mpPlayPause").textContent = "\u25B6"; }
  else { mpUserPaused = true; mpAudio.pause(); $("mpPlayPause").textContent = "\u25B6"; }
};
$("mpTrack").addEventListener("dblclick", () => {
  const t = mpPickRandom();
  if (!t) return;
  mpAudio.src = `/api/file?path=${encodeURIComponent(t.path)}`;
  mpSetTrack(t.name);
  mpAudio.play().catch(() => {});
});
mpAudio.addEventListener("play", () => { $("mpPlayPause").textContent = "\u23F8"; });
mpAudio.addEventListener("pause", () => { $("mpPlayPause").textContent = "\u25B6"; });
$("mpVolume").addEventListener("input", (e) => { const v = parseInt(e.target.value,10); mpAudio.volume = v/100; try { localStorage.setItem("mp_volume", String(v)); } catch (err) {} });
mpAudio.addEventListener("ended", () => {
  const t = mpPickRandom();
  if (!t) return;
  mpAudio.src = `/api/file?path=${encodeURIComponent(t.path)}`;
  mpSetTrack(t.name);
  mpAudio.play().catch(() => {});
});
// ---- Mini player drag + minimize ----
(function() {
  const player = $("miniPlayer");
  const minBtn = $("mpMinimize");
  if (!player) return;
  let dragging = false, ox = 0, oy = 0;
  // restore position
  try {
    const pos = JSON.parse(localStorage.getItem("mp_player_pos") || "null");
    if (pos) { player.style.left = pos.x + "px"; player.style.top = pos.y + "px"; player.style.right = "auto"; player.style.bottom = "auto"; }
  } catch (e) {}
  player.addEventListener("mousedown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "BUTTON") return;
    dragging = true;
    const r = player.getBoundingClientRect();
    ox = e.clientX - r.left;
    oy = e.clientY - r.top;
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    player.style.left = (e.clientX - ox) + "px";
    player.style.top = (e.clientY - oy) + "px";
    player.style.right = "auto";
    player.style.bottom = "auto";
  });
  window.addEventListener("mouseup", () => {
    if (dragging) {
      dragging = false;
      try { localStorage.setItem("mp_player_pos", JSON.stringify({ x: parseInt(player.style.left), y: parseInt(player.style.top) })); } catch (e) {}
    }
  });
  if (minBtn) {
    minBtn.addEventListener("click", () => {
      player.classList.toggle("minimized");
      minBtn.textContent = player.classList.contains("minimized") ? "+" : "_";
    });
  }
})();
// ---- Screensaver ----
let ssImages = [];
let ssTimer = null;
let ssActive = false;
let ssInterval = null;
const ssAnims = ["ss-fade","ss-zoom","ss-zoom-out","ss-pan-left","ss-pan-right","ss-slide-left","ss-slide-right","ss-slide-up"];

async function ssLoadImages() {
  try {
    const data = await api("/api/art/list");
    ssImages = data.images || [];
  } catch (e) { ssImages = []; }
}

function ssShowNext() {
  const overlay = document.getElementById("screensaver");
  if (!overlay || !ssImages.length) return;
  const prev = overlay.querySelector("img");
  const img = document.createElement("img");
  const path = ssImages[Math.floor(Math.random() * ssImages.length)];
  img.src = `/api/file?path=${encodeURIComponent(path)}`;
  img.className = ssAnims[Math.floor(Math.random() * ssAnims.length)];
  overlay.appendChild(img);
  requestAnimationFrame(() => { img.classList.add("active"); });
  if (prev) setTimeout(() => { try { prev.remove(); } catch (e) {} }, 1500);
}

function ssStart() {
  if (ssActive || !ssImages.length) return;
  ssActive = true;
  document.body.classList.add("ss-active");
  const overlay = document.getElementById("screensaver");
  overlay.classList.remove("hidden");
  ssShowNext();
  ssInterval = setInterval(ssShowNext, 6000);
}

function ssReset() {
  if (ssActive) {
    ssActive = false;
    document.body.classList.remove("ss-active");
    const overlay = document.getElementById("screensaver");
    overlay.classList.add("hidden");
    overlay.innerHTML = "";
    if (ssInterval) { clearInterval(ssInterval); ssInterval = null; }
  }
  if (ssTimer) clearTimeout(ssTimer);
  const mins = (window._ssTimeout || 5);
  ssTimer = setTimeout(ssStart, mins * 60 * 1000);
}

["mousemove","mousedown","keydown","touchstart","wheel","click"].forEach((ev) => {
  window.addEventListener(ev, ssReset, { passive: true });
  document.addEventListener(ev, ssReset, { passive: true });
});

// init
const _ssOrigLoadConfig = null;
// ---- Streaming TMDB lists ----
const TMDB_LISTS = [
  { value: "watchlist", label: "Watchlist" },
  { value: "argentina", label: "Argentina movies list" },
  { value: "international", label: "International movies list" },
  { value: "series", label: "Series & TV Shows" },
];
let tmdbListIndex = 0;

function renderStreamDetail(m, container) {
  if (!container) return;
  const poster = imgUrl(m, "poster") || m.poster || "";
  const backdrop = imgUrl(m, "backdrop") || m.backdrop_url || imgUrl(m, "poster") || m.poster || "";
  const genres = (m.genres || []).join(", ");
  const cast = (m.cast || []).slice(0, 12).join(", ");
  container.style.backgroundImage = backdrop ? `url(${backdrop})` : "";
  container.style.backgroundSize = "cover";
  container.style.backgroundPosition = "center";
  container.innerHTML = `
    <div class="sd-overlay">
    <div class="sd-title">${escapeHtml(m.title || "")}</div>
    <div class="sd-meta">${m.year || ""}${m.rating ? " · ★ " + Number(m.rating).toFixed(1) : ""}${m.runtime ? " · " + m.runtime + " min" : ""}</div>
    ${genres ? `<div class="sd-meta">${escapeHtml(genres)}</div>` : ""}
    ${m.director ? `<div class="sd-line"><strong>Director:</strong> ${escapeHtml(m.director)}</div>` : ""}
    ${m.country ? `<div class="sd-line"><strong>Country:</strong> ${escapeHtml(m.country)}</div>` : ""}
    ${poster ? `<img src="${poster}" style="max-width:180px;border-radius:8px;margin:8px 0;" />` : ""}
    ${m.overview ? `<p class="sd-overview">${escapeHtml(m.overview)}</p>` : ""}
    ${cast ? `<div class="sd-line"><strong>Cast:</strong> ${escapeHtml(cast)}</div>` : ""}
    ${m.trailer_key ? `<div class="sd-trailer"><iframe src="https://www.youtube.com/embed/${m.trailer_key}" allowfullscreen></iframe></div>` : ""}
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="btn small" id="streamDetailSearch">Search streaming</button>
      <button class="btn small primary" id="streamDetailP2p">Search P2P</button>
    </div>
    </div>`;
  const btn = container.querySelector("#streamDetailSearch");
  if (btn) btn.onclick = () => {
    switchStreamSubtab("discover");
    $("streamQuery").value = m.title || "";
    $("streamSearchBtn").click();
  };
  const p2pBtn = container.querySelector("#streamDetailP2p");
  if (p2pBtn) p2pBtn.onclick = () => {
    switchStreamSubtab("p2p");
    $("p2pQuery").value = m.title || "";
    $("p2pSearchBtn").click();
  };
}

async function loadTmdbList() {
  const val = TMDB_LISTS[tmdbListIndex].value;
  const label = TMDB_LISTS[tmdbListIndex].label;
  if ($("tmdbListSelect")) $("tmdbListSelect").value = val;
  if ($("tmdbSelectedLabel")) $("tmdbSelectedLabel").textContent = label;
  let allItems = [];
  try {
    if (val === "watchlist") { const d = await api("/api/streaming/watchlist"); allItems = d.watchlist || []; }
    else if (val === "argentina") { const d = await api("/api/streaming/argentina"); allItems = d.movies || []; }
    else if (val === "series") { const d = await api("/api/streaming/series"); allItems = d.movies || []; }
    else { const d = await api("/api/streaming/international"); allItems = d.movies || []; }
  } catch (e) { allItems = []; }
  // filters
  const q = (($("tmdbListFilter")?.value) || "").toLowerCase();
  const genre = $("tmdbGenre")?.value || "";
  const country = $("tmdbCountry")?.value || "";
  const director = $("tmdbDirector")?.value || "";
  const actor = $("tmdbActor")?.value || "";
  const year = $("tmdbYear")?.value || "";
  let items = allItems.filter((x) => {
    if (q && !(x.title || "").toLowerCase().includes(q)) return false;
    if (genre && !(x.genres || []).includes(genre)) return false;
    if (country && !(x.country || "").split(",").map((c) => c.trim().toLowerCase()).includes(country.toLowerCase())) return false;
    if (director && !(x.director || "").toLowerCase().includes(director.toLowerCase())) return false;
    if (actor && !(x.cast || []).some((c) => (c || "").toLowerCase().includes(actor.toLowerCase()))) return false;
    if (year && String(x.year || "") !== String(year)) return false;
    return true;
  });
  const sort = $("tmdbSort")?.value || "title_asc";
  if (sort === "title_desc") items.sort((a,b) => (b.title||"").localeCompare(a.title||""));
  else if (sort === "year_asc") items.sort((a,b) => (a.year||"").localeCompare(b.year||""));
  else if (sort === "year_desc") items.sort((a,b) => (b.year||"").localeCompare(a.year||""));
  else items.sort((a,b) => (a.title||"").localeCompare(b.title||""));
  const list = $("streamList");
  if (!list) return;
  list.innerHTML = "";
  if ($("tmdbListCount")) $("tmdbListCount").textContent = items.length + " items";
  items.forEach((m) => {
    const div = document.createElement("div");
    div.className = "split-item";
    div.textContent = (m.title || "") + (m.year ? " (" + m.year + ")" : "");
    div.onclick = () => {
      document.querySelectorAll("#streamList .split-item").forEach((x) => x.classList.remove("active"));
      div.classList.add("active");
      renderStreamDetail(m, $("streamDetail"));
    };
    list.appendChild(div);
  });
  if (items.length) {
    const first = list.querySelector(".split-item");
    if (first) first.click();
  } else if ($("streamDetail")) {
    $("streamDetail").innerHTML = "<p style='color:var(--muted)'>No items.</p>";
  }
  // populate filter dropdowns from allItems
  function fillSelect(id, values) {
    const sel = $(id);
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = `<option value="">All ${id.replace("tmdb","").toLowerCase()}</option>` + values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
    if (values.includes(cur)) sel.value = cur;
  }
  const genres = [...new Set(allItems.flatMap((x) => x.genres || []))].sort();
  const countries = [...new Set(allItems.flatMap((x) => (x.country || "").split(",").map((c) => c.trim()).filter(Boolean)))].sort();
  const directors = [...new Set(allItems.map((x) => x.director).filter(Boolean))].sort();
  const actors = [...new Set(allItems.flatMap((x) => x.cast || []))].sort();
  const years = [...new Set(allItems.map((x) => x.year).filter(Boolean))].sort();
  fillSelect("tmdbGenre", genres);
  fillSelect("tmdbCountry", countries);
  fillSelect("tmdbDirector", directors);
  fillSelect("tmdbActor", actors);
  const yearSel = $("tmdbYear");
  if (yearSel) {
    const cur = yearSel.value;
    yearSel.innerHTML = `<option value="">All years</option>` + years.map((y) => `<option value="${y}">${y}</option>`).join("");
    if (years.includes(cur)) yearSel.value = cur;
  }
}

const _sel = document.getElementById("tmdbListSelect");
if (_sel) _sel.addEventListener("change", () => {
  const v = _sel.value;
  const idx = TMDB_LISTS.findIndex((x) => x.value === v);
  if (idx >= 0) tmdbListIndex = idx;
  loadTmdbList();
});
const _filter = document.getElementById("tmdbListFilter");
if (_filter) _filter.addEventListener("input", () => loadTmdbList());
const _clear = document.getElementById("tmdbListClear");
if (_clear) _clear.addEventListener("click", () => {
  const f = document.getElementById("tmdbListFilter");
  if (f) f.value = "";
  const g = document.getElementById("tmdbGenre"); if (g) g.value = "";
  const c = document.getElementById("tmdbCountry"); if (c) c.value = "";
  const d = document.getElementById("tmdbDirector"); if (d) d.value = "";
  const a = document.getElementById("tmdbActor"); if (a) a.value = "";
  const y = document.getElementById("tmdbYear"); if (y) y.value = "";
  const s = document.getElementById("tmdbSort"); if (s) s.value = "title_asc";
  loadTmdbList();
});
const _sort = document.getElementById("tmdbSort");
if (_sort) _sort.addEventListener("change", () => loadTmdbList());
["tmdbGenre","tmdbCountry","tmdbDirector","tmdbActor","tmdbYear"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("change", () => loadTmdbList());
});
const _sync = document.getElementById("tmdbSyncBtn");
if (_sync) _sync.addEventListener("click", async () => {
  _sync.disabled = true;
  _sync.textContent = "Updating...";
  try { await api("/api/streaming/update_lists", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" }); await loadTmdbList(); } catch (e) { alert("Update failed: " + e.message); }
  _sync.disabled = false;
  _sync.textContent = "Update lists";
});
const _side = document.getElementById("tmdbListSideToggle");
if (_side) _side.addEventListener("click", () => {
  const list = document.getElementById("streamList");
  const detail = document.getElementById("streamDetail");
  if (list.style.order === "2") { list.style.order = ""; detail.style.order = ""; }
  else { list.style.order = "2"; detail.style.order = "1"; }
});

// ---- Smooth damped wheel scrolling (for Remote Mouse & fast wheels) ----
(function () {
  let targetY = window.scrollY;
  let currentY = window.scrollY;
  let rafId = null;

  function findScrollableAncestor(el, deltaY) {
    while (el && el !== document.body && el !== document.documentElement) {
      const style = window.getComputedStyle(el);
      const oy = style.overflowY;
      if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) {
        if (deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return el;
        if (deltaY < 0 && el.scrollTop > 1) return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function step() {
    const diff = targetY - currentY;
    if (Math.abs(diff) < 0.5) {
      window.scrollTo({ top: targetY, behavior: "instant" });
      currentY = targetY;
      rafId = null;
      return;
    }
    currentY += diff * 0.14;
    window.scrollTo({ top: currentY, behavior: "instant" });
    rafId = requestAnimationFrame(step);
  }

  window.addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.defaultPrevented) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= window.innerHeight * 0.85;
    if (!dy) return;

    if (findScrollableAncestor(e.target, dy)) return;

    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (maxY <= 0) return;

    e.preventDefault();
    // Dampen and cap per-event delta so Remote Mouse bursts scroll smoothly
    const damped = Math.max(-130, Math.min(130, dy * 0.6));
    if (rafId === null) {
      currentY = window.scrollY;
      targetY = currentY;
    }
    targetY = Math.max(0, Math.min(maxY, targetY + damped));
    if (rafId === null) {
      rafId = requestAnimationFrame(step);
    }
  }, { passive: false });
})();

// ---------- Structural Themes (Cinema, Terminal, Spotlight) ----------
function renderThemedCollection(grid, cards, entries) {
  grid.classList.remove("shelf-layout", "cinema-layout", "terminal-layout", "spotlight-layout");
  const theme = document.body.dataset.theme || "blockbuster";
  if (STORE_THEMES.has(theme)) {
    if (currentCategory === "series") renderCountryShelves(grid, cards);
    else renderGenreShelves(grid, cards);
  } else if (theme === "cinema") {
    renderCinemaLayout(grid, entries);
  } else if (theme === "terminal") {
    renderTerminalLayout(grid, entries);
  } else if (theme === "spotlight") {
    renderSpotlightLayout(grid, entries);
  } else {
    cards.forEach(({ card }) => grid.appendChild(card));
  }
}

function _entryGenres(item) {
  const g = Array.isArray(item?.genres) ? item.genres.filter(Boolean) : [];
  return g.length ? g : ["General"];
}

function _playEntryDirect(entry, browserMode = false) {
  const item = entry.item;
  if (!item || entry.isCollection || item.seasons) {
    entry.onOpen();
    return;
  }
  if (browserMode) {
    window.open(`/player.html?path=${encodeURIComponent(item.path)}`, "_blank");
    return;
  }
  api("/api/play", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: item.path }),
  }).then(() => showPlayerBar(item)).catch(() => entry.onOpen());
}

function renderCinemaLayout(grid, entries) {
  grid.classList.add("cinema-layout");
  if (!entries.length) return;

  const featured = [...entries].sort((a, b) => {
    const ab = a.backdrop && a.backdrop !== a.poster ? 1 : 0;
    const bb = b.backdrop && b.backdrop !== b.poster ? 1 : 0;
    if (bb !== ab) return bb - ab;
    return (Number(b.item?.rating) || 0) - (Number(a.item?.rating) || 0);
  })[0];

  const fi = featured.item || {};
  const hero = document.createElement("section");
  hero.className = "cinema-hero";
  if (featured.backdrop) hero.style.backgroundImage = `url('${featured.backdrop.replace(/'/g, "%27")}')`;
  const ratingStr = fi.rating ? `★ ${Number(fi.rating).toFixed(1)}` : "";
  const genresStr = _entryGenres(fi).slice(0, 3).join(" · ");
  hero.innerHTML = `
    <div class="cinema-hero-content">
      <span class="cinema-hero-badge">Destacado</span>
      <h1 class="cinema-hero-title">${escapeHtml(featured.title)}</h1>
      <div class="cinema-hero-meta">
        ${featured.sub ? `<span>${escapeHtml(featured.sub)}</span>` : ""}
        ${ratingStr ? `<span class="cinema-hero-rating">${escapeHtml(ratingStr)}</span>` : ""}
        ${fi.runtime ? `<span>${escapeHtml(fi.runtime)} min</span>` : ""}
        ${genresStr ? `<span>${escapeHtml(genresStr)}</span>` : ""}
      </div>
      ${fi.overview ? `<p class="cinema-hero-overview">${escapeHtml(fi.overview)}</p>` : ""}
      <div class="cinema-hero-actions">
        <button class="btn primary" data-act="play">${fi.seasons || featured.isCollection ? "Explorar" : "▶ Reproducir"}</button>
        <button class="btn" data-act="details">ⓘ Ver detalles</button>
      </div>
    </div>`;
  hero.querySelector('[data-act="play"]').onclick = () => _playEntryDirect(featured, false);
  hero.querySelector('[data-act="details"]').onclick = () => featured.onOpen();
  grid.appendChild(hero);

  const groups = new Map();
  entries.forEach((entry) => {
    _entryGenres(entry.item).forEach((g) => {
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(entry);
    });
  });

  [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "es"))
    .forEach(([genre, list]) => {
      const sec = document.createElement("section");
      sec.className = "cinema-carousel-section";
      sec.innerHTML = `
        <div class="cinema-carousel-header">
          <h3 class="cinema-carousel-title">${escapeHtml(genre)}<span class="cinema-carousel-count">(${list.length})</span></h3>
          <div class="cinema-carousel-nav">
            <button class="cinema-nav-btn" data-dir="-1" aria-label="Scroll left">‹</button>
            <button class="cinema-nav-btn" data-dir="1" aria-label="Scroll right">›</button>
          </div>
        </div>
        <div class="cinema-row"></div>`;
      const row = sec.querySelector(".cinema-row");
      list.forEach((entry) => {
        const card = document.createElement("div");
        card.className = "cinema-card";
        const r = entry.item?.rating ? `★ ${Number(entry.item.rating).toFixed(1)}` : "";
        card.innerHTML = `
          <img src="${entry.poster}" alt="" loading="lazy" onerror="this.style.background='#000'" />
          <div class="cinema-card-overlay">
            <div class="cinema-card-title">${escapeHtml(entry.title)}</div>
            <div class="cinema-card-sub"><span>${escapeHtml(entry.sub)}</span><span class="rate">${escapeHtml(r)}</span></div>
          </div>`;
        card.onclick = () => entry.onOpen();
        row.appendChild(card);
      });
      sec.querySelectorAll(".cinema-nav-btn").forEach((btn) => {
        btn.onclick = () => {
          const dir = Number(btn.dataset.dir) || 1;
          row.scrollBy({ left: dir * Math.max(320, row.clientWidth * 0.75), behavior: "smooth" });
        };
      });
      grid.appendChild(sec);
    });
}

function renderTerminalLayout(grid, entries) {
  grid.classList.add("terminal-layout");
  if (!entries.length) return;

  const listPane = document.createElement("div");
  listPane.className = "terminal-pane";
  listPane.innerHTML = `
    <div class="terminal-pane-bar">
      <span>CATALOG.DB // ${entries.length} ENTRIES</span>
      <span>[CLICK: INSPECT · DBLCLICK: OPEN]</span>
    </div>
    <div class="terminal-table-wrap">
      <table class="terminal-table">
        <thead><tr><th>#</th><th>TITLE</th><th>YEAR/INFO</th><th>GENRE</th><th>RATE</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>`;

  const inspPane = document.createElement("aside");
  inspPane.className = "terminal-pane terminal-inspector";

  const tbody = listPane.querySelector("tbody");

  function renderInspector(idx) {
    const entry = entries[idx];
    const it = entry.item || {};
    tbody.querySelectorAll("tr").forEach((tr, i) => tr.classList.toggle("active", i === idx));
    const canDirectPlay = !entry.isCollection && !it.seasons && it.path;
    inspPane.innerHTML = `
      <div class="terminal-pane-bar">
        <span>INSPECTOR // REC #${String(idx + 1).padStart(3, "0")}</span>
        <span>${it.rating ? "★ " + Number(it.rating).toFixed(1) : "N/A"}</span>
      </div>
      <div class="terminal-insp-head">
        ${entry.poster ? `<img class="terminal-insp-poster" src="${entry.poster}" alt="" />` : ""}
        <div>
          <h2 class="terminal-insp-title">&gt; ${escapeHtml(entry.title)}</h2>
          <div class="terminal-insp-meta">
            <div>INFO: ${escapeHtml(entry.sub || "-")}</div>
            <div>GENRE: ${escapeHtml(_entryGenres(it).join(", "))}</div>
            ${it.director ? `<div>DIR: ${escapeHtml(it.director)}</div>` : ""}
            ${it.runtime ? `<div>TIME: ${escapeHtml(it.runtime)} min</div>` : ""}
          </div>
        </div>
      </div>
      <p class="terminal-insp-overview">${escapeHtml(it.overview || "Sin sinopsis disponible en el catálogo local.")}</p>
      ${it.path ? `<div class="terminal-insp-path">PATH: ${escapeHtml(it.path)}</div>` : ""}
      <div class="terminal-insp-actions">
        ${canDirectPlay ? `<button class="btn primary" data-act="play">[ PLAY ]</button>` : ""}
        ${canDirectPlay ? `<button class="btn" data-act="browser">[ BROWSER ]</button>` : ""}
        <button class="btn" data-act="open">[ VER DETALLES ]</button>
      </div>`;
    const pBtn = inspPane.querySelector('[data-act="play"]');
    if (pBtn) pBtn.onclick = () => _playEntryDirect(entry, false);
    const bBtn = inspPane.querySelector('[data-act="browser"]');
    if (bBtn) bBtn.onclick = () => _playEntryDirect(entry, true);
    inspPane.querySelector('[data-act="open"]').onclick = () => entry.onOpen();
  }

  entries.forEach((entry, idx) => {
    const it = entry.item || {};
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${String(idx + 1).padStart(2, "0")}</td>
      <td>${escapeHtml(entry.title)}</td>
      <td>${escapeHtml(entry.sub || "-")}</td>
      <td>${escapeHtml(_entryGenres(it).slice(0, 2).join(", "))}</td>
      <td>${it.rating ? Number(it.rating).toFixed(1) : "-"}</td>`;
    tr.onclick = () => renderInspector(idx);
    tr.ondblclick = () => entry.onOpen();
    tbody.appendChild(tr);
  });

  grid.appendChild(listPane);
  grid.appendChild(inspPane);
  renderInspector(0);
}

function renderSpotlightLayout(grid, entries) {
  grid.classList.add("spotlight-layout");
  if (!entries.length) return;

  let activeIdx = 0;
  const stage = document.createElement("section");
  stage.className = "spotlight-stage";
  const dock = document.createElement("div");
  dock.className = "spotlight-dock";

  function updateStage(idx) {
    activeIdx = (idx + entries.length) % entries.length;
    const entry = entries[activeIdx];
    const it = entry.item || {};
    const canDirectPlay = !entry.isCollection && !it.seasons && it.path;
    stage.style.backgroundImage = entry.backdrop ? `url('${entry.backdrop.replace(/'/g, "%27")}')` : "none";
    stage.innerHTML = `
      <button class="spotlight-paddle" data-nav="-1" aria-label="Previous">‹</button>
      <div class="spotlight-center">
        <img class="spotlight-poster" src="${entry.poster}" alt="" onerror="this.style.background='#000'" />
        <div class="spotlight-info">
          <div class="spotlight-counter">${activeIdx + 1} / ${entries.length}</div>
          <h1 class="spotlight-title">${escapeHtml(entry.title)}</h1>
          <div class="spotlight-meta">
            ${entry.sub ? `<span>${escapeHtml(entry.sub)}</span>` : ""}
            ${it.rating ? `<span class="rate">★ ${Number(it.rating).toFixed(1)}</span>` : ""}
            ${it.runtime ? `<span>${escapeHtml(it.runtime)} min</span>` : ""}
            <span>${escapeHtml(_entryGenres(it).slice(0, 3).join(" · "))}</span>
          </div>
          ${it.overview ? `<p class="spotlight-overview">${escapeHtml(it.overview)}</p>` : ""}
          <div class="spotlight-actions">
            ${canDirectPlay ? `<button class="btn primary" data-act="play">▶ Reproducir</button>` : ""}
            ${canDirectPlay ? `<button class="btn" data-act="browser">Ver en navegador</button>` : ""}
            <button class="btn ${canDirectPlay ? "" : "primary"}" data-act="open">Ver detalles</button>
          </div>
        </div>
      </div>
      <button class="spotlight-paddle" data-nav="1" aria-label="Next">›</button>`;

    stage.querySelectorAll(".spotlight-paddle").forEach((b) => {
      b.onclick = () => updateStage(activeIdx + Number(b.dataset.nav));
    });
    const pBtn = stage.querySelector('[data-act="play"]');
    if (pBtn) pBtn.onclick = () => _playEntryDirect(entry, false);
    const bBtn = stage.querySelector('[data-act="browser"]');
    if (bBtn) bBtn.onclick = () => _playEntryDirect(entry, true);
    stage.querySelector('[data-act="open"]').onclick = () => entry.onOpen();

    dock.querySelectorAll(".spotlight-thumb").forEach((el, i) => {
      const isAct = i === activeIdx;
      el.classList.toggle("active", isAct);
      if (isAct) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    });
  }

  entries.forEach((entry, idx) => {
    const thumb = document.createElement("div");
    thumb.className = "spotlight-thumb";
    thumb.innerHTML = `<img src="${entry.poster}" alt="" loading="lazy" onerror="this.style.background='#000'" /><div class="spotlight-thumb-title">${escapeHtml(entry.title)}</div>`;
    thumb.onclick = () => updateStage(idx);
    dock.appendChild(thumb);
  });

  grid.appendChild(stage);
  grid.appendChild(dock);
  updateStage(0);

  if (!window._spotlightKeyBound) {
    window._spotlightKeyBound = true;
    document.addEventListener("keydown", (e) => {
      if (document.body.dataset.theme !== "spotlight") return;
      if ($("libraryView")?.classList.contains("hidden")) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      const stageEl = document.querySelector("#grid.spotlight-layout .spotlight-stage");
      if (!stageEl) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); stageEl.querySelector('[data-nav="-1"]')?.click(); }
      if (e.key === "ArrowRight") { e.preventDefault(); stageEl.querySelector('[data-nav="1"]')?.click(); }
    });
  }
}
