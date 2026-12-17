# Flat Colorful Style + Dark Mode Design

- Date: 2026-12-17
- Status: Implemented and committed (9e6959d, a047e0a, eb9472d, 7e1d7fe, 81d3a71, adf3acd, 710a75f, c3239ff, 9c066da); pie-legend, full-width, and pie-color follow-ups verified and recorded below
- Related: [Firefox adaptation](../specs/2026-12-17-firefox-adaptation-design.md), [README](../../README.md)

## Background

The dashboard currently hardcodes white surfaces, saturated ECharts gradients, shadows, and a centered title layout. The user wants the flat, colorful style of the reference CF Analytics extension (Ashrayyy/cf-analytics) and a dark mode that actually follows the browser/OS setting. The reference extension has no dark-mode code of its own; its dark appearance comes from the Codeforces page theme. This design gives the dashboard its own explicit theme instead.

## Goals

- Flat, colorful rendering using the reference Material Design 400 light palette, with no gradients, glows, blurred glass tooltips, or card shadows.
- Dark mode triggered by the browser/OS `prefers-color-scheme` setting, with a persistent Auto / Light / Dark override in the dashboard settings.
- Layout aligned with the reference: left-aligned bold chart titles, pie legends on the right showing `name : value`.
- Exported PNG follows the currently displayed theme.
- Keep all 15 charts and their data processing; chart widths/order were later adjusted by the full-width follow-up below.

## Non-Goals

- Detecting the Codeforces page background or third-party page themes.
- Changing the popup, analytics calculations, or manifest version (chart ordering was adjusted by the full-width follow-up).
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
- Pie slices and legend swatches use `pieColors(count)` from `src/theme.js`: colors follow the 16-color palette's hue order. For counts 1–16, palette positions are `round(i * 16 / count)` (evenly spaced stops in gradient order): 2 → `#ff867c`, `#64d8cb`; 4 → `#ff867c`, `#8e99f3`, `#64d8cb`, `#fffd61`; 8 → every other palette color; 16 → the full palette in order. For counts of 16 or more, slices walk the palette in order and repeat the cycle (17 → positions 0–15 then 0). Fewer categories get widely separated colors; more categories produce progressively closer (adjacent) colors, so large charts read as a continuous palette gradient.
- Problem-rating bars keep `getRatingColor()` colors; language-difficulty bars use the flat palette by index.
- Remove every `new echarts.graphic.LinearGradient`, `shadowBlur`, `backdrop-filter`, and summary-card box-shadow / hover transform. Keep `animation: false`.
- Chart title for every chart: `left: 10`, `top: 0`, `fontSize: 14`, `fontWeight: 'bold'`, color `tokens.title`.
- Pie charts: hide slice labels and the center total. Each pie card is a flex row: the ECharts donut occupies the left side (`radius: ['42%', '70%']`, `center: ['50%', '56%']`) and an HTML scrollable legend occupies the right 32% (`className: 'cf-pie-legend'`, `overflow-y: auto`, `padding: 36px 2px 10px 2px`, `scrollbar-color: tokens.muted transparent`). Each legend row has a 12px square in its slice's color (from `pieColors`) and a `name : value` label (`font-size: 13px`, wraps long names; `textContent` avoids HTML injection). The ECharts legend is hidden (`legend: { show: false }`). The legend stays on the right at every width; there is no bottom horizontal fallback. (The earlier ECharts legend layout was replaced after UI review; see Follow-up Adjustments below.)
- Export no longer needs a special pie-legend mode, so `setPieLegendExportMode` is deleted. Export resizes all charts after forcing wrapper width to 1200px and again after restoring the wrapper.
- `liteMode` becomes meaningless once gradients, shadows, and blur are gone. Remove the checkbox, its i18n key, and all branches. Settings then contains 16 chart checkboxes plus the theme selector.
- Chart containers, summary cards, and the unsolved card get an inline theme background/border so Codeforces `.roundbox` styling cannot force white cards in dark mode.

### 3. Theme tokens

`src/theme.js` exports `FLAT_COLORS`, `THEMES`, `pieColors`, `normalizeSetting`, `resolveName`, and `get`.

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

## Follow-up Adjustment (2026-12-17): Pie legends as right-side scrollable HTML

- User requested the pie chart legend to match the reference extension: a scrollable right-side list of 12px color swatches with `name : value` rows.
- Replaced the ECharts legend with an HTML `.cf-pie-legend` column inside each pie card: the ECharts donut remains on the left (`radius: ['42%', '70%']`, `center: ['50%', '56%']`), and the right side is a 32% column with `overflow-y: auto`, 12px swatches in `FLAT_COLORS` order, and `textContent` rows `name : value` (`font-size: 13px`, wrapping long names). The legend is hidden in ECharts (`legend: { show: false }`). Removed `isCompact`, `formatLegend`, and the narrow-screen bottom-legend fallback; the legend stays on the right at all widths.
- The static assertions in `tests/theme.test.mjs` were updated to guard this layout (`cf-pie-legend`, `name + ' : ' + item.value`, `overflow-y: auto`, `legend: { show: false }`, absence of `isCompact`, `orient: 'horizontal'` and `orient: 'vertical'`).

### Follow-up verification

- `node --test tests/*.test.mjs` — **20/20 pass**; `node --check content.js popup.js src/*.js` — exit 0; `git diff --check` — clean.
- `npx --yes web-ext lint --source-dir . --output json > <temp>` — **0 errors / 0 notices / 17 warnings**: 1 `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION`, 15 `UNSAFE_VAR_ASSIGNMENT` (content.js 189, 226, 252, 339, 744, 815; html2canvas 20; echarts 45 ×7), 1 `DANGEROUS_EVAL` (echarts 45). No new warnings from the HTML legend.
- Chrome 158.0.8127.108 (headless, HTTPS mock profile + real `user.status` fixture):
  - 1440 viewport: Tags Solved card 567×400 with ECharts plot 355×366 and legend 171×366; 39 legend rows, `scrollHeight` 1068 > `clientHeight` 366, `overflow-y: auto`, scrollbar width 15; first row `greedy : 962`, swatch `rgb(255, 134, 124)`. Language chart: 26 rows, `scrollHeight` 815. All other pie charts show the same right-side list.
  - 900 viewport: card 403, plot 243, legend 118, `scrollHeight` 1518; legend remains on the right (no bottom fallback).
  - 420 viewport: card 343, plot 202, legend 99, `scrollHeight` 1986; page scroll width 405 equals client width 405 (no horizontal overflow).
  - Light theme wrapper/card `rgb(255,255,255)`; dark theme wrapper `rgb(30,30,30)`, card `rgb(37,37,37)`, legend text `rgb(201,201,201)`. Screenshots inspected: `cf-chrome-pie-tags-light-1440.png`, `cf-chrome-pie-tags-dark-1440.png`, `cf-chrome-pie-tags-light-900.png`, `cf-chrome-pie-tags-light-420.png`.
  - Export: light 2,512,060 B / dark 2,664,452 B, both 2400×9904 PNG; cropped exports inspected and both include the right-side HTML legends and theme-correct background. Post-export title, header, wrapper width, button state, and 15 canvases restored.
  - Settings modal: 16 chart checkboxes plus `#cf-theme-select` (auto/light/dark, default auto); no `liteMode`.
- Firefox 162.0.1 (headless Marionette, local HTTP proxy profile + real Codeforces API):
  - Light and dark runs: 15 canvases, 17 cards, 1 wrapper, settings count 16, theme select `auto`, no `liteMode`.
  - 1440 viewport: Tags Solved card 567×400, plot 355×366, legend 171×366, 39 rows, `scrollHeight` 1068, `overflow-y: auto`; Language chart 26 rows, `scrollHeight` 743. Headless Firefox reports scrollbar width 0 (hidden/overlay scrollbars in headless mode) while the list remains scrollable; a visible-window Firefox scrollbar check is listed as the remaining item.
  - Light wrapper/card `rgb(255,255,255)`, legend text `rgb(68,68,68)`; dark wrapper `rgb(30,30,30)`, card `rgb(37,37,37)`, legend text `rgb(201,201,201)`.
  - Export: light 1,960,719 B / dark 2,084,461 B, both 2400×9922 PNG; cropped exports inspected and include the right-side HTML legends with correct themes. Post-export title, header, wrapper width, button state, and 15 canvases restored.
  - Settings modal: 16 chart checkboxes + `#cf-theme-select` (auto/light/dark); no `liteMode`.
- Not automated / manual items: real `https://codeforces.com/profile/*` behind Cloudflare, visible-window Firefox scrollbar appearance, Edge smoke, `about:addons` permissions UI, AMO submission.

## Follow-up Adjustment (2026-12-17): Full-width language charts and readable language labels

- User feedback: the Language vs Difficulty chart was too narrow, Rust was missing from its x-axis labels, and the Tags Solved legend wrapped long labels in the half-width card.
- `tagsChart` (Tags Solved) and `langDiffChart` (Language vs Difficulty) are now full-width cards (`width: '100%'`). `langDiffChart` uses `kind: 'langDiff'` and its own `drawLangDifficultyChart` instead of the shared numeric `drawBarChart`; the old path sorted string language keys numerically and looked up rating colors with `Number(language)` (NaN → `#cccccc`), and ECharts auto-hid the second x-axis label.
- `drawLangDifficultyChart`: sorts by average rating descending, colors bars with `FLAT_COLORS[params.dataIndex % FLAT_COLORS.length]` (no shadow/gradient), `barWidth: '50%'`, y-axis named Rating, and x-axis labels use `interval: xData.length <= 8 ? 0 : 'auto'`, `rotate: 20`, `fontSize: 11`, `width: 150`, `overflow: 'truncate'`. With two languages both labels (`C++23 (GCC 14-64)`, `Rust 1.75.0 (2021)`) are always shown; dense language lists rotate and truncate instead of hiding labels.
- `errorDiagChart` moved after `speedChart` (before `maChart`) so every half-width card is paired. Current order: timeline, rating, tags (100%), lang (49%), verdict, attempts, participant, performance, memory, speed, errorDiag, ma (100%), timeOfDay (100%), weakness (100%), langDiff (100%), statsSummary, unsolved.
- Tests updated: `tests/chart-catalog.test.mjs` asserts the new order, the full widths and `kind: 'langDiff'`, and that half-width charts pair up with no orphan row. `tests/theme.test.mjs` asserts `drawLangDifficultyChart`, `case 'langDiff'`, the x-axis interval expression, and flat-palette bar colors. Automated suite: **21/21 pass**; lint remains 0 errors / 0 notices / 17 warnings; `git diff --check` clean.
- Chrome 158.0.8127.108 (headless HTTPS mock; two-language fixture derived from the real `tourist` response: C++23 submissions kept and all other submissions relabeled `Rust 1.75.0 (2021)`): tags and Language vs Difficulty cards are 1158×400 at a 1440 viewport; both bars use flat colors (`rgb(255,134,124)` / `rgb(255,119,169)` in light) and both x-axis labels render, verified in `cf-chrome-fix-langdiff-{light,dark}-1440.png`; tags legend has 39 rows, max label height 18px, 0 wrapped rows (screenshot `cf-chrome-fix-tags-light-1440.png`). Layout rows: tags 1040, lang/verdict 1456, attempts/participant 1872, performance/memory 2288, speed/errorDiag 2704, ma 3120, timeOfDay 3536, weakness 3952, langDiff 4368. At 900 viewport tags card is 823px (legend 252, scrollable); at 420 viewport card is 343px (legend 99, scrollable, no horizontal overflow, pageScrollW 405 = pageClientW 405). Exports: dark 2,661,331 B and light 2,511,282 B, both 2400×10736 PNG; post-export state restored. The half-width language pie still wraps long language names (2 rows, 36px each) — accepted because the requested full-width fix was for Language vs Difficulty and the remaining 7 half-width charts need pairs.
- Firefox 162.0.1 (headless Marionette, real `tourist` API, light and dark): tags and langDiff cards 1158×400; half-width pairs share rows (lang/verdict 1455, attempts/participant 1871, performance/memory 2287, speed/errorDiag 2703); tags legend 39 rows, max label height 18px, 0 wrapped; dark wrapper `rgb(30,30,30)` / card `rgb(37,37,37)`; light export 2,043,501 B, dark 2,187,620 B, both 2400×10754 PNG; post-export state restored.
- Manual items unchanged: real Codeforces profile behind Cloudflare, visible-window Firefox scrollbar, Edge smoke, `about:addons` permissions UI, AMO submission.
- Committed in `710a75f`; this design/plan/README update is committed separately.

## Follow-up Adjustment (2026-12-17): Spread pie colors across the palette

- User feedback: pie charts should keep the flat Material 400 palette, but adjacent slices should not take neighboring colors; when there are only a few categories the colors should be spread apart.
- Added `PIE_COLOR_ORDER = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 15, 7]` and `pieColors(count)` to `src/theme.js` (exported on `CFTheme`). `FLAT_COLORS` itself is unchanged; `pieColors(count)` maps each index through the fixed order and repeats the cycle for counts above 16. Adjacent positions in the cycle are at least three palette positions apart, including the wrap from 7 back to 0, and small counts get well-separated colors (2 → `#ff867c`, `#64d8cb`; 4 → `#ff867c`, `#64d8cb`, `#b085f5`, `#fffd61`).
- `content.js` `drawPieChart` now computes `const sliceColors = pieColors(dataArr.length)` after sorting the data and passes it to both ECharts (`color: sliceColors`) and the HTML legend swatch backgrounds (`sliceColors[index]`). This applies to every pie chart (Tags Solved, Programming Language, Verdict Distribution, Average Attempts to AC, Participant Type, Error Diagnosis). Bar and other non-pie colors are unchanged.
- Tests: `tests/theme.test.mjs` adds `pie colors spread the palette so adjacent slices stay distinct` (exact 16-color order, 4-color result, cyclic distance ≥ 3 for counts 2/3/4/5/8/16/39, empty results for 0/negative/non-numeric counts) and static assertions for `const sliceColors = pieColors(dataArr.length)`, `sliceColors[index]`, `color: sliceColors` and the removal of `FLAT_COLORS[index % FLAT_COLORS.length]` from `content.js`.

### Follow-up verification

- Automated: `node --test tests/*.test.mjs` — **22/22 pass**; `node --check content.js popup.js src/*.js` — exit 0; `git diff --check` — clean. `web-ext lint` — exit 0, **0 errors / 0 notices / 17 warnings** (same categories as before: 1 `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION`, 15 `UNSAFE_VAR_ASSIGNMENT`, 1 `DANGEROUS_EVAL`; no new warnings).
- Chrome 158.0.8127.108 (headless, HTTPS mock, two-language fixture generated from the real `tourist` response): 15 canvases, 17 cards, card layout unchanged at 1440/900/420. Tags Solved legend 39 rows; its first swatches now run coral → teal → blue-violet → pale yellow → lilac → light green → pale blue → orange → pink → green instead of neighboring palette steps (inspected `cf-chrome-fix-tags-light-1440.png`). The two-language pie uses coral and teal (`rgb(255,134,124)` + `#64d8cb`; inspected `cf-chrome-fix-lang-light-1440.png`) rather than adjacent colors. Dark theme keeps the same slice colors with card `rgb(37,37,37)` and text `rgb(201,201,201)` (inspected `cf-chrome-fix-tags-dark-1440.png`). Exports: light 2,523,756 B, dark 2,667,313 B, both 2400×10736 PNG; post-export state restored (15 canvases, 1 wrapper, title/header/button restored).
- Firefox 162.0.1 (headless Marionette, real `tourist` API, light and dark): 15 canvases, 17 cards, tags/langDiff cards 1158×400, tags legend 39 rows with max label height 18px and 0 wrapped rows; exports light 2,068,288 B / dark 2,199,330 B at 2400×10754 PNG; post-export state restored. The Firefox smoke log prints only the first swatch (`rgb(255,134,124)`); the same `pieColors` array drives every slice and legend row in both browsers, and the inspected Chrome screenshots show the spread order.
- Not automated / manual items unchanged: real `https://codeforces.com/profile/*` behind Cloudflare, visible-window Firefox scrollbar, Edge smoke, `about:addons` permissions UI, AMO submission.
- Committed in `c3239ff`; this design/plan/README update is committed separately.

## Follow-up Adjustment (2026-12-17): Adaptive gradient pie colors

- User feedback: the fixed spread order jumped around the palette; colors should stay a gradual palette progression, with spacing that adapts to the category count ("不是跳跃，我仍然希望颜色是渐变的").
- Replaced the fixed `PIE_COLOR_ORDER` zigzag with order-preserving adaptive sampling in `src/theme.js`: `pieColors(count)` now uses palette positions `Math.round(index * 16 / count)` for counts below 16, and walks positions `0..15` in order (repeating) for counts of 16 or more. `FLAT_COLORS` remains the unchanged Material 400 16-color palette; `content.js` still applies `sliceColors` to every pie chart and its legend.
- Result: 2 categories → coral/teal; 4 → coral/indigo/teal/pale yellow; 8 → every other palette color; 11 → positions 0,1,3,4,6,7,9,10,12,13,15; 16 → all 16 in palette order; 17+ → sequential palette cycle (17 → positions 0–15 then 0). Fewer categories get wide gaps, more categories get neighboring colors, and the sequence always advances along the palette's hue order (red → pink → purple → blue → cyan → green → yellow → orange).
- Tests updated: `tests/theme.test.mjs` asserts exact results for 2/4/8/16/17/39, strict palette-order progression and uniqueness for every count 1–16, shrinking first gaps (2→8, 4→4, 8→2, 16→1), and empty coercion cases.
- Verification: `node --test tests/*.test.mjs` — **22/22 pass**; `node --check content.js popup.js src/*.js` — exit 0; `git diff --check` — clean; `npx --yes web-ext lint --source-dir . --output json` — exit 0, **0 errors / 0 notices / 17 warnings** (same warning categories as before: 1 `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION`, 15 `UNSAFE_VAR_ASSIGNMENT`, 1 `DANGEROUS_EVAL`).
- Chrome 158.0.8127.108 headless: 15 canvases, 17 cards, layout unchanged at 1440/900/420; Tags Solved card 1158×400 with a 39-row scrollable legend; the inspected light and dark screenshots (`cf-chrome-fix-tags-light-1440.png`, `cf-chrome-fix-tags-dark-1440.png`) show the first legend rows in palette order — coral, pink, magenta, purple, indigo, light blue, cyan, aqua, teal, green, lime, pale yellow — and the ring advancing the same way. Dark wrapper `rgb(30,30,30)`, card `rgb(37,37,37)`, legend text `rgb(201,201,201)`. Exports: light 2,514,367 B, dark 2,661,957 B, both 2400×10736 PNG; post-export state restored.
- Firefox 162.0.1 headless (real `tourist` API, light and dark): 15 canvases, 17 cards, tags/langDiff cards 1158×400, tags legend 39 rows with 0 wrapped labels; light wrapper/card `rgb(255,255,255)`, dark wrapper `rgb(30,30,30)` / card `rgb(37,37,37)`; exports light 2,047,828 B / dark 2,187,955 B at 2400×10754 PNG; post-export state restored.
- Not automated / manual items unchanged: real Codeforces profile behind Cloudflare, visible-window Firefox scrollbar, Edge smoke, `about:addons` permissions UI, AMO submission.
- Committed in `9c066da`; this design/plan/README update is committed separately.
