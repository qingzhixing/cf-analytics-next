# Flat Colorful Style + Dark Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Restyle the dashboard to the reference flat Material 400 palette and add a theme system that follows the browser/OS `prefers-color-scheme` setting, with Auto/Light/Dark persistence and theme-following PNG export.

**Architecture:** Add a shared UMD theme module (`src/theme.js`) exposing palette, light/dark token sets, and pure resolution helpers. `content.js` resolves the active theme from `userSettings.theme` + `window.matchMedia('(prefers-color-scheme: dark)')`, passes tokens to every ECharts option and DOM surface, and re-renders on system theme changes in Auto mode. Remove `liteMode` because gradients, shadows, and blur are gone.

**Tech Stack:** Vanilla JavaScript, Manifest V3, Apache ECharts 5.4.2, html2canvas 1.4.1, Node built-in test runner, web-ext lint.

**Spec:** [docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md](../specs/2026-12-17-flat-theme-dark-mode-design.md)

## Global Constraints

- Zero build step; manifest load order must load `src/theme.js` before `content.js`.
- No new dependencies or vendored libraries.
- Keep all 15 charts, their order, widths, and analytics behavior; only visual style/layout and theme behavior change.
- Dark detection uses only `prefers-color-scheme` / `matchMedia`; do not inspect Codeforces page background.
- Keep English and Simplified Chinese strings in sync.
- Existing tests must keep passing; new modules follow the UMD pattern used by `src/analytics.js` and `src/download.js`.

## Review Focus

- System preference changes while Auto is active must re-render once and not leave duplicate wrappers or a stale settings modal. Covered by the theme listener test and the browser smoke test in Task 4.
- Missing/unknown saved theme values must behave as Auto instead of throwing or forcing dark. Covered by `theme.test.mjs` in Task 1.
- Dark exports must use a dark background with no white legend/chart-card patch. Covered by the export static test in Task 3 and the dark PNG smoke check in Task 4.
- Pie legends must show `name : value` for every slice in a right-side HTML list that scrolls with many tags; the ECharts donut stays on the left and the legend stays on the right at every width (no bottom-legend fallback). Covered by the static legend test in Task 2 plus visual smoke in Task 4.
- No gradients, shadows, blur, or dead lite-mode branch may remain. Covered by the flat-rendering static tests in Task 2 and `liteMode` assertion in Task 3.

---

### Task 1: Theme module and manifest wiring

**Files:**
- Create: `src/theme.js`
- Create: `tests/theme.test.mjs`
- Modify: `manifest.json` (content_scripts[0].js)
- Modify: `tests/chart-catalog.test.mjs` (manifest order assertion)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `globalThis.CFTheme = { FLAT_COLORS, THEMES, normalizeSetting, resolveName, get }`; also available via `require('../src/theme.js')`.

- [x] **Step 1: Write the failing test**

```js
// tests/theme.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const theme = require('../src/theme.js');

const expectedPalette = ['#ff867c', '#ff77a9', '#df78ef', '#b085f5', '#8e99f3', '#80d6ff', '#73e8ff', '#6ff9ff', '#64d8cb', '#98ee99', '#cfff95', '#ffff89', '#ffff8b', '#fffd61', '#ffd95b', '#ffa270'];

test('theme module exposes the flat Material 400 palette in reference order', () => {
  assert.deepEqual(theme.FLAT_COLORS, expectedPalette);
});

test('theme resolution follows prefers-color-scheme only in auto mode', () => {
  assert.equal(theme.resolveName('auto', true), 'dark');
  assert.equal(theme.resolveName('auto', false), 'light');
  assert.equal(theme.resolveName(undefined, true), 'dark');
  assert.equal(theme.resolveName('bogus', false), 'light');
  assert.equal(theme.resolveName('light', true), 'light');
  assert.equal(theme.resolveName('dark', false), 'dark');
  assert.equal(theme.normalizeSetting('light'), 'light');
  assert.equal(theme.normalizeSetting('dark'), 'dark');
  assert.equal(theme.normalizeSetting('auto'), 'auto');
  assert.equal(theme.normalizeSetting(42), 'auto');
});

test('light and dark themes expose the same keys and surfaces', () => {
  assert.deepEqual(Object.keys(theme.THEMES.dark).sort(), Object.keys(theme.THEMES.light).sort());
  assert.equal(theme.THEMES.light.background, '#ffffff');
  assert.equal(theme.THEMES.dark.background, '#1e1e1e');
  assert.equal(theme.get('auto', true), theme.THEMES.dark);
  assert.equal(theme.get('auto', false), theme.THEMES.light);
  assert.equal(theme.get('light', true), theme.THEMES.light);
  assert.equal(theme.get('dark', false), theme.THEMES.dark);
});
```

Update `tests/chart-catalog.test.mjs` manifest assertion to include `'src/theme.js'` between `'src/chart-catalog.js'` and `'src/download.js'`.

- [x] **Step 2: Run tests to verify they fail**

Run: `node --test tests/theme.test.mjs tests/chart-catalog.test.mjs`
Expected: FAIL with missing `src/theme.js` and a manifest order mismatch.

- [x] **Step 3: Implement `src/theme.js` and add it to the manifest**

Create the UMD module:

```js
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFTheme = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';
    // FLAT_COLORS, THEMES.light, THEMES.dark exactly as specified in the design doc section 3.
    return { FLAT_COLORS, THEMES, normalizeSetting, resolveName, get };
});
```

`normalizeSetting(value)` returns `'light'` or `'dark'` only for those exact strings, otherwise `'auto'`. `resolveName(setting, prefersDark)` returns the normalized value unless it is `'auto'`, in which case it returns `prefersDark ? 'dark' : 'light'`. `get(setting, prefersDark)` returns `THEMES[resolveName(setting, prefersDark)]`. Copy every token/value from the design doc table; both themes must have identical keys.

In `manifest.json`, the `content_scripts[0].js` array becomes:
```json
["lib/echarts.min.js", "lib/html2canvas.min.js", "src/analytics.js", "src/chart-catalog.js", "src/theme.js", "src/download.js", "content.js"]
```

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test tests/theme.test.mjs tests/chart-catalog.test.mjs`
Expected: PASS (3 theme tests + 4 catalog tests).

- [x] **Step 5: Commit**

```bash
git add src/theme.js tests/theme.test.mjs tests/chart-catalog.test.mjs manifest.json
git commit -m "feat: add shared flat theme tokens and dark-mode resolver"
```

---

### Task 2: Flat colorful rendering and themed dashboard surfaces in content.js

**Files:**
- Modify: `content.js`
- Modify: `tests/theme.test.mjs` (add static tests)

**Interfaces:**
- Consumes: `CFTheme` (`FLAT_COLORS`, `normalizeSetting`, `resolveName`, `get`), `window.matchMedia`.
- Produces: `getTheme()` in `content.js` returning the active token set; all chart and DOM rendering functions use those tokens. `drawCharts(res)` still has the same signature.

- [x] **Step 1: Add failing static tests**

Append to `tests/theme.test.mjs`:
```js
import { readFileSync } from 'node:fs';

test('content.js renders flat charts from shared theme tokens', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /CFTheme/);
  assert.match(content, /FLAT_COLORS/);
  assert.match(content, /prefers-color-scheme: dark/);
  assert.match(content, /matchMedia\(/);
  assert.doesNotMatch(content, /LinearGradient/);
  assert.doesNotMatch(content, /shadowBlur/);
  assert.doesNotMatch(content, /premiumColors/);
  assert.doesNotMatch(content, /backdrop-filter/);
  assert.match(content, /cf-pie-legend/);
  assert.match(content, /name \+ ' : ' \+ item\.value/);
  assert.match(content, /overflow-y: auto/);
  assert.match(content, /legend: \{ show: false \}/);
  assert.doesNotMatch(content, /isCompact/);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `node --test tests/theme.test.mjs`
Expected: FAIL on missing `CFTheme` / `prefers-color-scheme` and existing `LinearGradient` matches.

- [x] **Step 3: Implement flat rendering and theme tokens**

- At the top destructure from `globalThis.CFTheme` and create:
  ```js
  const { FLAT_COLORS } = globalThis.CFTheme;
  const darkModeQuery = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
  const getThemeSetting = () => globalThis.CFTheme.normalizeSetting(userSettings.theme);
  const getTheme = () => globalThis.CFTheme.get(getThemeSetting(), !!(darkModeQuery && darkModeQuery.matches));
  ```
  (`userSettings` is already defined before these helpers.)
- Replace `premiumColors` with `FLAT_COLORS`, `getPremiumTooltip` with flat `getTooltipStyle(tokens)` (theme background/border/text, `padding: [10, 15]`, `extraCssText: 'border-radius: 6px;'`), and `premiumGrid` with `chartGrid`.
- Add helpers `getTitleStyle(titleText, tokens)`, `categoryAxis(tokens)`, `valueAxis(tokens)`, `sliderDataZoom(tokens)` implementing the title, axis, split-line, and dataZoom styling from the design doc section 2/3.
- Restyle every function (`drawBarChart`, `drawPieChart`, `drawTimelineChart`, `drawScatterChart`, `drawSpeedChart`, `drawMACurveChart`, `drawTimeOfDayChart`, `drawTagWeaknessChart`) to call `const tokens = getTheme();`, use `getTitleStyle`, flat palettes/colors, themed axes, themed tooltip, `animation: false`, and no gradients/shadows/blur. Bar charts use `borderRadius: 0`; rating bars keep `getRatingColor`, all other bars use `FLAT_COLORS[index % FLAT_COLORS.length]`. Scatter uses flat colors at opacity 0.85; timeline/MA use flat area colors; dataZoom sliders use `sliderDataZoom(tokens)`.
- Rewrite `drawPieChart` per design/follow-up adjustment: flat `color: FLAT_COLORS`, hidden ECharts labels and legend, no center total, `itemStyle: { borderWidth: 0 }`; flex chart card with the ECharts donut on the left (`radius: ['42%', '70%']`, `center: ['50%', '56%']`) and a right-side HTML scrollable legend (`.cf-pie-legend`, 32% column, `overflow-y: auto`, 12px flat swatches, `textContent` = `name : value`). No compact bottom-legend fallback.
- Theme DOM surfaces with inline tokens: wrapper background/border/color in `initDashboardContainer`; header h2 color and header border; chart container background/border in `createChartContainer`; summary cards (flat border-left accent, no shadows/hover transforms, tokens for text/values); unsolved card/link/hover tokens; `showLoading` mask/card/title/text/track/accent, removing gradients and backdrop blur (keep the button/progress transitions).
- Remove all `userSettings.liteMode` branches from chart/loading/tooltip code (the settings modal toggle itself is removed in Task 3).

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test tests/theme.test.mjs` then `node --check content.js`
Expected: PASS and syntax OK.

- [x] **Step 5: Commit**

```bash
git add content.js tests/theme.test.mjs
git commit -m "feat: render dashboard charts in flat colorful style"
```

---

### Task 3: Theme selector, system-change redraw, and themed PNG export

**Files:**
- Modify: `content.js`
- Modify: `tests/theme.test.mjs`

**Interfaces:**
- Consumes: `getThemeSetting()`, `getTheme()`, `darkModeQuery`, `chartInstances`, `drawCharts(res)`, `userSettings`.
- Produces: theme setting `userSettings.theme`, `<select id="cf-theme-select">`, `handleSystemThemeChange()`, `lastRenderedData`; export background from `getTheme().background`.

- [x] **Step 1: Add failing tests**

Append to `tests/theme.test.mjs`:
```js
test('content.js persists and follows the theme setting', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /cf-theme-select/);
  assert.match(content, /themeLabel/);
  assert.match(content, /themeAuto/);
  assert.match(content, /themeLight/);
  assert.match(content, /themeDark/);
  assert.match(content, /userSettings\.theme\s*=\s*themeSelect\.value/);
  assert.match(content, /addEventListener\('change',\s*handleSystemThemeChange\)/);
  assert.match(content, /addListener\(handleSystemThemeChange\)/);
  assert.match(content, /backgroundColor:\s*getTheme\(\)\.background/);
  assert.doesNotMatch(content, /liteMode/);
  assert.doesNotMatch(content, /setPieLegendExportMode/);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `node --test tests/theme.test.mjs`
Expected: FAIL on missing `cf-theme-select`, theme save, listener, and export background.

- [x] **Step 3: Implement theme setting, auto redraw, export, and lite-mode removal**

- Add i18n keys `themeLabel`, `themeAuto`, `themeLight`, `themeDark` to both `en` and `zh` (values in design doc section 4); delete `liteMode` from both.
- Recreate the settings modal on every open (remove any existing `#cf-settings-modal` first). Build it with current theme tokens. Add the theme `<select id="cf-theme-select">` with `auto`/`light`/`dark` options and labels from i18n; set its value from `getThemeSetting()`. Keep the chart checkbox list generated from `chartCatalog.filter(item => !item.always)`; remove the lite-mode divider/label. Cancel removes the modal; Save stores each checkbox in `userSettings` and sets `userSettings.theme = themeSelect.value`, saves to localStorage, removes the modal, disposes charts, and calls `drawCharts(res)`.
- Track `let lastRenderedData = null;` and set it at the top of `drawCharts(res)`. Add:
  ```js
  const handleSystemThemeChange = () => {
      if (getThemeSetting() !== 'auto' || !lastRenderedData) return;
      const modal = document.getElementById('cf-settings-modal');
      if (modal) modal.remove();
      chartInstances.forEach(chart => chart && chart.dispose());
      chartInstances.length = 0;
      drawCharts(lastRenderedData).catch(err => console.error('Failed to redraw for theme change', err));
  };
  if (darkModeQuery) {
      if (typeof darkModeQuery.addEventListener === 'function') darkModeQuery.addEventListener('change', handleSystemThemeChange);
      else if (typeof darkModeQuery.addListener === 'function') darkModeQuery.addListener(handleSystemThemeChange);
  }
  ```
  Place the listener setup before `init();` so `drawCharts` is hoisted and available.
- Export handler: remove `setPieLegendExportMode`, `legendModified`, and all calls; after setting wrapper width to 1200px call `chartInstances.forEach(chart => chart && chart.resize())`, then wait 800ms; use `backgroundColor: getTheme().background`; in `finally`, after restoring wrapper width/title/header/button, call `chartInstances.forEach(chart => chart && chart.resize())`.
- Remove the remaining `liteMode` setting UI and localStorage references.

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test tests/*.test.mjs` then `node --check content.js`
Expected: all tests PASS and syntax OK.

- [x] **Step 5: Commit**

```bash
git add content.js tests/theme.test.mjs
git commit -m "feat: add theme setting, OS dark-mode redraw, and themed export"
```

---

### Task 4: Docs, browser verification, and final checks

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md` (verification results)
- Temp only: smoke scripts/logs under `C:/Users/qingzhixing/AppData/Local/Temp/`

**Interfaces:**
- Consumes: all prior tasks.
- Produces: updated docs and recorded verification evidence.

- [x] **Step 1: Update README and docs**

- Features: mention flat Material 400 colorful style, left-aligned titles with value legends, Auto/Light/Dark theme following browser/OS `prefers-color-scheme`, and theme-following export.
- Project Structure: add `src/theme.js` (palette + light/dark tokens + resolver) and mention `tests/theme.test.mjs` in Optional checks.
- Documentation: link this design doc.
- Append a Verification Results section to the design doc with commands, pass counts, lint summary, and light/dark smoke outputs.

- [x] **Step 2: Run automated checks**

Run:
```bash
node --test tests/*.test.mjs
node --check content.js popup.js src/*.js
npx --yes web-ext lint --source-dir . --output json > "$TMPD/theme-lint.json"
git diff --check
```
Expected: all tests pass; syntax checks exit 0; lint exits 0 (0 errors, no new warnings beyond existing vendor/UNSAFE_VAR_ASSIGNMENT list); diff check clean.

- [x] **Step 3: Run Firefox and Chrome mock smokes in light and dark**

Reuse the existing temp scripts (Firefox proxy smoke `cf-fx-proxy-smoke.cjs`, Chrome HTTPS smoke `cf-chrome-reg2.cjs`) and extend them (temp copies only) to verify:
- Light run: 15 canvases, 16 chart checkboxes + theme selector, 15 canvases after closing/opening tagsChart, export PNG has light background.
- Dark run: Firefox `layout.css.prefers-color-scheme.content-override = 0` (or equivalent pref) / Chrome CDP `Emulation.setEmulatedMedia` with `prefers-color-scheme: dark`; wrapper background `#1e1e1e`, 15 canvases, export PNG has dark background and non-trivial size.
- Auto redraw: toggle emulated media while dashboard is open and verify canvases stay 15 and no duplicate wrapper; manual Light/Dark setting persists in localStorage and overrides system preference.
- Record pass/fail lines and export file sizes in the design doc. Inspect at least one light and one dark screenshot with the image viewer.

- [x] **Step 4: Commit docs and final verification notes**

```bash
git add README.md docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md
git commit -m "docs: document flat theme and dark mode"
```

- [x] **Step 5: Report manual items**

State what remains manual: real Codeforces profile behind Cloudflare, about:debugging/about:addons permissions, Edge, and AMO submission.

---

## Execution Notes (2026-12-17)

- Committed as `9e6959d` (theme module + manifest + tests), `a047e0a` (flat rendering in content.js + static tests), `eb9472d` (theme selector, system redraw, themed export, liteMode removal), `7e1d7fe` (fix: mount settings modal content before appending to body). Docs commit follows this plan.
- All Task 1–3 checkboxes completed; test count reached 20/20 (`tests/theme.test.mjs` has 5 tests: palette, resolver, token parity, flat-rendering static assertions, theme setting / system redraw / export / liteMode-removal static assertions).
- Deviation found by browser smoke: the Task 3 modal rewrite lost `modal.appendChild(content)` before `document.body.appendChild(modal)`, so the settings modal had no controls. Fixed in `7e1d7fe`; `tests/theme.test.mjs` now asserts `/modal\.appendChild\(content\)/`.
- Task 4 smoke used temp scripts `C:/Users/qingzhixing/AppData/Local/Temp/cf-fx-theme-smoke.cjs` (Firefox 162.0.1 via Marionette + local proxy mock with real API fixture) and `cf-chrome-theme-smoke.cjs` (Chrome 158.0.8127.108 + HTTPS mock + CDP `Emulation.setEmulatedMedia`). Both light and dark runs verify: 15 canvases, 16 chart checkboxes + theme select, tags off/on, manual Light/Dark reload persistence, Auto system-preference redraw with 1 wrapper, PNG export backgrounds (light `#ffffff`, dark `#1e1e1e`) and 2400px width, export state restoration. Logs and screenshots are under `cf-{fx,chrome}-theme-*` in the temp directory.
- Not automated: real `https://codeforces.com/profile/*` (Cloudflare challenge in headless), Edge smoke, `about:addons` host-permission UI, popup (unchanged by this work; covered by earlier Firefox smoke), and AMO submission.

## Follow-up UI Adjustment (2026-12-17)

- User asked for the pie chart legend to match the reference extension: a scrollable right-side list of 12px color swatches with `name : value` rows.
- Replaced the ECharts legend with an HTML `.cf-pie-legend` column inside a flex chart card (ECharts donut left, HTML list right); removed `isCompact`, `formatLegend`, and the bottom-legend fallback. Tests updated accordingly.
- Committed in `adf3acd` (code, tests, README, and docs together); see the design doc Follow-up Adjustment section for verification evidence.

## Follow-up Adjustment (2026-12-17): Full-width charts and language labels

- User reported that the Language vs Difficulty chart was too narrow and its second language (Rust) label did not render, and that the Tags Solved legend was cramped.
- Implemented: `tagsChart` and `langDiffChart` are full-width (`100%`); `langDiffChart` uses `kind: 'langDiff'` with a dedicated `drawLangDifficultyChart` (average-rating sort, flat palette by index, Rating y-axis, explicit x-axis label interval/rotation/truncation); `errorDiagChart` moved after `speedChart` so half-width charts pair equally. Tests updated in `tests/chart-catalog.test.mjs` and `tests/theme.test.mjs`.
- Verification: `node --test tests/*.test.mjs` 21/21; `node --check` exit 0; `web-ext lint` 0 errors / 0 notices / 17 warnings; `git diff --check` clean. Chrome 158.0.8127.108 two-language fixture and Firefox 162.0.1 real `tourist` API (light and dark) both show tags/langDiff at 1158×400 with paired half-width rows, tags legend labels unwrapped (max 18px, 39 rows, scrollable), and full-width exports (Chrome light 2,511,282 B / dark 2,661,331 B at 2400×10736; Firefox light 2,043,501 B / dark 2,187,620 B at 2400×10754).
- Code committed in `710a75f`; documentation updates committed separately. Full evidence is in the design doc Follow-up Adjustment section.

## Follow-up Adjustment (2026-12-17): Pie color spread

- User feedback: keep the flat palette, but do not use neighboring palette colors for neighboring pie slices; categories should be spread when there are few.
- `src/theme.js`: added `PIE_COLOR_ORDER = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 15, 7]` and `pieColors(count)`, exported as `pieColors`; `FLAT_COLORS` unchanged.
- `content.js`: `drawPieChart` computes `const sliceColors = pieColors(dataArr.length)` and uses it for ECharts `color` and the HTML legend swatches; non-pie charts unchanged.
- `tests/theme.test.mjs`: added palette-spread test and static assertions; suite now **22/22**.
- Verification: `node --test tests/*.test.mjs` 22/22; `node --check` exit 0; `git diff --check` clean; `web-ext lint` 0 errors / 0 notices / 17 warnings (unchanged); Chrome 158.0.8127.108 and Firefox 162.0.1 headless smokes pass with unchanged layout, spread colors visible in Chrome screenshots, and exports at 2400×10736 (Chrome) / 2400×10754 (Firefox).
- Committed in `c3239ff`; documentation committed separately. Full evidence is in the design doc Follow-up Adjustment section.

## Follow-up Adjustment (2026-12-17): Adaptive gradient pie colors

- User clarified that the fixed spread order jumped around the palette and that colors should stay gradual: "不是跳跃，我仍然希望颜色是渐变的。"
- Replaced `PIE_COLOR_ORDER` in `src/theme.js` with order-preserving adaptive sampling in `pieColors(count)`: counts 1–16 use `round(index * 16 / count)`, so few categories get widely separated colors and more categories get closer ones; counts ≥16 walk the palette in order and repeat. `FLAT_COLORS` and `content.js` are unchanged. This supersedes the fixed `PIE_COLOR_ORDER` from the spread follow-up above.
- `tests/theme.test.mjs`: replaced the spread-order test with gradient/adaptive-spacing assertions; `node --test tests/*.test.mjs` is **22/22**.
- Verification: tests 22/22; `node --check` exit 0; `git diff --check` clean; `web-ext lint` 0 errors / 0 notices / 17 warnings; Chrome 158 and Firefox 162 headless light/dark smokes pass with unchanged layout and exports (Chrome 2400×10736, light 2,514,367 B / dark 2,661,957 B; Firefox 2400×10754, light 2,047,828 B / dark 2,187,955 B). The Chrome Tags Solved screenshot shows legend rows advancing in palette order.
- Committed in `9c066da`; documentation and README committed separately.
