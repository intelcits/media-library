# Media Library (ML v1.0.0)

A lightweight, cross-platform **personal media center, streaming hub, P2P torrent streamer, and IPTV player** built with a strict **KISS** architecture: pure Python standard library backend (`http.server` + `sqlite3`), vanilla **HTML5 / CSS / JS** frontend, and **`ffplay` / `ffmpeg`** for native playback — with zero Node.js or heavy framework dependencies.

Designed and tested for **Windows 10/11** and **Ubuntu 20.04+**.

---

## Key Features

### 1. Local Media Library (Movies & Series)
- **Parallel Library Scanner:** Scans configured Movie and Series folders into SQLite (WAL mode) with automatic TMDB metadata, posters, backdrops, cast, ratings, and trailer links.
- **Native FFplay Playback:** Plays any video format (`.mkv`, `.mp4`, `.avi`, `.m4v`, `.webm`, `.ts`, etc.) via `ffplay` with live web remote controls (Play/Pause, Seek, Volume, Rewind/Forward, Resume Position, and customizable UTF-8 `.srt`/`.ass`/`.vtt` subtitles) plus an optional browser playback mode.
- **Series & Episode Management:** Groups TV episodes by series and season, with per-series and per-episode art/metadata editing (`✎ Edit` modal with TMDB search, direct TMDB URL/ID fetch, Google Images lookup, and frame capture).
- **8 Core UI Themes:** *Blockbuster Shelves*, *Walnut Library*, *Crystal Glass Shelves* (all 3 featuring smooth hover zoom, Movies grouped by genre, Series grouped by full country name, and an open DVD/Blu-Ray/VHS case detail view), *Cinema Showcase*, *CRT Terminal*, *TV Spotlight*, *Pulp Fiction*, and *Default Dark Red*, plus configurable font size/family, weather widget, mini MP3 player, and backdrop screensaver.

### 2. Streaming Hub (5 Sub-Tabs)
1. **Streams**
   - Smart search supporting movies, TV series, seasons, `S02E01` / `season N episode M` parsing, and IMDb IDs (`tt...`).
   - On-demand **TV Explorer** (`Episodes`) to browse seasons and launch full shows, seasons, or individual episodes with optional `.vtt` subtitles.
   - **7 Configurable Embed Providers:** `vidsrc.to`, `vidsrc.sh`, `yapgrid.com`, `vidlink.pro`, `embedwave.cc`, `autoembed.co`, and `2embed.cc` (all base URLs editable in **Settings**).
   - **Ad & Tracker Protection:** `noopener,noreferrer` tab isolation and **Safe Sandbox** iframe mode (`sandbox` without `allow-popups` or `allow-top-navigation`, plus `referrerpolicy="no-referrer"`).
   - **Latest Releases (VidSrc API):** Live *Latest Movies*, *Latest TV Shows*, and *Latest Episodes* feeds with pagination, quality badges, and TMDB poster enrichment.
2. **P2P & Torrents**
   - Completely independent torrent-native catalog: **Cinemeta** (*Top Movies* & *Top TV Shows*) and **EZTV** (*Latest Episodes*).
   - Multi-source torrent/magnet search across **Torrentio**, **MediaFusion**, and **YTS** (`https://ww9.yts-official.to`, editable in Settings).
   - **On-the-fly Streaming (`libtorrent`):** When `libtorrent` is installed, downloads pieces sequentially (`set_sequential_download(True)`) and serves them via an internal HTTP `Range` (`206 Partial Content`) endpoint directly to **`ffplay`** or the inline HTML5 **`<video>`** player (with on-the-fly `ffmpeg` H.264/AAC transcoding via `/api/streaming/p2p/web_stream` so MKV/HEVC torrents play both video and audio in browsers) — starting playback on partial downloads with 1-click **▶ Quick Play**, live progress, upload/download speed, seeds/peers, inline Play/Pause/-30s/+30s/Stop controls, and **multi-subtitle download & live switcher** (up to 5 Spanish Latin / Spanish / English fallback candidates via OpenSubtitles v3).
   - **Quality Filter, TV Seasons, Independent P2P Wishlist & Cache Manager:** Filter torrents by `4K`, `1080p`, `720p`, or `SD`; browse TV Shows by Season and Episode; save matches to a dedicated **My P2P Wishlist** (`p2p_favorites` table); track `✓ Downloaded` torrents; and monitor/clean active sharing torrents, cached videos, and subtitles (`Clean Subtitles`, `Clean Inactive Files`, `Stop All & Clean All`).
3. **IPTV**
   - Built-in live TV from **[Free-TV/IPTV](https://github.com/Free-TV/IPTV)** and **[iptv-org/iptv](https://github.com/iptv-org/iptv)** (filterable by Country, Category, Language, or All SFW), plus custom `.m3u` / `.m3u8` playlist management.
   - Channel search, group filter, channel logos, and playback via **`ffplay`** (all streams) or **Browser HLS** (`hls.js` / native `<video>`).
4. **TMDB Lists**
   - Local snapshots (`data/tmdb_lists/`) for *Watchlist*, *Argentina movies*, *International movies*, and *Series & TV Shows* with genre/country/director/actor/year filters and split-pane detail view.
5. **FMHY & Recommended Sites**
   - Cached streaming directory synced from the FMHY wiki plus user-managed custom recommended sites.

---

## Installation & Setup

### Prerequisites
- **Python 3.10+**
- **FFmpeg / FFplay** on `PATH` (or configured in **Settings**)
- Python `requests` (`pip install requests`)
- *(Optional, for on-the-fly P2P streaming)* **`libtorrent`**

### Ubuntu 20.04+
```bash
sudo apt update
sudo apt install -y python3 python3-requests ffmpeg python3-libtorrent

# Start Media Library
chmod +x run.sh
./run.sh start
```

### Windows 10 / 11
1. Install **Python 3.10+** (with `py` launcher) and **FFmpeg** (ensure `ffplay.exe` and `ffprobe.exe` are on `PATH`, or set their paths in **Settings**).
2. Install Python dependencies in PowerShell:
   ```powershell
   py -3 -m pip install requests libtorrent
   ```
   *(If `libtorrent` wheels are unavailable for your Python version, P2P search, magnets, and `✓ Downloaded` tracking still work normally with any external torrent client.)*
3. Start Media Library:
   ```cmd
   run.bat start
   ```

> **Note on `libtorrent`:** Without `libtorrent`, MediaLibrary runs normally; in the **P2P & Torrents** tab you can still search, copy/open `🧲 Magnet` links (e.g. in qBittorrent with *Sequential download* enabled), and track favorites/downloads. With `libtorrent` installed, **▶ Stream (ffplay)** and **▶ Browser** appear automatically for instant sequential playback.

---

## Configuration & Directory Layout

All runtime data is stored cleanly under `config/` and `data/`:

```text
media-library/
├── media_library.py          # Backend HTTP server, SQLite DB, scanners, P2P & IPTV engines
├── scan_movies.py            # Standalone CLI library scanner
├── update_tmdb_lists.py      # Standalone TMDB lists updater
├── run.bat / run.sh          # Cross-platform service launchers (start | stop | restart)
├── config/
│   └── media_library.conf.json   # Host, port, folders, TMDB keys, provider base URLs, IPTV lists
├── data/
│   ├── medialibrary.db       # SQLite database (movies, series, favorites, sites, resume state)
│   ├── cache/                # Thumbnails, VTT subtitles, TMDB cache
│   ├── p2p_cache/            # Temporary sequential torrent buffer (libtorrent)
│   ├── tmdb_lists/           # Local TMDB list snapshots
│   ├── logs/                 # Server logs
│   └── run/                  # PID file
└── static/
    ├── index.html            # Single-page UI
    ├── app.js                # Frontend application logic
    ├── style.css             # Core styles & cockpit annunciator controls
    ├── theme-*.css           # Theme stylesheets
    └── img/                  # UI icons and theme backgrounds
```

Open **Settings** (gear icon in the top bar) to configure:
- **Appearance & Subtitles:** Theme, font size/family, kiosk/fullscreen mode, subtitle size/color.
- **Server, TMDB & Music:** Host/port, seek skip seconds, TMDB API key & Session ID, MP3 folder, screensaver timeout.
- **Streaming Providers (Base URLs):** Editable URLs for `VidSrc.to`, `VidSrc.sh`, `YapGrid`, `VidLink`, `EmbedWave`, `AutoEmbed`, `2Embed`, `Torrentio`, `MediaFusion`, and `YTS`.
- **Library Folders:** Built-in filesystem browser to add/remove Movie, Series, and Music directories.

---

## Release & Rollback Workflow

Releases follow `release-vNN` branches merged into `main`. To roll back to `main` at any time:
```bash
git checkout main
```
And restart the service (`./run.sh restart` on Ubuntu or `run.bat restart` on Windows).
