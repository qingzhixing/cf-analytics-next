import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const previews = require('../src/widget-previews.js');

const tokens = { muted: '#aaa', split: '#bbb', border: '#ccc', accent: '#accent', accentSoft: '#soft' };

function makePreviews(overrides) {
  return previews.createPreviewOptions(Object.assign({
    translate: key => 'T:' + key,
    pieColors: count => Array.from({ length: count }, (_, index) => 'C' + index),
    growthSpecHasMetric: (spec, key) => Array.isArray(spec.metrics) && spec.metrics.includes(key),
    getRatingColor: rating => 'R' + rating,
  }, overrides || {}));
}

test('widget previews module exposes an option factory', () => {
  assert.equal(typeof previews.createPreviewOptions, 'function');
  const api = previews.createPreviewOptions({
    translate: key => key,
    pieColors: () => ['#000'],
    growthSpecHasMetric: () => false,
    getRatingColor: () => '#000',
  });
  assert.equal(typeof api.buildWidgetPreviewOption, 'function');
});

test('growth previews include only requested metric series and cap AC rate at 100', () => {
  const api = makePreviews();
  const option = api.buildWidgetPreviewOption({
    kind: 'growth',
    metrics: ['solved', 'submissions', 'avg', 'max', 'acRate', 'contests'],
  }, tokens);
  assert.equal(option.animation, false);
  assert.deepEqual(option.tooltip, { show: false });
  assert.deepEqual(option.xAxis.data, ['1', '2', '3', '4', '5', '6']);
  assert.equal(option.xAxis.axisLabel.color, '#aaa');
  assert.equal(option.xAxis.axisLabel.interval, 0);
  assert.equal(option.xAxis.axisLabel.hideOverlap, true);
  assert.equal(option.yAxis.type, 'value');
  assert.equal(option.yAxis.splitLine.lineStyle.color, '#bbb');
  assert.equal(option.yAxis.max, 100);
  assert.deepEqual(option.series.map(s => s.name), ['Solved', 'Submissions', 'Avg', 'Max', 'AC Rate', 'Contests']);
  assert.deepEqual(option.series.map(s => s.type), ['bar', 'line', 'line', 'line', 'line', 'bar']);
  assert.deepEqual(option.series[0].data, [4, 7, 3, 9, 6, 8]);
  assert.equal(option.series[1].data[0], 12);
  assert.equal(option.series[1].lineStyle.color, '#90a4ae');
  assert.equal(option.series[2].lineStyle.color, '#accent');
  assert.equal(option.series[3].lineStyle.color, '#ff867c');
  assert.equal(option.series[4].lineStyle.color, '#2da44e');
  assert.deepEqual(option.series[5].data, [1, 3, 2, 4, 2, 3]);

  const partial = api.buildWidgetPreviewOption({ kind: 'growth', metrics: ['solved'] }, tokens);
  assert.equal(partial.series.length, 1);
  assert.equal(partial.yAxis.max, undefined);
});

test('line and companion bar previews match their configured shapes', () => {
  const api = makePreviews();
  const cumulative = api.buildWidgetPreviewOption({ kind: 'cumulative' }, tokens);
  assert.equal(cumulative.series.length, 1);
  assert.equal(cumulative.series[0].name, 'Cumulative');
  assert.deepEqual(cumulative.series[0].areaStyle, { color: '#soft' });
  assert.equal(cumulative.series[0].data[0], 3);

  const trajectory = api.buildWidgetPreviewOption({ kind: 'contestTrajectory' }, tokens);
  assert.deepEqual(trajectory.series.map(s => s.name), ['Official', 'Simulated']);
  assert.equal(trajectory.series[1].lineStyle.type, 'dashed');
  assert.equal(trajectory.yAxis.scale, true);

  const ability = api.buildWidgetPreviewOption({ kind: 'contestAbility' }, tokens);
  assert.equal(ability.yAxis.length, 2);
  assert.equal(ability.yAxis[1].position, 'right');
  assert.equal(ability.yAxis[1].splitLine.show, false);
  assert.equal(ability.series[1].yAxisIndex, 1);
  assert.equal(ability.series[1].symbolSize, 3);
});

test('rating, tag, weakness, and language previews reuse injected colors and labels', () => {
  const api = makePreviews();
  const pie = api.buildWidgetPreviewOption({ kind: 'rating', view: 'pie' }, tokens);
  assert.equal(pie.series[0].type, 'pie');
  assert.deepEqual(pie.series[0].data.map(d => d.name), ['800', '1100', '1400', '1700', '2000', '2300']);
  assert.deepEqual(pie.series[0].data.map(d => d.itemStyle.color), ['C0', 'C1', 'C2', 'C3', 'C4', 'C5']);
  assert.deepEqual(pie.series[0].data.map(d => d.value), [2, 6, 9, 7, 4, 1]);
  assert.equal('title' in pie, false);

  const ratingBar = api.buildWidgetPreviewOption({ kind: 'rating' }, tokens);
  assert.equal(ratingBar.series[0].type, 'bar');
  assert.deepEqual(ratingBar.series[0].data.map(d => d.itemStyle.color), ['R800', 'R1100', 'R1400', 'R1700', 'R2000', 'R2300']);
  assert.equal(ratingBar.xAxis.data.length, 6);

  const weakness = api.buildWidgetPreviewOption({ kind: 'weakness' }, tokens);
  assert.equal(weakness.yAxis.type, 'category');
  assert.equal(weakness.yAxis.inverse, true);
  assert.deepEqual(weakness.yAxis.data, ['DP', 'Greedy', 'Math', 'Graph', 'String']);
  assert.deepEqual(weakness.series[0].data.map(d => d.value), [2.1, 1.8, 1.6, 1.4, 1.2]);
  assert.deepEqual(weakness.series[0].data.map(d => d.itemStyle.color), ['#ff867c', '#ffa270', '#ffd95b', '#8e99f3', '#64d8cb']);

  const tags = api.buildWidgetPreviewOption({ kind: 'tagsBar' }, tokens);
  assert.equal(tags.series[0].data[0].itemStyle.color, '#accent');
  assert.equal(tags.yAxis.data[0], 'DP');

  const lang = api.buildWidgetPreviewOption({ kind: 'langStats' }, tokens);
  assert.equal(lang.xAxis.data[0], 'C++');
  assert.equal(lang.yAxis.length, 2);
  assert.equal(lang.series[0].type, 'bar');
  assert.equal(lang.series[1].name, 'Avg');
  assert.equal(lang.series[1].yAxisIndex, 1);
  assert.equal(lang.series[1].lineStyle.type, 'dashed');
  assert.equal(lang.series[1].symbol, 'diamond');
});

test('categorical previews pick verdict, attempt, participant, and error samples', () => {
  const api = makePreviews();
  const verdicts = api.buildWidgetPreviewOption({ kind: 'categorical', dataKey: 'verdicts', view: 'pie' }, tokens);
  assert.equal(verdicts.series[0].type, 'pie');
  assert.deepEqual(verdicts.series[0].data.map(d => d.name), ['OK', 'WA', 'TLE', 'MLE']);
  assert.deepEqual(verdicts.series[0].data.map(d => d.value), [42, 18, 7, 3]);

  const attempts = api.buildWidgetPreviewOption({ kind: 'categorical', dataKey: 'attempts', view: 'hBar' }, tokens);
  assert.equal(attempts.yAxis.type, 'category');
  assert.deepEqual(attempts.yAxis.data, ['T:try1', 'T:try2', 'T:try3_5', 'T:tryMore']);
  assert.deepEqual(attempts.series[0].data.map(d => d.value), [12, 8, 5, 2]);
  assert.equal(attempts.title.text, 'T:attempts');

  const participant = api.buildWidgetPreviewOption({ kind: 'categorical', dataKey: 'participantType' }, tokens);
  assert.deepEqual(participant.xAxis.data, ['T:typeContestant', 'T:typeVirtual', 'T:typePractice', 'T:typeOther']);
  assert.equal(participant.title.text, 'T:participant');

  const errors = api.buildWidgetPreviewOption({ kind: 'categorical', dataKey: 'errorDiagnosis' }, tokens);
  assert.deepEqual(errors.xAxis.data, ['WA 1', 'WA 2', 'RE', 'TLE']);
  assert.equal('title' in errors, false);

  const fallback = api.buildWidgetPreviewOption({ kind: 'categorical', dataKey: 'other' }, tokens);
  assert.deepEqual(fallback.xAxis.data, ['A', 'B', 'C']);

  const attemptsPie = api.buildWidgetPreviewOption({ kind: 'categorical', dataKey: 'attempts', view: 'pie' }, tokens);
  assert.deepEqual(attemptsPie.title, { text: 'T:attempts', left: 'center', top: 2, textStyle: { color: '#aaa', fontSize: 10, fontWeight: 'normal' } });
});

test('scatter, time-of-day, and fallback previews keep their sample data', () => {
  const api = makePreviews();
  const memory = api.buildWidgetPreviewOption({ kind: 'scatter', metric: 'memory' }, tokens);
  assert.equal(memory.xAxis.min, 800);
  assert.equal(memory.xAxis.max, 2400);
  assert.equal(memory.yAxis.scale, true);
  assert.equal(memory.series[0].type, 'scatter');
  assert.equal(memory.series[0].symbolSize, 5);
  assert.deepEqual(memory.series[0].data[0], [900, 12288000]);
  const speed = api.buildWidgetPreviewOption({ kind: 'scatter' }, tokens);
  assert.deepEqual(speed.series[0].data[0], [900, 12000]);

  const tod = api.buildWidgetPreviewOption({ kind: 'timeOfDay' }, tokens);
  assert.equal(tod.xAxis.data.length, 24);
  assert.equal(tod.xAxis.data[23], '23');
  assert.deepEqual(tod.xAxis.axisLabel, { color: '#aaa', fontSize: 10, interval: 5 });
  assert.equal(tod.series[0].data.length, 24);
  assert.equal(tod.series[0].barMaxWidth, 8);

  const fallback = api.buildWidgetPreviewOption({ kind: 'unknown' }, tokens);
  assert.equal(fallback.series[0].type, 'pie');
  assert.deepEqual(fallback.series[0].data.map(d => d.name), ['A', 'B', 'C']);
  assert.deepEqual(fallback.series[0].data.map(d => d.value), [3, 2, 1]);
  assert.deepEqual(fallback.series[0].data.map(d => d.itemStyle.color), ['C0', 'C1', 'C2']);
});

test('content.js delegates preview options to CFWidgetPreviews wrapper', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/widget-previews.js', import.meta.url), 'utf8');
  assert.match(content, /globalThis\.CFWidgetPreviews\.createPreviewOptions\(/);
  assert.match(content, /function buildWidgetPreviewOption\(spec, tokens\) \{ return previewOptions\.buildWidgetPreviewOption\(spec, tokens\); \}/);
  assert.ok(!content.includes("pieOption([['A', 3], ['B', 2], ['C', 1]])"));
  assert.ok(source.includes('function buildWidgetPreviewOption(spec, tokens)'));
});
