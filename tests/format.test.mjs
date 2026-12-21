import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const format = require('../src/format.js');

function makeText(overrides) {
  const deps = Object.assign({
    escapeHtml: value => 'E(' + String(value === null || value === undefined ? '' : value) + ')',
    translate: key => 'T:' + key,
  }, overrides || {});
  return format.createText(deps);
}

test('format module builds a text helper set from injected translator and escaper', () => {
  assert.equal(typeof format.createText, 'function');
  const text = format.createText({
    escapeHtml: value => String(value === null || value === undefined ? '' : value),
    translate: key => key,
  });
  for (const name of ['formatDate', 'formatClock', 'formatAxisMillis', 'formatAxisSeconds', 'formatAxisBytes', 'formatAxisKibibytes', 'formatAxisMebibytes', 'formatConsumedMillis', 'validRelativeSeconds', 'problemUrl', 'contestUrl', 'getRatingColor', 'ratingBadgeHtml', 'problemRowHtml', 'deltaHtml']) {
    assert.equal(typeof text[name], 'function', name);
  }
});

test('getRatingColor maps Codeforces rating bands', () => {
  const { getRatingColor } = makeText();
  const cases = [
    [3000, '#FF0000'], [2999, '#FF3333'], [2600, '#FF3333'], [2599, '#FF7777'],
    [2400, '#FF7777'], [2399, '#FFBB55'], [2300, '#FFBB55'], [2299, '#FFCC88'],
    [2100, '#FFCC88'], [2099, '#FF88FF'], [1900, '#FF88FF'], [1899, '#CCCCFF'],
    [1600, '#CCCCFF'], [1599, '#77DDBB'], [1400, '#77DDBB'], [1399, '#77FF77'],
    [1200, '#77FF77'], [1199, '#CCCCCC'],
  ];
  for (const [rating, color] of cases) assert.equal(getRatingColor(rating), color, String(rating));
});

test('formatDate and formatClock guard invalid values and format durations', () => {
  const { formatDate, formatClock } = makeText();
  assert.equal(formatDate(0), new Date(0).toLocaleDateString());
  assert.equal(formatDate('bad'), '');
  assert.equal(formatDate(), '');
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(9.6), '00:10');
  assert.equal(formatClock(59.5), '01:00');
  assert.equal(formatClock(3661), '1:01:01');
  assert.equal(formatClock(3600), '1:00:00');
  assert.equal(formatClock(2147483647), '');
  assert.equal(formatClock(-1), '');
  assert.equal(formatClock('x'), '');
});

test('axis formatters switch units so long tick labels stay short', () => {
  const { formatAxisMillis, formatAxisBytes } = makeText();
  assert.equal(formatAxisMillis(0), '0 ms');
  assert.equal(formatAxisMillis(540000), '540 s');
  assert.equal(formatAxisMillis(1200000), '1200 s');
  assert.equal(formatAxisMillis(-300), '-300 ms');
  assert.equal(formatAxisMillis('bad'), '');
  assert.equal(formatAxisBytes(0), '0 B');
  assert.equal(formatAxisBytes(400 * 1024), '400 KB');
  assert.equal(formatAxisBytes(512 * 1024), '0.5 MiB');
  assert.equal(formatAxisBytes(1536 * 1024), '1.5 MiB');
  assert.equal(formatAxisBytes(256 * 1024 * 1024), '256 MiB');
  assert.equal(formatAxisBytes('bad'), '');
});

test('axis unit helpers keep one unit per axis', () => {
  const { formatAxisSeconds, formatAxisKibibytes, formatAxisMebibytes } = makeText();
  assert.equal(formatAxisSeconds(0), '0 s');
  assert.equal(formatAxisSeconds(6000000), '6000 s');
  assert.equal(formatAxisSeconds(1500), '1.5 s');
  assert.equal(formatAxisKibibytes(0), '0 KB');
  assert.equal(formatAxisKibibytes(100352), '98 KB');
  assert.equal(formatAxisKibibytes(1024), '1 KB');
  assert.equal(formatAxisMebibytes(1024 * 1024), '1 MiB');
  assert.equal(formatAxisMebibytes(1536 * 1024), '1.5 MiB');
  assert.equal(formatAxisKibibytes('bad'), '');
});

test('tooltip time values use the most readable unit', () => {
  const { formatConsumedMillis } = makeText();
  assert.equal(formatConsumedMillis(780), '780 ms');
  assert.equal(formatConsumedMillis(1560), '1.6 s');
  assert.equal(formatConsumedMillis(45900), '45.9 s');
  assert.equal(formatConsumedMillis(185000), '3:05');
  assert.equal(formatConsumedMillis(45900), '45.9 s');
  assert.equal(formatConsumedMillis(3725000), '1:02:05');
  assert.equal(formatConsumedMillis('bad'), '');
});

test('validRelativeSeconds accepts bounded non-negative seconds', () => {
  const { validRelativeSeconds } = makeText();
  assert.equal(validRelativeSeconds({ relativeTimeSeconds: 0 }), 0);
  assert.equal(validRelativeSeconds({ relativeTimeSeconds: '42' }), 42);
  assert.equal(validRelativeSeconds({ relativeTimeSeconds: 2147483646 }), 2147483646);
  assert.equal(validRelativeSeconds({ relativeTimeSeconds: 2147483647 }), null);
  assert.equal(validRelativeSeconds({ relativeTimeSeconds: -5 }), null);
  assert.equal(validRelativeSeconds({}), null);
  assert.equal(validRelativeSeconds(undefined), null);
  assert.equal(validRelativeSeconds(null), 0);
});

test('problemUrl and contestUrl pick regular or gym routes', () => {
  const { problemUrl, contestUrl } = makeText();
  assert.equal(problemUrl(1234, 'A'), 'https://codeforces.com/problemset/problem/1234/A');
  assert.equal(problemUrl(10000, 'B2'), 'https://codeforces.com/problemset/gymProblem/10000/B2');
  assert.equal(problemUrl(1234, 'A/B'), 'https://codeforces.com/problemset/problem/1234/A%2FB');
  assert.equal(problemUrl(1234, ''), '');
  assert.equal(problemUrl('bad', 'A'), '');
  assert.equal(contestUrl(1234), 'https://codeforces.com/contest/1234');
  assert.equal(contestUrl(10000), 'https://codeforces.com/gym/10000');
  assert.equal(contestUrl('bad'), '');
});

test('ratingBadgeHtml renders colored rating badges only for positive ratings', () => {
  const { ratingBadgeHtml } = makeText();
  assert.equal(ratingBadgeHtml(1500), '<span class="cf-badge cf-badge-rating" style="background: #77DDBB;">1500</span>');
  assert.equal(ratingBadgeHtml('2100'), '<span class="cf-badge cf-badge-rating" style="background: #FFCC88;">2100</span>');
  assert.equal(ratingBadgeHtml(0), '');
  assert.equal(ratingBadgeHtml(-10), '');
  assert.equal(ratingBadgeHtml('bad'), '');
  assert.equal(ratingBadgeHtml(undefined), '');
});

test('problemRowHtml builds linked rows with rating and optional extras', () => {
  const { problemRowHtml } = makeText();
  const row = problemRowHtml({ contestId: 1234, index: 'A', name: 'Bad <Name>', rating: 1500 }, { extraText: '<raw>', attemptText: '2 WA', attemptOk: true });
  assert.equal(row,
    '<div class="cf-problem-row"><a class="cf-problem-link" href="https://codeforces.com/problemset/problem/1234/A" target="_blank" rel="noopener noreferrer">E(A. Bad <Name>)</a>' +
    '<span class="cf-badge cf-badge-rating" style="background: #77DDBB;">1500</span> <raw> <span class="cf-badge cf-badge-ok">E(2 WA)</span></div>');
  const plain = problemRowHtml({ problemKey: 'fallback', rating: 0 }, { attemptText: '1 try' });
  assert.equal(plain, '<div class="cf-problem-row"><span>E(fallback)</span> <span class="cf-badge">E(1 try)</span></div>');
});

test('deltaHtml renders directional diffs and total-period placeholders via injected translate', () => {
  const { deltaHtml } = makeText();
  const tokens = { muted: '#999' };
  assert.equal(deltaHtml(null, true, true, tokens), '');
  assert.equal(deltaHtml({}, true, true, tokens), '');
  assert.equal(deltaHtml({ direction: 'down', diff: -3 }, true, true, tokens), ' <span style="color:#999;">· E(T:inProgress)</span>');
  assert.equal(deltaHtml({ direction: 'down', diff: -3 }, false, true, tokens), ' <span style="color:#f85149; font-weight: bold;">▼ -3</span>');
  assert.equal(deltaHtml({ direction: 'up', diff: 1.5 }, false, false, tokens), ' <span style="color:#2da44e; font-weight: bold;">▲ +1.5</span>');
  assert.equal(deltaHtml({ direction: 'up', diff: 12.4 }, false, false, tokens), ' <span style="color:#2da44e; font-weight: bold;">▲ +12</span>');
  assert.equal(deltaHtml({ direction: 'flat', diff: 0 }, false, false, tokens), ' <span style="color:#999; font-weight: bold;">– 0</span>');
  assert.equal(deltaHtml({ direction: 'flat', diff: 'bad' }, false, false, tokens), ' <span style="color:#999; font-weight: bold;">– </span>');
});

test('content.js delegates format helpers to CFText wrappers', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/format.js', import.meta.url), 'utf8');
  assert.match(content, /globalThis\.CFText\.createText\(/);
  for (const name of ['formatDate', 'formatClock', 'validRelativeSeconds', 'problemUrl', 'contestUrl', 'getRatingColor', 'ratingBadgeHtml', 'problemRowHtml', 'deltaHtml']) {
    assert.match(content, new RegExp('function ' + name + '\\([^)]*\\) \\{ return textHelpers\\.' + name + '\\('), name);
  }
  assert.ok(source.includes('function getRatingColor(rating)'));
  assert.ok(!content.includes('#FF0000'));
});
