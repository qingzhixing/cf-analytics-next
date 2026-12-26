import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const theme = require('../src/theme.js');
const settingsModal = readFileSync(new URL('../src/settings-modal.js', import.meta.url), 'utf8');
const dataExportModal = readFileSync(new URL('../src/data-export-modal.js', import.meta.url), 'utf8');

const expectedPalette = ['#ff867c', '#ff77a9', '#df78ef', '#b085f5', '#8e99f3', '#80d6ff', '#73e8ff', '#6ff9ff', '#64d8cb', '#98ee99', '#cfff95', '#ffff89', '#ffff8b', '#fffd61', '#ffd95b', '#ffa270'];

test('theme module exposes the flat Material 400 palette in reference order', () => {
  assert.deepEqual(theme.FLAT_COLORS, expectedPalette);
});

test('pie colors follow the palette gradient with spacing scaled by category count', () => {
  const paletteIndex = color => expectedPalette.indexOf(color);
  assert.deepEqual(theme.pieColors(2), [0, 8].map(index => expectedPalette[index]));
  assert.deepEqual(theme.pieColors(4), [0, 4, 8, 12].map(index => expectedPalette[index]));
  assert.deepEqual(theme.pieColors(8), [0, 2, 4, 6, 8, 10, 12, 14].map(index => expectedPalette[index]));
  assert.deepEqual(theme.pieColors(16), expectedPalette);

  for (let count = 1; count <= 16; count += 1) {
    const indices = theme.pieColors(count).map(paletteIndex);
    assert.equal(indices.length, count);
    assert.equal(new Set(indices).size, count, `count ${count}: colors must be unique`);
    assert.equal(indices[0], 0);
    for (let i = 1; i < indices.length; i += 1) {
      assert.ok(indices[i] > indices[i - 1], `count ${count}: palette indices must advance`);
    }
  }

  const firstGap = count => {
    const indices = theme.pieColors(count).map(paletteIndex);
    return indices[1] - indices[0];
  };
  assert.deepEqual([2, 4, 8, 16].map(firstGap), [8, 4, 2, 1]);

  assert.deepEqual(theme.pieColors(17).map(paletteIndex), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]);
  assert.deepEqual(theme.pieColors(39), Array.from({ length: 39 }, (_, index) => expectedPalette[index % expectedPalette.length]));
  assert.deepEqual(theme.pieColors(0), []);
  assert.deepEqual(theme.pieColors(-3), []);
  assert.deepEqual(theme.pieColors('nope'), []);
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


test('content.js renders flat charts from shared theme tokens', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /CFTheme/);
  assert.match(content, /FLAT_COLORS/);
  assert.match(content, /const \{ FLAT_COLORS, pieColors \} = globalThis\.CFTheme;/);
  assert.match(content, /const sliceColors = pieColors\(mergedEntries\.length\);/);
  assert.match(content, /sliceColors\[index\]/);
  assert.match(content, /color: sliceColors,/);
  assert.match(content, /FLAT_COLORS\[index % FLAT_COLORS\.length\]/);
  assert.match(content, /prefers-color-scheme: dark/);
  assert.match(content, /matchMedia\(/);
  assert.match(content, /globalThis\.CFTheme\.get\(userSettings\.theme \|\| 'auto',\s*!!\(darkModeQuery && darkModeQuery\.matches\)\)/);
  assert.doesNotMatch(content, /LinearGradient/);
  assert.doesNotMatch(content, /shadowBlur/);
  assert.doesNotMatch(content, /premiumColors/);
  assert.doesNotMatch(content, /backdrop-filter/);
  assert.match(content, /cf-pie-legend/);
  assert.match(content, /entry\.label \+ ' : ' \+ entry\.value/);
  assert.match(content, /overflow-y: auto/);
  assert.match(content, /const pieMerge = globalThis\.CFPieMerge;/);
  assert.match(content, /function mergePieEntries\(entries\)/);
  assert.match(content, /return pieMerge\.mergeEntries\(entries, \{ otherLabel: t\('otherSlices'\) \}\);/);
  assert.doesNotMatch(content, /const PIE_TOP_N = 8;/);
  assert.match(content, /function renderPieBody\(/);
  assert.match(content, /itemStyle: \{ borderWidth: 2, borderColor: tokens\.card \}/);
  assert.doesNotMatch(content, /border: 2px solid ' \+ tokens\.axis/);
  assert.match(content, /width: 12px; height: 12px; border-radius: 0;/);
  assert.match(content, /legend: \{ show: false \}/);
  assert.match(content, /function drawLangStatsChart\(/);
  assert.match(content, /case 'langStats':/);
  assert.match(content, /drawLangStatsChart\(spec\.id, title, analytics \? analytics\.lang : \{\}, analytics \? analytics\.langDifficulty : \{\}, width\)/);
  assert.match(content, /interval: entries\.length <= 6 \? 0 : 'auto'/);
  assert.match(content, /rotate: entries\.length > 8 \? 28 : 0,/);
  assert.match(dataExportModal, /if \(progressActive\(\)\) return;/);
  assert.match(content, /FLAT_COLORS\[index % FLAT_COLORS\.length\]/);
  assert.doesNotMatch(content, /isCompact/);
  assert.doesNotMatch(content, /orient: 'horizontal'/);
  assert.doesNotMatch(content, /orient: 'vertical'/);
});

test('pie legend expands merged Other slices and trajectory hover covers the whole timeline', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /if \(entry\.isOther && Array\.isArray\(entry\.mergedEntries\) && entry\.mergedEntries\.length > 0\) \{/);
  assert.match(content, /childrenDom\.setAttribute\('data-cf-pie-other-items', String\(entry\.mergedEntries\.length\)\);/);
  assert.match(content, /entry\.mergedEntries\.forEach\(function \(mergedEntry\) \{/);
  assert.match(content, /childRow\.setAttribute\('data-cf-pie-other-item', mergedEntry\.label\);/);
  assert.match(content, /padding-left: 19px;/);

  const trajectory = content.slice(content.indexOf('function drawContestTrajectoryChart('), content.indexOf('function drawContestAbilityChart('));
  assert.match(trajectory, /trigger: 'axis',/);
  assert.match(trajectory, /axisPointer: \{ type: 'line', lineStyle: \{ color: tokens\.axisPointer \} \},/);
  assert.match(trajectory, /const axisValue = Number\(list\[0\]\.axisValue\);/);
  assert.match(trajectory, /Math\.abs\(x - axisValue\)/);
  assert.ok(trajectory.includes('sessionById.get(data.sessionId)'));
  assert.doesNotMatch(trajectory, /trigger: 'item'/);
});

test('dashboard mounts inside pageContent and chart cards use symmetric vertical padding', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /document\.getElementById\('pageContent'\)\.appendChild\(container\);/);
  assert.match(content, /container\.style\.cssText = 'margin-top: 2em; padding: 20px;/);
  assert.doesNotMatch(content, /mountDashboardContainer/);
  assert.doesNotMatch(content, /width: 100%; max-width: none;/);
  assert.doesNotMatch(content, /padding:\s*2em 1em 0 1em/);
  assert.equal((content.match(/padding:\s*2em 1em;/g) || []).length, 2);
});


test('weakness chart ranks weakest tags on a 1-based scale with sample counts', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.ok(content.includes('function drawTagWeaknessChart(id, titleText, tagData, width, view) {'));
  assert.ok(content.includes('const minSolved = countAtLeast(3) >= 5 ? 3 : (countAtLeast(2) >= 5 ? 2 : 1);'));
  assert.ok(content.includes('eligible.sort(function (a, b) { return (b.avg - a.avg) || (b.solved - a.solved) || (b.tries - a.tries)'));
  assert.ok(content.includes("const chartDom = createChartContainer(id, width, '480px');"));
  assert.ok(content.includes('min: 1,'));
  assert.ok(content.includes('inverse: true,'));
  assert.ok(content.includes('weaknessSubtitle'));
  assert.ok(content.includes('weaknessExtra'));
  assert.ok(content.includes('if (entry.isOther)'));
  assert.ok(content.includes('mergedCount'));
  assert.ok(content.includes('markLine: overallAvg > 0'));
  assert.ok(content.includes("subtext: t('weaknessSubtitle', { shown: shown.length, total: eligible.length, min: minSolved }) + (overallAvg > 0 ? ' · ' + t('weaknessRef'"));
  assert.ok(content.includes('label: { show: false },'));
  assert.ok(!content.includes('dataZoom: [{ ...sliderDataZoom(tokens), yAxisIndex: 0'));
  assert.ok(content.includes("if (spec.kind === 'weakness' || spec.kind === 'tagsBar') return '480px';"));
  assert.ok(content.includes('if (!cachedAnalytics.tagStats || cachedAnalytics.analyticsVersion !== ANALYTICS_VERSION)'));
  assert.ok(!content.includes('cached.analytics = cachedAnalytics'));
  assert.ok(content.includes('const cacheEntry = {'));
});

test('popup and page expose theme and language settings and content follows storage changes', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const exportStage = readFileSync(new URL('../src/export-stage.js', import.meta.url), 'utf8');
  const popupJs = readFileSync(new URL('../popup.js', import.meta.url), 'utf8');
  const popupHtml = readFileSync(new URL('../popup.html', import.meta.url), 'utf8');
  for (const id of ['popup-language', 'popup-theme']) {
    assert.match(popupHtml, new RegExp('id="' + id + '"'));
  }
  for (const id of ['popup-widget-list', 'popup-widget-library', 'popup-reset']) {
    assert.doesNotMatch(popupHtml, new RegExp('id="' + id + '"'));
  }
  assert.match(popupHtml, /src="src\/i18n\.js"[\s\S]*src="src\/theme\.js"[\s\S]*src="src\/settings\.js"[\s\S]*src="popup\.js"/);
  assert.doesNotMatch(popupHtml, /src="src\/chart-catalog\.js"/);
  assert.match(popupJs, /const settingsApi = globalThis\.CFSettings;/);
  assert.match(popupJs, /themeApi\.resolveName\(settings\.theme, dark\)/);
  assert.match(popupJs, /settings\.language = event\.target\.value === 'zh' \? 'zh' : 'en';/);
  assert.match(popupJs, /settingsApi\.save\(Object\.assign\(\{\}, settings\)\);/);
  assert.doesNotMatch(popupJs, /CFChartCatalog|catalog\.|widgetLayout|popup-widget|popup-reset|moveWidget|updateLayout|resetLayout/);
  assert.match(content, /function initializeSettings\(\)/);
  assert.match(content, /async function initializeSettings\(\) \{\s*let loaded = \{\};[\s\S]*?applySettings\(loaded\);[\s\S]*?subscribeSettings\(\);/);
  assert.match(content, /settingsApi\.subscribe\(function \(raw\)/);
  assert.match(content, /addEventListener\('change', handleSystemThemeChange\)/);
  assert.match(content, /addListener\(handleSystemThemeChange\)/);
  assert.match(exportStage, /backgroundColor:\s*tokens\.background/);
  assert.match(content, /makeHeaderButton\('cf-settings-btn', t\('btnSettings'\), openSettingsModal\)/);
  assert.match(content, /function openSettingsModal\(\)/);
  assert.match(settingsModal, /overlay\.id = 'cf-settings-modal'/);
  assert.doesNotMatch(content, /liteMode/);
  assert.doesNotMatch(content, /setPieLegendExportMode/);
});

test('KPI cards use per-stat colors and the interface stays flat with sharp corners', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const themeSource = readFileSync(new URL('../src/theme.js', import.meta.url), 'utf8');
  const popupHtml = readFileSync(new URL('../popup.html', import.meta.url), 'utf8');
  for (const token of ['summaryTotal', 'summarySolved', 'summaryContests', 'summaryHighest', 'summaryAverage', 'summaryAcRate', 'summaryStreak', 'summaryPoints']) {
    assert.match(content, new RegExp('color: tokens\\.' + token));
  }
  assert.match(content, /card\.className = 'cf-kpi-card';/);
  assert.match(content, /card\.setAttribute\('data-cf-kpi', item\.key\);/);
  assert.match(content, /border-left: 4px solid ' \+ item\.color/);
  assert.match(content, /color: ' \+ item\.color/);
  assert.match(themeSource, /summaryContests: '#17a2b8'/);
  assert.match(themeSource, /summaryAverage: '#e83e8c'/);
  assert.match(themeSource, /summaryContests: '#73e8ff'/);
  assert.match(themeSource, /summaryAverage: '#ff8fc7'/);
  assert.match(content, /border-top: 3px solid ' \+ tokens\.accent/);
  assert.doesNotMatch(content, /border-radius: [1-9]|border-radius: 50%/);
  assert.doesNotMatch(content, /box-shadow(?!:\s*none)/);
  assert.doesNotMatch(content, /gradient/);
  assert.doesNotMatch(popupHtml, /border-radius: [1-9]|border-radius: 50%|box-shadow|gradient/);
  assert.match(popupHtml, /border-top: 3px solid var\(--accent\)/);
  assert.ok(content.includes("'#cf-analytics-wrapper .cf-kpi-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 16px; }',"));
  assert.ok(content.includes("'#cf-analytics-wrapper .cf-kpi-row.cf-kpi-row-compact { grid-template-columns: repeat(2, minmax(0, 1fr)); }',"));
  assert.ok(content.includes("row.className = getEffectiveViewportWidth() < 800 ? 'cf-kpi-row cf-kpi-row-compact' : 'cf-kpi-row';"));
  assert.ok(content.includes('padding: 14px 16px; min-width: 0; min-height: 92px;'));
  assert.ok(content.includes('font-size: 0.88em; color: '));
  assert.ok(content.includes('font-size: 1.9em; font-weight: bold; color: '));
});

test('content.js persists language, widget layout, and dashboard interaction settings and guards the analytics cache version', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const i18nSource = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');

  const expectedText = [
    ['metricSubmissions', 'Submissions', '提交数'],
    ['chartHBar', 'Horizontal', '横向'],
    ['chartVBar', 'Vertical', '纵向'],
    ['showAll', 'Show all', '全部展开'],
    ['collapse', 'Collapse', '收起'],
    ['languageLabel', 'Language', '语言'],
    ['seriesLabel', 'Series', '系列'],
    ['popupTitle', 'Codeforces Analytics Next', 'Codeforces Analytics Next'],
    ['btnGoToCF', 'Go to Codeforces', '前往 Codeforces'],
    ['otherSlices', 'Other', '其他'],
    ['btnEditLayout', 'Edit layout', '编辑布局'],
    ['btnDoneEditing', 'Done editing', '完成编辑'],
    ['layoutCancel', 'Cancel editing', '取消编辑'],
    ['layoutLibrary', 'Widget library', '控件库'],
    ['layoutReset', 'Reset layout', '重置布局'],
    ['widgetMoveUp', 'Move up', '上移'],
    ['widgetMoveDown', 'Move down', '下移'],
    ['widgetHide', 'Hide', '隐藏'],
    ['widgetAdd', 'Add', '添加'],
    ['libraryEmpty', 'All widgets are on the dashboard.', '所有控件都已显示。'],
  ];
  for (const [key, en, zh] of expectedText) {
    assert.ok(i18nSource.includes(key + ": '" + en + "'"), 'missing en ' + key);
    assert.ok(i18nSource.includes(key + ": '" + zh + "'"), 'missing zh ' + key);
  }
  assert.ok(i18nSource.includes("weaknessSubtitle: '{shown} tags · ≥{min} solved · first-try AC excluded · scroll to view'"));
  assert.ok(i18nSource.includes("weaknessSubtitle: '共 {shown} 个标签 · 至少 {min} 题 · 不含首次通过 · 滚动查看'"));
  assert.ok(!i18nSource.includes('1.0 = first-try AC'));
  assert.ok(!i18nSource.includes('1.0 = 首次通过'));

  assert.match(content, /const \{ processSubmissions, ANALYTICS_VERSION \} = globalThis\.CFAnalytics;/);
  assert.match(content, /function normalizeLanguage\(value\)/);
  assert.match(content, /currentLang = normalizeLanguage\(userSettings\.language\);/);
  assert.ok(content.includes("let currentLang = 'en';"));
  assert.match(content, /function normalizeLanguage\(value\) \{\s*return value === 'zh' \? 'zh' : 'en';\s*\}/);
  assert.doesNotMatch(content, /navigator\.language|navigator\.languages/);
  assert.match(content, /function growthSpecHasMetric\(spec, key\)/);
  assert.match(content, /growthVolumeChart: 'growthChart',/);
  assert.doesNotMatch(content, /const growthMetrics =/);
  assert.doesNotMatch(content, /userSettings\.growthMetrics =/);
  assert.match(content, /function normalizeSettings\(raw\)/);
  assert.match(content, /function applySettings\(raw\)/);
  assert.match(content, /function buildSettingsPatch\(\)/);
  assert.match(content, /source\.language = normalizeLanguage\(source\.language\);/);
  assert.match(content, /const normalizedLayout = chartCatalog\.normalizeWidgetLayout\(source\.widgetLayout\);/);
  assert.match(content, /source\.widgetLayout = normalizedLayout/);
  assert.match(content, /chartCatalog\.defaultWidgetLayout\.filter\(function \(entry\) \{/);
  assert.match(content, /const LEGACY_WIDGET_FLAGS = \{/);
  assert.match(content, /if \(!layoutEditing\) widgetLayout = userSettings\.widgetLayout\.map\(copyLayoutEntry\);/);
  assert.match(content, /let layoutEditSnapshot = null;/);
  assert.match(content, /if \(layoutEditing && !force\) return;/);
  assert.match(content, /layoutEditSnapshot = widgetLayout\.map\(copyLayoutEntry\);/);
  assert.doesNotMatch(content, /tagsChartShowAll|weaknessChartShowAll/);
  assert.match(content, /settingsApi\.update\(patch\)/);

  assert.doesNotMatch(content, /const CHART_VIEW_DEFAULTS/);
  assert.doesNotMatch(content, /const VIEW_MODES/);
  assert.doesNotMatch(content, /let currentTab/);
  assert.doesNotMatch(content, /const TABS/);
  assert.doesNotMatch(content, /verdictChartView: 'pie'/);
  assert.doesNotMatch(content, /let verdictChartView/);
  assert.doesNotMatch(content, /let speedChartView/);
  assert.doesNotMatch(content, /let attemptsParticipantChartView/);
  assert.doesNotMatch(content, /let errorDiagChartView/);
  assert.doesNotMatch(content, /let tagsView =/);
  assert.doesNotMatch(content, /let weaknessView =/);
  assert.doesNotMatch(content, /function isChartEnabled/);

  assert.match(content, /const settingsApi = globalThis\.CFSettings;/);
  assert.match(content, /settingsApi\.subscribe\(function \(raw\)/);
  assert.match(content, /applySettings\(normalized\);/);
  assert.match(content, /function initializeSettings\(\)/);
  assert.doesNotMatch(content, /data-cf-setting-id/);
  assert.doesNotMatch(content, /cf-lang-toggle|localStorage/);
  assert.match(content, /makeHeaderButton\('cf-settings-btn', t\('btnSettings'\), openSettingsModal\)/);
  assert.match(settingsModal, /themeSelect\.id = 'cf-theme-select'/);
  assert.match(settingsModal, /languageSelect\.id = 'cf-language-select'/);
  assert.match(settingsModal, /saveBtn\.id = 'cf-settings-save'/);
  assert.match(content, /globalThis\.CFSettingsModal\.createSettingsModal\(/);

  assert.match(content, /if \(!cachedAnalytics\.tagStats \|\| cachedAnalytics\.analyticsVersion !== ANALYTICS_VERSION\)/);
});

test('horizontal bar grids keep axis labels visible and shrink label width with the card', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /function getLabelColumnWidth\(kind, compact, chartWidth\)/);
  assert.match(content, /const LABEL_COLUMN_RULES = \{/);
  assert.ok(content.includes("tagsBar: { min: 84, max: 180, ratio: 0.24 },"));
  assert.ok(content.includes("weakness: { min: 76, max: 200, ratio: 0.26 },"));
  assert.ok(content.includes("categorical: { min: 64, max: 140, ratio: 0.2 }"));
  assert.match(content, /function getChartHostWidth\(host\)/);
  assert.match(content, /function isNarrowChart\(chartWidth\)/);
  assert.match(content, /function visibleBarRows\(host, maxRows, topPx\)/);
  assert.ok(content.includes("grid: { left: labelWidth + 12, right: narrow ? 44 : 78, top: 54, bottom: 36, containLabel: false },"));
  assert.ok(content.includes("grid: { left: labelWidth + 12, right: narrow ? 76 : 132, top: 52, bottom: 36, containLabel: false },"));
  assert.ok(content.includes("grid: { left: labelWidth + 12, right: compact ? 44 : 78, top: 54, bottom: 36, containLabel: false },"));
  assert.doesNotMatch(content, /bottom: '3%', containLabel: false/);
  assert.ok(content.includes("axisLabel: { color: tokens.axis, width: labelWidth, overflow: 'truncate' }"));
  assert.ok(content.includes('const rowLimit = visibleBarRows(host, allEntries.length, 54);'));
  assert.ok(content.includes('const rowLimit = visibleBarRows(host, shown.length, 52);'));
  assert.ok(content.includes('const rowLimit = visibleBarRows(host, entries.length, 54);'));
  assert.ok(content.includes('hideOverlap: true'));
  assert.ok(content.includes('function buildBarRowDataZoom(rowLimit, tokens, options) {'));
  assert.ok(content.includes('const dataZoom = allEntries.length > rowLimit ? buildBarRowDataZoom(rowLimit, tokens, { narrow: narrow }) : [];'));
  assert.ok(content.includes('const dataZoom = shown.length > rowLimit ? buildBarRowDataZoom(rowLimit, tokens, { narrow: narrow }) : [];'));
  assert.ok(content.includes('const dataZoom = entries.length > rowLimit ? buildBarRowDataZoom(rowLimit, tokens, { narrow: compact }) : [];'));
  assert.match(content, /function drawTagBarChart\(id, titleText, tagsData, width, view\)/);
  assert.match(content, /function drawTagWeaknessChart\(id, titleText, tagData, width, view\)/);
  assert.ok(!content.includes('expandedCardHeight'));
  assert.ok(!content.includes('appendShowAllButton'));
  assert.ok(!content.includes('tagsChartShowAll'));
  assert.ok(!content.includes('weaknessChartShowAll'));
  assert.ok(!content.includes('queueWidgetHeight'));
  assert.ok(content.includes('function bindBarZoomWheel(chart, totalRows) {'));
  assert.ok(content.includes("chart.getZr().on('mousewheel', function (event) {"));
  assert.ok(content.includes('const zoom = option && option.dataZoom && option.dataZoom[0];'));
  assert.ok(content.includes('if (dataZoom.length > 0) bindBarZoomWheel(myChart, allEntries.length);'));
  assert.ok(content.includes('if (dataZoom.length > 0) bindBarZoomWheel(myChart, shown.length);'));
  assert.ok(content.includes('if (dataZoom.length > 0) bindBarZoomWheel(myChart, entries.length);'));
  assert.equal((content.match(/startValue: 0,\n\s+endValue: rowLimit - 1,/g) || []).length, 2, 'slider and inside share an inclusive integer row window in the shared helper');
  assert.equal((content.match(/zoomLock: false,/g) || []).length, 2, 'slider handles resize the visible window');
  assert.ok(content.includes('moveOnMouseWheel: false,'));
  assert.ok(!content.includes('end: zoomEnd'));
  assert.ok(content.includes('if (total <= 0 || raw.ctrlKey) return;'));
  assert.ok(content.includes("if (raw.preventDefault) raw.preventDefault();"));
  assert.ok(content.includes("if (spec.kind === 'weakness' || spec.kind === 'tagsBar') return '480px';"));
});

test('split view widgets render independent modes and old in-card view controls are removed', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const i18nSource = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
  const entriesSource = readFileSync(new URL('../src/chart-entries.js', import.meta.url), 'utf8');
  assert.match(entriesSource, /const SPEED_BUCKETS = \['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h'\];/);
  assert.match(entriesSource, /const ATTEMPT_KEYS = \['try1', 'try2', 'try3_5', 'tryMore'\];/);
  assert.match(entriesSource, /const PARTICIPANT_PRIORITY = \['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL', 'PRACTICE'\];/);
  assert.match(entriesSource, /function buildCategoricalEntries\(spec, raw\)/);
  assert.match(entriesSource, /if \(spec\.dataKey === 'speedAnalysis'\) return buildSpeedEntries\(raw \|\| \{\}\);/);
  assert.match(entriesSource, /if \(spec\.dataKey === 'attempts'\) return buildAttemptEntries\(raw \|\| \{\}\);/);
  assert.match(entriesSource, /if \(spec\.dataKey === 'participantType'\) return buildParticipantEntries\(raw \|\| \{\}\);/);
  assert.match(entriesSource, /if \(spec\.dataKey === 'verdicts'\) return buildSortedCountEntries\(raw \|\| \{\}, function \(key\) \{ return t\(key\); \}\);/);
  assert.match(entriesSource, /if \(spec\.dataKey === 'errorDiagnosis'\) \{/);
  assert.ok(entriesSource.includes('const localized = spec.localizeKeys ? localizeData(raw) : raw;'));
  assert.match(content, /function drawCategoricalChart\(spec, analytics, width\)/);
  assert.match(content, /const view = spec\.view;/);
  assert.match(content, /const isSpeed = spec\.dataKey === 'speedAnalysis';/);
  assert.match(content, /const axisName = isSpeed \? t\('submissions'\) : t\('count'\);/);
  assert.match(content, /const titleText = getSpecTitle\(spec\);/);
  assert.match(content, /const pieEntries = entries\.filter\(function \(entry\) \{ return entry\.value > 0; \}\);/);
  assert.ok(content.includes("if (pieEntries.length === 0) return showEmptyChart(spec.id, titleText, width, '400px');"));
  assert.ok(content.includes("if (!isSpeed && entries.length === 0) return showEmptyChart(spec.id, titleText, width, '400px');"));
  assert.match(content, /if \(!isSpeed\) entries = entries\.filter\(function \(entry\) \{ return entry\.value > 0; \}\);/);
  assert.ok(content.includes("const chartDom = createChartContainer(spec.id, width, '400px');"));
  assert.ok(!content.includes('96 + entries.length * 26'));
  assert.doesNotMatch(content, /function drawPairSubchart/);
  assert.doesNotMatch(content, /function drawCategoricalPairChart/);
  assert.doesNotMatch(content, /attemptsParticipantChart/);
  assert.doesNotMatch(content, /categoricalPair/);
  assert.doesNotMatch(content, /attemptsParticipant:/);
  assert.ok(i18nSource.includes("attempts: 'Attempts per Solved Problem',"));
  assert.ok(i18nSource.includes("participant: 'Participant Type',"));
  assert.ok(i18nSource.includes("attempts: '每题尝试次数',"));
  assert.ok(i18nSource.includes("participant: '参赛类型分布',"));
  const lifecycleSource = readFileSync(new URL('../src/chart-lifecycle.js', import.meta.url), 'utf8');
  assert.match(lifecycleSource, /instances\.push\(chart\);/);
  assert.match(content, /chartRegistry\.initChart\(echarts, dom, createCardChartHost\);/);
  assert.match(entriesSource, /return \(b\.value - a\.value\) \|\| \(a\.key < b\.key \? -1 : a\.key > b\.key \? 1 : 0\);/);
  assert.match(content, /case 'categorical':/);
  assert.doesNotMatch(content, /case 'categoricalPair':/);
  assert.match(content, /case 'rating':[\s\S]{0,120}drawRatingChart\(spec, analytics, width\);/);
  assert.match(content, /function drawRatingChart\(spec, analytics, width\) \{/);
  assert.match(content, /if \(spec\.view === 'pie'\) \{/);
  assert.match(content, /drawPieCard\(spec\.id, titleText, ratingPieEntries, width, '400px'\);/);
  assert.ok(content.includes("return spec.viewLabelKey ? base + ' · ' + t(spec.viewLabelKey) : base;"));
  assert.match(content, /case 'tagsBar':[\s\S]{0,160}drawTagBarChart\(spec\.id, title, data, width, spec\.view\);/);
  assert.match(content, /case 'weakness':[\s\S]{0,160}drawTagWeaknessChart\(spec\.id, title, data, width, spec\.view\);/);
  assert.doesNotMatch(content, /case 'pie':/);
  assert.doesNotMatch(content, /case 'speed':/);
  assert.doesNotMatch(content, /case 'segmentedPair':/);
  assert.doesNotMatch(content, /spec\.id === 'speedChart'/);
  assert.doesNotMatch(content, /spec\.id === 'attemptsParticipantChart'/);
  assert.doesNotMatch(content, /spec\.id === 'verdictChart'/);
  assert.doesNotMatch(content, /spec\.id === 'errorDiagChart'/);
  assert.doesNotMatch(content, /function getCategoricalView/);
  assert.doesNotMatch(content, /function setCategoricalView/);
  assert.doesNotMatch(content, /function buildCategoricalControls/);
  assert.doesNotMatch(content, /function buildThreeModeControls/);
  assert.doesNotMatch(content, /function buildViewSwitchControls/);
  assert.doesNotMatch(content, /function buildTagsViewControls/);
  assert.doesNotMatch(content, /function buildWeaknessViewControls/);
  assert.doesNotMatch(content, /buildThreeModeControls\(/);
  assert.doesNotMatch(content, /tagsView !== 'pie'/);
  assert.doesNotMatch(content, /tagsView === 'pie'/);
  assert.doesNotMatch(content, /weaknessView !== 'pie'/);
  assert.doesNotMatch(content, /weaknessView === 'pie'/);
  assert.doesNotMatch(content, /function drawPieChart\b/);
  assert.doesNotMatch(content, /function drawSpeedChart\b/);
  assert.doesNotMatch(content, /function drawSegmentedPairChart\b/);
  assert.doesNotMatch(content, /function appendSegmentedColumn\b/);
  assert.doesNotMatch(content, /drawPieChart\(/);
  assert.doesNotMatch(content, /drawSpeedChart\(/);
  assert.doesNotMatch(content, /drawSegmentedPairChart\(/);
  assert.doesNotMatch(content, /appendSegmentedColumn\(/);
  assert.doesNotMatch(content, /cf-seg-/);
  assert.match(content, /if \(spec\.kind === 'categorical'\) return '400px';/);
  assert.doesNotMatch(content, /spec\.kind === 'segmentedPair'/);
});

test('dashboard uses one GridStack widget grid with edit mode, a widget library, and native drag/resize', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.doesNotMatch(content, /const TABS/);
  assert.doesNotMatch(content, /currentTab/);
  assert.doesNotMatch(content, /renderTab\(/);
  assert.doesNotMatch(content, /switchTab\(/);
  assert.doesNotMatch(content, /cf-tab-panel/);
  assert.doesNotMatch(content, /cf-tab-bar/);
  assert.doesNotMatch(content, /cf-panel-growth/);
  assert.doesNotMatch(content, /cf-panel-profile/);
  assert.doesNotMatch(content, /updateTabButtons/);
  assert.doesNotMatch(content, /applyActivePanelDisplay/);
  assert.ok(content.includes('<div id="cf-layout-toolbar" class="cf-layout-toolbar" style="display: none;"></div>'));
  assert.ok(content.includes('<div id="cf-dashboard-notices" class="cf-dashboard-notices"></div>'));
  assert.ok(content.includes('<div id="cf-analytics-dashboard" class="cf-widget-grid grid-stack"></div>'));
  assert.ok(content.includes('<div id="cf-dashboard-drawers" class="cf-dashboard-drawers"></div>'));
  assert.match(content, /function getDashboardEl\(\) \{/);
  assert.match(content, /function clearDashboard\(\) \{/);
  assert.match(content, /function getLayoutSpecs\(\) \{/);
  assert.ok(content.includes('const spec = chartCatalog.byId[entry.id];'));
  assert.match(content, /function getSpecTitle\(spec, params\) \{/);
  assert.match(content, /function getWidgetWidth\(spec\) \{/);
  assert.match(content, /function createPlaceholder\(spec\)/);
  assert.match(content, /function renderDashboard\(options\)/);
  assert.match(content, /function setLayoutEditing\(enabled, options\)/);
  assert.ok(content.includes("cancelBtn.id = 'cf-layout-cancel';"));
  assert.ok(content.includes("cancelBtn.addEventListener('click', function () { setLayoutEditing(false, { cancel: true }); });"));
  assert.ok(content.includes('if (opts.cancel) {'));
  assert.ok(content.includes('persistWidgetLayout(true);'));
  assert.match(content, /function renderLayoutToolbar\(\)/);
  assert.match(content, /function appendCardEditBar\(card, spec\)/);
  assert.match(content, /function syncCardEditBars\(\)/);
  assert.doesNotMatch(content, /function moveWidget\(id, delta\)/);
  assert.match(content, /function ensureDashboardGrid\(dashboard, editing\) \{/);
  assert.match(content, /function persistLayoutFromGrid\(grid\) \{/);
  assert.match(content, /function removeWidget\(id\)/);
  assert.doesNotMatch(content, /function setWidgetWidth\(id, width\)/);
  assert.match(content, /function addWidgetToLayout\(id\)/);
  assert.match(content, /function resetLayout\(\)/);
  assert.match(content, /function openLibraryModal\(\)/);
  assert.doesNotMatch(content, /function initDashboardDragAndDrop\(\)/);
  assert.match(content, /function getDashboardGrid\(dashboard\) \{/);
  assert.ok(content.includes("makeHeaderButton('cf-edit-btn', t(layoutEditing ? 'btnDoneEditing' : 'btnEditLayout'), function () { setLayoutEditing(!layoutEditing); })"));
  assert.ok(!content.includes('getWidthKeys'));
  assert.ok(!content.includes('setWidgetWidth'));
  assert.ok(content.includes("if (layoutEditing && !opts.exporting && !opts.progress) syncCardEditBars();"));
  assert.ok(content.includes('isOnDashboard: function (id) { return layoutEntryIndex(id) !== -1; },'));
  const library = readFileSync(new URL('../src/library-modal.js', import.meta.url), 'utf8');
  const layout = readFileSync(new URL('../src/layout-editor.js', import.meta.url), 'utf8');
  assert.ok(!layout.includes('getWidthKeys'));
  assert.ok(!layout.includes('setWidgetWidth'));
  assert.ok(!layout.includes('cf-height-group'));
  assert.ok(!layout.includes('cf-height-chip'));
  assert.ok(!layout.includes('widgetHeight'));
  assert.ok(!layout.includes('widgetWidth'));
  assert.ok(!layout.includes('data-cf-base-height'));
  assert.ok(!layout.includes('ctx.moveWidget'));
  assert.ok(layout.includes("bar.setAttribute('data-cf-edit-widget', spec.id);"));
  assert.ok(library.includes('document.body.appendChild(overlay);'));
  assert.ok(content.includes('data-cf-widget-id'));
  assert.ok(!layout.includes('handle.draggable = true;'));
  assert.ok(!layout.includes("handle.addEventListener('dragstart'"));
  assert.ok(!layout.includes("'dragover'"));
  assert.ok(!layout.includes("'drop'"));
  assert.ok(content.includes("grid.on('dragstop', handleGridCommit);"));
  assert.ok(content.includes("grid.on('resize', handleGridResize);"));
  assert.ok(content.includes("grid.on('resizestop', handleGridResizeStop);"));
  assert.ok(content.includes('function handleGridResize(event, el) {'));
  assert.ok(content.includes('function handleGridResizeStop(event, el) {'));
  assert.ok(content.includes('grid.makeWidget(wrapper, node);'));
  assert.ok(content.includes('grid.removeWidget(oldItem)'));
  assert.ok(content.includes('layoutGrid.buildGridOptions(editing)'));
});

test('widget layout is responsive by effective viewport and export forces the desktop layout', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const exportStageSource = readFileSync(new URL('../src/export-stage.js', import.meta.url), 'utf8');
  assert.ok(content.includes('let exportViewportWidth = null;'));
  assert.match(content, /function getEffectiveViewportWidth\(\) \{\s*return exportViewportWidth \|\| window\.innerWidth;\s*\}/);
  assert.ok(content.includes('function getWidgetWidth(spec) {'));
  assert.ok(content.includes("return chartCatalog.widgetWidthStyle(spec.widthKey, getEffectiveViewportWidth() < 800);"));
  assert.ok(content.includes('const width = getWidgetWidth(spec);'));
  assert.ok(!content.includes("const finalWidth = widthStr || '100%';"));
  assert.ok(content.includes('function createChartContainer(id, widthStr, heightStr) {'));
  assert.ok(content.includes('let resizeBreakpointTimer = null;'));
  assert.ok(content.includes('let lastCompactViewport = getEffectiveViewportWidth() < 800;'));
  assert.ok(content.includes('if (compactNow === compactBefore) return;'));
  assert.ok(content.includes('if (!currentAnalytics || !currentSubmissions || progressActive) return;'));
  assert.ok(content.includes('chartRegistry.resizeAll();'));
  assert.ok(content.includes('}, 150);'));
  assert.match(content, /window\.addEventListener\('resize', function \(\) \{[\s\S]*?setTimeout\(function \(\) \{[\s\S]*?redrawCurrent\(\);[\s\S]*?\}, 150\);/);
  assert.ok(content.includes('let exportInProgress = false;'));
  assert.ok(content.includes('function createExportStage(handle, tokens) {'));
  assert.ok(content.includes('return exportStageApi.createExportStage(handle, tokens, {'));
  assert.ok(content.includes('function waitForChartAnimations(scope) {'));
  assert.ok(content.includes('return exportCoordinator.exportDashboardImage();'));
  assert.ok(content.includes('if (renderStage && renderStage.dashboard) return renderStage.dashboard;'));
  assert.ok(content.includes('function renderElement(id) {'));
  assert.ok(exportStageSource.includes('const previousViewport = ctx.getViewportWidth();'));
  assert.ok(exportStageSource.includes('const previousStage = ctx.getRenderStage();'));
  assert.ok(exportStageSource.includes('ctx.setViewportWidth(1200);'));
  assert.ok(exportStageSource.includes('ctx.setRenderStage({ dashboard: stage.dashboard, elements: stage.elements });'));
  assert.ok(exportStageSource.includes("await ctx.renderDashboard({ progress: false, exporting: true });"));
  assert.ok(exportStageSource.includes('ctx.setViewportWidth(previousViewport);'));
  assert.ok(exportStageSource.includes('ctx.setRenderStage(previousStage);'));
  assert.ok(exportStageSource.includes('ctx.setExporting(false);'));
  assert.match(exportStageSource, /ctx\.setViewportWidth\(previousViewport\);[\s\S]{0,700}ctx\.setExporting\(false\);/);
  assert.ok(exportStageSource.includes("stage.id = 'cf-export-stage';"));
  assert.ok(exportStageSource.includes("kpi.id = 'cf-export-kpi-row';"));
  assert.ok(exportStageSource.includes("filter.id = 'cf-export-filter-banner';"));
  assert.ok(exportStageSource.includes("dashboard.id = 'cf-export-dashboard';"));
  assert.ok(!exportStageSource.includes("kpi.id = 'cf-kpi-row';"));
  assert.ok(!exportStageSource.includes("dashboard.id = 'cf-analytics-dashboard';"));
  assert.ok(exportStageSource.includes('await ctx.waitForChartAnimations(stage.stage);'));
  assert.ok(exportStageSource.includes('await ctx.html2canvas(stage.stage, {'));
  assert.ok(exportStageSource.includes('ctx.disposeChartsInScope(stage.stage);'));
  assert.ok(exportStageSource.includes('stage.stage.remove();'));
  assert.ok(exportStageSource.includes('ctx.downloadBlob(blob, '));
  assert.ok(content.includes("if (spec.kind === 'categorical') return '400px';"));
  assert.doesNotMatch(content, /window\.innerWidth\s*<\s*800/);
  assert.doesNotMatch(content, /chartCatalog\.resolveEffectiveWidths/);
  assert.doesNotMatch(content, /function getEnabledSpecs/);
  assert.doesNotMatch(content, /spec\.width(?!Key)/);
  assert.ok(content.includes('chartCatalog.defaultWidgetLayout'));
  assert.ok((content.match(/getEffectiveViewportWidth\(\) < 800/g) || []).length >= 6);
});

test('growth widgets split series into independent charts and weekly submissions stays a line', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /function growthSpecHasMetric\(spec, key\)/);
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'submissions')) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'solved')) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'avg')) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'max')) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'acRate')) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'contests')) {"));
  assert.doesNotMatch(content, /growthMetrics\.(solved|avg|max|acRate|contests|submissions)/);
  assert.doesNotMatch(content, /appendChipGroup\(row, t\('metricLabel'\)/);
  assert.ok(content.includes("appendChipGroup(seriesRow, t('seriesLabel'), ["));
  assert.ok(content.includes("source.growthRatingSeries = normalizeGrowthRatingSeries(source.growthRatingSeries);"));
  assert.ok(content.includes('let growthRatingSeries = { avg: true, max: true };'));
  assert.ok(content.includes("dataKey: pair[0] === 'avg' ? 'ratingSeriesAvg' : 'ratingSeriesMax',"));
  assert.ok(content.includes("if (chip.dataKey) btn.setAttribute('data-cf-chip-key', chip.dataKey);"));
  assert.ok(content.includes("if (typeof chip.pressed === 'boolean') btn.setAttribute('aria-pressed', chip.pressed ? 'true' : 'false');"));
  assert.ok(content.includes('function toggleGrowthRatingSeries(key) {'));
  assert.ok(content.includes('function syncGrowthRatingSeriesChips() {'));
  assert.ok(content.includes("selected: growthLegendSelected(spec)"));
  assert.ok(content.includes("myChart.on('legendselectchanged', function (params) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'avg') && growthRatingMetricVisible(spec, 'avg') && bucket.avgProblemRating !== undefined) {"));
  assert.ok(content.includes("if (growthSpecHasMetric(spec, 'max') && growthRatingMetricVisible(spec, 'max') && bucket.maxProblem && Number.isFinite(Number(bucket.maxProblem.rating))) {"));
  assert.match(content, /function growthTooltipFormatter\(buckets, tokens, spec\)/);
  assert.ok(content.includes('formatter: growthTooltipFormatter(buckets, tokens, spec)'));
  assert.ok(content.includes("const formatTip = isMemory ? formatAxisBytes : formatConsumedMillis;"));
  assert.ok(content.includes("const xTicks = buildScatterTicks(data, isMemory ? 'bytes' : 'millis', chartPixelWidth);"));
  assert.ok(content.includes('const chartPixelWidth = chartDom && chartDom.clientWidth ? chartDom.clientWidth : getChartInnerWidth(width);'));
  assert.ok(content.includes('function getChartInnerWidth(width) {'));
  assert.ok(content.includes('const formatX = xTicksAxisFormatter(xTicks.unit);'));
  assert.ok(content.includes('const chartAxis = globalThis.CFChartAxis;'));
  assert.ok(content.includes('function buildScatterTicks(dataArr, unit, chartWidth) { return chartAxis.buildScatterTicks(dataArr, unit, chartWidth); }'));
  assert.ok(content.includes('const growthRatingSeriesApi = globalThis.CFGrowthRatingSeries;'));
  assert.ok(content.includes('return growthRatingSeriesApi.isVisible(growthRatingSeries, spec, key);'));
  assert.ok(content.includes('return growthRatingSeriesApi.legendSelected(growthRatingSeries, spec, metricLabels());'));
  assert.ok(content.includes('const key = growthRatingSeriesApi.chipKeyForDataKey(btn.getAttribute(\'data-cf-chip-key\'));'));
  assert.ok(content.includes('const next = growthRatingSeriesApi.withKey(growthRatingSeries, key);'));
  assert.ok(content.includes('const next = growthRatingSeriesApi.fromLegend(growthRatingSeries, spec, params, metricLabels());'));
  const series = readFileSync(new URL('../src/growth-rating-series.js', import.meta.url), 'utf8');
  assert.doesNotMatch(series, /document\.|window\.|localStorage|echarts/);
  assert.ok(content.includes('return chartAxis.xTicksAxisFormatter(unit, {'));
  assert.ok(content.includes('axisLabel: { color: tokens.axis, formatter: formatX, interval: 0, hideOverlap: false, width: xTicks.width }'));
  assert.ok(content.includes('splitLine: { show: true, lineStyle: { color: tokens.split, type: \'dashed\' } }'));
  assert.ok(content.includes('min: xTicks.min,'));
  assert.ok(content.includes('max: xTicks.max,'));
  assert.ok(content.includes('interval: xTicks.interval,'));
  assert.ok(content.includes('function formatAxisSeconds(value) { return textHelpers.formatAxisSeconds(value); }'));
  assert.ok(content.includes('function formatAxisKibibytes(value) { return textHelpers.formatAxisKibibytes(value); }'));
  assert.ok(content.includes("axisName + ': ' + escapeHtml(formatTip(item[0]))"));
  assert.ok(content.includes("nameLocation: 'middle'"));
  assert.ok(content.includes('nameGap: 28'));
  assert.ok(content.includes("grid: { left: '3%', right: '8%', bottom: 28, top: 48, containLabel: true }"));
  assert.match(content, /function drawGrowthChart\(spec, titleText, width\)/);
  assert.match(content, /const hasRating = growthSpecHasMetric\(spec, 'avg'\) \|\| growthSpecHasMetric\(spec, 'max'\);/);
  assert.match(content, /const hasCount = growthSpecHasMetric\(spec, 'solved'\) \|\| growthSpecHasMetric\(spec, 'submissions'\) \|\| growthSpecHasMetric\(spec, 'contests'\);/);
  assert.match(content, /const hasAcRate = growthSpecHasMetric\(spec, 'acRate'\);/);
  assert.match(content, /function redrawGrowthWidgets\(\)/);
  assert.ok(content.includes("if (spec.kind === 'growth' || spec.kind === 'cumulative') redrawChartCard(spec.id);"));
  assert.match(content, /drawGrowthChart\(spec, title, width\);/);
  assert.match(content, /name: t\('metricSubmissions'\)[\s\S]{0,160}type: 'line'[\s\S]{0,160}lineStyle: \{ width: 1\.5, color: '#90a4ae' \}[\s\S]{0,120}itemStyle: \{ color: '#90a4ae' \},[\s\S]{0,120}symbol: 'none',/);
  assert.doesNotMatch(content, /name: t\('metricSubmissions'\)[\s\S]{0,160}type: 'bar'/);
  assert.ok(content.includes("data: buckets.map(function (bucket) { return bucket.submissionCount; })"));
  assert.ok(!content.includes("rows.push(t('kpiTotal') + ': ' + bucket.submissionCount);"));
  assert.ok(content.includes("rows.push(t('metricSubmissions') + ': <b>' + bucket.submissionCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.submissionCount, bucket.isCurrentPeriod, true, tokens));"));
  assert.ok(content.includes("rows.push(t('metricContests') + ': <b>' + bucket.contestCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.contestCount, bucket.isCurrentPeriod, true, tokens));"));
  assert.ok(content.includes("rows.push(t('modeVp') + ': <b>' + bucket.vpCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.vpCount, bucket.isCurrentPeriod, true, tokens));"));

  assert.ok(content.includes("parts.push(t('metricSolved') + ': <b>' + bucket.solvedCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.solvedCount, bucket.isCurrentPeriod, true, tokens));"));
  assert.ok(content.includes("parts.push(t('metricAvg') + ': <b>' + Number(bucket.avgProblemRating).toFixed(1) + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.avgProblemRating, bucket.isCurrentPeriod, false, tokens));"));
  assert.ok(content.includes("parts.push(t('metricMax') + ': <b>' + bucket.maxProblem.rating + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.maxProblemRating, bucket.isCurrentPeriod, false, tokens));"));
  assert.ok(content.includes("parts.push(t('metricAcRate') + ': <b>' + Number(bucket.acRate).toFixed(1) + '%</b>' + deltaHtml(bucket.deltas && bucket.deltas.acRate, bucket.isCurrentPeriod, false, tokens));"));
  assert.ok(content.includes("parts.push(t('metricSubmissions') + ': <b>' + bucket.submissionCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.submissionCount, bucket.isCurrentPeriod, true, tokens));"));
  assert.ok(content.includes("if (bucket.contestCount) parts.push(t('metricContests') + ': <b>' + bucket.contestCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.contestCount, bucket.isCurrentPeriod, true, tokens));"));
  assert.ok(content.includes("if (bucket.vpCount) parts.push(t('modeVp') + ': <b>' + bucket.vpCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.vpCount, bucket.isCurrentPeriod, true, tokens));"));

  assert.ok(content.includes("const totalTries = eligible.reduce(function (sum, entry) { return sum + entry.tries; }, 0);"));
  assert.ok(content.includes("const totalSolved = eligible.reduce(function (sum, entry) { return sum + entry.solved; }, 0);"));
  assert.ok(content.includes("return { label: entry.tag, value: Number(entry.avg.toFixed(2)), solved: entry.solved, tries: entry.tries };"));
});

test('loading uses an SVG ring, unsolved list scrolls, resize previews live, and growth reserves right margin', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.ok(content.includes('<svg class="cf-spinner" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">'));
  assert.ok(content.includes("'#cf-analytics-wrapper .cf-spinner { display: block; width: 32px; height: 32px; animation: cf-spin 1s linear infinite; }',"));
  assert.ok(!content.includes('border-top-color: var(--cf-accent)'));
  assert.ok(content.includes("scroll.style.cssText = 'flex: 1 1 0; min-height: 0; overflow-y: auto; padding-right: 4px; scrollbar-color: ' + tokens.muted + ' transparent;';"));
  assert.ok(!content.includes('if (card.scrollHeight > card.clientHeight + 1) queueWidgetHeight'));
  assert.ok(content.includes('function scheduleLiveChartResize(target) {'));
  assert.ok(content.includes('requestAnimationFrame(function () {'));
  assert.ok(content.includes('chartRegistry.resizeScope(scope)'));
  assert.ok(content.includes('scheduleLiveChartResize(el);'));
  assert.ok(content.includes('grid.update(node.el || el, next);'));
  assert.ok(content.includes('cancelAnimationFrame(liveResizeFrame);'));
  assert.ok(content.includes("grid: { left: '3%', right: hasAcRate ? 64 : 32, top: 72, bottom: '3%', containLabel: true },"));
});

test('initial widget heights align with resize presets', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.ok(content.includes("if (spec.kind === 'contestTrajectory') return '520px';"));
  assert.ok(content.includes("if (spec.kind === 'contestAbility') return '560px';"));
  assert.ok(!content.includes('preserveHeight'));
  assert.ok(content.includes('height = Math.max(minimum.h, layoutGrid.snapHeightRows(Number(height), minimum.h));'));
});

test('layout editing bars expose only handle and hide; resize snaps to hidden presets with eight GridStack handles', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const layout = readFileSync(new URL('../src/layout-editor.js', import.meta.url), 'utf8');
  const gridSource = readFileSync(new URL('../src/layout-grid.js', import.meta.url), 'utf8');
  const i18nSource = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
  assert.doesNotMatch(layout, /data-cf-base-height|card\.style\.height/);
  assert.doesNotMatch(layout, /widgetWidth|setWidgetWidth|widthGroup|cf-height-group|cf-height-chip|widgetHeight/);
  assert.ok(layout.includes('ctx.removeWidget(spec.id)'));
  assert.ok(layout.includes("handle.className = 'cf-drag-handle';"));
  assert.ok(layout.includes("handle.title = ctx.translate('layoutHint');"));
  assert.ok(!layout.includes('setWidgetHeightPreset'));
  assert.ok(!content.includes('function getWidgetHeightRows(id) {'));
  assert.ok(!content.includes('function setWidgetHeightPreset(id, rows) {'));
  assert.ok(!content.includes('getHeightPresets:'));
  assert.ok(!content.includes('setWidgetWidth'));
  assert.ok(content.includes("grid.on('resize', handleGridResize);"));
  assert.ok(content.includes('function handleGridResize(event, el) {'));
  assert.ok(content.includes('layoutGrid.snapWidthColumns(node.w, minimum.w)'));
  assert.ok(content.includes('layoutGrid.snapHeightRows(node.h, minimum.h)'));
  assert.ok(content.includes('const origin = node._orig || node;'));
  assert.ok(gridSource.includes('const HEIGHT_PRESET_PIXELS = [160, 200, 240, 280, 320, 360, 400, 440, 480, 520, 560, 600, 640];'));
  assert.ok(gridSource.includes('const WIDTH_PRESETS = [2, 3, 4, 6];'));
  assert.ok(gridSource.includes('function snapWidthColumns(columns, minimum) {'));
  assert.ok(gridSource.includes('function snapHeightRows(rows, minimum) {'));
  assert.ok(i18nSource.includes("settingsTitle: 'Display Settings',"));
  assert.ok(i18nSource.includes("settingsTitle: '显示设置',"));
  assert.ok(!i18nSource.includes('widgetHeight'));
  assert.ok(i18nSource.includes('拖动任意边缘或四角缩放'));
  assert.ok(i18nSource.includes('drag any edge or corner to resize'));
  assert.ok(!content.includes('chartTypeLabel:'));
  assert.ok(!content.includes('tabGrowth:'));
  assert.ok(!content.includes('tabProfile:'));
});

test('rating widgets render the analytics rating distribution', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.ok(content.includes('const data = analytics ? analytics.rating : {};'));
  assert.ok(!content.includes('analytics.ratings'));
});

test('charts initialized directly on cards use a dedicated flex host', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const lifecycle = readFileSync(new URL('../src/chart-lifecycle.js', import.meta.url), 'utf8');
  assert.match(lifecycle, /function \(echarts, dom, createHost\) \{[\s\S]*?dom\.hasAttribute\('data-cf-widget-id'\)[\s\S]*?dom = createHost\(dom\);/);
  assert.match(lifecycle, /function createChartHost\(card, className\) \{[\s\S]*?host\.className = className \|\| 'cf-card-chart';/);
  assert.match(content, /function initChartOn\(dom\) \{\s*return chartRegistry\.initChart\(echarts, dom, createCardChartHost\);\s*\}/);
  assert.match(content, /function createCardChartHost\(card\) \{\s*return chartLifecycle\.createChartHost\(card\);\s*\}/);
});

test('widgets use a GridStack 6-column float layout with explicit x/y/w/h', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const gridSource = readFileSync(new URL('../src/layout-grid.js', import.meta.url), 'utf8');
  assert.match(content, /const layoutGrid = globalThis\.CFLayoutGrid;/);
  assert.ok(content.includes("grid.on('dragstop', handleGridCommit);"));
  assert.ok(content.includes("grid.on('resize', handleGridResize);"));
  assert.ok(content.includes("grid.on('resizestop', handleGridResizeStop);"));
  assert.ok(content.includes('function handleGridResize(event, el) {'));
  assert.ok(content.includes('layoutGrid.buildGridOptions(editing)'));
  assert.ok(content.includes("grid.on('dragstart', handleGridDragStart);"));
  assert.ok(content.includes('function setGridPackingMode(grid, mode) {'));
  assert.ok(content.includes('grid.engine._mode = mode;'));
  assert.ok(content.includes('if (grid.opts) grid.opts.mode = mode;'));
  assert.ok(content.includes('function handleGridDragStart(event, el) {'));
  assert.ok(content.includes('clearDragOriginGhost();'));
  assert.ok(content.includes('function suspendGridCollisions(grid) {'));
  assert.ok(content.includes('grid.engine.collideAll = function () { return []; };'));
  assert.ok(content.includes('function restoreGridCollisions() {'));
  assert.ok(content.includes('suspendGridCollisions(grid);'));
  assert.ok(content.includes('function createDragOriginGhost(grid, item) {'));
  assert.ok(content.includes('function clearDragOriginGhost() {'));
  assert.ok(content.includes("ghost.classList.add('cf-drag-origin');"));
  assert.ok(content.includes('copyGhostCanvases(item, ghost);'));
  assert.ok(content.includes("'#cf-analytics-wrapper .cf-drag-origin { position: absolute; opacity: 0.45; outline: 1px dashed var(--cf-accent); outline-offset: -1px; pointer-events: none; z-index: 1; }'"));
  assert.ok(content.includes("grid.mode('list');"));
  assert.ok(content.includes("grid.mode('float');"));
  assert.ok(!content.includes("setGridPackingMode(getDashboardGrid(getDashboardEl()), 'list');"));
  assert.ok(gridSource.includes('const COLUMNS = 6;'));
  assert.ok(gridSource.includes('const CELL_HEIGHT = 20;'));
  assert.ok(gridSource.includes("mode: 'float'"));
  assert.ok(!gridSource.includes("mode: 'top'"));
  assert.ok(!gridSource.includes('float: false'));
  assert.ok(gridSource.includes('staticGrid: !editing'));
  assert.ok(gridSource.includes('alwaysShowResizeHandle: true'));
  assert.ok(gridSource.includes("handles: 'all'"));
  assert.ok(gridSource.includes('function minSizeFor(spec) {'));
  assert.ok(content.includes('const minimum = layoutGrid.minSizeFor(spec);'));
  assert.ok(gridSource.includes('const WIDTH_COLUMNS = { third: 2, half: 3, twoThirds: 4, full: 6 };'));
  assert.ok(gridSource.includes('function snapSplitWidth(rawLeftWidth, totalWidth, minimumLeft, minimumRight) {'));
  assert.ok(gridSource.includes('function snapSplitHeight(rawTopHeight, totalHeight, minimumTop, minimumBottom) {'));
  assert.ok(!content.includes('grid.compact('));
  assert.ok(gridSource.includes('function settleOrderedNodes(nodes, options) {'));
  assert.ok(gridSource.includes('settleOrderedNodes: settleOrderedNodes,'));
  assert.ok(content.includes('function settleGridLayout(grid, fixedIds) {'));
  assert.ok(content.includes('layoutGrid.settleOrderedNodes(grid.engine.nodes, { fixedIds: fixedIds || [] });'));
  assert.ok(content.includes('commitGridLayout(ids);'));
  assert.ok(content.includes('function settleStoredLayout(fixedIds) {'));
  assert.ok(content.includes('settleStoredLayout();'));
  assert.ok(content.includes('handleGridCommit(event, el);'));
  assert.ok(content.includes('function layoutSplitterGroups(dashboard) {'));
  assert.ok(content.includes("const key = 'x:' + boundary;"));
  assert.ok(content.includes("const key = 'y:' + boundary;"));
  assert.ok(content.includes('const low = axis === \'x\' ? entry.min.w - entry.node.w : entry.min.h - entry.node.h;'));
  assert.ok(gridSource.includes('function snapSplitWidthOffset(rawOffset, baseWidth, minimumOffset, maximumOffset) {'));
  assert.ok(gridSource.includes('function snapSplitHeightOffset(rawOffset, baseHeight, minimumOffset, maximumOffset) {'));
  assert.ok(content.includes('layoutGrid.snapSplitWidthOffset(rawDelta, drag.baseSize, drag.minDelta, drag.maxDelta)'));
  assert.ok(content.includes('layoutGrid.snapSplitHeightOffset(rawDelta, drag.baseSize, drag.minDelta, drag.maxDelta)'));
  assert.ok(content.includes('function beginLayoutSplitterDrag(event, axis, firstIds, secondIds) {'));
  assert.ok(content.includes('function handleLayoutSplitterMove(event) {'));
  assert.ok(content.includes('grid.update(entry.item, target);'));
  assert.ok(content.includes("el.className = 'cf-splitter cf-splitter-' + group.axis;"));
  assert.ok(content.includes('drag.firstIds.concat(drag.secondIds)'));
  assert.ok(!content.includes('applyPendingWidgetHeights'));
  assert.ok(!content.includes('rowHeights'));
  assert.ok(!content.includes('equalizeWidgetRowHeights'));
  assert.ok(!content.includes('data-cf-intrinsic-height'));
});

test('widget library previews every widget in a larger modal', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const library = readFileSync(new URL('../src/library-modal.js', import.meta.url), 'utf8');
  const i18nSource = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
  const previewsSource = readFileSync(new URL('../src/widget-previews.js', import.meta.url), 'utf8');
  assert.match(content, /function closeLibraryModal\(\) \{ libraryModal\.close\(\); \}/);
  assert.match(content, /function openLibraryModal\(\) \{ libraryModal\.open\(\); \}/);
  assert.match(content, /function buildWidgetPreviewOption\(spec, tokens\) \{/);
  assert.ok(content.includes('globalThis.CFLibraryModal.createLibraryModal({'));
  assert.ok(content.includes('isOnDashboard: function (id) { return layoutEntryIndex(id) !== -1; },'));
  assert.ok(library.includes('function disposePreviews() {'));
  assert.ok(library.includes('let previewCharts = [];'));
  assert.ok(library.includes('function createPreview(spec, host, themeTokens) {'));
  assert.match(library, /function close\(\) \{\n            disposePreviews\(\);/);
  assert.ok(library.includes("width: min(1120px, 100%)"));
  assert.ok(library.includes("height: min(840px, calc(100vh - 40px))"));
  assert.ok(library.includes("display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));"));
  assert.ok(library.includes("row.setAttribute('data-cf-library-card', spec.id);"));
  assert.ok(library.includes("preview.setAttribute('data-cf-library-preview', spec.id);"));
  assert.ok(library.includes("height: 140px; width: 100%;"));
  assert.ok(library.includes("previewCharts.push(chart);"));
  assert.ok(library.includes("previewCharts.forEach(function (chart) {"));
  assert.ok(library.includes("if (spec.kind === 'unsolved') {"));
  assert.ok(!library.includes("if (spec.kind === 'categoricalPair') {"));
  assert.ok(previewsSource.includes("else if (spec.dataKey === 'participantType') {"));
  assert.ok(content.includes('animation: false'));
  assert.ok(i18nSource.includes("libraryHint: 'Preview every widget · add the ones you need',"));
  assert.ok(i18nSource.includes("libraryHint: '预览全部控件 · 添加你需要的图表',"));
  assert.ok(i18nSource.includes("widgetOnDashboard: 'On dashboard',"));
  assert.ok(i18nSource.includes("widgetOnDashboard: '已在仪表盘',"));
  assert.ok(!content.includes('if (layoutEntryIndex(spec.id) === -1) hidden.push(spec);'));
  assert.ok(library.includes("const onDashboard = ctx.isOnDashboard(spec.id);"));
  assert.ok(library.includes("active.setAttribute('data-cf-library-active', spec.id);"));
  assert.ok(library.includes("addBtn.setAttribute('data-cf-library-add', spec.id);"));
});
