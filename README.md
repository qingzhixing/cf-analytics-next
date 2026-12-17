# Codeforces Analytics (Pro Max) 📊

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Available-brightgreen?logo=googlechrome)](https://chromewebstore.google.com/detail/codeforces-analytics-pro/gfoledimnmjchddncmedpcieiccnagcj)
[![Manifest Version](https://img.shields.io/badge/Manifest-V3-success.svg)](manifest.json)
[![Platform](https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Firefox-blue.svg)](#installation--local-development)

An intuitive, powerful browser extension for Chrome, Edge, and Firefox that enriches Codeforces profile pages with multi-dimensional data visualizations, problem-solving analytics, and one-click high-resolution image export.

![Banner](assets/banner.png)

---

## 🧩 Fork Status

> This repository is a fork of **Codeforces Analytics (Pro Max)**, originally created by Wentao Tong and released under the MIT License. The upstream repository is archived and unmaintained; this fork is maintained independently and adds Firefox support, a flat colorful dashboard style, and a browser-following dark mode while keeping the original Chrome/Edge functionality intact.

---

## ✨ Features

- **Cross-Browser Support**: One Manifest V3 codebase runs on Chrome, Edge, and Firefox 140+.
- **Comprehensive Visual Analytics**:
  - Solved problems by Rating distribution
  - Problem tags breakdown & distribution
  - Verdict statistics (AC, WA, TLE, etc.)
  - Submission language distribution
  - Problem index breakdown (A, B, C, D...)
  - Unsolved problems tracker
  - Rating / timeline / moving-average / time-of-day / tag-weakness dashboards
  - Language vs Difficulty (average rating per language) and full-width Tags Solved cards with readable labels
- **High-Resolution Export**: Export complete, beautifully rendered analytics cards into a long image with one click (powered by `html2canvas`, with a small Firefox content-script compatibility patch).
- **Flat Colorful Style**: Material Design 400 flat colors with left-aligned bold titles and right-side scrollable legends showing values (`name : value`); pie slices and legend swatches follow the palette's hue order — spaced evenly when there are few categories and stepping through neighboring colors as categories grow, with flat solid fills and no gradient fills, glows, or blurred glass.
- **Dark Mode**: Optionally follows the browser/OS `prefers-color-scheme` setting automatically, with a persistent Auto / Light / Dark override in the chart settings; exported PNGs match the active theme.
- **Interactive Charts**: Responsive and modern chart interactions powered by `Apache ECharts`.
- **Bilingual Localization**: Native support for both English (`en`) and Simplified Chinese (`zh_CN`).
- **Zero Configuration**: Built with pure vanilla JavaScript and Manifest V3 — no build steps required. Node.js is only needed for the optional tests and lint commands.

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

3. **Firefox (temporary load, no signing needed)**:
   - Open `about:debugging#/runtime/this-firefox`.
   - Click **Load Temporary Add-on…**.
   - Select `manifest.json` in the repository root.
   - After editing files, click **Reload** on the extension card in `about:debugging`.
   - A permanent install requires Mozilla signing through addons.mozilla.org; see the AMO release checklist below.

4. **Test it on Codeforces**:
   Visit any user profile on Codeforces (e.g., `https://codeforces.com/profile/tourist` or your own handle) to see the analytics dashboard automatically loaded.

### Optional checks

```bash
node --test tests/*.test.mjs
node --check content.js && node --check popup.js
npx --yes web-ext lint --source-dir .
```

Node.js 18+ is required for the built-in test runner. The test suite covers analytics aggregation, chart catalog/ordering, flat theme tokens and dark-mode wiring (`tests/theme.test.mjs`), download helpers, and Firefox portability (manifest metadata, popup namespace fallback, html2canvas patch, Blob export).

---

## 📁 Project Structure

```text
cf-analytics-next/
├── manifest.json         # Cross-browser Extension Manifest V3 configuration
├── content.js            # Main content script (fetches API data & renders ECharts)
├── src/                  # Shared, testable modules loaded before content.js
│   ├── analytics.js      # Submission aggregation & streak calculations
│   ├── chart-catalog.js  # Declarative chart list/order/width/settings metadata
│   ├── theme.js          # Flat palette, light/dark theme tokens and resolver
│   └── download.js       # Download helpers (Blob URL / data URL triggering)
├── popup.html            # Extension popup UI
├── popup.js              # Popup localization script (browser ?? chrome namespace)
├── _locales/             # Internationalization (i18n)
│   ├── en/messages.json  # English strings
│   └── zh_CN/messages.json# Chinese strings
├── icons/                # Extension icons (16px, 48px, 128px)
├── lib/                  # Vendor libraries (echarts.min.js 5.4.3, html2canvas.min.js 1.4.1)
├── tests/                # Node built-in test suite (node --test)
├── docs/                 # Firefox adaptation knowledge base, design/plan, AMO checklist
│   ├── firefox-adaptation.md
│   ├── amo-release.md
│   └── superpowers/
├── assets/               # Screenshots and promotional banners
├── privacy-policy.md     # Extension privacy policy
├── LICENSE               # MIT License
└── README.md             # Project documentation
```

---

## 📚 Documentation

- [Firefox adaptation notes (Chinese)](docs/firefox-adaptation.md) — platform rules, html2canvas patch, verification record, known limitations, Tampermonkey feasibility.
- [AMO release checklist (Chinese)](docs/amo-release.md) — packaging, signing/submission, reviewer notes, post-release checks.
- [Firefox adaptation design (Chinese)](docs/superpowers/specs/2026-12-17-firefox-adaptation-design.md).
- [Flat theme & dark mode design (Chinese)](docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md) and its [implementation plan](docs/superpowers/plans/2026-12-17-flat-theme-dark-mode.md).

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

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.

---

## 🌟 Acknowledgments

- [Wentao Tong](https://github.com/tongwentao) for the original Codeforces Analytics (Pro Max) project
- [Codeforces API](https://codeforces.com/apiHelp) for public submission data
- [Apache ECharts](https://echarts.apache.org/) for chart rendering
- [html2canvas](https://html2canvas.hertzen.com/) for long-picture snapshot export
