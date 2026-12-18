import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pieMerge = require('../src/pie-merge.js');

const head = [100, 90, 80, 70, 60, 50, 40, 30].map((value, index) => ({ label: 'head' + index, value }));

test('mergeEntries exposes the two fixed limits and keeps short lists intact', () => {
  assert.equal(pieMerge.PIE_TOP_N, 8);
  assert.equal(pieMerge.OTHER_SHARE_LIMIT, 0.05);
  assert.deepEqual(pieMerge.mergeEntries(null), []);
  assert.deepEqual(
    pieMerge.mergeEntries([['b', 0], ['a', 3], ['c', -1], ['d', 2], ['e', 1]]),
    [
      { label: 'a', value: 3 },
      { label: 'd', value: 2 },
      { label: 'e', value: 1 },
    ],
  );
  assert.equal(pieMerge.mergeEntries(Array.from({ length: 8 }, (_, i) => ['x' + i, 8 - i])).some(entry => entry.isOther), false);
});

test('mergeEntries folds only the smallest tail slices while Other stays within five percent', () => {
  const merged = pieMerge.mergeEntries(head.concat([['t1', 15], ['t2', 10], ['t3', 8], ['t4', 2]]));
  assert.deepEqual(merged.slice(8, 9).map(entry => [entry.label, entry.value]), [['t1', 15]]);
  const other = merged[merged.length - 1];
  assert.equal(merged.length, 10);
  assert.equal(other.label, 'Other');
  assert.equal(other.isOther, true);
  assert.equal(other.value, 20);
  assert.equal(other.mergedCount, 3);
  assert.deepEqual(other.mergedEntries.map(entry => [entry.label, entry.value]), [['t2', 10], ['t3', 8], ['t4', 2]]);
  assert.ok(other.value / 555 <= pieMerge.OTHER_SHARE_LIMIT);
});

test('mergeEntries returns all slices without Other when fewer than two tail slices fit', () => {
  const compactHead = [20, 16, 14, 13, 12, 10, 8, 7].map((value, index) => ({ label: 'h' + index, value }));
  const merged = pieMerge.mergeEntries(compactHead.concat([['big', 9], ['tiny', 1]]));
  assert.equal(merged.length, 10);
  assert.equal(merged.some(entry => entry.isOther), false);
  assert.deepEqual(merged.map(entry => entry.value), [20, 16, 14, 13, 12, 10, 9, 8, 7, 1]);
});

test('mergeEntries never replaces a single tail slice with Other', () => {
  const merged = pieMerge.mergeEntries(head.concat([['only', 5]]));
  assert.equal(merged.length, 9);
  assert.equal(merged.some(entry => entry.isOther), false);
});

test('mergeEntries aggregates weighted tail slices by tries per solve and uses the custom label', () => {
  const tail = [
    { label: 'w1', value: 3, solved: 10, tries: 30 },
    { label: 'w2', value: 2, solved: 20, tries: 40 },
    { label: 'w3', value: 1.5, solved: 2, tries: 3 },
  ];
  const merged = pieMerge.mergeEntries(head.concat(tail), { otherLabel: 'Remaining' });
  assert.equal(merged.length, 9);
  assert.equal(merged[8].label, 'Remaining');
  assert.equal(merged[8].isOther, true);
  assert.equal(merged[8].mergedCount, 3);
  assert.equal(merged[8].solved, 32);
  assert.equal(merged[8].tries, 73);
  assert.equal(merged[8].value, 73 / 32);
  assert.equal(merged.some(entry => entry.label === 'w1' || entry.label === 'w2' || entry.label === 'w3'), false);
  assert.deepEqual(merged[8].mergedEntries.map(entry => [entry.label, entry.value]), [['w1', 3], ['w2', 2], ['w3', 1.5]]);
});
