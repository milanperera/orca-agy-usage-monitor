# AGY Usage Monitor (Orca Plugin)

A zero-dependency local **Antigravity (AGY) usage monitor plugin** for [Orca](https://github.com/stablyai/orca), with built-in **English (default)** and **Simplified Chinese (`zh-CN`)** internationalization (i18n).

> Forked and localized from upstream [`520Kurumi/orca-agy-usage-monitor`](https://github.com/520Kurumi/orca-agy-usage-monitor). All original architecture, SQLite/Protobuf scanning, and UI credit belong to [520Kurumi](https://github.com/520Kurumi).

## Why This Plugin?

When Orca launches Antigravity sessions, it isolates each session into a dedicated slot directory via `--app-data-dir`:

- **macOS**: `~/Library/Application Support/orca/agy-sessions/<hash>/conversations/*.db`
- **Windows**: `%APPDATA%\orca\agy-sessions\<hash>\conversations\*.db`
- **Linux**: `~/.config/orca/agy-sessions/<hash>\conversations\*.db`

Standard scanners only inspect `~/.gemini/antigravity-cli` and `~/.gemini/antigravity`, missing Orca's isolated Antigravity sessions.

This plugin uses Orca's built-in `node:sqlite` in **read-only mode** to scan all isolated Orca slot directories (alongside default Antigravity CLI, Antigravity IDE, and any custom directories), decoding `gen_metadata` and `steps` Protobuf blobs directly—**without modifying Orca launch flags, symlinking directories, or interfering with concurrent SQLite locks**.

## Features & Tracked Metrics

Covers all 13 request columns, live KPI summaries, and trend charts:

| Column | Description & Data Source |
| --- | --- |
| **Time** | Request creation timestamp from `steps.metadata` (millisecond precision) |
| **Agent** | Distinguishes `Antigravity (Orca)` (with short slot hash), `Antigravity CLI`, `Antigravity IDE`, and `Antigravity (Custom)` |
| **Requested Model** | Display model name from `gen_metadata` (e.g. `Gemini 4 Neon (High)`, `Claude Opus 5.5 (High)`) |
| **Provider · Account** | Reads logged-in account from slot logs (`log/acp-server-*.log` `applyAuthResult`) with fallback to Antigravity IDE `app_storage.json`; distinguishes `Antigravity`, `Antigravity (Vertex)`, and `Antigravity Enterprise` |
| **Actual Model** | Backend model ID from `gen_metadata` (e.g. `gemini-4-neon`, `claude-opus-5-5-high`) |
| **Input** | Total input tokens (hover or expand a row for uncached input, cache read, and cache write breakdown) |
| **Output** | Total output tokens (hover or expand a row for thinking vs. text token breakdown) |
| **Cache Hit** | `cacheRead / (uncachedInput + cacheRead + cacheWrite)` percentage |
| **Cost** | Local estimated USD cost using built-in reference rates or user-defined `customPricing` |
| **TTFT** | Native nanosecond-precision time-to-first-token from `gen_metadata` (≤10s green, 10–30s amber, >30s red) |
| **Duration** | Total request duration (`TTFT + streaming duration`) |
| **Speed** | Output speed in `tok/s` (with spike protection for short buffered bursts) |
| **Status** | `Success` / `Failed` (expand to view raw error details) / `Cancelled` / `In Progress` |

Additional highlights:
- **Internationalization (i18n)**: Supports **English** (default), **Simplified Chinese (`zh-CN`)**, and **Auto (System / Browser)** detection. Switch languages directly from the panel toolbar, the panel Settings dialog, or Orca's plugin settings—updating the panel UI, `<html lang>`, status bar, tooltips, source labels, and CSV export headers together.
- **Live Status Bar**: Displays the latest model, output speed, TTFT/total latency, cache hit rate, and optional daily estimated cost. Click to open the panel.
- **Dual Views & Customizable Columns**: Switch between the full 13-column horizontal **Table** view and a sidebar-friendly **Compact** view. Use **Columns** to reorder (drag-and-drop or ↑/↓) and show/hide fields independently for both views, or drag table headers directly. Preferences persist automatically.
- **Trends & Multi-Filter Search**: Filter by time range (`Today` / `7D` / `30D` / `All`), source, model, status, or free-text search, paired with a stacked per-model trend chart (Tokens / Cost / Requests).
- **One-Click CSV Export**: UTF-8 with BOM for clean Excel compatibility on Windows, macOS, and Linux, with localized column headers.

## Installation

This plugin is **zero-dependency pure JS/ESM + HTML/CSS**—no `npm install` or build step required.

### Option 1: Install via Orca CLI from GitHub (Recommended)

```bash
orca plugin install milanperera/orca-agy-usage-monitor
```

### Option 2: Install from a Local Folder in Orca

1. Clone this repository.
2. Open Orca → **Settings → Plugins** (ensure the plugin system is enabled).
3. Choose **Install from local folder** and select the repository directory containing `orca-plugin.json`.
4. Enable and approve the plugin (requires only `settings:own` and `storage:own`).

### Option 3: Local CLI Install / Development Mode

macOS / Linux:

```bash
# Install local checkout
orca plugin install "/path/to/orca-agy-usage-monitor" --approve

# Or load in dev mode and open the panel
orca plugin dev load "/path/to/orca-agy-usage-monitor"
orca plugin open local.agy-usage-monitor --panel monitor
```

Windows (PowerShell):

```powershell
orca plugin install "C:\path\to\orca-agy-usage-monitor" --approve
```

## Plugin Settings

Configure via Orca → **Settings → Plugins → AGY Usage Monitor** or the **Settings** button inside the panel:

| Setting | Default | Description |
| --- | --- | --- |
| `language` | `"en"` | Display language: `"en"` (English), `"zh-CN"` (Simplified Chinese), or `"auto"` (System / Browser with `en` fallback) |
| `statusInterval` | `10` | Background polling interval in seconds (`5`, `10`, `20`, `30`) |
| `statusShowSpeed` | `true` | Show output speed in the status bar |
| `statusShowLatency` | `true` | Show TTFT & total latency in the status bar |
| `statusShowCacheHit` | `true` | Show cache hit rate in the status bar |
| `statusShowCost` | `false` | Show today's estimated cost in the status bar |
| `scanOrcaSessions` | `true` | Scan Orca isolated session directories (`agy-sessions`) |
| `scanDefaultCli` | `true` | Scan default Antigravity CLI directory (`~/.gemini/antigravity-cli`) |
| `scanDesktopApp` | `true` | Scan Antigravity IDE directory (`~/.gemini/antigravity`) |
| `extraScanDirs` | `""` | Additional directories to scan (one path per line) |
| `customPricing` | `"{}"` | JSON map overriding USD per 1M token rates per model |

## Project Structure

```text
orca-agy-usage-monitor/
├── orca-plugin.json       # Plugin manifest (worker, HTML panel, status bar, settings)
├── runtime/
│   ├── i18n.js            # Zero-dependency i18n module (en & zh-CN) for Node ESM and panel webview
│   ├── worker.mjs         # Background worker (polling, status bar updates, panel RPC, export)
│   ├── scanner.mjs        # Cross-platform discovery, read-only incremental SQLite scan, dedupe & aggregation
│   ├── protobuf.mjs       # Zero-dependency Protobuf decoder (gen_metadata / steps / error_details)
│   ├── pricing.mjs        # Reference model pricing table, cache hit rate & output speed calculations
│   ├── panel.html         # Orca theme-aware 13-column usage panel
│   └── panel.js           # Panel UI, charts, filters, column config, and i18n rendering
├── test/
│   └── scanner.test.mjs   # Unit tests (scanner, protobuf, pricing, and i18n)
├── LICENSE                # MIT License
└── README.md              # Documentation
```

## Running Tests

```bash
node --test test/scanner.test.mjs
```

## License

MIT — see [LICENSE](LICENSE). Upstream original by [520Kurumi](https://github.com/520Kurumi/orca-agy-usage-monitor).
