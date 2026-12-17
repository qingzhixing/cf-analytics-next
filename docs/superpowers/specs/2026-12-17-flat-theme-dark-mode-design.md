# Flat Colorful Style + Dark Mode Design

- Date: 2026-12-17
- Status: Implemented and committed (9e6959d, a047e0a, eb9472d, 7e1d7fe); verification recorded below
- Related: [Firefox adaptation](../specs/2026-12-17-firefox-adaptation-design.md), [README](../../README.md)

## Background

The dashboard currently hardcodes white surfaces, saturated ECharts gradients, shadows, and a centered title layout. The user wants the flat, colorful style of the reference CF Analytics extension (Ashrayyy/cf-analytics) and a dark mode that actually follows the browser/OS setting. The reference extension has no dark-mode code of its own; its dark appearance comes from the Codeforces page theme. This design gives the dashboard its own explicit theme instead.

## Goals

- Flat, colorful rendering using the reference Material Design 400 light palette, with no gradients, glows, blurred glass tooltips, or card shadows.
- Dark mode triggered by the browser/OS `prefers-color-scheme` setting, with a persistent Auto / Light / Dark override in the dashboard settings.
- Layout aligned with the reference: left-aligned bold chart titles, pie legends on the right showing `name : value`.
- Exported PNG follows the currently displayed theme.
- Keep all 15 charts, their order, widths, data processing, and the existing settings behavior for chart visibility.

## Non-Goals

- Detecting the Codeforces page background or third-party page themes.
- Changing the popup, analytics calculations, chart ordering, or manifest version.
- Adding new vendored libraries or a build step.
- Replacing ECharts or rewriting the dashboard in another framework.

## Decisions

### 1. Dark-mode trigger

- Use `window.matchMedia('(prefers-color-scheme: dark)')` at script start. This follows the browser/OS dark-mode preference (in Firefox it respects the browser's content color-scheme setting).
- Setting values: `auto` (default), `light`, `dark`, persisted as `cf_analytics_settings.theme`. Missing or unknown values are normalized to `auto`; old saved settings keep working.
- In `auto` mode, listen for the media query's `change` event and re-render the currently displayed data. The open settings modal is removed before re-rendering so it cannot remain in the old theme. Manual `light`/`dark` modes ignore system changes.
- Export uses the resolved theme at click time, including when the user forced a theme different from the system.

### 2. Flat colorful style

- Category palette = the reference's 16 Material 400 light colors, in order: `#ff867c`, `#ff77a9`, `#df78ef`, `#b085f5`, `#8e99f3`, `#80d6ff`, `#73e8ff`, `#6ff9ff`, `#64d8cb`, `#98ee99`, `#cfff95`, `#ffff89`, `#ffff8b`, `#fffd61`, `#ffd95b`, `#ffa270`.
- Problem-rating bars keep `getRatingColor()` colors; language-difficulty bars use the flat palette by index.
- Remove every `new echarts.graphic.LinearGradient`, `shadowBlur`, `backdrop-filter`, and summary-card box-shadow / hover transform. Keep `animation: false`.
- Chart title for every chart: `left: 10`, `top: 0`, `fontSize: 14`, `fontWeight: 'bold'`, color `tokens.title`.
- Pie charts: hide slice labels and the center total; legend uses the flat palette, `icon: 'rect'`, `itemWidth: 12`, `itemHeight: 12`, `formatter: name + ' : ' + value`, and `orient: 'vertical'` on the right (`right: 8`, `top: 48`, `bottom: 12`, `width: '48%'`). Donut center `['28%', '55%']`, radius `['38%', '58%']`. When the chart container is narrower than 480px, use a bottom horizontal legend (`bottom: 0`, `left: 'center'`, `width: '92%'`), center `['50%', '45%']`, radius `['34%', '52%']`.
- Export no longer needs a special pie-legend mode, so `setPieLegendExportMode` is deleted. Export resizes all charts after forcing wrapper width to 1200px and again after restoring the wrapper.
- `liteMode` becomes meaningless once gradients, shadows, and blur are gone. Remove the checkbox, its i18n key, and all branches. Settings then contains 16 chart checkboxes plus the theme selector.
- Chart containers, summary cards, and the unsolved card get an inline theme background/border so Codeforces `.roundbox` styling cannot force white cards in dark mode.

### 3. Theme tokens

`src/theme.js` exports `FLAT_COLORS`, `THEMES`, `normalizeSetting`, `resolveName`, and `get`.

| Token | Light | Dark |
| --- | --- | --- |
| background | `#ffffff` | `#1e1e1e` |
| card | `#ffffff` | `#252525` |
| border | `#e2e2e2` | `#3d3d3d` |
| headerTitle | `#3b5998` | `#e6e6e6` |
| title | `#222222` | `#d8d8d8` |
| text | `#444444` | `#c9c9c9` |
| muted | `#777777` | `#9a9a9a` |
| axis | `#555555` | `#b0b0b0` |
| split | `#e6e6e6` | `#3a3a3a` |
| axisPointer | `rgba(0, 0, 0, 0.05)` | `rgba(255, 255, 255, 0.08)` |
| tooltipBg | `#ffffff` | `#2b2b2b` |
| tooltipBorder | `#dddddd` | `#4a4a4a` |
| tooltipText | `#333333` | `#e8e8e8` |
| accent | `#0073e6` | `#80d6ff` |
| accentSoft | `rgba(0, 115, 230, 0.12)` | `rgba(128, 214, 255, 0.12)` |
| sliderBg | `#f7f7f7` | `#2a2a2a` |
| sliderFiller | `rgba(0, 115, 230, 0.2)` | `rgba(128, 214, 255, 0.25)` |
| summaryTotal | `#0073e6` | `#80d6ff` |
| summarySolved | `#28a745` | `#98ee99` |
| summaryStreak | `#ffc107` | `#ffd95b` |
| summaryPoints | `#dc3545` | `#ff867c` |
| summaryAcRate | `#6f42c1` | `#b085f5` |
| summaryHighest | `#fd7e14` | `#ffa270` |
| unsolvedLink | `#d9534f` | `#ff8a80` |
| unsolvedBg | `#fff0f0` | `rgba(255, 134, 124, 0.12)` |
| unsolvedBorder | `rgba(217, 83, 79, 0.3)` | `rgba(255, 134, 124, 0.35)` |
| unsolvedHoverBg | `#d9534f` | `#ff867c` |
| unsolvedHoverText | `#ffffff` | `#1e1e1e` |
| modalBg | `#ffffff` | `#2a2a2a` |
| modalBorder | `#dddddd` | `#444444` |
| modalText | `#333333` | `#e5e5e5` |
| modalOverlay | `rgba(0, 0, 0, 0.5)` | `rgba(0, 0, 0, 0.65)` |
| modalCancelBg | `#ffffff` | `#333333` |
| modalCancelBorder | `#cccccc` | `#555555` |
| modalCancelText | `#333333` | `#e5e5e5` |
| modalSaveBg | `#007bff` | `#007bff` |
| modalSaveText | `#ffffff` | `#ffffff` |
| loadingCard | `#ffffff` | `#2a2a2a` |
| loadingBorder | `#e5e7eb` | `#444444` |
| loadingTitle | `#1f2937` | `#f0f0f0` |
| loadingText | `#6b7280` | `#b5b5b5` |
| loadingTrack | `#e5e7eb` | `#3a3a3a` |
| loadingAccent | `#3b82f6` | `#80d6ff` |
| loadingMask | `rgba(0, 0, 0, 0.4)` | `rgba(0, 0, 0, 0.6)` |

Single-series colors: speed `#64d8cb`, time-of-day `#8e99f3`, weakness `#ff867c`, moving-average line `#ff77a9` with area `rgba(255, 119, 169, 0.18)`, scatter time `#8e99f3`, scatter memory `#64d8cb` at opacity `0.85`. Timeline uses `tokens.accent` / `tokens.accentSoft`. Tooltip style is flat: theme background/border/text, `padding: [10, 15]`, `extraCssText: 'border-radius: 6px;'`.

### 4. Settings and persistence

- Modal is recreated on every open (after removing any existing modal) so theme, language, and labels are always current.
- A `<select id="cf-theme-select">` offers `auto`, `light`, `dark` with i18n labels. Save writes `userSettings.theme` alongside the chart checkboxes before re-rendering.
- New i18n keys: `themeLabel`, `themeAuto`, `themeLight`, `themeDark` (English: `Theme`, `Auto (Follow System)`, `Light`, `Dark`; Chinese: `主题`, `自动（跟随系统）`, `浅色`, `深色`).
- Remove `liteMode` from i18n and the modal. Old localStorage entries with `liteMode` are simply ignored.

### 5. Architecture and changed files

- Create `src/theme.js` (UMD like the other helper modules, exposes `globalThis.CFTheme`): palette, both theme token sets, `normalizeSetting(value)`, `resolveName(setting, prefersDark)`, `get(setting, prefersDark)`.
- `manifest.json`: add `src/theme.js` to `content_scripts[0].js` after `src/chart-catalog.js` and before `src/download.js`.
- `content.js`: consume `CFTheme`; resolve theme via `matchMedia`; add axis/tooltip/title/dataZoom helpers; restyle all draw functions, header, wrapper, cards, summary, unsolved list, and loading mask; add theme selector; remove liteMode and export legend mode; export background from theme.
- Tests: create `tests/theme.test.mjs`, update `tests/chart-catalog.test.mjs` manifest order.
- Docs: update `README.md` features/structure/checks; this design and the implementation plan.

## Verification

- `node --test tests/*.test.mjs`
- `node --check content.js popup.js src/*.js`
- `npx --yes web-ext lint --source-dir . --output json > <temp>`
- Firefox and Chrome headless mock smoke (light and dark): 15 canvases, left-title/right-legend layout, theme setting save, system preference change re-render, dark export PNG with dark background, settings count 16, no console errors.
- Manual items: real Codeforces profile behind Cloudflare, popup unchanged, about:addons permissions, Edge smoke, AMO submission.

## Verification Results

Verified on 2026-12-17 against commits `9e6959d`, `a047e0a`, `eb9472d`, `7e1d7fe`.

### Automated checks

- `node --test tests/*.test.mjs` — **20/20 pass**: analytics 4, chart-catalog 4, download 3, firefox-port 4, theme 5 (palette, resolver, token parity, flat-rendering static assertions, theme setting / system redraw / themed export static assertions).
- `node --check content.js popup.js src/*.js` — exit 0 (including new `src/theme.js`).
- `npx --yes web-ext lint --source-dir . --output json > <temp>` — exit 0, **0 errors / 0 notices / 17 warnings**: 1 `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION` (manifest), 15 `UNSAFE_VAR_ASSIGNMENT` (content.js innerHTML/insertAdjacentHTML + vendored libraries), 1 `DANGEROUS_EVAL` (echarts.min.js). No new warning categories were introduced.
- `git diff --check` — clean.

### Browser smoke (headless, mock profile + real `user.status` fixture)

- Firefox 162.0.1 (Marionette, local HTTP proxy for `http://codeforces.com/profile/tourist`, HTTPS API tunneled to real Codeforces) and Chrome 158.0.8127.108 (local HTTPS mock, `--host-resolver-rules`).
- Light run: 15 canvases, 17 dashboard cards, wrapper background `rgb(255, 255, 255)`, card background `rgb(255, 255, 255)`, `h2` color `rgb(59, 89, 152)`, `text-align: start`; 16 chart checkboxes + `#cf-theme-select` (auto/light/dark, default auto), no `liteMode`; turning Tags Solved off → 14 canvases, back on → 15; settings modal opens and Cancel/Save work; `tagsChart` and `theme` persisted in `localStorage`.
- Dark run (Firefox `layout.css.prefers-color-scheme.content-override = 0`; Chrome `Emulation.setEmulatedMedia`): wrapper `rgb(30, 30, 30)`, card `rgb(37, 37, 37)`, `h2` `rgb(230, 230, 230)`, settings modal card `rgb(42, 42, 42)`; 15 canvases.
- Theme override persistence: saving Light/Dark re-renders and survives page reload; in Auto mode toggling the system preference triggers a redraw with 1 wrapper / 15 canvases and no stale settings modal; manual Light/Dark ignores system changes. Firefox used `Services.prefs.setIntPref` in chrome context + reload; Chrome used `Emulation.setEmulatedMedia` toggles.
- Export (Firefox / Chrome): light `2400×9922` 1,987,309 B / `2400×9904` 2,487,645 B; dark `2400×9922` 2,125,500 B / `2400×9904` 2,638,095 B; PNG signature valid; corner pixels Pillow-checked: light `(255,255,255)`, dark `(30,30,30)`; exported title shows `Codeforces Analytics @tourist`; after export the header/title/wrapper width/button state/canvas count are restored. Screenshots and exported PNGs in `C:/Users/qingzhixing/AppData/Local/Temp/cf-{fx,chrome}-theme-*.png` were inspected — flat Material 400 colors, left bold titles, right legends with `name : value`, dark cards and summary.
- Regression found during smoke: the settings modal was empty after the theme rewrite (missing `modal.appendChild(content)`); fixed in `7e1d7fe` with a static regression assertion in `tests/theme.test.mjs`.

### Not automated / manual items

- Real `https://codeforces.com/profile/*` is behind a Cloudflare challenge in headless browsers; the smoke used a local profile page plus the real Codeforces API response fixture. Manual check on a real Codeforces profile is still recommended.
- Edge browser smoke, `about:addons` host-permission grant/revoke UI, and AMO submission were not executed here.
