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
> The fork keeps the original MIT copyright notice, uses the independent add-on ID `cf-analytics-next@qingzhixing.dev`, and adds Firefox 140+ support, a flat colorful dashboard style, automatic dark mode with an override, right-side scrollable legends, paired half-width language charts, a local cache with incremental updates, and symmetric top/bottom spacing on chart cards. Release materials cover Firefox AMO, Chrome Web Store, and Microsoft Edge Add-ons. The current version is v1.1.0; release candidates use `vX.Y.Z-rc.N` tags that publish GitHub prereleases only and never submit to any store, while stable tags such as `v1.1.0` submit to AMO. Store links will be added here after the first listings are approved.

---

## ✨ Features

- **Cross-Browser Support**: One Manifest V3 codebase runs on Chrome, Edge, and Firefox 140+.
- **Comprehensive Visual Analytics**:
  - Activity timeline (monthly) and solved problems by Rating distribution
  - Problem tags breakdown & distribution
  - Verdict statistics (AC, WA, TLE, etc.)
  - Submission language distribution
  - Problem index breakdown (A, B, C, D...)
  - Unsolved problems tracker
  - Rating / timeline / moving-average / time-of-day / tag-weakness dashboards
  - Weakness Analysis focuses on the weakest tags: top 15 (10 on narrow screens) by average tries on a 1-based scale, with too-small samples filtered out dynamically, solved counts beside each bar, tooltip breakdown (total/extra attempts), and an overall-average reference line
  - Language distribution and Language vs Difficulty (average rating per language) paired side by side as equal half-width cards, with horizontal labels that wrap or truncate
- **Local Cache & Incremental Updates**: Caches normalized public submissions and derived analytics per handle in the page's IndexedDB database `cf-analytics-next-cache` (up to five profiles). Revisits render cached charts immediately, check only the latest API page, and recompute analytics/charts only when submissions actually changed; a failed refresh keeps the cached dashboard visible.
- **Non-blocking Loading UX**: No full-screen loading modal. While fetching, each enabled chart shows a titled placeholder and a slim status/progress row below the dashboard header, with up-to-date and refresh-failure states.
- **Layout & Card Spacing**: The dashboard renders in the original `#pageContent` column (restored after v1.1.0-rc.1 feedback), keeping the familiar Codeforces page width. Chart and placeholder cards use equal `2em` top and bottom padding, so pie legends keep clear space above the bottom border.
- **Accurate Streaks & Compact Summary**: Max Streak counts consecutive calendar days with at least one submission, and Statistics Summary cards use 4px corners with hover tooltips explaining the streak and Points calculations.
- **Pending Submissions**: Submissions still being judged (`TESTING` / `IN_QUEUE` or without a final verdict) are not counted as wrong attempts or unsolved problems; they still appear in the verdict breakdown.
- **High-Resolution Export**: Export complete, beautifully rendered analytics cards into a long image with one click (powered by `html2canvas`, with a small Firefox content-script compatibility patch). Exported files are named `Codeforces_Analytics_Next_<handle>.png`.
- **Flat Colorful Style**: Material Design 400 flat colors with left-aligned bold titles and right-side scrollable legends showing values (`name : value`); pie slices and legend swatches follow the palette's hue order — spaced evenly when there are few categories and stepping through neighboring colors as categories grow, with flat solid fills and no gradient fills, glows, or blurred glass.
- **Dark Mode**: Optionally follows the browser/OS `prefers-color-scheme` setting automatically, with a persistent Auto / Light / Dark override in the chart settings; exported PNGs match the active theme.
- **Interactive Charts**: Responsive and modern chart interactions powered by `Apache ECharts`.
- **Bilingual Localization**: Native support for both English (`en`) and Simplified Chinese (`zh_CN`).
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
   - Published store builds for these browsers start this fork's independent release line at **1.1.0** (the first public tag was v1.0.0, but neither Chrome Web Store nor Edge has been published yet). The first Chrome Web Store and Microsoft Edge Add-ons listings are created manually; see the [Chrome/Edge release guide](docs/chrome-edge-release.md). The original author's Chrome Web Store listing belongs to the upstream project and is not updated by this fork.

3. **Firefox (temporary load, no signing needed)**:
   - Open `about:debugging#/runtime/this-firefox`.
   - Click **Load Temporary Add-on…**.
   - Select `manifest.json` in the repository root.
   - After editing files, click **Reload** on the extension card in `about:debugging`.
   - A permanent install requires Mozilla signing through addons.mozilla.org. The repository includes a tag-triggered release workflow: stable `vX.Y.Z` tags submit to AMO, while release candidate `vX.Y.Z-rc.N` tags only build assets and create a GitHub prerelease (no store uploads). See the [AMO release guide](docs/amo-release.md).

4. **Test it on Codeforces**:
   Visit any user profile on Codeforces (e.g., `https://codeforces.com/profile/tourist` or your own handle) to see the analytics dashboard automatically loaded.

### Optional checks

```bash
node --test tests/*.test.mjs
node --check content.js && node --check popup.js
for file in src/*.js scripts/*.mjs; do node --check "$file"; done
npx --yes web-ext lint --source-dir .
node scripts/amo-sync-policy.mjs --dry-run
```

Node.js 18+ is required for the built-in test runner. The suite covers analytics aggregation, calendar-day streaks and pending-submission handling, IndexedDB cache normalization/merge helpers, chart catalog/ordering and weakness-chart structure, flat theme tokens and dark-mode wiring (`tests/theme.test.mjs`), dashboard container mounting and symmetric chart-card padding, download helpers, Firefox portability (manifest metadata, popup namespace fallback, html2canvas patch, Blob export), and release readiness (SemVer/release notes, AMO metadata and privacy policy, stable/RC workflow steps, JWT token shape, vendor checksums, the reproducible html2canvas patch, branding/export filenames, fork attribution, and multi-store release materials). The current suite passes 43 tests (the v1.0.0 tag baseline was 31); `web-ext lint` reports 0 errors and 17 warnings (the Firefox-for-Android minimum-version notice, local HTML templates/vendor code, and ECharts' unused `Function` branch).

---

## 📁 Project Structure

```text
cf-analytics-next/
├── manifest.json         # Cross-browser Extension Manifest V3 configuration (version source of truth)
├── content.js            # Main content script (fetches API data & renders ECharts)
├── src/                  # Shared, testable modules loaded before content.js
│   ├── analytics.js      # Submission aggregation & streak calculations
│   ├── cache.js          # IndexedDB profile cache and submission merge helpers
│   ├── chart-catalog.js  # Declarative chart list/order/width/settings metadata
│   ├── theme.js          # Flat palette, light/dark theme tokens and resolver
│   └── download.js       # Download helpers (Blob URL / data URL triggering)
├── popup.html            # Extension popup UI
├── popup.js              # Popup localization script (browser ?? chrome namespace)
├── _locales/             # Internationalization (i18n)
│   ├── en/messages.json  # English strings
│   └── zh_CN/messages.json# Chinese strings
├── icons/                # Extension icons (16px, 48px, 128px)
├── lib/                  # Vendor libraries (echarts.min.js 5.4.2; html2canvas.min.js 1.4.1 with a one-line Firefox patch)
├── .github/workflows/    # Tag-triggered release workflow (AMO + Release for stable tags; GitHub prerelease for RC tags)
│   └── release.yml
├── amo/                  # AMO listing metadata and reviewer notes
│   └── metadata.json
├── scripts/              # Release helpers (AMO policy sync, html2canvas patch verifier)
├── tests/                # Node built-in test suite (node --test)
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
- [v1.1.0 release notes (Chinese)](docs/releases/v1.1.0.md), [v1.1.0-rc.2 prerelease notes](docs/releases/v1.1.0-rc.2.md), [v1.1.0-rc.1 prerelease notes](docs/releases/v1.1.0-rc.1.md), and [v1.0.0 release notes](docs/releases/v1.0.0.md).
- [html2canvas 1.4.1 Firefox patch (readable source diff)](docs/vendor/html2canvas-1.4.1-firefox.patch).
- [Firefox adaptation design (Chinese)](docs/superpowers/specs/2026-12-17-firefox-adaptation-design.md).
- [TODO / deferred work (Chinese)](TODO.md) — deferred screenshot/export improvements, popup settings migration, and pending design follow-ups.
- [Flat theme & dark mode design (Chinese)](docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-17-flat-theme-dark-mode.md).

---

## 📦 Versioning & Releases

- `manifest.json` is the single source of truth for the version (current: **1.1.0**). Stable tags use `vX.Y.Z` and must match the manifest; release candidate tags use `vX.Y.Z-rc.N` against the same manifest version (for example `v1.1.0-rc.2` while `manifest.json` stays `1.1.0`).
- Push a stable tag (for example `v1.1.0`) to run the [release workflow](.github/workflows/release.yml): it tests, builds the extension and source ZIPs with checksums, submits a listed version to AMO with reviewer notes and the source archive (when AMO secrets are configured), syncs the privacy policy text, and creates a GitHub Release using `docs/releases/vX.Y.Z.md`.
- Push a release candidate tag (for example `v1.1.0-rc.2`) to build the same assets and create a GitHub **prerelease** marked `--prerelease`; RC tags never submit to AMO, never sync the AMO privacy policy, and do not require AMO secrets. No store (AMO, Chrome Web Store, or Microsoft Edge Add-ons) sees RC assets.
- One-time setup (AMO API key, GitHub secrets, manual checks) and the manual fallback are documented in the [AMO release guide](docs/amo-release.md).
- Firefox AMO is automated from stable tags only. Chrome Web Store and Microsoft Edge Add-ons have not been published for this fork yet; their first submission must be done manually in each developer dashboard because neither store's API can create a new listing, using the current version (**1.1.0**). RC assets must not be uploaded to stores. Steps, assets, and privacy answers are in the [Chrome/Edge release guide](docs/chrome-edge-release.md). The original author's Chrome Web Store listing belongs to the upstream project and is not updated by this fork.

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
