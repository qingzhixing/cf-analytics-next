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
  assert.match(content, /function drawLangDifficultyChart\(/);
  assert.match(content, /case 'langDiff':/);
  assert.match(content, /drawLangDifficultyChart\(spec\.id, title, data, spec\.width\)/);
  assert.match(content, /interval: xData\.length <= 8 \? 0 : 'auto'/);
  assert.match(content, /FLAT_COLORS\[params\.dataIndex % FLAT_COLORS\.length\]/);
  assert.doesNotMatch(content, /isCompact/);
  assert.doesNotMatch(content, /orient: 'horizontal'/);
  assert.doesNotMatch(content, /orient: 'vertical'/);
});

test('content.js persists and follows the theme setting', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /cf-theme-select/);
  assert.match(content, /themeLabel/);
  assert.match(content, /themeAuto/);
  assert.match(content, /themeLight/);
  assert.match(content, /themeDark/);
  assert.match(content, /userSettings\.theme\s*=\s*themeSelect\.value/);
  assert.match(content, /modal\.appendChild\(content\)/);
  assert.match(content, /addEventListener\('change',\s*handleSystemThemeChange\)/);
  assert.match(content, /addListener\(handleSystemThemeChange\)/);
  assert.match(content, /backgroundColor:\s*getTheme\(\)\.background/);
  assert.doesNotMatch(content, /liteMode/);
  assert.doesNotMatch(content, /setPieLegendExportMode/);
});
