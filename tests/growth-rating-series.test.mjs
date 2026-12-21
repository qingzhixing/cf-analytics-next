import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const series = require('../src/growth-rating-series.js');

const chart = { id: 'growthRatingChart' };
const other = { id: 'growthVolumeChart' };
const labels = { avg: 'Avg Rating', max: 'Max Rating' };

test('normalize treats anything but an explicit false as visible', () => {
    assert.deepEqual(series.normalize(undefined), { avg: true, max: true });
    assert.deepEqual(series.normalize(null), { avg: true, max: true });
    assert.deepEqual(series.normalize('nope'), { avg: true, max: true });
    assert.deepEqual(series.normalize({ avg: false }), { avg: false, max: true });
    assert.deepEqual(series.normalize({ avg: false, max: false }), { avg: false, max: false });
    assert.deepEqual(series.normalize({ avg: 0, max: 'no' }), { avg: true, max: true });
});

test('isVisible only ever hides series on the rating trend chart', () => {
    const hidden = { avg: false, max: false };
    assert.equal(series.isVisible(hidden, chart, 'avg'), false);
    assert.equal(series.isVisible(hidden, chart, 'max'), false);
    assert.equal(series.isVisible(hidden, other, 'avg'), true);
    assert.equal(series.isVisible(hidden, undefined, 'avg'), true);
    assert.equal(series.isVisible({ avg: true, max: true }, chart, 'max'), true);
});

test('legendSelected maps every series to the localized legend label', () => {
    assert.deepEqual(series.legendSelected({ avg: true, max: true }, chart, labels), { 'Avg Rating': true, 'Max Rating': true });
    assert.deepEqual(series.legendSelected({ avg: false, max: true }, chart, labels), { 'Avg Rating': false, 'Max Rating': true });
    assert.deepEqual(series.legendSelected({ avg: false, max: false }, other, labels), {});
});

test('withKey flips exactly one series and ignores unknown keys', () => {
    assert.deepEqual(series.withKey({ avg: true, max: true }, 'avg'), { avg: false, max: true });
    assert.deepEqual(series.withKey({ avg: true, max: false }, 'max'), { avg: true, max: true });
    assert.deepEqual(series.withKey(undefined, 'max'), { avg: true, max: false });
    assert.deepEqual(series.withKey({ avg: false, max: true }, 'streak'), { avg: false, max: true });
});

test('fromLegend returns null when nothing changed and the next state otherwise', () => {
    const params = { selected: { 'Avg Rating': true, 'Max Rating': false } };
    assert.deepEqual(series.fromLegend({ avg: true, max: true }, chart, params, labels), { avg: true, max: false });
    assert.equal(series.fromLegend({ avg: true, max: false }, chart, params, labels), null);
    assert.equal(series.fromLegend({ avg: true, max: true }, other, params, labels), null);
    assert.equal(series.fromLegend({ avg: true, max: true }, chart, null, labels), null);
    assert.equal(series.fromLegend({ avg: true, max: true }, chart, { selected: null }, labels), null);
});

test('chip helpers map data-cf-chip-key back to the series state', () => {
    assert.equal(series.chipKeyForDataKey('ratingSeriesAvg'), 'avg');
    assert.equal(series.chipKeyForDataKey('ratingSeriesMax'), 'max');
    assert.equal(series.chipKeyForDataKey('granularityMonth'), '');
    assert.equal(series.chipKeyForDataKey(null), '');
    assert.equal(series.chipActive({ avg: false, max: true }, 'avg'), false);
    assert.equal(series.chipActive({ avg: false, max: true }, 'max'), true);
    assert.equal(series.chipActive(undefined, 'max'), true);
});
