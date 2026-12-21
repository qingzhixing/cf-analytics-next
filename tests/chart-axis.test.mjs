import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const axis = require('../src/chart-axis.js');

const tokens = {
  tooltipBg: '#ffffff',
  tooltipBorder: '#d0d7de',
  tooltipText: '#24292f',
  title: '#1f2328',
  muted: '#6e7781',
  axis: '#57606a',
  split: '#eaeef2',
};

test('chart-axis module exposes pure axis and tooltip builders', () => {
  for (const name of ['getTooltipStyle', 'getTitleStyle', 'categoryAxis', 'valueAxis', 'buildScatterTicks', 'xTicksAxisFormatter']) {
    assert.equal(typeof axis[name], 'function', name);
  }
});

test('chart-axis tooltip and title styles stay flat and sharp-cornered', () => {
  assert.deepEqual(axis.getTooltipStyle(tokens), {
    backgroundColor: '#ffffff',
    borderColor: '#d0d7de',
    borderWidth: 1,
    padding: [10, 15],
    textStyle: { color: '#24292f' },
    extraCssText: 'border-radius: 0; box-shadow: none;',
  });
  assert.deepEqual(axis.getTitleStyle('Chart', tokens), {
    text: 'Chart',
    left: 10,
    top: 0,
    textStyle: { fontSize: 14, fontWeight: 'bold', color: '#1f2328' },
  });
  const withSub = axis.getTitleStyle('Chart', tokens, 'sub');
  assert.equal(withSub.subtext, 'sub');
  assert.deepEqual(withSub.subtextStyle, { color: '#6e7781', fontSize: 11 });
  assert.equal(withSub.itemGap, 4);
});

test('chart-axis category and value axes merge extra options without mutating tokens', () => {
  const cat = axis.categoryAxis(tokens, { data: ['a', 'b'] });
  assert.equal(cat.type, 'category');
  assert.deepEqual(cat.axisLine, { lineStyle: { color: '#57606a' } });
  assert.deepEqual(cat.axisTick, { show: false });
  assert.deepEqual(cat.axisLabel, { color: '#57606a' });
  assert.deepEqual(cat.data, ['a', 'b']);
  const val = axis.valueAxis(tokens, { min: 0, name: 'Rating' });
  assert.equal(val.type, 'value');
  assert.deepEqual(val.axisLine, { show: false });
  assert.deepEqual(val.splitLine, { lineStyle: { color: '#eaeef2' } });
  assert.equal(val.min, 0);
  assert.equal(val.name, 'Rating');
  assert.deepEqual(tokens, {
    tooltipBg: '#ffffff',
    tooltipBorder: '#d0d7de',
    tooltipText: '#24292f',
    title: '#1f2328',
    muted: '#6e7781',
    axis: '#57606a',
    split: '#eaeef2',
  });
});

test('chart-axis ticks stay evenly spaced, bounded by chart width, and lock one unit per axis', () => {
  const time = axis.buildScatterTicks([[60758, 900], [5405325, 1800]], 'millis', 600);
  assert.deepEqual(time, { min: 0, max: 6000000, interval: 1000000, unit: 'seconds', count: 7, width: 69 });
  const memory = axis.buildScatterTicks([[263168, 900], [785408, 1200]], 'bytes', 600);
  assert.deepEqual(memory, { min: 0, max: 798720, interval: 199680, unit: 'kib', count: 5, width: 96 });
  const wide = axis.buildScatterTicks([[5405325, 1800]], 'millis', 600);
  const narrow = axis.buildScatterTicks([[5405325, 1800]], 'millis', 240);
  assert.ok(narrow.count >= 2 && narrow.count <= wide.count);
  assert.ok(narrow.width >= 40 && narrow.width <= 96);
  assert.ok(narrow.interval % 1000 === 0);
  const small = axis.buildScatterTicks([[800, 900]], 'millis', 600);
  assert.equal(small.unit, 'millis');
  assert.equal(small.interval, 200);
  assert.equal(small.max, 800);
  const bigMemory = axis.buildScatterTicks([[2 * 1024 * 1024, 1800]], 'bytes', 600);
  assert.equal(bigMemory.unit, 'mib');
  assert.equal(bigMemory.interval % 1024, 0);
  assert.ok(bigMemory.max >= 2 * 1024 * 1024);
});

test('chart-axis ticks handle empty data without dividing by zero', () => {
  const empty = axis.buildScatterTicks([], 'millis', 600);
  assert.equal(empty.min, 0);
  assert.ok(empty.max > 0);
  assert.ok(empty.interval > 0);
  assert.ok(empty.count >= 2);
  const emptyMemory = axis.buildScatterTicks([], 'bytes', 600);
  assert.equal(emptyMemory.unit, 'kib');
  assert.equal(emptyMemory.interval % 1024, 0);
});

test('chart-axis tick formatter maps units to injected formatters', () => {
  const f = {
    seconds: () => 's',
    mib: () => 'mib',
    kib: () => 'kib',
    bytes: () => 'b',
    millis: () => 'ms',
  };
  assert.equal(axis.xTicksAxisFormatter('seconds', f), f.seconds);
  assert.equal(axis.xTicksAxisFormatter('mib', f), f.mib);
  assert.equal(axis.xTicksAxisFormatter('kib', f), f.kib);
  assert.equal(axis.xTicksAxisFormatter('bytes', f), f.bytes);
  assert.equal(axis.xTicksAxisFormatter('millis', f), f.millis);
  assert.equal(axis.xTicksAxisFormatter('unknown', f), f.millis);
});

test('chart-axis implementation lives in the helper module and content.js delegates', () => {
  const source = readFileSync(new URL('../src/chart-axis.js', import.meta.url), 'utf8');
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.ok(source.includes("const tickUnit = unit === 'bytes' ? (max >= scale ? 'mib' : 'kib') : (max >= 1000 ? 'seconds' : 'millis');"));
  assert.ok(source.includes('const maxTicks = Math.max(2, Math.min(7, Math.floor(plot / minSlot)));'));
  assert.doesNotMatch(content, /const niceSteps = \[1, 2, 5\];/);
  assert.ok(content.includes('const chartAxis = globalThis.CFChartAxis;'));
  assert.ok(content.includes('function buildScatterTicks(dataArr, unit, chartWidth) { return chartAxis.buildScatterTicks(dataArr, unit, chartWidth); }'));
  assert.ok(content.includes('return chartAxis.xTicksAxisFormatter(unit, {'));
});
