# Release Notes

This file tracks every release of the **Media Library** project (formerly known as `media-library`).

Releases are cut from `release-vNN` branches and merged into `main` through a pull request.

## Release v1.0.0 (v67) — 2026-12-04

- **Streaming sub-tabs (Boeing 737-200 System Annunciators)**: split `#streamingView` into 5 dedicated sub-tabs (**Streams**, **P2P & Torrents**, **IPTV**, **TMDB Lists**, and **FMHY & Recommended Sites**) with all UI labels in English.
- **Smart `S02E01` Search & On-Demand TV Explorer**: `/api/streaming/search` now parses `S02E01`, `S02`, `season N episode M`, and `tt...` IMDb IDs, supports `All`/`Movies`/`TV Shows` filtering and `S`/`E` inputs, and adds an on-demand **Episodes** explorer (`/api/streaming/tv_details`) to browse seasons and play shows, seasons, or individual episodes with optional `.vtt` subtitle URLs.
- **P2P & Torrents (`libtorrent` + Cinemeta / EZTV / Torrentio / MediaFusion / YTS)**: separated P2P from VidSrc using Cinemeta & EZTV for torrent catalogs (`/api/streaming/p2p/latest`), added `/api/streaming/p2p/streams` across Torrentio, MediaFusion, and YTS with `4K`/`1080p`/`720p`/`SD` quality filters, Season/Episode browsing for TV Shows (`tt...` IMDb resolution), a dedicated **My P2P Wishlist** (`p2p_favorites` table), `✓ Downloaded` tracking, 1-click **▶ Quick Play**, a **P2P Cache, Sharing & Subtitles** disk manager (`/api/streaming/p2p/cache`, `/cache/clean`), and optional `libtorrent` sequential HTTP `Range` streaming (`/api/streaming/p2p/start`, `/stream`, `/web_stream` `ffmpeg` H.264/AAC browser transcode, `/play_ffplay`, `/ffplay_control`, `/sub`) with inline Play/Pause/Seek/Stop controls, live `%`/speed/seeds/peers stats, and multi-subtitle download + live switcher (up to 5 Spanish Latin / Spanish / English fallback candidates).
- **IPTV (`Free-TV/IPTV` + `iptv-org/iptv` + Custom M3U8)**: added the 3rd Streaming sub-tab with `/api/iptv/channels`, `/api/iptv/custom`, and `/api/iptv/play_ffplay`, supporting Free-TV curated channels, iptv-org playlists (by country, category, language, or all SFW), custom `.m3u8` URLs, channel/group filtering, and playback in `ffplay` or browser (`hls.js`).
- **VidSrc Latest Releases**: added `/api/streaming/vidsrc/latest` (`https://vidsrc.me/{movies|tvshows|episodes}/latest/page-{page}.json`) with 10-minute caching, pagination, TMDB poster enrichment, and quality/`SxxExx` badges.
- **Multi-provider embeds, Configurable URLs & Ad/Tracker Protection**: added `yapgrid.com`, `vidlink.pro`, `embedwave.cc`, `autoembed.co`, and `2embed.cc` alongside `vidsrc.to` and `vidsrc.sh` in `#streamProvider`, made all 10 provider/addon base URLs editable in a rebalanced 3-column Settings modal (`CFG.stream_providers`, with bounded scrollable Movie/Series folder lists), enforced `noopener,noreferrer` + `referrerpolicy="no-referrer"`, and added a **Safe Sandbox** iframe player mode (`sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"` without `allow-popups` or `allow-top-navigation`) to block popup/popunder ads and redirects.
- **3 New Shelf Themes (replacing Retro Reel / `videoclub`)**: added `theme-blockbuster.css` (*Blockbuster Shelves*), `theme-walnut.css` (*Walnut Library*), and `theme-glass.css` (*Crystal Glass Shelves*), each with smooth hover zoom, Movies grouped by genre, Series grouped by full country name, and an open DVD/Blu-Ray/VHS case simulation in `#detailView`; removed obsolete `theme-videoclub.css`.
- **UI & Theme Polish**: balanced the 3-column Settings modal with bounded scrollable Movie/Series folder lists, cleared previous search/URL inputs when opening the **Edit** modal (`#artGoogleQuery`, `#artUrlInput`, `#artTmdbInput`), simplified `static/img/theme-pulpfiction.svg` to a clean radial gradient background, removed the green/red outer halo from the top-bar **Power** and **Settings** buttons, moved scrolling exclusively below the fixed header, hid scrollbars during the fullscreen screensaver, and scaled input/search font sizes with `--fs-base`.
- **Header versioning**: updated brand version in `static/index.html` from `ML v66` to `ML v67`.

## Release v66 — 2026-12-02

- **Themes cleanup & integration**: kept only the 6 core themes (`videoclub`, `cinema`, `terminal`, `spotlight`, `pulpfiction`, `default`), removed the 12 unused theme CSS files and 4 unused SVG assets, updated `#sTheme` in `static/index.html`, and integrated `renderThemedCollection` (`Cinema`, `Terminal`, `Spotlight` layouts) in `static/app.js` without modifying `theme-videoclub.css`.
- **Single-screen Settings modal**: redesigned `#settingsModal` into a 3-column dashboard layout (`Appearance & Subtitles`, `Server, TMDB, Music & Screensaver`, `Library folders`) with top action buttons (`Rescan`, `Save`, `Close`) so all settings fit on one screen without vertical scrolling on desktop.
- **Header versioning**: updated brand version in `static/index.html` from `ML v65` to `ML v66`.

## Release v65 (PR #61) — 2026-12-02

- **Fixed header**: `.topbar` now stays fixed (`position: fixed`) across all themes including Futuristic and Sci-Fi, with `main` top padding adjusted so content is never hidden.
- **Smooth damped scrolling**: added `scroll-behavior: smooth` and a `wheel` interpolator with delta damping/capping in `static/app.js` for smoother scrolling with Remote Mouse.
- **Music player autoplay**: preserved `#miniPlayer` and added automatic play retry on first user interaction when browser autoplay policy blocks initial playback.
- **Header versioning**: updated brand version in `static/index.html` from `ML v63` to `ML v65`.

## Release v64 (PR #60) — 2026-12-02

- **Rename module to `media_library.py`**: `movie_player.py` → `media_library.py`, `movieplayer.db` → `medialibrary.db`, config/PID/log files renamed, `run.sh`/`run.bat`/`scan_movies.py` and all referencing files updated, env var `MOVIEPLAYER_NO_BROWSER` → `MEDIALIBRARY_NO_BROWSER`.
- **Spanish titles for movies and series**: original Spanish titles now used in TMDB lists, details and search.
- **Header**: brand changed from `ML v2` to `ML v63`.

## Release v61 (PR #57) — 2026-12-02

- **Add example configs**: added `linux_example.conf.json` and `win_example.conf.json`.

## Release v60 (PR #56) — 2026-12-01

- **Increase TMDB list fetch cap**: raised from 100 to 500 pages (up to 10,000 items) so full TMDB lists can be downloaded (e.g. the International list with 3,062 titles).

## Release v59 (PR #55) — 2026-12-01

- **TMDB lists progress**: sync now reports item number / total / percentage while downloading.

## Release v58 (PR #54) — 2026-12-01

- **Standalone TMDB lists updater**: new `update_tmdb_lists.py` script with a menu to update all lists or a single one (Watchlist, Argentina, International, Series & TV Shows); fetches all pages.

## Release v57 (PR #53) — 2026-12-01

- **Spanish titles + list counter**: Spanish-language movies now display their real Spanish title; the selected TMDB streaming list shows its item counter.

## Release v56 (PR #52) — 2026-11-30

- **Add startup log**.

## Release v55 (PR #51) — 2026-11-30

- **Streaming detail backdrop styling**.

## Release v54 (PR #50) — 2026-11-30

- **Backdrop fallback + country filter fix**.

## Release v53 (PR #49) — 2026-11-30

- **Streaming filters working**.

## Release v52 (PR #48) — 2026-11-30

- **Streaming detail backdrop CSS**.

## Release v51 (PR #47) — 2026-11-30

- **Streaming list full details**.

## Release v50 (PR #46) — 2026-11-30

- **Fix run.sh browser launch on Linux**.

## Release v49 (PR #45) — 2026-11-30

- **Remove remaining blur from detail view**.

## Release v48 (PR #44) — 2026-11-30

- **Lighter detail view transparency**.

## Release v47 (PR #43) — 2026-11-30

- **Remove blur from detail view**.

## Release v46 (PR #42) — 2026-11-30

- **Fix load_config NameError**.

## Release v45 (PR #41) — 2026-11-30

- **Fix playback with non-UTF8 subtitles + logging**.

## Release v44 (PR #40) — 2026-11-29

- **Document TMDB lists sync**.

## Release v43 (PR #39) — 2026-11-29

- **Local TMDB lists with Update button**.

## Release v42 (PR #38) — 2026-11-29

- **Remove unused TMDB LIST frame**.

## Release v41 (PR #37) — 2026-11-29

- **Real TMDB lists for streaming**.

## Release v40 (PR #36) — 2026-11-29

- **Streaming TMDB list filters**.

## Release v39 (PR #35) — 2026-11-29

- **Streaming view reorganization**.

## Release v38 (PR #34) — 2026-11-29

- **Weather widget layout**.

## Release v37 (PR #33) — 2026-11-28

- **Anthology folder handling**.

## Release v36 (PR #32) — 2026-11-28

- **Create default config on first run**.

## Release v35 (PR #31) — 2026-11-28

- **Settings UI improvements**.

## Release v34 (PR #30) — 2026-11-28

- **Mini player slim + persist volume**.

## Release v33 (PR #29) — 2026-11-28

- **Mini player & screensaver improvements**.

## Release v32 (PR #28) — 2026-11-28

- **Mini player improvements**.

## Release v31 (PR #27) — 2026-11-28

- **Mini MP3 player**.

## Release v30 (PR #26) — 2026-11-28

- **MediaLibrary V2: themes, streaming UI, config/data layout**.

## Release v29 (PR #25) — 2026-11-26

- **Search fixes: no forced year, decoupled name/search**.

## Release v28 (PR #24) — 2026-11-26

- **Reorder icons and detail control panel**.

## Release v27 (PR #23) — 2026-11-26

- **Server controls modal + image icons**.

## Release v26 (PR #22) — 2026-11-26

- **UI polish: power icon, Verdana/Tahoma, scalable fonts, run.sh fix**.

## Release v25 (PR #21) — 2026-11-26

- **Series Edit parity + cross-category TMDB search**.

## Release v24 (PR #20) — 2026-11-25

- **Default standalone scan to movies and series**.

## Release v23 (PR #19) — 2026-11-25

- **Add standalone library scanner with logging**.

## Release v22 (PR #18) — 2026-11-25

- **Fix Edit modal: TMDB search with year, URL/ID apply, name-only rename**.

## Release v21 (PR #17) — 2026-11-25

- **Remove Rename button from detail page; keep rename in Edit modal**.

## Release v20 (PR #16) — 2026-11-25

- **Detail view reorder, Edit modal, alignment fixes**.

## Release v19 (PR #15) — 2026-11-25

- **Fix button unicode escapes and search Clear button**.

## Release v18 (PR #14) — 2026-11-25

- **Better parsing, series hierarchy, movie sets, filters, UI/subtitle settings, counters**.

## Release v17 (PR #13) — 2026-11-24

- **TMDB trailers, cast photos, similar movies, taglines + resume playback**.

## Release v16 (PR #12) — 2026-11-23

- **Fullscreen mode for browser launch**.

## Release v15 (PR #11) — 2026-11-23

- **TMDB session ID, Google Images search, media_dirs cleanup**.

## Release v14 (PR #10) — 2026-11-23

- **Remove Musicals tab, add streaming favorites & TMDB watchlist**.

## Release v13 (PR #9) — 2026-11-23

- **PID file management fix**.

## Release v12 (PR #8) — 2026-11-23

- **Server controls combo box**.

## Release v11 (PR #7) — 2026-11-23

- **Update run.sh to match run.bat**.

## Release v10 (PR #6) — 2026-11-23

- **Fix run.bat taskkill block error**.

## Release v9 (PR #5) — 2026-11-23

- **Fix run.bat tasklist input redirection**.

## Release v8 (PR #4) — 2026-11-23

- **Fix run.bat timeout input redirection**.

## Release v7 (PR #3) — 2026-11-23

- **Fix run.bat auto-start**.

## Release v6 (PR #2) — 2026-11-23

- **Release v2: sort, split view, interactive scripts, kiosk mode, themes**.

---

Main features delivered across all releases:

- **Movies & Series Edit parity**: rename lives inside the Edit modal (`/api/series/rename`, `/api/series/apply_tmdb`), full TMDB art + metadata apply for series, Save & Close.
- **Cross-category TMDB search**: searches both movies and TV; year-filter fallback; Edit name/search decoupled; details & apply honor `media_type`.
- **Streaming TMDB lists**: local JSON lists (`data/tmdb_lists/`) with live API fallback, filters (search/genre/country/director/actor/year/sort), full detail rendering with backdrop/poster/trailer/cast.
- **Audio**: mini MP3 player with play/pause/volume, screensaver, persistence.
- **UI**: themes, fonts, scalable sizes, icon order, detail control order, server modal, no blur, lighter transparency, backdrop styling.

_Last release: v61 (PR #57), merged 2026-12-02._
