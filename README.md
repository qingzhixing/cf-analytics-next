# Codeforces Analytics Next 📊

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Fork of Codeforces Analytics (Pro Max)](https://img.shields.io/badge/fork-Codeforces%20Analytics%20%28Pro%20Max%29-yellow.svg)](https://github.com/tongwentao/codeforces-analytics-extension)
[![Maintained by qingzhixing](https://img.shields.io/badge/maintained%20by-qingzhixing-blue.svg)](https://github.com/qingzhixing)
[![Manifest Version](https://img.shields.io/badge/Manifest-V3-success.svg)](manifest.json)
[![Platform](https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Firefox-blue.svg)](#installation--local-development)

An intuitive, powerful browser extension for Chrome, Edge, and Firefox that enriches Codeforces profile pages with multi-dimensional data visualizations, problem-solving analytics, and one-click high-resolution image export.

This project, **Codeforces Analytics Next**, is an independent fork of the archived **Codeforces Analytics (Pro Max)** extension by Wentao Tong. It is maintained by qingzhixing and adds Firefox support and the flat colorful dashboard while keeping the original Chrome/Edge functionality.

![Banner](assets/banner.png)

---

## 🧩 Fork Status

> **Codeforces Analytics Next** is an independent fork of **Codeforces Analytics (Pro Max)**, originally created by [Wentao Tong](https://github.com/tongwentao) and released under the MIT License. The upstream repository ([tongwentao/codeforces-analytics-extension](https://github.com/tongwentao/codeforces-analytics-extension)) is archived and unmaintained. This fork is maintained independently by [qingzhixing](https://github.com/qingzhixing) at [qingzhixing/cf-analytics-next](https://github.com/qingzhixing/cf-analytics-next) and is not affiliated with or endorsed by the original author.
>
> The fork keeps the original MIT copyright notice, uses the independent add-on ID `cf-analytics-next@qingzhixing.dev`, and adds Firefox 140+ support, a KPI header and a single responsive widget dashboard, period-growth and contest-ability charts with global time slicing, MLE-estimated performance and simulated rating trajectories, a widget library and drag-and-drop layout editor with width presets, remembered widget layout and chart selections with single-card redraws that preserve the page scroll position, a flat colorful dashboard style, automatic dark mode with an override, right-side scrollable legends, a combined language usage and average-difficulty chart, all-tag bar/pie tags and weakness charts with fixed scales, Markdown study data export with a selectable report language, a local cache with incremental updates, and symmetric top/bottom spacing on chart cards. Release materials cover Firefox AMO, Chrome Web Store, and Microsoft Edge Add-ons. The current manifest version is v1.3.0. The `v1.2.0-rc.1` tag ships an earlier post-v1.1.0 three-tab dashboard build as a GitHub prerelease only; the `v1.2.0-rc.2` tag ships the lean single-page widget dashboard with a live-preview widget library, layout editor, equal-height rows, split growth and attempts/participant widgets, offline widget gallery, pie Other breakdown, and timeline hover; the `v1.2.0-rc.3` tag adds the internal module split and the offline gallery reset-layout status fix without changing widget behavior; the `v1.2.0-rc.4` tag sets the maintainer's Firefox eight-widget layout as the default and is a GitHub prerelease only; the stable `v1.2.0` tag was released on 2026-12-19 with the same eight-widget default, submitted listed version 6888169 to AMO (pending review), and has a formal GitHub Release. The `v1.3.0-rc.1` tag is the first GitHub prerelease for the study data export (manifest `1.3.0`), `v1.3.0-rc.2` adds the maintainer's Firefox nine-widget default layout and keeps the default UI language English, `v1.3.0-rc.3` adds the toolbar-popup settings center backed by extension local storage and renders high-resolution PNG exports on an offscreen stage, and `v1.3.0-rc.4` (GitHub prerelease) limits the popup to language and theme, writes popup changes immediately in a single save, restores the missing popup title/footer strings, fixes Chinese synchronization on open profile pages, adds an in-page Settings dialog for language and theme while keeping the popup settings, switches the interface to flat sharp corners with per-stat KPI colors, enlarges the eight KPI cards into a two-row, four-column grid on desktop (two columns below 800px), and adds persisted Series toggles for the Average/Max Rating lines in the Problem Rating Trend widget; widget layout editing remains in the page header's Edit layout mode. The stable `v1.3.0` tag publishes the same build on 2026-12-20 as a formal GitHub Release; AMO submission and privacy-policy sync are skipped via `SKIP_AMO_SUBMIT=true` while AMO listed version 6888169 (v1.2.0) is pending review. Earlier stable tags and AMO versions remain unchanged. Release candidates use `vX.Y.Z-rc.N` tags that publish GitHub prereleases only and never submit to any store, while stable tags such as `v1.3.0` normally submit to AMO unless `SKIP_AMO_SUBMIT=true`. Store links will be added here after the first listings are approved.

---

## ✨ Features

- **Cross-Browser Support**: One Manifest V3 codebase runs on Chrome, Edge, and Firefox 140+.
- **Lean Single-Dashboard & KPI Header**: Eight KPI cards (total submissions, solved problems, contests, highest rating, average solved difficulty, AC rate, max streak, and points) sit above one responsive widget dashboard in a two-row, four-column grid on desktop (two columns below 800px), with taller cards and larger labels and values; each card is color-coded by stat with a matching left border and value. The default layout shows nine commonly used widgets — solved-by-rating bar, tags bar, solved & submissions trend, problem rating trend, performance scatter, memory scatter, weakness bar, unsolved problems, and cumulative solved — while all other widgets stay in the widget library. Changing a card control redraws only that card while keeping the page scroll position.
- **Settings (Popup and Page Header)**: Configure UI language (English or Simplified Chinese) and theme (Auto / Light / Dark) from the toolbar popup or the profile page's Settings dialog. Changes save automatically to extension local storage (`chrome.storage.local` / `browser.storage.local`, never synced) in a single immediate write and already-open Codeforces profile pages redraw immediately; existing `localStorage` settings migrate on first run. Dashboard widget layout editing stays in the page header's Edit layout mode (reorder, width presets 1/3, 1/2, 2/3, full, hide, add from the widget library, reset to default). The page header keeps the Edit layout, Settings, Share PNG, and Export data buttons.
- **Periodic Growth Widgets & Global Time Slicing**:
  - Four independent growth widgets split by metric family: Solved & Submissions Trend (solved-count bars with a muted submissions line on the same count axis), Problem Rating Trend (average and max problem rating lines; Series chips and a clickable legend hide or show each line independently, and the choice persists in settings and reloads, with hidden lines omitted from tooltips), AC Rate Trend (single line on a right-hand 0–100% axis), and Contest Activity (contest volume bars). The default dashboard shows only Solved & Submissions Trend; the other three are available from the widget library. All share the 14-day (Monday-anchored biweekly), month, or quarter granularity chips inside each card, with gap markers between non-contiguous periods and period-over-period tooltips/drawer deltas for the metrics each widget displays. Changing granularity redraws all growth and cumulative widgets.
  - Contest ability chart with four views (max solved rating with Top-2 average, solve time by difficulty tier (`<=1100`, `1200-1499`, `1500-1799`, `>=1800`), one-shot rate with average penalty attempts, and live versus upsolve counts); its mode, granularity, and metric controls sit inside the card.
  - Click a period for a drill-down drawer of solved problems and metrics, or brush multiple periods to set a global time filter (with a banner and reset button). The filter re-scopes the dashboard distributions while KPI and periodic growth/contest-ability views stay global.
- **Contest Trajectory & Performance MLE**:
  - Rating trajectory combining official rating (solid green line), simulated VP/all rating (dashed red line), and official/VP/unrated performance markers; its Contest/VP/All mode control sits inside the chart card. Hovering anywhere along the timeline shows the nearest session's contest, date, participant type, official rating change, estimated performance, simulated rating, rank, and replay hint, including simulated-only VP points.
  - Estimated performance uses the MLE model (at least three rated problems; binary search over 400–4200, time/penalty adjustment) and a performance resolver with an asynchronous hook reserved for future Clist enrichment. Simulated ratings use an independent EMA for VPs (K = 0.35 for the first five, then 0.20), anchor to official new ratings, and use K = 0.22 in gaps after an official contest.
  - Click a contest for a replay drawer showing live solves with time/attempts, problems upsolved after the contest, and wrong attempts on unsolved problems. Gym contests (`contestId >= 100000`) skip MLE; duplicate VPs are split by `startTimeSeconds`; official 0-AC and `OUT_OF_COMPETITION` / Unrated records are supported.
- **Visual Analytics Widgets**:
  - Each chart or view is an independent widget: four growth widgets (solved & submissions, problem rating, AC rate, contest activity), rating distribution (bar/pie), tags (bar/pie), weakness (bar/pie), contest trajectory, cumulative solved, combined language usage and average difficulty, verdicts (pie/horizontal/vertical), solve speed, attempts per solved problem and participant types (each pie/horizontal/vertical), error diagnosis, runtime/memory scatters whose X-axis titles sit centered under the axis, whose ticks are evenly spaced from zero at a density that follows the card width (a dashed gridline at every tick, labels never overlapping), and whose labels are locked to one unit per axis (seconds for solve time, KB or MiB for memory, with tooltips using the same units), time of day, and unsolved problems. Multiple views of the same distribution can coexist. Edit layout mode supports drag-to-reorder, width presets (1/3, 1/2, 2/3, full), hiding cards, adding from the widget library, and resetting to the nine-widget default; below 800px cards stack full width. Cards sharing a dashboard row equalize to the tallest intrinsic height, and the widget library opens a large preview grid showing every widget with a live miniature chart before it is added.
  - The language chart combines solved volume bars with an average-difficulty line on a second Y axis. Verdicts, solve speed, attempts per solved problem, participant types, and error diagnosis each provide separate horizontal bar, pie, and vertical bar widgets; attempts and participant-type distributions are independent widgets and are no longer combined in one card. The cumulative solved chart follows the selected period granularity; selecting a point sets that period as the global time slice.
  - Tag and weakness bar widgets show all tags in scrollable horizontal bar charts with fixed left label columns, fixed global axes while scrolling, a Show all/Collapse toggle that disables scrolling and grows the card to fit every row, and a fixed 36px bottom margin that keeps the horizontal axis tick labels visible. Their pie widgets keep the top 8 slices, then merge only the smallest tail slices while the resulting Other stays at or below 5% of the total; at least two tail slices must fit under the cap or the sorted list is shown unchanged, always with full legends; a merged Other slice expands into indented, muted breakdown rows directly after Other on the right-side legend, using the same value formatter (weighted tries/solved for weakness). Weakness focuses on the weakest tags by average tries on a 1-based scale, excludes first-try AC problems, filters too-small samples dynamically, shows solved counts beside each bar, tooltip breakdown (total/extra attempts), an eligible-tags overall-average reference line, and weighted average-try multipliers in pie view (the Other slice aggregates tries/solved across merged tags).
  - 33 independently configurable widgets in total (9 visible by default), all powered by Apache ECharts.
- **Offline Widget Gallery**: Open [`dev/widget-gallery.html`](dev/widget-gallery.html) directly (no server, extension load, or network) to inspect every one of the 33 widgets and the widget library with bundled synthetic data (919 submissions, 410 solved problems, 16 rating buckets, 14 tags, contests, and virtual-participation sessions). The page loads the same scripts, themes, and interaction code as the extension and provides top-bar controls to show all widgets or restore the 9-widget default layout, and exercises the Rating & Performance timeline hover and the pie Other breakdown rows.
- **Data Sources & Rules**: Calls only the public Codeforces APIs `user.status`, `user.rating`, `problemset.problems`, and `contest.list?gym=false`. First ACs are globally deduplicated; unrated problems count as solved but do not affect average difficulty; pending submissions (`TESTING` / `IN_QUEUE`) are never counted as wrong attempts or unsolved problems; totals in the current period are not marked red as a decrease.
- **Local Cache & Incremental Updates**: Caches normalized public submissions, derived analytics, and rating history per handle in the page's IndexedDB database `cf-analytics-next-cache` (`profiles` store, up to five handles), plus problem metadata and the contest list in the `datasets` store (TTL refresh). Revisits render cached charts immediately, check only the latest API page and rating changes, and recompute analytics/charts only when data changed; a failed refresh keeps the cached dashboard visible.
- **Non-blocking Loading UX**: No full-screen loading modal. While fetching, each enabled chart shows a titled placeholder and a slim status/progress row below the dashboard header, with up-to-date and refresh-failure states.
- **Layout & Card Spacing**: The dashboard renders in the original `#pageContent` column (restored after v1.1.0-rc.1 feedback), keeping the familiar Codeforces page width. Chart and placeholder cards use equal `2em` top and bottom padding, so legends keep clear space above the bottom border.
- **Streaks, Pending Submissions & KPI Definitions**: Max Streak counts consecutive calendar days with at least one submission; Points sums Codeforces `problem.points` of first-AC problems that provide points (not a rating conversion). Pending submissions still appear in the verdict breakdown.
- **High-Resolution Export**: Export the whole dashboard into one long image with one click. The exporter builds an offscreen 1200px-wide stage with the same styles, filter banner hidden, chart controls, and edit-mode controls omitted, and renders the current widget layout there without rebuilding or flashing the visible dashboard; it waits for ECharts animations to finish, disables the export button and sets `aria-busy` while working, and restores the button and removes the stage on success or failure. The PNG includes every visible widget with the current language, view variants, widths, and expand/collapse states; files are named `Codeforces_Analytics_Next_<handle>.png`.
- **Study Data Export (Markdown Data Report)**: A header **Export data** button opens a local-only dialog that builds a single Markdown study report for you to copy or download and hand to your own AI chat; the extension itself never uploads data, calls an AI service, or includes source code. Choose a period (last 7/14/30/60/90 days, a specific month/quarter/year, all history, or a custom date range whose end date is no later than today), a granularity (Auto, None, daily, biweekly, monthly, quarterly, or yearly; Auto uses daily for up to 14 days, biweekly for up to 31, monthly for up to 366, quarterly for up to 1,826, and yearly beyond that). The report includes scope and caveats, a capability overview for the selected period, previous period, and all-time baseline, optional period statistics segmented by the chosen granularity (first/last partial segments; at most 366 segments), difficulty and efficiency, verdict/error diagnosis, tag performance, languages and habits, contests and VP, and optional problem-level CSVs for first-AC and attempted-but-unsolved problems plus a session table; details can be turned off for a summary-only report. First ACs and unsolved problems are evaluated across the full history as of the selected cutoff, so failed attempts before the period and later solves are handled correctly; pending submissions are excluded from valid counts and wrong attempts. Report text follows the selected report language independently of the UI (English by default, or Simplified Chinese), while tags, verdicts, and CSV headers stay in English.
- **Flat Colorful Style**: Material Design 400 flat colors with left-aligned bold titles and right-side scrollable legends showing values (`name : value`) on pie charts, with indented breakdown rows under a merged Other; pie slices and legend swatches follow the palette's hue order, with flat solid fills and no gradient fills, glows, or blurred glass. Pie charts keep the top 8 slices and merge only the smallest tail slices into a final Other slice while Other stays at or below 5% of the total (no Other is forced when fewer than two tail slices fit); slices use 2px theme-background separators and right-side legend swatches are borderless. Panels and buttons use flat sharp zero-radius corners with no blurred shadows, and KPI cards carry per-stat accent colors.
- **Dark Mode**: Optionally follows the browser/OS `prefers-color-scheme` setting automatically, with a persistent Auto / Light / Dark override in the toolbar popup or the page-header Settings dialog; exported PNGs match the active theme.
- **Interactive Charts**: Responsive chart interactions, axis-wide timeline tooltips (including simulated-only VP points), pie-legend Other breakdowns, drill-down drawers, brush selection, independently toggleable Average/Max Rating lines in the Problem Rating Trend widget, and ECharts-powered rendering.
- **Bilingual Localization**: Native support for both English (`en`) and Simplified Chinese (`zh_CN`), selectable in the toolbar popup or the page-header Settings dialog and remembered across reloads.
- **Zero Configuration**: Built with pure vanilla JavaScript and Manifest V3 — no build steps required. Node.js is only needed for the optional tests, lint, and release helper scripts; the GitHub Actions release workflow runs them when a tag is pushed.

---

## 📸 Preview

![Preview](assets/screenshot.png)

---

## 🚀 Installation & Local Development

No build steps are required. Load and run the extension directly from this repository.

1. **Clone this repository**:
   ```bash
   git clone https://github.com/qingzhixing/cf-analytics-next.git
   cd cf-analytics-next
   ```

2. **Chrome / Edge**:
   - Open `chrome://extensions` (or `edge://extensions`).
   - Enable **Developer mode**.
   - Click **Load unpacked** and select the repository root folder.
   - Published store builds for these browsers start this fork's independent release line at **1.1.0** (the first public tag was v1.0.0, but neither Chrome Web Store nor Edge has been published yet); the first store listings should use the latest stable **1.3.3** (released on 2026-12-21 as a formal GitHub Release, replacing v1.3.1 and v1.3.0; AMO submission is skipped while the v1.2.0 listing 6888169 is pending review; release candidates such as v1.2.0-rc.1, v1.2.0-rc.2, v1.2.0-rc.3, v1.2.0-rc.4, v1.3.0-rc.1, v1.3.0-rc.2, v1.3.0-rc.3, and v1.3.0-rc.4 must not be uploaded). The first Chrome Web Store and Microsoft Edge Add-ons listings are created manually; see the [Chrome/Edge release guide](docs/chrome-edge-release.md). The original author's Chrome Web Store listing belongs to the upstream project and is not updated by this fork.

3. **Firefox (temporary load, no signing needed)**:
   - Open `about:debugging#/runtime/this-firefox`.
   - Click **Load Temporary Add-on…**.
   - Select `manifest.json` in the repository root.
   - After editing files, click **Reload** on the extension card in `about:debugging`.
   - A permanent install requires Mozilla signing through addons.mozilla.org. The repository includes a tag-triggered release workflow: stable `vX.Y.Z` tags submit to AMO unless the repository variable `SKIP_AMO_SUBMIT=true` is set (the `v1.3.0` and `v1.3.1` releases and `v1.3.2` releases skipped AMO and only created formal GitHub Releases), while release candidate `vX.Y.Z-rc.N` tags only build assets and create a GitHub prerelease (no store uploads). See the [AMO release guide](docs/amo-release.md).

4. **Test it on Codeforces**:
   Visit any user profile on Codeforces (e.g., `https://codeforces.com/profile/tourist` or your own handle) to see the analytics dashboard automatically loaded.

5. **Export study data for AI analysis**:
   With the dashboard loaded, click **Export data** in the dashboard header. Choose the period, granularity, report language, and whether to include problem and contest details, check the preview, then click **Copy** or **Download**. The Markdown file is generated entirely in the browser and carries the data and definitions, overview and period statistics, tag/language/habit and contest sections, and optional CSVs; paste or upload it to your own AI chat yourself. The extension never sends this data anywhere and never calls an AI service.

6. **Test every widget offline**:
   Open [`dev/widget-gallery.html`](dev/widget-gallery.html) directly in Chrome, Edge, or Firefox. No server, extension installation, or network access is needed: the page loads the real `content.js` and shared scripts with bundled synthetic data and renders all 33 widgets. Use the top-bar controls to switch between all widgets and the default nine-widget layout, and open the widget library from the gallery dashboard to check every preview.

### Optional checks

```bash
node --test tests/*.test.mjs
node --check content.js && node --check popup.js
for file in src/*.js scripts/*.mjs dev/*.js; do node --check "$file"; done
npx --yes web-ext lint --source-dir .
node scripts/amo-sync-policy.mjs --dry-run
node scripts/e2e-gallery.mjs
```

`scripts/e2e-gallery.mjs` is the browser regression: it launches headless Chrome/Edge (set `CHROME_PATH` when the browser is elsewhere, `E2E_CHROME_ARGS=--no-sandbox` inside containers), opens the offline widget gallery over `file://`, and drives real DOM - 33 widgets and their canvases, the settings dialog and its saved theme/language, the widget library, the growth-series chips, and the data export preview plus a real `.md` download - while failing on any console or runtime error. It needs no npm dependencies and exits with code 2 when no browser is installed, so CI runs it in its own job (`.github/workflows/tests.yml`) next to the unit suite.

Node.js 18+ is required for the built-in test runner. The suite covers analytics aggregation, calendar-day streaks and pending-submission handling, IndexedDB cache normalization/merge helpers, schema-2 ratings and dataset cache helpers, period buckets and global time slicing, MLE performance/simulated ratings/resolver, contest session grouping/replay/ability buckets, chart catalog/ordering and weakness-chart structure, pie tail merging with the 5% Other cap and Other breakdown entries (`tests/pie-merge.test.mjs`), shared i18n dictionaries and text helpers, formatting/URL/rating/delta helpers, chart entry builders, and widget library preview options (`tests/i18n.test.mjs`, `tests/format.test.mjs`, `tests/chart-axis.test.mjs`, `tests/growth-rating-series.test.mjs`, `tests/modals.test.mjs`, `tests/library-modal-a11y.test.mjs`, `tests/api-retry.test.mjs`, `tests/chart-entries.test.mjs`, `tests/widget-previews.test.mjs`), offline all-widget gallery script order and synthetic dataset coverage (`tests/gallery.test.mjs`), dashboard UX interactions (lean widget layout, library and edit mode, split view widgets, fixed label columns, horizontal-axis margins, expand/collapse, period deltas, first-try-excluded weakness, whole-timeline trajectory hover, pie Other breakdown legend rows, and offscreen export layout), extension-local settings storage and legacy migration (`tests/settings.test.mjs`), popup/page settings and live sync (`tests/firefox-port.test.mjs`), flat theme tokens, KPI per-stat colors, and dark-mode wiring (`tests/theme.test.mjs`), dashboard containers and symmetric chart-card padding, download helpers, Firefox portability (manifest metadata, popup namespace fallback, html2canvas patch, Blob export), and release readiness (SemVer/release notes, AMO metadata and privacy policy, stable/RC workflow steps, JWT token shape, vendor checksums, the reproducible html2canvas patch, branding/export filenames, fork attribution, and multi-store release materials), Codeforces API retry/backoff, minute-vs-day call limits, the two-minute profile cache window, and the localized failure messages (`tests/api-retry.test.mjs`), and study data export (period and previous-period resolution, calendar/bucket granularity segments, full-history first-AC/unsolved semantics, capability/contest/language/habit models, Markdown/CSV rendering, filenames, localized labels, prompt-free reports, report-language selection, and static UI wiring) (`tests/data-export.test.mjs`). The current suite passes 191 tests (the v1.0.0 baseline was 31; the v1.1.0 tag baseline was 43); `web-ext lint` reports 0 errors, 0 notices, and 19 warnings (the Firefox-for-Android minimum-version notice, 17 `UNSAFE_VAR_ASSIGNMENT` warnings from local templates/vendor code, and ECharts' `DANGEROUS_EVAL` branch).

---

## 📁 Project Structure

```text
cf-analytics-next/
├── manifest.json         # Cross-browser Extension Manifest V3 configuration (version source of truth)
├── content.js            # Main content script (API data, cache/catalog, single-dashboard ECharts widget layout)
├── src/                  # Shared, testable modules loaded before content.js
│   ├── analytics.js      # Submission aggregation, streaks, tags, and unsolved problems
│   ├── cache.js          # IndexedDB profile/dataset cache (schema 2), rating/submission helpers
│   ├── periods.js        # 14d/month/quarter buckets, cumulative series, time-range filtering
│   ├── data-export.js    # Study-data period ranges, granularity segments, and Markdown/CSV report (CFDataExport)
│   ├── mle.js            # MLE performance estimates, simulated ratings, Clist resolver hook
│   ├── contest.js        # Contest/VP session grouping, replay, ability buckets
│   ├── pie-merge.js      # Pie tail merging: keep top 8, merge smallest tail into Other capped at 5%
│   ├── i18n.js           # Bilingual dictionaries and text, participant-type, granularity helpers (CFI18n)
│   ├── format.js         # Date, clock, relative time, URL, rating badge, problem row, delta helpers (CFText)
│   ├── chart-entries.js  # Shared chart entry builders, category labels, and tooltips (CFChartEntries)
│   ├── widget-previews.js # Widget library preview ECharts options for all 33 widgets (CFWidgetPreviews)
│   ├── chart-catalog.js  # Declarative widget catalog: 33 view widgets, default layout, width presets
│   ├── theme.js          # Flat palette, light/dark theme tokens and resolver
│   └── download.js       # Download helpers (Blob URL / data URL triggering)
├── popup.html            # Extension popup UI
├── popup.js              # Popup settings UI for language and theme (browser ?? chrome namespace)
├── _locales/             # Internationalization (i18n)
│   ├── en/messages.json  # English strings
│   └── zh_CN/messages.json# Chinese strings
├── icons/                # Extension icons (16px, 48px, 128px)
├── lib/                  # Vendor libraries (echarts.min.js 5.4.2; html2canvas.min.js 1.4.1 with a one-line Firefox patch)
├── .github/workflows/    # Tag-triggered release workflow (AMO + Release for stable tags, Release only when SKIP_AMO_SUBMIT=true; GitHub prerelease for RC tags)
│   └── release.yml
├── amo/                  # AMO listing metadata and reviewer notes
│   └── metadata.json
├── scripts/              # Release helpers (AMO policy sync, html2canvas patch verifier) and the browser e2e
├── tests/                # Node built-in test suite (node --test)
├── dev/                  # Offline all-widget test gallery (no server or network)
│   ├── widget-gallery.html # All 33 widgets rendered from bundled synthetic data
│   ├── gallery-data.js   # Deterministic synthetic submissions, ratings, contests, and problems
│   ├── gallery.js        # Gallery mount, status, and show-all/default controls
│   └── gallery-flag.js   # Switches content.js into gallery mode without init()
├── docs/                 # Firefox adaptation notes, AMO and store guides, design/plan, vendor patch
│   ├── firefox-adaptation.md
│   ├── amo-release.md
│   ├── chrome-edge-release.md
│   ├── releases/         # Per-version release notes used by the release workflow
│   ├── vendor/           # Readable third-party patch documentation
│   └── superpowers/
├── assets/               # Screenshots, promotional banner, and store assets (assets/store/)
├── privacy-policy.md     # Extension privacy policy (public URL used by all stores; source for AMO's policy text)
├── TODO.md               # Deferred work and follow-up roadmap (Chinese)
├── LICENSE               # MIT License (original copyright + fork copyright)
└── README.md             # Project documentation
```

---

## 📚 Documentation

- [Firefox adaptation notes (Chinese)](docs/firefox-adaptation.md) — platform rules, html2canvas patch, verification record, known limitations, Tampermonkey feasibility.
- [AMO release guide (Chinese)](docs/amo-release.md) — versioning, one-time setup, local checks, tag-triggered release workflow, manual fallback, reviewer material, post-release checks, rollback.
- [Chrome Web Store / Microsoft Edge Add-ons release guide (Chinese)](docs/chrome-edge-release.md) — first-time manual listing steps, store assets, privacy answers, store APIs for later updates.
- [v1.3.3 release notes (Chinese)](docs/releases/v1.3.3.md), [v1.3.2 release notes (Chinese)](docs/releases/v1.3.2.md), [v1.3.1 release notes (Chinese)](docs/releases/v1.3.1.md), [v1.3.0 release notes (Chinese)](docs/releases/v1.3.0.md), [v1.3.0-rc.4 prerelease notes](docs/releases/v1.3.0-rc.4.md), [v1.3.0-rc.3 prerelease notes](docs/releases/v1.3.0-rc.3.md), [v1.3.0-rc.2 prerelease notes](docs/releases/v1.3.0-rc.2.md), [v1.3.0-rc.1 prerelease notes](docs/releases/v1.3.0-rc.1.md), [v1.2.0 release notes (Chinese)](docs/releases/v1.2.0.md), [v1.2.0-rc.1 prerelease notes](docs/releases/v1.2.0-rc.1.md), [v1.2.0-rc.2 prerelease notes](docs/releases/v1.2.0-rc.2.md), [v1.2.0-rc.3 prerelease notes](docs/releases/v1.2.0-rc.3.md), [v1.2.0-rc.4 prerelease notes](docs/releases/v1.2.0-rc.4.md), [v1.1.0 release notes (Chinese)](docs/releases/v1.1.0.md), [v1.1.0-rc.2 prerelease notes](docs/releases/v1.1.0-rc.2.md), [v1.1.0-rc.1 prerelease notes](docs/releases/v1.1.0-rc.1.md), and [v1.0.0 release notes](docs/releases/v1.0.0.md).
- [html2canvas 1.4.1 Firefox patch (readable source diff)](docs/vendor/html2canvas-1.4.1-firefox.patch).
- [Firefox adaptation design (Chinese)](docs/superpowers/specs/2026-12-17-firefox-adaptation-design.md).
- [TODO / completed work log (Chinese)](TODO.md) — offscreen PNG export, popup and page settings, flat sharp-corner UI, and KPI color updates.
- [Incremental content.js refactor: ctx contract (Chinese)](docs/superpowers/specs/2026-12-21-content-refactor-contract.md) — Phase 1 settings-write serialization and the boundaries for later module extraction.
- [Flat theme & dark mode design (Chinese)](docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-17-flat-theme-dark-mode.md).
- [Dashboard UX polish design (Chinese)](docs/superpowers/specs/2026-12-18-dashboard-ux-polish-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-18-dashboard-ux-polish.md).
- [Lean dashboard & layout editor design (Chinese)](docs/superpowers/specs/2026-12-18-lean-dashboard-layout-editor-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-18-lean-dashboard-layout-editor.md).
- [Growth widget split design (Chinese)](docs/superpowers/specs/2026-12-18-growth-widget-split-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-18-growth-widget-split.md).
- [Widget row heights & library previews design (Chinese)](docs/superpowers/specs/2026-12-18-widget-row-heights-library-previews-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-18-widget-row-heights-library-previews.md).
- [Offline widget gallery & pie tail merging design (Chinese)](docs/superpowers/specs/2026-12-18-widget-gallery-pie-tail-merge-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-18-widget-gallery-pie-tail-merge.md).
- [Rating & Performance hover & Other legend breakdown design (Chinese)](docs/superpowers/specs/2026-12-18-other-legend-breakdown-trajectory-hover-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-18-other-legend-breakdown-trajectory-hover.md).
- [Study data export design (Chinese)](docs/superpowers/specs/2026-12-19-study-data-export-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-19-study-data-export.md).

---

## 📦 Versioning & Releases

- `manifest.json` is the single source of truth for the version (current: **1.3.3**). The post-v1.1.0 three-tab dashboard upgrade is available as the `v1.2.0-rc.1` GitHub prerelease; the lean single-page widget dashboard (33 widgets, 8 by default at v1.2.0, preview library, layout editor, equal-height rows, split growth and attempts/participant widgets, offline gallery, pie Other breakdown, and timeline hover) was released as stable `v1.2.0` on 2026-12-19 (GitHub Release; AMO listed version 6888169 submitted and pending review), with `v1.2.0-rc.4` retained as the corresponding GitHub prerelease. The study data export is prepared as `v1.3.0-rc.1`, the maintainer's Firefox nine-widget default layout and English default UI are prepared as `v1.3.0-rc.2`, the toolbar-popup settings center, local-storage migration, and offscreen PNG export are prepared as `v1.3.0-rc.3`, and `v1.3.0-rc.4` simplifies the popup to language and theme only, fixes immediate saving and popup/chart localization, adds an in-page Settings dialog for language and theme, switches to a flat sharp-corner UI with per-stat KPI colors, enlarges the eight KPI cards into a two-row, four-column grid on desktop, and adds persisted Series toggles for the Average/Max Rating lines in the Problem Rating Trend widget (manifest `1.3.0`). The stable `v1.3.0` tag published that build on 2026-12-20 as a formal GitHub Release with AMO submission and privacy-policy sync skipped via `SKIP_AMO_SUBMIT=true`; stable `v1.3.1` then fixed the runtime/memory scatter charts on 2026-12-21 (adaptive axis units, centered axis titles, matching tooltip units) under the same skip setting, and stable `v1.3.2` then followed with evenly spaced scatter ticks whose density follows the card width, a dashed gridline at every tick, and a single unit per axis; stable `v1.3.3` then rolled up the post-v1.3.2 maintenance work (Codeforces API backoff and a two-minute profile cache, an accessible widget library dialog, serialized settings writes, the content.js module split, and an export-scope cleanup fix) without changing user-visible behavior. AMO version 6888169 (v1.2.0) remains pending review. Stable tags use `vX.Y.Z` and must match the manifest; release candidate tags use `vX.Y.Z-rc.N` against the same manifest version (for example `v1.3.2-rc.1` while `manifest.json` stays `1.3.2`).
- Default layout update (2026-12-19, shipped in `v1.2.0-rc.4` and stable `v1.2.0`): the default follows the maintainer's Firefox dashboard layout with eight default widgets (solved-by-rating bar, tags bar, solved & submissions trend, cumulative solved, performance scatter, memory scatter, time-of-day, and unsolved problems); existing saved layouts are preserved, and the published `v1.2.0-rc.3` and earlier assets still ship the previous seven-widget default.
- Default layout update (2026-12-20, shipped in `v1.3.0-rc.2`): the default follows the maintainer's updated Firefox dashboard with nine default widgets (solved-by-rating bar, tags bar, solved & submissions trend, rating growth, performance scatter, memory scatter, weakness bar, unsolved problems, and cumulative solved) and keeps the default UI language English; existing saved layouts and language settings are preserved.
- Popup settings & offscreen export update (2026-12-20, shipped in `v1.3.0-rc.3`): the toolbar popup configures UI language, theme, and widget layout; changes persist to extension local storage (`cf_analytics_settings`, never synced) and already-open profile pages update immediately, while the page header keeps only edit-layout, share-PNG, and export-data buttons; high-resolution PNG export renders on an offscreen 1200px stage without rebuilding the visible dashboard.
- Popup simplification (shipped in `v1.3.0-rc.4`): the toolbar popup edits only language and theme, while widget layout editing stays in the profile page's Edit layout mode; popup changes save in one immediate write that preserves the existing `widgetLayout`, the popup title and footer link strings render in English and Chinese, and switching to Chinese updates already-open dashboard widgets and chart titles. Default UI language remains English.
- In-page settings & flat UI (shipped in `v1.3.0-rc.4`): the profile page's Settings button opens a dialog for language and theme only, and the toolbar popup keeps the same two settings; the interface uses zero-radius panels and buttons with no blurred shadows, and the eight KPI cards use per-stat accent colors on the left border and value.
- KPI grid & rating series (shipped in `v1.3.0-rc.4`): the eight KPI cards use a two-row, four-column grid on desktop (two columns below 800px) with taller cards and larger labels and values; the Problem Rating Trend widget adds Series chips and a clickable legend to hide or show the Average Rating and Max Rating lines independently. The selection persists in `cf_analytics_settings`, survives granularity changes, reloads, and popup saves, and hidden lines are omitted from tooltips; PNG export keeps the desktop four-column grid.
- Push a stable tag (for example `v1.3.0`) to run the [release workflow](.github/workflows/release.yml): it tests, builds the extension and source ZIPs with checksums, creates a GitHub Release using `docs/releases/vX.Y.Z.md`, and normally submits a listed version to AMO with reviewer notes and the source archive (when AMO secrets are configured) plus syncs the privacy policy text. When `SKIP_AMO_SUBMIT=true`, AMO submission and privacy-policy sync are skipped and only the formal GitHub Release is created.
- Push a release candidate tag (for example `v1.3.0-rc.4`) to build the same assets and create a GitHub **prerelease** marked `--prerelease`; RC tags never submit to AMO, never sync the AMO privacy policy, and do not require AMO secrets. No store (AMO, Chrome Web Store, or Microsoft Edge Add-ons) sees RC assets.
- One-time setup (AMO API key, GitHub secrets, manual checks) and the manual fallback are documented in the [AMO release guide](docs/amo-release.md).
- Firefox AMO is automated from stable tags only (unless the repository variable `SKIP_AMO_SUBMIT=true` skips AMO submission and privacy-policy sync). Chrome Web Store and Microsoft Edge Add-ons have not been published for this fork yet; their first submission must be done manually in each developer dashboard because neither store's API can create a new listing, using the current stable version (**1.3.3**). RC assets (including `v1.2.0-rc.1`, `v1.2.0-rc.2`, `v1.2.0-rc.3`, `v1.2.0-rc.4`, `v1.3.0-rc.1`, `v1.3.0-rc.2`, `v1.3.0-rc.3`, and `v1.3.0-rc.4`) must not be uploaded to stores. Steps, assets, and privacy answers are in the [Chrome/Edge release guide](docs/chrome-edge-release.md). Note that the v1.1.0 tag/build predates this upgrade. The original author's Chrome Web Store listing belongs to the upstream project and is not updated by this fork.

---

## 🤝 Contributing & Forking

Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m "Add some AmazingFeature"`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

Distributed under the **MIT License**. Original work Copyright (c) 2026 Wentao Tong; fork modifications Copyright (c) 2026 qingzhixing. See [`LICENSE`](LICENSE) for more information.

---

## 🌟 Acknowledgments

- [Wentao Tong](https://github.com/tongwentao) for the original Codeforces Analytics (Pro Max) project
- [Codeforces API](https://codeforces.com/apiHelp) for public submission data
- [Apache ECharts](https://echarts.apache.org/) for chart rendering
- [html2canvas](https://html2canvas.hertzen.com/) for long-picture snapshot export
