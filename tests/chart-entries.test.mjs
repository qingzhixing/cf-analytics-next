import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const entries = require('../src/chart-entries.js');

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
