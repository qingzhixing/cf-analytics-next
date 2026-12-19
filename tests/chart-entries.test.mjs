import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const entries = require('../src/chart-entries.js');

function makeEntries(overrides) {
  const deps = Object.assign({
    translate: key => 'T:' + key,
    typeLabel: type => 'P:' + type,
    localizeData: data => ({ localized: data && data.raw ? data.raw : 0 }),
    getTooltipStyle: tokens => ({ baseColor: tokens.axis }),
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  }, overrides || {});
  return entries.createEntries(deps);
}

test('chart entries module exposes ordering constants and factory builders', () => {
  assert.deepEqual(entries.SPEED_BUCKETS, ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h']);
  assert.deepEqual(entries.ATTEMPT_KEYS, ['try1', 'try2', 'try3_5', 'tryMore']);
  assert.deepEqual(entries.PARTICIPANT_PRIORITY, ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL', 'PRACTICE']);
  for (const name of ['buildOrderedEntries', 'buildSpeedEntries', 'buildSortedCountEntries', 'categoricalVBarLabel']) {
    assert.equal(typeof entries[name], 'function', name);
  }
  const api = entries.createEntries({
    translate: key => key,
    typeLabel: type => type,
    localizeData: data => data,
    getTooltipStyle: () => ({}),
    escapeHtml: value => String(value),
  });
  for (const name of ['buildAttemptEntries', 'buildParticipantEntries', 'buildCategoricalEntries', 'categoricalBarTooltip']) {
    assert.equal(typeof api[name], 'function', name);
  }
});

test('buildOrderedEntries orders preferred keys, appends extras, and coerces values', () => {
  assert.deepEqual(entries.buildOrderedEntries({ b: '2', a: 1, c: 3 }, ['a', 'b'], key => 'L:' + key), [
    { key: 'a', label: 'L:a', value: 1 },
    { key: 'b', label: 'L:b', value: 2 },
    { key: 'c', label: 'L:c', value: 3 },
  ]);
  assert.deepEqual(entries.buildOrderedEntries({ z: 5 }, ['missing'], key => key), [
    { key: 'missing', label: 'missing', value: 0 },
    { key: 'z', label: 'z', value: 5 },
  ]);
  assert.deepEqual(entries.buildOrderedEntries(null, ['x'], key => key), [{ key: 'x', label: 'x', value: 0 }]);
});

test('buildSpeedEntries fills the six speed buckets in order', () => {
  assert.deepEqual(entries.buildSpeedEntries({ '0-10min': 2, '>4h': '3', unknown: 9 }), [
    { key: '0-10min', label: '0-10min', value: 2 },
    { key: '10-30min', label: '10-30min', value: 0 },
    { key: '30-60min', label: '30-60min', value: 0 },
    { key: '1-2h', label: '1-2h', value: 0 },
    { key: '2-4h', label: '2-4h', value: 0 },
    { key: '>4h', label: '>4h', value: 3 },
  ]);
  assert.equal(entries.buildSpeedEntries(null).length, 6);
});

test('buildSortedCountEntries drops zero values and sorts by value then key', () => {
  assert.deepEqual(entries.buildSortedCountEntries({ b: 2, a: 2, c: 0, d: 5 }, key => 'L:' + key), [
    { key: 'd', label: 'L:d', value: 5 },
    { key: 'a', label: 'L:a', value: 2 },
    { key: 'b', label: 'L:b', value: 2 },
  ]);
  assert.deepEqual(entries.buildSortedCountEntries({ x: 1 }), [{ key: 'x', label: 'x', value: 1 }]);
  assert.deepEqual(entries.buildSortedCountEntries(null), []);
});

test('categoricalVBarLabel rotates crowded labels and adapts to compact width', () => {
  const tokens = { axis: '#111' };
  const six = [1, 2, 3, 4, 5, 6].map(i => ({ label: 'L' + i }));
  assert.deepEqual(entries.categoricalVBarLabel(tokens, six, false), { color: '#111', interval: 0, rotate: 0, width: 110, overflow: 'truncate', fontSize: 11 });
  assert.equal(entries.categoricalVBarLabel(tokens, six.slice(0, 5).concat([{ label: 'long-label' }]), false).rotate, 28);
  const crowded = entries.categoricalVBarLabel(tokens, six.concat([{ label: 'x' }]), true);
  assert.equal(crowded.rotate, 28);
  assert.equal(crowded.interval, 'auto');
  assert.equal(crowded.width, 80);
  assert.equal(crowded.fontSize, 10);
});

test('createEntries builds ordered attempt and participant series through injected labels', () => {
  const api = makeEntries();
  assert.deepEqual(api.buildAttemptEntries({ try2: 0, tryMore: 1, try1: '2', extra: 4 }), [
    { key: 'try1', label: 'T:try1', value: 2 },
    { key: 'tryMore', label: 'T:tryMore', value: 1 },
    { key: 'extra', label: 'T:extra', value: 4 },
  ]);
  assert.deepEqual(api.buildParticipantEntries({ PRACTICE: 1, CONTESTANT: 5, VIRTUAL: 0, OTHER: 2 }), [
    { key: 'CONTESTANT', label: 'P:CONTESTANT', value: 5 },
    { key: 'PRACTICE', label: 'P:PRACTICE', value: 1 },
    { key: 'OTHER', label: 'P:OTHER', value: 2 },
  ]);
});

test('createEntries routes categorical data keys and localizes error diagnosis', () => {
  const api = makeEntries({ localizeData: data => ({ done: data.raw }) });
  const speed = api.buildCategoricalEntries({ dataKey: 'speedAnalysis' }, { '0-10min': 3, '>4h': 1 });
  assert.equal(speed.length, 6);
  assert.equal(speed[0].value, 3);
  assert.equal(speed[5].value, 1);
  assert.deepEqual(api.buildCategoricalEntries({ dataKey: 'attempts' }, { try1: 2 }), [{ key: 'try1', label: 'T:try1', value: 2 }]);
  assert.deepEqual(api.buildCategoricalEntries({ dataKey: 'participantType' }, { CONTESTANT: 1 }), [{ key: 'CONTESTANT', label: 'P:CONTESTANT', value: 1 }]);
  assert.deepEqual(api.buildCategoricalEntries({ dataKey: 'verdicts' }, { OK: 2, WA: 1 }), [
    { key: 'OK', label: 'T:OK', value: 2 },
    { key: 'WA', label: 'T:WA', value: 1 },
  ]);
  assert.deepEqual(api.buildCategoricalEntries({ dataKey: 'errorDiagnosis', localizeKeys: true }, { raw: 7 }), [{ key: 'done', label: 'done', value: 7 }]);
  assert.deepEqual(api.buildCategoricalEntries({ dataKey: 'errorDiagnosis', localizeKeys: false }, { other: 4 }), [{ key: 'other', label: 'other', value: 4 }]);
  assert.deepEqual(api.buildCategoricalEntries({ dataKey: 'unknown' }, { any: 1 }), []);
});

test('categoricalBarTooltip merges injected tooltip styles and formats escaped entries', () => {
  const api = makeEntries();
  const tokens = { axis: '#111', axisPointer: '#222' };
  const data = [{ label: 'A&B', value: 1 }, { label: 'C', value: 3 }];
  const tooltip = api.categoricalBarTooltip(tokens, data, 'Count');
  assert.equal(tooltip.baseColor, '#111');
  assert.equal(tooltip.trigger, 'axis');
  assert.deepEqual(tooltip.axisPointer, { type: 'shadow', shadowStyle: { color: '#222' } });
  assert.equal(tooltip.formatter([{ dataIndex: 0 }]), '<b>A&amp;B</b><br/>Count: 1 (25.0%)');
  assert.equal(tooltip.formatter({ dataIndex: 1 }), '<b>C</b><br/>Count: 3 (75.0%)');
  assert.equal(tooltip.formatter([]), '');
  assert.equal(tooltip.formatter([{ dataIndex: 9 }]), '');
  assert.equal(tooltip.formatter(null), '');
  const empty = api.categoricalBarTooltip(tokens, [{ label: 'X', value: 0 }], 'Count');
  assert.equal(empty.formatter([{ dataIndex: 0 }]), '<b>X</b><br/>Count: 0 (0.0%)');
});

test('content.js delegates categorical entries to CFChartEntries wrappers', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/chart-entries.js', import.meta.url), 'utf8');
  assert.match(content, /globalThis\.CFChartEntries\.createEntries\(/);
  assert.match(content, /function buildCategoricalEntries\(spec, raw\) \{ return chartEntries\.buildCategoricalEntries\(spec, raw\); \}/);
  assert.match(content, /function categoricalBarTooltip\(tokens, entries, axisName\) \{ return chartEntries\.categoricalBarTooltip\(tokens, entries, axisName\); \}/);
  assert.match(content, /function categoricalVBarLabel\(tokens, entries, compact\) \{ return globalThis\.CFChartEntries\.categoricalVBarLabel\(tokens, entries, compact\); \}/);
  assert.match(content, /const SPEED_BUCKETS = globalThis\.CFChartEntries\.SPEED_BUCKETS;/);
  assert.ok(!content.includes("const ATTEMPT_KEYS = ['try1'"));
  assert.ok(source.includes("const SPEED_BUCKETS = ['0-10min'"));
});
