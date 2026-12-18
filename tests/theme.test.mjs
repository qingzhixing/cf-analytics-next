import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const theme = require('../src/theme.js');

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
  assert.match(content, /const PIE_TOP_N = 8;/);
  assert.match(content, /function mergePieEntries\(entries\)/);
  assert.match(content, /function renderPieBody\(/);
  assert.match(content, /itemStyle: \{ borderWidth: 2, borderColor: tokens\.card \}/);
  assert.doesNotMatch(content, /border: 2px solid ' \+ tokens\.axis/);
  assert.match(content, /width: 12px; height: 12px; border-radius: 2px;/);
  assert.match(content, /const weighted = tail\.every\(function \(entry\) \{ return typeof entry\.solved === 'number' && typeof entry\.tries === 'number'; \}\);/);
  assert.match(content, /value: solved > 0 \? tries \/ solved : 0/);
  assert.match(content, /mergedCount: tail\.length/);
  assert.match(content, /legend: \{ show: false \}/);
  assert.match(content, /function drawLangStatsChart\(/);
  assert.match(content, /case 'langStats':/);
  assert.match(content, /drawLangStatsChart\(spec\.id, title, analytics \? analytics\.lang : \{\}, analytics \? analytics\.langDifficulty : \{\}, width\)/);
  assert.match(content, /interval: entries\.length <= 6 \? 0 : 'auto'/);
  assert.match(content, /rotate: entries\.length > 8 \? 28 : 0,/);
  assert.match(content, /if \(progressActive\) return;/);
  assert.match(content, /FLAT_COLORS\[index % FLAT_COLORS\.length\]/);
  assert.doesNotMatch(content, /isCompact/);
  assert.doesNotMatch(content, /orient: 'horizontal'/);
  assert.doesNotMatch(content, /orient: 'vertical'/);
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
  assert.ok(content.includes('function drawTagWeaknessChart(id, titleText, tagData, width) {'));
  assert.ok(content.includes('const minSolved = countAtLeast(3) >= 5 ? 3 : (countAtLeast(2) >= 5 ? 2 : 1);'));
  assert.ok(content.includes('eligible.sort(function (a, b) { return (b.avg - a.avg) || (b.solved - a.solved) || (b.tries - a.tries)'));
  assert.ok(content.includes("const height = weaknessChartShowAll ? expandedCardHeight(shown.length) : '480px';"));
  assert.ok(content.includes("const chartDom = createChartContainer(id, width, height);"));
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

test('content.js persists and follows the theme setting', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /cf-theme-select/);
  assert.match(content, /themeLabel/);
  assert.match(content, /themeAuto/);
  assert.match(content, /themeLight/);
  assert.match(content, /themeDark/);
  assert.match(content, /userSettings\.theme\s*=\s*select\.value/);
  assert.match(content, /modal\.appendChild\(themeRow\)/);
  assert.match(content, /addEventListener\('change',\s*handleSystemThemeChange\)/);
  assert.match(content, /addListener\(handleSystemThemeChange\)/);
  assert.match(content, /backgroundColor:\s*getTheme\(\)\.background/);
  assert.doesNotMatch(content, /liteMode/);
  assert.doesNotMatch(content, /setPieLegendExportMode/);
});

test('content.js persists language and dashboard interaction settings and guards the analytics cache version', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');

  const expectedText = [
    ['metricSubmissions', 'Submissions', '提交数'],
    ['chartHBar', 'Horizontal', '横向'],
    ['chartVBar', 'Vertical', '纵向'],
    ['showAll', 'Show all', '全部展开'],
    ['collapse', 'Collapse', '收起'],
    ['languageLabel', 'Language', '语言'],
    ['otherSlices', 'Other', '其他'],
  ];
  for (const [key, en, zh] of expectedText) {
    assert.ok(content.includes(`${key}: '${en}'`), `missing en ${key}`);
    assert.ok(content.includes(`${key}: '${zh}'`), `missing zh ${key}`);
  }
  assert.ok(content.includes("weaknessSubtitle: '{shown} tags · ≥{min} solved · first-try AC excluded · scroll to view'"));
  assert.ok(content.includes("weaknessSubtitle: '共 {shown} 个标签 · 至少 {min} 题 · 不含首次通过 · 滚动查看'"));
  assert.ok(!content.includes('1.0 = first-try AC'));
  assert.ok(!content.includes('1.0 = 首次通过'));

  assert.match(content, /const \{ processSubmissions, ANALYTICS_VERSION \} = globalThis\.CFAnalytics;/);
  assert.match(content, /function normalizeLanguage\(value\)/);
  assert.match(content, /currentLang = normalizeLanguage\(userSettings\.language\);/);
  assert.match(content, /const growthMetrics = \{ avg: true, max: true, solved: true, acRate: false, contests: false, submissions: true \};/);
  assert.match(content, /!growthMetrics\.submissions/);
  assert.match(content, /verdictChartView: 'pie'/);
  assert.match(content, /speedChartView: 'vBar'/);
  assert.match(content, /attemptsParticipantChartView: 'hBar'/);
  assert.match(content, /errorDiagChartView: 'pie'/);
  assert.match(content, /tagsChartShowAll = false/);
  assert.match(content, /weaknessChartShowAll = false/);
  assert.match(content, /let tagsChartShowAll = userSettings\.tagsChartShowAll;/);
  assert.match(content, /let weaknessChartShowAll = userSettings\.weaknessChartShowAll;/);
  assert.match(content, /let verdictChartView = userSettings\.verdictChartView;/);
  assert.match(content, /let speedChartView = userSettings\.speedChartView;/);
  assert.match(content, /let attemptsParticipantChartView = userSettings\.attemptsParticipantChartView;/);
  assert.match(content, /let errorDiagChartView = userSettings\.errorDiagChartView;/);

  assert.match(content, /languageSelect\.id = 'cf-language-select';/);
  assert.ok(content.includes("[['en', 'English'], ['zh', '中文']]"));
  assert.match(content, /modal\.appendChild\(languageRow\);/);
  assert.match(content, /currentLang = normalizeLanguage\(languageSelect\.value\);/);
  assert.match(content, /currentLang = normalizeLanguage\(currentLang === 'en' \? 'zh' : 'en'\);[\s\S]{0,160}userSettings\.language = currentLang;[\s\S]{0,80}saveUserSettings\(\);/);
  assert.match(content, /currentLang = normalizeLanguage\(languageSelect\.value\);[\s\S]{0,160}userSettings\.language = currentLang;[\s\S]{0,160}saveUserSettings\(\);/);

  assert.match(content, /if \(!cachedAnalytics\.tagStats \|\| cachedAnalytics\.analyticsVersion !== ANALYTICS_VERSION\)/);
});

test('horizontal tag and weakness bars keep fixed label columns and support expand all', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /function getLabelColumnWidth\(kind, compact\)/);
  assert.ok(content.includes("if (kind === 'tagsBar') return compact ? 110 : 180;"));
  assert.ok(content.includes("if (kind === 'weakness') return compact ? 96 : 200;"));
  assert.ok(content.includes("if (kind === 'categorical') return compact ? 96 : 140;"));
  assert.ok(content.includes("grid: { left: getLabelColumnWidth('tagsBar', compact) + 12, right: compact ? 44 : 78, top: 54, bottom: '3%', containLabel: false },"));
  assert.ok(content.includes("grid: { left: getLabelColumnWidth('weakness', compact) + 12, right: compact ? 76 : 132, top: 52, bottom: '3%', containLabel: false },"));
  assert.ok(content.includes("axisLabel: { color: tokens.axis, width: getLabelColumnWidth('tagsBar', compact), overflow: 'truncate' }"));
  assert.ok(content.includes("axisLabel: { color: tokens.axis, width: getLabelColumnWidth('weakness', compact), overflow: 'truncate' }"));
  assert.ok(content.includes('function expandedCardHeight(rows) {'));
  assert.ok(content.includes("return Math.max(480, 96 + rows * 26) + 'px';"));
  assert.ok(content.includes('function appendShowAllButton(row, showAll, onToggle) {'));
  assert.ok(content.includes("btn.setAttribute('aria-pressed', showAll ? 'true' : 'false');"));
  assert.ok(content.includes("btn.textContent = t(showAll ? 'collapse' : 'showAll');"));
  assert.ok(content.includes("if (tagsView !== 'pie' && allEntries.length > visibleCount) {"));
  assert.ok(content.includes("if (weaknessView !== 'pie' && shown.length > visibleCount) {"));
  assert.ok(content.includes("const height = tagsChartShowAll ? expandedCardHeight(allEntries.length) : '480px';"));
  assert.ok(content.includes("const height = weaknessChartShowAll ? expandedCardHeight(shown.length) : '480px';"));
  assert.ok(content.includes("const dataZoom = !tagsChartShowAll && allEntries.length > visibleCount ? ["));
  assert.ok(content.includes("const dataZoom = !weaknessChartShowAll && shown.length > visibleCount ? ["));
  assert.ok(content.includes('userSettings.tagsChartShowAll = tagsChartShowAll;'));
  assert.ok(content.includes('userSettings.weaknessChartShowAll = weaknessChartShowAll;'));
  assert.ok(content.includes("redrawChartCard('tagsChart');"));
  assert.ok(content.includes("redrawChartCard('weaknessChart');"));
});

test('three-mode controls use hBar/pie/vBar and segmented bar styles are removed', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /const VIEW_MODES = \['hBar', 'pie', 'vBar'\];/);
  assert.match(content, /function buildThreeModeControls\(currentView, onSelect\)/);
  assert.ok(content.includes("[[\'hBar\', \'chartHBar\'], [\'pie\', \'chartPie\'], [\'vBar\', \'chartVBar\']]"));
  assert.match(content, /buildThreeModeControls\(/);
  assert.doesNotMatch(content, /#cf-analytics-wrapper \.cf-seg-/);
  assert.doesNotMatch(content, /\.cf-seg-/);
});
