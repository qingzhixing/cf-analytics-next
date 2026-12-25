import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dataExport = require('../src/data-export.js');
const periods = require('../src/periods.js');
const i18n = require('../src/i18n.js');

const NOW = new Date(2026, 11, 19, 20, 0, 0, 0);
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000);

function pad2(value) {
  return String(value).padStart(2, '0');
}

function key(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

function seconds(date) {
  return Math.floor(date.getTime() / 1000);
}

function midnight(year, monthIndex, day) {
  return new Date(year, monthIndex, day, 0, 0, 0, 0);
}

function addDays(date, days) {
  return midnight(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function dayCount(start, endInclusive) {
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endUtc = Date.UTC(endInclusive.getFullYear(), endInclusive.getMonth(), endInclusive.getDate());
  return Math.round((endUtc - startUtc) / 86400000) + 1;
}

function previousWindow(start, end) {
  return {
    startSeconds: seconds(start),
    endSeconds: seconds(end),
    cutoffSeconds: seconds(end),
    startDate: key(start),
    endDate: key(addDays(end, -1)),
    cutoffDate: key(addDays(end, -1)),
    calendarDays: dayCount(start, addDays(end, -1)),
    isPartial: false
  };
}

function range(start, end, cutoffSeconds, nowSeconds, period, previous) {
  const endInclusive = addDays(end, -1);
  return {
    period: period,
    startSeconds: seconds(start),
    endSeconds: seconds(end),
    cutoffSeconds: cutoffSeconds,
    generatedAtSeconds: nowSeconds,
    startDate: key(start),
    endDate: key(endInclusive),
    cutoffDate: key(new Date((cutoffSeconds - 1) * 1000)),
    calendarDays: dayCount(start, endInclusive),
    isPartial: cutoffSeconds < seconds(end),
    previous: previous === undefined ? null : previous
  };
}

function resolve(period, extras = {}, now = NOW) {
  return dataExport.resolveRange(Object.assign({
    period: period,
    submissions: [],
    ratings: [],
    nowSeconds: Math.floor(now.getTime() / 1000)
  }, extras));
}

function resolveNow(now) {
  return Math.floor(now.getTime() / 1000);
}

function expected(period, start, end, cutoffSeconds, nowSeconds, previous) {
  return { ok: true, range: range(start, end, cutoffSeconds, nowSeconds, period, previous) };
}

function expectedError(code) {
  return { ok: false, error: { code: code } };
}

function expectedSegment(keyName, fullStart, fullEndExclusive, actualStartSeconds, actualEndSeconds) {
  return {
    key: keyName,
    startSeconds: actualStartSeconds,
    endSeconds: actualEndSeconds,
    startDate: key(new Date(actualStartSeconds * 1000)),
    endDate: key(new Date((actualEndSeconds - 1) * 1000)),
    fullStartSeconds: seconds(fullStart),
    fullEndSeconds: seconds(fullEndExclusive),
    fullStartDate: key(fullStart),
    fullEndDate: key(addDays(fullEndExclusive, -1)),
    isPartial: actualStartSeconds !== seconds(fullStart) || actualEndSeconds !== seconds(fullEndExclusive)
  };
}

function expectedPeriodSegment(keyName, fullStart, fullEndExclusive, rangeValue) {
  return expectedSegment(
    keyName,
    fullStart,
    fullEndExclusive,
    Math.max(seconds(fullStart), rangeValue.startSeconds),
    Math.min(seconds(fullEndExclusive), rangeValue.cutoffSeconds)
  );
}

function makeSubmission(when, verdict, options = {}) {
  return Object.assign({
    id: Math.floor(when.getTime() / 1000),
    creationTimeSeconds: Math.floor(when.getTime() / 1000),
    verdict: verdict,
    problem: { contestId: 1, index: 'A', name: 'Problem A', rating: 800, tags: ['math'] }
  }, options);
}

function makeRating(when) {
  return {
    contestId: 1,
    contestName: 'Test Round',
    rank: 100,
    oldRating: 1200,
    newRating: 1300,
    ratingUpdateTimeSeconds: Math.floor(when.getTime() / 1000)
  };
}

const today = midnight(2026, 11, 19);
const todayKey = key(today);

test('exports period constants and calendar context from local data', () => {
  assert.deepEqual(dataExport.PERIODS, ['last7', 'last14', 'last30', 'last60', 'last90', 'month', 'quarter', 'year', 'all', 'custom']);
  assert.deepEqual(dataExport.GRANULARITY_OPTIONS, ['auto', 'none', 'day', '14d', 'month', 'quarter', 'year']);
  assert.equal(dataExport.SEGMENT_LIMIT, 366);

  const submissions = [
    makeSubmission(new Date(2024, 1, 29, 10, 0, 0, 0), 'OK'),
    makeSubmission(new Date(2020, 0, 1, 10, 0, 0, 0), 'TESTING'),
    { id: 1, creationTimeSeconds: Math.floor(new Date(2019, 0, 1).getTime() / 1000), verdict: 'OK' }
  ];
  const ratings = [makeRating(new Date(2023, 4, 1, 12, 0, 0, 0))];
  assert.deepEqual(dataExport.getCalendarContext({ submissions: submissions, ratings: ratings, nowSeconds: NOW_SECONDS }), {
    today: todayKey,
    currentYear: 2026,
    currentMonth: 12,
    currentQuarter: 4,
    earliestYear: 2023
  });

  assert.equal(dataExport.getCalendarContext({ submissions: [], ratings: [], nowSeconds: NOW_SECONDS }).earliestYear, 2026);
  assert.equal(dataExport.getCalendarContext({ submissions: [makeSubmission(new Date(2020, 0, 1), 'TESTING')], ratings: [], nowSeconds: NOW_SECONDS }).earliestYear, 2026);
  assert.equal(dataExport.getCalendarContext({ submissions: [makeSubmission(new Date(2020, 0, 1), 'OK')], ratings: [], nowSeconds: NOW_SECONDS }).earliestYear, 2020);
});

test('resolves rolling day periods with adjacent previous windows', () => {
  for (const count of [7, 14, 30, 60, 90]) {
    const start = addDays(today, -(count - 1));
    const end = addDays(today, 1);
    const prevStart = addDays(start, -count);
    const result = resolve('last' + count);
    assert.deepEqual(result, expected(
      'last' + count,
      start,
      end,
      NOW_SECONDS + 1,
      NOW_SECONDS,
      previousWindow(prevStart, start)
    ), 'last' + count);
  }
});

test('resolves calendar month, quarter and year periods and previous periods', () => {
  const novStart = midnight(2026, 10, 1);
  const decStart = midnight(2026, 11, 1);
  assert.deepEqual(resolve('month', { year: 2026, month: 11 }), expected(
    'month',
    novStart,
    decStart,
    seconds(decStart),
    NOW_SECONDS,
    previousWindow(midnight(2026, 9, 1), novStart)
  ));

  const q3Start = midnight(2026, 6, 1);
  const q4Start = midnight(2026, 9, 1);
  assert.deepEqual(resolve('quarter', { year: 2026, quarter: 3 }), expected(
    'quarter',
    q3Start,
    q4Start,
    seconds(q4Start),
    NOW_SECONDS,
    previousWindow(midnight(2026, 3, 1), q3Start)
  ));

  const y2025Start = midnight(2025, 0, 1);
  const y2026Start = midnight(2026, 0, 1);
  assert.deepEqual(resolve('year', { year: 2025 }), expected(
    'year',
    y2025Start,
    y2026Start,
    seconds(y2026Start),
    NOW_SECONDS,
    previousWindow(midnight(2024, 0, 1), y2025Start)
  ));
});

test('resolves the current month, quarter and year up to data cutoff', () => {
  const decStart = midnight(2026, 11, 1);
  const janStart = midnight(2027, 0, 1);
  assert.deepEqual(resolve('month', { year: 2026, month: 12 }), expected(
    'month',
    decStart,
    janStart,
    NOW_SECONDS + 1,
    NOW_SECONDS,
    previousWindow(midnight(2026, 10, 1), decStart)
  ));

  const q4Start = midnight(2026, 9, 1);
  assert.deepEqual(resolve('quarter', { year: 2026, quarter: 4 }), expected(
    'quarter',
    q4Start,
    janStart,
    NOW_SECONDS + 1,
    NOW_SECONDS,
    previousWindow(midnight(2026, 6, 1), q4Start)
  ));

  assert.deepEqual(resolve('year', { year: 2026 }), expected(
    'year',
    midnight(2026, 0, 1),
    janStart,
    NOW_SECONDS + 1,
    NOW_SECONDS,
    previousWindow(midnight(2025, 0, 1), midnight(2026, 0, 1))
  ));
});

test('defaults month, quarter and year to the current local period', () => {
  assert.deepEqual(resolve('month'), resolve('month', { year: 2026, month: 12 }));
  assert.deepEqual(resolve('quarter'), resolve('quarter', { year: 2026, quarter: 4 }));
  assert.deepEqual(resolve('year'), resolve('year', { year: 2026 }));
});

test('rejects future periods and invalid calendar selections', () => {
  assert.deepEqual(resolve('month', { year: 2027, month: 1 }), expectedError('future_period'));
  assert.deepEqual(resolve('quarter', { year: 2027, quarter: 1 }), expectedError('future_period'));
  assert.deepEqual(resolve('year', { year: 2027 }), expectedError('future_period'));
  assert.deepEqual(resolve('month', { year: 2026, month: 13 }), expectedError('invalid_month'));
  assert.deepEqual(resolve('month', { year: 2026, month: 0 }), expectedError('invalid_month'));
  assert.deepEqual(resolve('quarter', { year: 2026, quarter: 5 }), expectedError('invalid_quarter'));
  assert.deepEqual(resolve('quarter', { year: 2026, quarter: 0 }), expectedError('invalid_quarter'));
  assert.deepEqual(resolve('year', { year: 2026.5 }), expectedError('invalid_year'));
  assert.deepEqual(resolve('year', { year: 'abc' }), expectedError('invalid_year'));
  assert.deepEqual(resolve('week'), expectedError('invalid_period'));

  const mayNow = new Date(2026, 4, 10, 12, 0, 0, 0);
  assert.deepEqual(resolve('month', { year: 2026, month: 6 }, mayNow), expectedError('future_period'));
  assert.deepEqual(resolve('quarter', { year: 2026, quarter: 3 }, mayNow), expectedError('future_period'));
  assert.equal(resolve('month', { year: 2026, month: 5 }, mayNow).ok, true);
  assert.equal(resolve('month', { year: 2026, month: 4 }, mayNow).ok, true);
  assert.equal(resolve('quarter', { year: 2026, quarter: 2 }, mayNow).ok, true);
});

test('resolves custom ranges and previous equal-length windows', () => {
  const start = midnight(2026, 11, 1);
  const end = midnight(2026, 11, 11);
  const prevStart = addDays(start, -10);
  assert.deepEqual(resolve('custom', { startDate: '2026-12-01', endDate: '2026-12-10' }), expected(
    'custom',
    start,
    end,
    seconds(end),
    NOW_SECONDS,
    previousWindow(prevStart, start)
  ));

  const recentStart = midnight(2026, 11, 15);
  const recentEnd = midnight(2026, 11, 20);
  assert.deepEqual(resolve('custom', { startDate: '2026-12-15', endDate: '2026-12-19' }), expected(
    'custom',
    recentStart,
    recentEnd,
    NOW_SECONDS + 1,
    NOW_SECONDS,
    previousWindow(addDays(recentStart, -5), recentStart)
  ));
});

test('validates custom dates', () => {
  assert.deepEqual(resolve('custom'), expectedError('custom_required'));
  assert.deepEqual(resolve('custom', { startDate: '2026-12-01' }), expectedError('custom_required'));
  assert.deepEqual(resolve('custom', { endDate: '2026-12-10' }), expectedError('custom_required'));
  assert.deepEqual(resolve('custom', { startDate: '2026-2-1', endDate: '2026-12-10' }), expectedError('invalid_date'));
  assert.deepEqual(resolve('custom', { startDate: '2026-02-30', endDate: '2026-12-10' }), expectedError('invalid_date'));
  assert.deepEqual(resolve('custom', { startDate: '2026-13-01', endDate: '2026-12-10' }), expectedError('invalid_date'));
  assert.deepEqual(resolve('custom', { startDate: 'not-a-date', endDate: '2026-12-10' }), expectedError('invalid_date'));
  assert.deepEqual(resolve('custom', { startDate: '2026-12-10', endDate: '2026-12-01' }), expectedError('end_before_start'));
  assert.deepEqual(resolve('custom', { startDate: '2026-12-01', endDate: '2026-12-20' }), expectedError('future_end'));

  const leap = resolve('custom', { startDate: '2024-02-29', endDate: '2024-02-29' });
  assert.equal(leap.ok, true);
  assert.equal(leap.range.startDate, '2024-02-29');
  assert.equal(leap.range.endDate, '2024-02-29');
  assert.equal(leap.range.calendarDays, 1);
});

test('resolves all history from earliest valid activity and has no previous period', () => {
  const earliest = midnight(2023, 4, 1);
  const endSeconds = NOW_SECONDS + 1;
  const submissions = [makeSubmission(new Date(2024, 1, 29, 10, 0, 0, 0), 'OK')];
  const ratings = [makeRating(new Date(2023, 4, 1, 12, 0, 0, 0))];
  assert.deepEqual(resolve('all', { submissions: submissions, ratings: ratings }), {
    ok: true,
    range: {
      period: 'all',
      startSeconds: seconds(earliest),
      endSeconds: endSeconds,
      cutoffSeconds: endSeconds,
      generatedAtSeconds: NOW_SECONDS,
      startDate: key(earliest),
      endDate: todayKey,
      cutoffDate: todayKey,
      calendarDays: dayCount(earliest, today),
      isPartial: false,
      previous: null
    }
  });

  const noActivity = resolve('all', { submissions: [], ratings: [] });
  assert.equal(noActivity.ok, true);
  assert.deepEqual(noActivity.range, {
    period: 'all',
    startSeconds: seconds(today),
    endSeconds: NOW_SECONDS + 1,
    cutoffSeconds: NOW_SECONDS + 1,
    generatedAtSeconds: NOW_SECONDS,
    startDate: todayKey,
    endDate: todayKey,
    cutoffDate: todayKey,
    calendarDays: 1,
    isPartial: false,
    previous: null
  });

  const onlyPending = [makeSubmission(new Date(2020, 0, 1), 'TESTING')];
  const pendingRange = resolve('all', { submissions: onlyPending });
  assert.equal(pendingRange.ok, true);
  assert.equal(pendingRange.range.startDate, todayKey);
  assert.equal(pendingRange.range.calendarDays, 1);
  assert.equal(pendingRange.range.previous, null);
});

test('uses local dates for last ranges across month and year boundaries', () => {
  const base = new Date(2026, 0, 2, 8, 30, 0, 0);
  const start = addDays(midnight(2026, 0, 2), -6);
  const end = midnight(2026, 0, 3);
  assert.deepEqual(resolve('last7', {}, base), expected(
    'last7',
    start,
    end,
    resolveNow(base) + 1,
    resolveNow(base),
    previousWindow(addDays(start, -7), start)
  ));
});

test('resolves auto granularity from calendar day thresholds', () => {
  const cases = [
    { startDate: '2026-12-06', endDate: '2026-12-19', calendarDays: 14, resolved: 'day' },
    { startDate: '2026-12-05', endDate: '2026-12-19', calendarDays: 15, resolved: '14d' },
    { startDate: '2026-11-19', endDate: '2026-12-19', calendarDays: 31, resolved: '14d' },
    { startDate: '2026-11-18', endDate: '2026-12-19', calendarDays: 32, resolved: 'month' },
    { startDate: '2025-12-19', endDate: '2026-12-19', calendarDays: 366, resolved: 'month' },
    { startDate: '2025-12-18', endDate: '2026-12-19', calendarDays: 367, resolved: 'quarter' },
    { startDate: '2021-12-20', endDate: '2026-12-19', calendarDays: 1826, resolved: 'quarter' },
    { startDate: '2021-12-19', endDate: '2026-12-19', calendarDays: 1827, resolved: 'year' }
  ];
  for (const entry of cases) {
    const built = resolve('custom', { startDate: entry.startDate, endDate: entry.endDate });
    assert.equal(built.ok, true, entry.startDate + '..' + entry.endDate);
    assert.equal(built.range.calendarDays, entry.calendarDays, entry.startDate + '..' + entry.endDate);
    const result = dataExport.resolveGranularity(built.range, 'auto');
    assert.equal(result.requested, 'auto');
    assert.equal(result.resolved, entry.resolved, entry.startDate + '..' + entry.endDate);
    assert.equal(result.error, undefined);
  }
});

test('handles none, explicit granularities, and unknown requests', () => {
  const rangeValue = resolve('last7').range;
  assert.deepEqual(dataExport.resolveGranularity(rangeValue, 'none'), {
    requested: 'none',
    resolved: 'none',
    segmentCount: 0,
    segments: [],
    error: undefined
  });
  for (const granularity of ['day', '14d', 'month', 'quarter', 'year']) {
    const result = dataExport.resolveGranularity(rangeValue, granularity);
    assert.equal(result.requested, granularity);
    assert.equal(result.resolved, granularity);
    assert.equal(result.error, undefined);
  }
  assert.deepEqual(dataExport.resolveGranularity(rangeValue, 'unknown-value'), dataExport.resolveGranularity(rangeValue, 'auto'));
});

test('builds partial day segments for the current last7 window', () => {
  const rangeValue = resolve('last7').range;
  const result = dataExport.resolveGranularity(rangeValue, 'day');
  assert.equal(result.requested, 'day');
  assert.equal(result.resolved, 'day');
  assert.equal(result.segmentCount, 7);
  assert.equal(result.error, undefined);
  const expectedSegments = [];
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(midnight(2026, 11, 13), i);
    expectedSegments.push(expectedPeriodSegment('day:' + key(day), day, addDays(day, 1), rangeValue));
  }
  assert.deepEqual(result.segments, expectedSegments);
  assert.equal(result.segments[0].startSeconds, rangeValue.startSeconds);
  assert.equal(result.segments[6].endSeconds, rangeValue.cutoffSeconds);
  assert.equal(result.segments[0].isPartial, false);
  assert.equal(result.segments[6].isPartial, true);
  for (let i = 1; i < result.segments.length; i += 1) {
    assert.equal(result.segments[i - 1].endSeconds, result.segments[i].startSeconds);
  }
});

test('aligns 14-day segments with Monday-anchored biweeks', () => {
  const rangeValue = resolve('custom', { startDate: '2026-12-01', endDate: '2026-12-19' }).range;
  const result = dataExport.resolveGranularity(rangeValue, '14d');
  const firstBucket = periods.getPeriodRange(rangeValue.startSeconds, '14d');
  assert.equal(firstBucket.bucketKey, '14d:2026-11-23');
  assert.equal(firstBucket.startSeconds, seconds(midnight(2026, 10, 23)));
  assert.equal(firstBucket.endSeconds, seconds(midnight(2026, 11, 7)));
  assert.equal(result.segmentCount, 2);
  const secondBucket = periods.getPeriodRange(firstBucket.endSeconds, '14d');
  assert.equal(secondBucket.bucketKey, '14d:2026-12-07');
  assert.deepEqual(result.segments, [
    expectedPeriodSegment(firstBucket.bucketKey, new Date(firstBucket.startSeconds * 1000), new Date(firstBucket.endSeconds * 1000), rangeValue),
    expectedPeriodSegment(secondBucket.bucketKey, new Date(secondBucket.startSeconds * 1000), new Date(secondBucket.endSeconds * 1000), rangeValue)
  ]);
  assert.equal(result.segments[0].isPartial, true);
  assert.equal(result.segments[0].startDate, '2026-12-01');
  assert.equal(result.segments[1].isPartial, true);
  assert.equal(result.segments[1].endDate, '2026-12-19');

  const midRange = resolve('custom', { startDate: '2026-12-09', endDate: '2026-12-19' }).range;
  const midResult = dataExport.resolveGranularity(midRange, '14d');
  assert.equal(midResult.segmentCount, 1);
  assert.equal(midResult.segments[0].key, '14d:2026-12-07');
  assert.equal(midResult.segments[0].startDate, '2026-12-09');
  assert.equal(midResult.segments[0].endDate, '2026-12-19');
  assert.equal(midResult.segments[0].isPartial, true);
});

test('builds month, quarter, and year segments across calendar boundaries', () => {
  const monthRange = resolve('custom', { startDate: '2025-11-15', endDate: '2026-02-10' }).range;
  const monthResult = dataExport.resolveGranularity(monthRange, 'month');
  assert.equal(monthResult.segmentCount, 4);
  assert.deepEqual(monthResult.segments, [
    expectedPeriodSegment('month:2025-11', midnight(2025, 10, 1), midnight(2025, 11, 1), monthRange),
    expectedPeriodSegment('month:2025-12', midnight(2025, 11, 1), midnight(2026, 0, 1), monthRange),
    expectedPeriodSegment('month:2026-01', midnight(2026, 0, 1), midnight(2026, 1, 1), monthRange),
    expectedPeriodSegment('month:2026-02', midnight(2026, 1, 1), midnight(2026, 2, 1), monthRange)
  ]);
  assert.equal(monthResult.segments[0].isPartial, true);
  assert.equal(monthResult.segments[1].isPartial, false);
  assert.equal(monthResult.segments[2].isPartial, false);
  assert.equal(monthResult.segments[3].isPartial, true);
  assert.equal(monthResult.segments[0].startDate, '2025-11-15');
  assert.equal(monthResult.segments[0].endDate, '2025-11-30');
  assert.equal(monthResult.segments[3].startDate, '2026-02-01');
  assert.equal(monthResult.segments[3].endDate, '2026-02-10');

  const quarterRange = resolve('custom', { startDate: '2025-11-15', endDate: '2026-08-10' }).range;
  const quarterResult = dataExport.resolveGranularity(quarterRange, 'quarter');
  assert.equal(quarterResult.segmentCount, 4);
  assert.deepEqual(quarterResult.segments, [
    expectedPeriodSegment('quarter:2025-Q4', midnight(2025, 9, 1), midnight(2026, 0, 1), quarterRange),
    expectedPeriodSegment('quarter:2026-Q1', midnight(2026, 0, 1), midnight(2026, 3, 1), quarterRange),
    expectedPeriodSegment('quarter:2026-Q2', midnight(2026, 3, 1), midnight(2026, 6, 1), quarterRange),
    expectedPeriodSegment('quarter:2026-Q3', midnight(2026, 6, 1), midnight(2026, 9, 1), quarterRange)
  ]);
  assert.equal(quarterResult.segments[0].isPartial, true);
  assert.equal(quarterResult.segments[1].isPartial, false);
  assert.equal(quarterResult.segments[2].isPartial, false);
  assert.equal(quarterResult.segments[3].isPartial, true);
  assert.equal(quarterResult.segments[0].startDate, '2025-11-15');
  assert.equal(quarterResult.segments[0].endDate, '2025-12-31');
  assert.equal(quarterResult.segments[3].startDate, '2026-07-01');
  assert.equal(quarterResult.segments[3].endDate, '2026-08-10');

  const yearRange = resolve('custom', { startDate: '2024-06-01', endDate: '2026-03-15' }).range;
  const yearResult = dataExport.resolveGranularity(yearRange, 'year');
  assert.equal(yearResult.segmentCount, 3);
  assert.deepEqual(yearResult.segments, [
    expectedPeriodSegment('year:2024', midnight(2024, 0, 1), midnight(2025, 0, 1), yearRange),
    expectedPeriodSegment('year:2025', midnight(2025, 0, 1), midnight(2026, 0, 1), yearRange),
    expectedPeriodSegment('year:2026', midnight(2026, 0, 1), midnight(2027, 0, 1), yearRange)
  ]);
  assert.equal(yearResult.segments[0].isPartial, true);
  assert.equal(yearResult.segments[1].isPartial, false);
  assert.equal(yearResult.segments[2].isPartial, true);
  assert.equal(yearResult.segments[0].startDate, '2024-06-01');
  assert.equal(yearResult.segments[0].endDate, '2024-12-31');
  assert.equal(yearResult.segments[2].startDate, '2026-01-01');
  assert.equal(yearResult.segments[2].endDate, '2026-03-15');
});

test('segments zero-activity ranges and enforces the 366 segment limit', () => {
  const emptyRange = resolve('custom', { startDate: '2026-11-29', endDate: '2026-12-03' }).range;
  const emptyResult = dataExport.resolveGranularity(emptyRange, 'day');
  assert.equal(emptyResult.segmentCount, 5);
  assert.equal(emptyResult.segments.length, 5);
  assert.deepEqual(emptyResult.segments.map(item => item.key), [
    'day:2026-11-29',
    'day:2026-11-30',
    'day:2026-12-01',
    'day:2026-12-02',
    'day:2026-12-03'
  ]);

  const fullRange = resolve('custom', { startDate: '2025-12-19', endDate: '2026-12-19' }).range;
  assert.equal(fullRange.calendarDays, 366);
  const fullResult = dataExport.resolveGranularity(fullRange, 'day');
  assert.equal(fullResult.segmentCount, 366);
  assert.equal(fullResult.segments.length, 366);
  assert.equal(fullResult.error, undefined);
  assert.equal(fullResult.segments[0].key, 'day:2025-12-19');
  assert.equal(fullResult.segments[365].key, 'day:2026-12-19');
  assert.equal(fullResult.segments[0].startSeconds, fullRange.startSeconds);
  assert.equal(fullResult.segments[365].endSeconds, fullRange.cutoffSeconds);
  assert.equal(fullResult.segments[365].isPartial, true);

  const overRange = resolve('custom', { startDate: '2025-12-18', endDate: '2026-12-19' }).range;
  assert.equal(overRange.calendarDays, 367);
  assert.deepEqual(dataExport.resolveGranularity(overRange, 'day'), {
    requested: 'day',
    resolved: 'day',
    segmentCount: 367,
    segments: [],
    error: { code: 'too_many_segments', count: 367 }
  });
  assert.deepEqual(dataExport.resolveGranularity(overRange, 'none'), {
    requested: 'none',
    resolved: 'none',
    segmentCount: 0,
    segments: [],
    error: undefined
  });
});

function problemMeta(contestId, index, name, rating, tags) {
  const problem = { contestId: contestId, index: index, name: name, tags: tags || [] };
  if (rating !== undefined && rating !== null) problem.rating = rating;
  return problem;
}

function coreRound(month, day, hour, minute) {
  return new Date(2026, month - 1, day, hour, minute, 0, 0);
}

function coreSubmission(when, verdict, problem, extra = {}) {
  return makeSubmission(when, verdict, Object.assign({ problem: problem }, extra));
}

function coreSession(contestId, contestName, when, extra = {}) {
  return Object.assign({
    sessionId: String(contestId) + '_' + (extra.participantType || 'CONTESTANT') + '_' + seconds(when),
    contestId: contestId,
    contestName: contestName,
    participantType: 'CONTESTANT',
    isRatedOfficial: false,
    isGym: Number(contestId) >= 100000,
    startTimeSeconds: seconds(when),
    durationSeconds: 7200,
    solvedProblems: [],
    upsolvedProblems: [],
    totalLiveSubmissions: 0,
    perfSource: 'mle_v1'
  }, extra);
}

function coreRating(when, newRating, contestId) {
  return {
    contestId: contestId,
    contestName: 'Rating Round ' + contestId,
    rank: 100,
    oldRating: newRating - 50,
    newRating: newRating,
    ratingUpdateTimeSeconds: seconds(when)
  };
}

function buildCoreFixture() {
  const A = problemMeta(1, 'A', 'Problem A', 1200, ['dp', 'math']);
  const B = problemMeta(2, 'B', 'Problem B', 1800, ['graphs']);
  const C = problemMeta(3, 'C', 'Problem C', 1400, ['implementation']);
  const D = problemMeta(4, 'D', 'Problem D', 1600, ['dp']);
  const E = problemMeta(5, 'E', 'Problem E', 1900, ['dp']);
  const F = problemMeta(6, 'F', 'Problem F', undefined, ['math']);

  const submissions = [
    coreSubmission(coreRound(11, 22, 10, 0), 'OK', C, { programmingLanguage: 'C++', relativeTimeSeconds: 1200, passedTestCount: 40 }),
    coreSubmission(coreRound(11, 25, 9, 0), 'TESTING', C, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(11, 25, 12, 0), 'WRONG_ANSWER', A, { programmingLanguage: 'C++', passedTestCount: 3 }),
    coreSubmission(coreRound(12, 2, 10, 0), 'WRONG_ANSWER', A, { programmingLanguage: 'C++', passedTestCount: 1 }),
    coreSubmission(coreRound(12, 2, 11, 0), 'WRONG_ANSWER', C, { programmingLanguage: '', passedTestCount: 5 }),
    coreSubmission(coreRound(12, 3, 12, 0), 'OK', A, { programmingLanguage: 'C++', relativeTimeSeconds: 3600, passedTestCount: 60 }),
    coreSubmission(coreRound(12, 4, 9, 0), 'WRONG_ANSWER', A, { programmingLanguage: 'C++', passedTestCount: 2 }),
    coreSubmission(coreRound(12, 5, 10, 0), 'OK', B, { programmingLanguage: 'Python', relativeTimeSeconds: 600, passedTestCount: 30 }),
    coreSubmission(coreRound(12, 6, 9, 0), 'OK', A, { programmingLanguage: 'C++', relativeTimeSeconds: 7200, passedTestCount: 60 }),
    coreSubmission(coreRound(12, 6, 9, 30), 'WRONG_ANSWER', D, { programmingLanguage: 'C++', passedTestCount: 10 }),
    coreSubmission(coreRound(12, 6, 10, 0), 'TESTING', D, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 7, 9, 0), 'WRONG_ANSWER', E, { programmingLanguage: 'Python', passedTestCount: 49 }),
    coreSubmission(coreRound(12, 7, 10, 0), 'TIME_LIMIT_EXCEEDED', E, { programmingLanguage: 'C++', passedTestCount: 100 }),
    coreSubmission(coreRound(12, 8, 9, 0), 'IN_QUEUE', E, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 8, 12, 0), 'TESTING', F, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 9, 9, 0), 'WRONG_ANSWER', undefined, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 10, 9, 0), undefined, A, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 12, 9, 0), 'OK', D, { programmingLanguage: 'C++', relativeTimeSeconds: 900, passedTestCount: 30 }),
    coreSubmission(coreRound(12, 12, 10, 0), 'OK', E, { programmingLanguage: 'Python', relativeTimeSeconds: 900, passedTestCount: 30 })
  ];

  const ratings = [
    coreRating(coreRound(11, 10, 12, 0), 1200, 9001),
    coreRating(coreRound(11, 25, 12, 0), 1250, 9002),
    coreRating(coreRound(12, 5, 12, 0), 1350, 9003),
    coreRating(coreRound(12, 15, 12, 0), 1400, 9004)
  ];

  const sessions = [
    coreSession(1005, 'Previous Round', coreRound(11, 25, 15, 0), { isRatedOfficial: true, estimatedPerf: 1300, oldRating: 1200, newRating: 1250 }),
    coreSession(1007, 'Previous VP', coreRound(11, 26, 15, 0), { participantType: 'VIRTUAL' }),
    coreSession(1001, 'Round 1', coreRound(12, 2, 15, 0), { isRatedOfficial: true, estimatedPerf: 1500, oldRating: 1250, newRating: 1350, solvedProblems: [{ problemKey: '1-A', index: 'A', name: 'Problem A', rating: 1200 }, { problemKey: '2-B', index: 'B', name: 'Problem B', rating: 1800 }], maxSolvedRating: 1800 }),
    coreSession(100001, 'Gym Round', coreRound(12, 4, 15, 0), {}),
    coreSession(1002, 'Round 2', coreRound(12, 6, 15, 0), { isRatedOfficial: true, solvedProblems: [], oldRating: undefined, newRating: undefined }),
    coreSession(1003, 'Out of Competition Round', coreRound(12, 8, 15, 0), { participantType: 'OUT_OF_COMPETITION', estimatedPerf: 1200 }),
    coreSession(1004, 'Virtual Round', coreRound(12, 9, 15, 0), { participantType: 'VIRTUAL', estimatedPerf: 1700 }),
    coreSession(1006, 'Future Round', coreRound(12, 15, 15, 0), { isRatedOfficial: true })
  ];

  return { submissions: submissions, ratings: ratings, sessions: sessions };
}

function coreInput(fixture, extras = {}) {
  return Object.assign({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    nowSeconds: NOW_SECONDS,
    handle: 'TestUser',
    language: 'en',
    granularity: 'day',
    includeDetails: true,
    submissions: fixture.submissions,
    ratings: fixture.ratings,
    sessions: fixture.sessions
  }, extras);
}

const core = buildCoreFixture();

test('builds core report model metrics with cross-period first ACs and comparison windows', () => {
  const rangeResult = resolve('custom', { startDate: '2026-12-01', endDate: '2026-12-10', submissions: core.submissions, ratings: core.ratings });
  assert.equal(rangeResult.ok, true);
  const model = dataExport.buildReportModel(coreInput(core));

  assert.equal(model.language, 'en');
  assert.equal(model.handle, 'TestUser');
  assert.equal(model.includeDetails, true);
  assert.equal(model.generatedAtSeconds, NOW_SECONDS);
  assert.equal(model.timezoneOffsetMinutes, -NOW.getTimezoneOffset());
  assert.deepEqual(model.range, rangeResult.range);
  assert.deepEqual(model.granularity, { requested: 'day', resolved: 'day', segmentCount: 10 });
  assert.deepEqual(model.snapshot, {
    submissionCount: 19,
    ratingCount: 4,
    latestSubmissionSeconds: seconds(coreRound(12, 12, 10, 0)),
    latestRatingSeconds: seconds(coreRound(12, 15, 12, 0)),
    pendingTotal: 5,
    pendingPeriod: 4
  });

  assert.deepEqual(model.overview.current, {
    validSubmissions: 9,
    okSubmissions: 3,
    acRate: 33.3,
    pendingSubmissions: 4,
    firstAcCount: 2,
    ratedFirstAcCount: 2,
    unratedFirstAcCount: 0,
    avgRating: 1500,
    medianRating: 1500,
    maxRating: 1800,
    oneShotCount: 1,
    oneShotRate: 50,
    avgAttempts: 2,
    medianEffectiveMinutes: 35,
    effectiveTimeCount: 2,
    activeDays: 6,
    maxStreak: 6,
    unsolvedCount: 2,
    totalContestCount: 3,
    officialRatedCount: 2,
    otherContestCount: 1,
    vpCount: 1,
    ratingStart: 1250,
    ratingEnd: 1350,
    ratingChange: 100
  });
  assert.deepEqual(model.overview.previous, {
    validSubmissions: 2,
    okSubmissions: 1,
    acRate: 50,
    pendingSubmissions: 1,
    firstAcCount: 1,
    ratedFirstAcCount: 1,
    unratedFirstAcCount: 0,
    avgRating: 1400,
    medianRating: 1400,
    maxRating: 1400,
    oneShotCount: 1,
    oneShotRate: 100,
    avgAttempts: 1,
    medianEffectiveMinutes: 20,
    effectiveTimeCount: 1,
    activeDays: 2,
    maxStreak: 1,
    unsolvedCount: 1,
    totalContestCount: 1,
    officialRatedCount: 1,
    otherContestCount: 0,
    vpCount: 1,
    ratingStart: 1200,
    ratingEnd: 1250,
    ratingChange: 50
  });
  assert.deepEqual(model.overview.allTime, {
    validSubmissions: 11,
    okSubmissions: 4,
    acRate: 36.4,
    pendingSubmissions: 5,
    firstAcCount: 3,
    ratedFirstAcCount: 3,
    unratedFirstAcCount: 0,
    avgRating: 1466.7,
    medianRating: 1400,
    maxRating: 1800,
    oneShotCount: 2,
    oneShotRate: 66.7,
    avgAttempts: 1.67,
    medianEffectiveMinutes: 20,
    effectiveTimeCount: 3,
    activeDays: 8,
    maxStreak: 6,
    unsolvedCount: 2,
    totalContestCount: 4,
    officialRatedCount: 3,
    otherContestCount: 1,
    vpCount: 2,
    ratingStart: null,
    ratingEnd: 1350,
    ratingChange: null
  });

  assert.deepEqual(model.firstAcProblems, [
    {
      problemKey: '1-A',
      contestId: 1,
      index: 'A',
      name: 'Problem A',
      url: 'https://codeforces.com/problemset/problem/1/A',
      rating: 1200,
      tags: ['dp', 'math'],
      firstAcTimeSeconds: seconds(coreRound(12, 3, 12, 0)),
      wrongBeforeAc: 2,
      wrongInPeriod: 1,
      relativeTimeSeconds: 3600,
      language: 'C++'
    },
    {
      problemKey: '2-B',
      contestId: 2,
      index: 'B',
      name: 'Problem B',
      url: 'https://codeforces.com/problemset/problem/2/B',
      rating: 1800,
      tags: ['graphs'],
      firstAcTimeSeconds: seconds(coreRound(12, 5, 10, 0)),
      wrongBeforeAc: 0,
      wrongInPeriod: 0,
      relativeTimeSeconds: 600,
      language: 'Python'
    }
  ]);

  assert.deepEqual(model.unsolvedProblems, [
    {
      problemKey: '5-E',
      contestId: 5,
      index: 'E',
      name: 'Problem E',
      url: 'https://codeforces.com/problemset/problem/5/E',
      rating: 1900,
      tags: ['dp'],
      failedInPeriod: 2,
      lastAttemptTimeSeconds: seconds(coreRound(12, 7, 10, 0)),
      lastVerdict: 'TIME_LIMIT_EXCEEDED',
      languages: ['C++', 'Python']
    },
    {
      problemKey: '4-D',
      contestId: 4,
      index: 'D',
      name: 'Problem D',
      url: 'https://codeforces.com/problemset/problem/4/D',
      rating: 1600,
      tags: ['dp'],
      failedInPeriod: 1,
      lastAttemptTimeSeconds: seconds(coreRound(12, 6, 9, 30)),
      lastVerdict: 'WRONG_ANSWER',
      languages: ['C++']
    }
  ]);

  assert.equal(model.segments.length, 10);
  assert.equal(model.segments[0].key, 'day:2026-12-01');
  assert.equal(model.segments[9].key, 'day:2026-12-10');
  assert.equal(model.segments.every(segment => segment.isPartial === false), true);
  const byKey = new Map(model.segments.map(segment => [segment.key, segment]));
  assert.deepEqual(byKey.get('day:2026-12-01').stats, {
    validSubmissions: 0,
    okSubmissions: 0,
    acRate: 0,
    firstAcCount: 0,
    avgRating: null,
    avgAttempts: null,
    oneShotRate: 0,
    contestCount: 0,
    vpCount: 0
  });
  assert.deepEqual(byKey.get('day:2026-12-02').stats, {
    validSubmissions: 2,
    okSubmissions: 0,
    acRate: 0,
    firstAcCount: 0,
    avgRating: null,
    avgAttempts: null,
    oneShotRate: 0,
    contestCount: 1,
    vpCount: 0
  });
  assert.deepEqual(byKey.get('day:2026-12-03').stats, {
    validSubmissions: 1,
    okSubmissions: 1,
    acRate: 100,
    firstAcCount: 1,
    avgRating: 1200,
    avgAttempts: 3,
    oneShotRate: 0,
    contestCount: 0,
    vpCount: 0
  });
  assert.deepEqual(byKey.get('day:2026-12-05').stats, {
    validSubmissions: 1,
    okSubmissions: 1,
    acRate: 100,
    firstAcCount: 1,
    avgRating: 1800,
    avgAttempts: 1,
    oneShotRate: 100,
    contestCount: 0,
    vpCount: 0
  });
  assert.deepEqual(byKey.get('day:2026-12-06').stats, {
    validSubmissions: 2,
    okSubmissions: 1,
    acRate: 50,
    firstAcCount: 0,
    avgRating: null,
    avgAttempts: null,
    oneShotRate: 0,
    contestCount: 1,
    vpCount: 0
  });
  assert.deepEqual(byKey.get('day:2026-12-08').stats, {
    validSubmissions: 0,
    okSubmissions: 0,
    acRate: 0,
    firstAcCount: 0,
    avgRating: null,
    avgAttempts: null,
    oneShotRate: 0,
    contestCount: 1,
    vpCount: 0
  });
  assert.deepEqual(byKey.get('day:2026-12-09').stats, {
    validSubmissions: 0,
    okSubmissions: 0,
    acRate: 0,
    firstAcCount: 0,
    avgRating: null,
    avgAttempts: null,
    oneShotRate: 0,
    contestCount: 0,
    vpCount: 1
  });
  assert.equal(model.segments.reduce((sum, segment) => sum + segment.stats.validSubmissions, 0), 9);
  assert.equal(model.segments.reduce((sum, segment) => sum + segment.stats.firstAcCount, 0), 2);
  assert.equal(model.segments.reduce((sum, segment) => sum + segment.stats.contestCount, 0), 3);
  assert.equal(model.segments.reduce((sum, segment) => sum + segment.stats.vpCount, 0), 1);
});

test('keeps start, cutoff, and post-AC boundaries consistent', () => {
  const P1 = problemMeta(11, 'A', 'Problem P1', 1200, ['dp']);
  const P2 = problemMeta(12, 'B', 'Problem P2', 1300, ['math']);
  const P3 = problemMeta(13, 'C', 'Problem P3', 1400, ['graphs']);
  const P4 = problemMeta(14, 'D', 'Problem P4', undefined, ['implementation']);
  const P5 = problemMeta(15, 'E', 'Problem P5', 1500, ['math']);
  const submissions = [
    coreSubmission(coreRound(11, 20, 12, 0), 'WRONG_ANSWER', P1, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(11, 20, 12, 0), 'OK', P5, { programmingLanguage: 'C++', relativeTimeSeconds: 300 }),
    coreSubmission(coreRound(12, 1, 0, 0), 'WRONG_ANSWER', P1, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 1, 0, 0), 'WRONG_ANSWER', P5, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 1, 0, 0), 'OK', P4, { programmingLanguage: 'C++', relativeTimeSeconds: -1 }),
    coreSubmission(coreRound(12, 2, 12, 0), 'OK', P1, { programmingLanguage: 'Python', relativeTimeSeconds: 100, passedTestCount: 5 }),
    coreSubmission(coreRound(12, 2, 13, 0), 'WRONG_ANSWER', P3, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 2, 14, 0), 'WRONG_ANSWER', P4, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 3, 9, 0), 'OK', P4, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 4, 9, 0), 'WRONG_ANSWER', P4, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 11, 0, 0), 'WRONG_ANSWER', P1, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 11, 0, 0), 'OK', P2, { programmingLanguage: 'C++' }),
    coreSubmission(coreRound(12, 11, 0, 0), 'OK', P3, { programmingLanguage: 'C++' })
  ];
  const model = dataExport.buildReportModel({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    nowSeconds: NOW_SECONDS,
    granularity: 'none',
    submissions: submissions,
    ratings: [],
    sessions: []
  });

  assert.equal(model.includeDetails, true);
  assert.equal(model.overview.current.validSubmissions, 8);
  assert.equal(model.overview.current.firstAcCount, 2);
  assert.equal(model.overview.current.ratedFirstAcCount, 1);
  assert.equal(model.overview.current.unratedFirstAcCount, 1);
  assert.equal(model.overview.current.avgRating, 1200);
  assert.equal(model.overview.current.oneShotCount, 1);
  assert.equal(model.overview.current.avgAttempts, 2);
  assert.equal(model.overview.current.effectiveTimeCount, 1);
  assert.equal(model.overview.current.medianEffectiveMinutes, 1.7);
  assert.equal(model.overview.current.unsolvedCount, 1);
  assert.equal(model.overview.current.activeDays, 4);
  assert.equal(model.overview.current.maxStreak, 4);
  assert.equal(model.overview.current.pendingSubmissions, 0);
  assert.equal(model.overview.allTime.firstAcCount, 3);
  assert.equal(model.overview.allTime.unsolvedCount, 1);
  assert.equal(model.overview.previous.firstAcCount, 0);
  assert.equal(model.difficulty.current.ratedCount, 1);
  assert.equal(model.difficulty.current.unratedCount, 1);
  assert.equal(model.difficulty.current.meanRating, 1200);
  assert.deepEqual(model.difficulty.current.bins[1], { key: '1200-1399', count: 1, percent: 100 });
  assert.equal(model.attempts.current.total, 2);
  assert.deepEqual(model.attempts.current.bins[0], { key: '1', count: 1, percent: 50 });
  assert.equal(model.speed.total, 2);
  assert.equal(model.speed.validCount, 1);
  assert.deepEqual(model.speed.bins[0], { key: '0-10min', count: 1, percent: 100 });

  assert.deepEqual(model.firstAcProblems, [
    {
      problemKey: '14-D',
      contestId: 14,
      index: 'D',
      name: 'Problem P4',
      url: 'https://codeforces.com/problemset/problem/14/D',
      rating: null,
      tags: ['implementation'],
      firstAcTimeSeconds: seconds(coreRound(12, 1, 0, 0)),
      wrongBeforeAc: 0,
      wrongInPeriod: 0,
      relativeTimeSeconds: -1,
      language: 'C++'
    },
    {
      problemKey: '11-A',
      contestId: 11,
      index: 'A',
      name: 'Problem P1',
      url: 'https://codeforces.com/problemset/problem/11/A',
      rating: 1200,
      tags: ['dp'],
      firstAcTimeSeconds: seconds(coreRound(12, 2, 12, 0)),
      wrongBeforeAc: 2,
      wrongInPeriod: 1,
      relativeTimeSeconds: 100,
      language: 'Python'
    }
  ]);

  assert.deepEqual(model.unsolvedProblems, [
    {
      problemKey: '13-C',
      contestId: 13,
      index: 'C',
      name: 'Problem P3',
      url: 'https://codeforces.com/problemset/problem/13/C',
      rating: 1400,
      tags: ['graphs'],
      failedInPeriod: 1,
      lastAttemptTimeSeconds: seconds(coreRound(12, 2, 13, 0)),
      lastVerdict: 'WRONG_ANSWER',
      languages: ['C++']
    }
  ]);

  assert.deepEqual(model.granularity, { requested: 'none', resolved: 'none', segmentCount: 0 });
  assert.deepEqual(model.segments, []);
  assert.deepEqual(model.snapshot, {
    submissionCount: 13,
    ratingCount: 0,
    latestSubmissionSeconds: seconds(coreRound(12, 11, 0, 0)),
    latestRatingSeconds: null,
    pendingTotal: 0,
    pendingPeriod: 0
  });
});

test('throws coded errors and applies default granularity and detail settings', () => {
  assert.throws(
    () => dataExport.buildReportModel({ period: 'nope', nowSeconds: NOW_SECONDS }),
    error => error.code === 'invalid_period'
  );
  assert.throws(
    () => dataExport.buildReportModel({ period: 'year', year: 2027, nowSeconds: NOW_SECONDS }),
    error => error.code === 'future_period'
  );
  assert.throws(
    () => dataExport.buildReportModel({ period: 'custom', startDate: '2025-12-18', endDate: '2026-12-19', granularity: 'day', nowSeconds: NOW_SECONDS }),
    error => error.code === 'too_many_segments' && error.count === 367
  );

  const defaulted = dataExport.buildReportModel(coreInput(core, { granularity: undefined, includeDetails: undefined }));
  assert.deepEqual(defaulted.granularity, { requested: 'auto', resolved: 'day', segmentCount: 10 });
  assert.equal(defaulted.includeDetails, true);

  const bare = dataExport.buildReportModel({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    nowSeconds: NOW_SECONDS,
    submissions: core.submissions,
    ratings: core.ratings,
    sessions: core.sessions
  });
  assert.equal(bare.language, 'en');
  assert.equal(bare.handle, '');
  assert.equal(bare.includeDetails, true);
  assert.deepEqual(bare.granularity, { requested: 'auto', resolved: 'day', segmentCount: 10 });
});

test('builds distributions, tags, languages, habits, and contest details from the core fixture', () => {
  const model = dataExport.buildReportModel(coreInput(core));

  assert.deepEqual(model.difficulty, {
    current: {
      ratedCount: 2,
      unratedCount: 0,
      bins: [
        { key: '<1200', count: 0, percent: 0 },
        { key: '1200-1399', count: 1, percent: 50 },
        { key: '1400-1599', count: 0, percent: 0 },
        { key: '1600-1799', count: 0, percent: 0 },
        { key: '1800-1999', count: 1, percent: 50 },
        { key: '2000-2199', count: 0, percent: 0 },
        { key: '2200-2399', count: 0, percent: 0 },
        { key: '>=2400', count: 0, percent: 0 }
      ],
      meanRating: 1500,
      medianRating: 1500,
      maxRating: 1800
    },
    allTime: {
      ratedCount: 3,
      unratedCount: 0,
      bins: [
        { key: '<1200', count: 0, percent: 0 },
        { key: '1200-1399', count: 1, percent: 33.3 },
        { key: '1400-1599', count: 1, percent: 33.3 },
        { key: '1600-1799', count: 0, percent: 0 },
        { key: '1800-1999', count: 1, percent: 33.3 },
        { key: '2000-2199', count: 0, percent: 0 },
        { key: '2200-2399', count: 0, percent: 0 },
        { key: '>=2400', count: 0, percent: 0 }
      ],
      meanRating: 1466.7,
      medianRating: 1400,
      maxRating: 1800
    }
  });

  assert.deepEqual(model.attempts, {
    current: {
      total: 2,
      bins: [
        { key: '1', count: 1, percent: 50 },
        { key: '2', count: 0, percent: 0 },
        { key: '3-5', count: 1, percent: 50 },
        { key: '>5', count: 0, percent: 0 }
      ]
    },
    allTime: {
      total: 3,
      bins: [
        { key: '1', count: 2, percent: 66.7 },
        { key: '2', count: 0, percent: 0 },
        { key: '3-5', count: 1, percent: 33.3 },
        { key: '>5', count: 0, percent: 0 }
      ]
    }
  });

  assert.deepEqual(model.speed, {
    total: 2,
    validCount: 2,
    bins: [
      { key: '0-10min', count: 1, percent: 50 },
      { key: '10-30min', count: 0, percent: 0 },
      { key: '30-60min', count: 1, percent: 50 },
      { key: '1-2h', count: 0, percent: 0 },
      { key: '2-4h', count: 0, percent: 0 },
      { key: '>4h', count: 0, percent: 0 }
    ]
  });

  assert.deepEqual(model.verdicts, {
    total: 9,
    rows: [
      { code: 'WRONG_ANSWER', label: 'WA', count: 5, percent: 55.6 },
      { code: 'OK', label: 'AC', count: 3, percent: 33.3 },
      { code: 'TIME_LIMIT_EXCEEDED', label: 'TLE', count: 1, percent: 11.1 }
    ]
  });

  assert.deepEqual(model.errorDiagnosis, {
    total: 6,
    rows: [
      { key: 'test1_2', count: 1, percent: 16.7 },
      { key: 'test3_10', count: 2, percent: 33.3 },
      { key: 'test11_50', count: 2, percent: 33.3 },
      { key: 'test50plus', count: 1, percent: 16.7 }
    ]
  });

  assert.deepEqual(model.tags, [
    { tag: 'dp', periodFirstAc: 1, periodOneShot: 0, periodOneShotRate: 0, periodAvgTries: 3, periodFailedSubmissions: 5, periodUnsolvedProblems: 2, allTimeFirstAc: 1, allTimeAvgTries: 3 },
    { tag: 'math', periodFirstAc: 1, periodOneShot: 0, periodOneShotRate: 0, periodAvgTries: 3, periodFailedSubmissions: 2, periodUnsolvedProblems: 0, allTimeFirstAc: 1, allTimeAvgTries: 3 },
    { tag: 'graphs', periodFirstAc: 1, periodOneShot: 1, periodOneShotRate: 100, periodAvgTries: 1, periodFailedSubmissions: 0, periodUnsolvedProblems: 0, allTimeFirstAc: 1, allTimeAvgTries: 1 },
    { tag: 'implementation', periodFirstAc: 0, periodOneShot: 0, periodOneShotRate: 0, periodAvgTries: null, periodFailedSubmissions: 1, periodUnsolvedProblems: 0, allTimeFirstAc: 1, allTimeAvgTries: 1 }
  ]);

  assert.deepEqual(model.languages, [
    { language: 'C++', validSubmissions: 6, acSubmissions: 2, firstAcCount: 1, avgFirstAcRating: 1200, oneShotRate: 0, avgAttempts: 3 },
    { language: 'Python', validSubmissions: 2, acSubmissions: 1, firstAcCount: 1, avgFirstAcRating: 1800, oneShotRate: 100, avgAttempts: 1 },
    { language: '', validSubmissions: 1, acSubmissions: 0, firstAcCount: 0, avgFirstAcRating: null, oneShotRate: 0, avgAttempts: null }
  ]);

  assert.deepEqual(model.habits, {
    timeOfDay: [
      { key: '00-03', count: 0, percent: 0 },
      { key: '04-07', count: 0, percent: 0 },
      { key: '08-11', count: 8, percent: 88.9 },
      { key: '12-15', count: 1, percent: 11.1 },
      { key: '16-19', count: 0, percent: 0 },
      { key: '20-23', count: 0, percent: 0 }
    ],
    weekdays: [
      { key: 'mon', count: 2, percent: 22.2 },
      { key: 'tue', count: 0, percent: 0 },
      { key: 'wed', count: 2, percent: 22.2 },
      { key: 'thu', count: 1, percent: 11.1 },
      { key: 'fri', count: 1, percent: 11.1 },
      { key: 'sat', count: 1, percent: 11.1 },
      { key: 'sun', count: 2, percent: 22.2 }
    ]
  });

  assert.deepEqual(model.contests, {
    current: { totalContestCount: 3, officialRatedCount: 2, otherContestCount: 1, vpCount: 1, allSessionCount: 4 },
    previous: { totalContestCount: 1, officialRatedCount: 1, otherContestCount: 0, vpCount: 1, allSessionCount: 2 },
    allTime: { totalContestCount: 4, officialRatedCount: 3, otherContestCount: 1, vpCount: 2, allSessionCount: 6 },
    sessions: [
      {
        contestId: 1001,
        name: 'Round 1',
        url: 'https://codeforces.com/contest/1001',
        participantType: 'CONTESTANT',
        startSeconds: seconds(coreRound(12, 2, 15, 0)),
        date: '2026-12-02',
        solvedCount: 2,
        upsolvedCount: 0,
        estimatedPerf: 1500,
        oldRating: 1250,
        newRating: 1350,
        ratingDelta: 100,
        maxSolvedRating: 1800
      },
      {
        contestId: 1002,
        name: 'Round 2',
        url: 'https://codeforces.com/contest/1002',
        participantType: 'CONTESTANT',
        startSeconds: seconds(coreRound(12, 6, 15, 0)),
        date: '2026-12-06',
        solvedCount: 0,
        upsolvedCount: 0,
        estimatedPerf: null,
        oldRating: null,
        newRating: null,
        ratingDelta: null,
        maxSolvedRating: null
      },
      {
        contestId: 1003,
        name: 'Out of Competition Round',
        url: 'https://codeforces.com/contest/1003',
        participantType: 'OUT_OF_COMPETITION',
        startSeconds: seconds(coreRound(12, 8, 15, 0)),
        date: '2026-12-08',
        solvedCount: 0,
        upsolvedCount: 0,
        estimatedPerf: 1200,
        oldRating: null,
        newRating: null,
        ratingDelta: null,
        maxSolvedRating: null
      },
      {
        contestId: 1004,
        name: 'Virtual Round',
        url: 'https://codeforces.com/contest/1004',
        participantType: 'VIRTUAL',
        startSeconds: seconds(coreRound(12, 9, 15, 0)),
        date: '2026-12-09',
        solvedCount: 0,
        upsolvedCount: 0,
        estimatedPerf: 1700,
        oldRating: null,
        newRating: null,
        ratingDelta: null,
        maxSolvedRating: null
      }
    ]
  });
});

test('maps verdict labels and classifies error diagnosis boundaries', () => {
  const P = problemMeta(20, 'A', 'Boundary Problem', 1200, ['dp']);
  const rows = [
    ['OK', undefined],
    ['WRONG_ANSWER', 0],
    ['WRONG_ANSWER', 1],
    ['WRONG_ANSWER', 2],
    ['WRONG_ANSWER', 9],
    ['WRONG_ANSWER', 10],
    ['TIME_LIMIT_EXCEEDED', 49],
    ['TIME_LIMIT_EXCEEDED', 50],
    ['TIME_LIMIT_EXCEEDED', 100],
    ['MEMORY_LIMIT_EXCEEDED', undefined],
    ['COMPILATION_ERROR', undefined],
    ['RUNTIME_ERROR', undefined],
    ['PASSED_PRETESTS', undefined],
    ['RANDOM_VERDICT', undefined]
  ];
  const submissions = rows.map((entry, index) => {
    const extra = { programmingLanguage: 'C++' };
    if (entry[1] !== undefined) extra.passedTestCount = entry[1];
    return coreSubmission(coreRound(12, 2, 1 + index, 0), entry[0], P, extra);
  });
  submissions.push(coreSubmission(coreRound(12, 2, 16, 0), 'TESTING', P, { programmingLanguage: 'C++' }));
  submissions.push(coreSubmission(coreRound(12, 2, 17, 0), undefined, P, { programmingLanguage: 'C++' }));
  const model = dataExport.buildReportModel({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    nowSeconds: NOW_SECONDS,
    submissions: submissions,
    ratings: [],
    sessions: []
  });
  assert.equal(model.verdicts.total, 14);
  assert.deepEqual(model.verdicts.rows, [
    { code: 'WRONG_ANSWER', label: 'WA', count: 5, percent: 35.7 },
    { code: 'TIME_LIMIT_EXCEEDED', label: 'TLE', count: 3, percent: 21.4 },
    { code: 'OK', label: 'AC', count: 1, percent: 7.1 },
    { code: 'COMPILATION_ERROR', label: 'CE', count: 1, percent: 7.1 },
    { code: 'MEMORY_LIMIT_EXCEEDED', label: 'MLE', count: 1, percent: 7.1 },
    { code: 'PASSED_PRETESTS', label: 'PRETEST', count: 1, percent: 7.1 },
    { code: 'RANDOM_VERDICT', label: 'RANDOM_VERDICT', count: 1, percent: 7.1 },
    { code: 'RUNTIME_ERROR', label: 'RE', count: 1, percent: 7.1 }
  ]);
  assert.deepEqual(model.errorDiagnosis, {
    total: 8,
    rows: [
      { key: 'test1_2', count: 2, percent: 25 },
      { key: 'test3_10', count: 2, percent: 25 },
      { key: 'test11_50', count: 2, percent: 25 },
      { key: 'test50plus', count: 2, percent: 25 }
    ]
  });
});

test('keeps only valid relative times and applies speed boundaries', () => {
  const entries = [
    { relative: -1 },
    { relative: 2147483647 },
    { relative: undefined },
    { relative: 600 },
    { relative: 601 },
    { relative: 1800 },
    { relative: 1801 },
    { relative: 3600 },
    { relative: 3601 },
    { relative: 7200 },
    { relative: 7201 },
    { relative: 14400 },
    { relative: 14401 }
  ];
  const submissions = entries.map((entry, index) => {
    const problem = problemMeta(30 + index, 'A', 'Speed Problem ' + index, 1200, ['math']);
    const extra = { programmingLanguage: 'C++' };
    if (entry.relative !== undefined) extra.relativeTimeSeconds = entry.relative;
    return coreSubmission(coreRound(12, 2, 0, index), 'OK', problem, extra);
  });
  const model = dataExport.buildReportModel({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    nowSeconds: NOW_SECONDS,
    submissions: submissions,
    ratings: [],
    sessions: []
  });
  assert.equal(model.overview.current.firstAcCount, 13);
  assert.deepEqual(model.speed, {
    total: 13,
    validCount: 10,
    bins: [
      { key: '0-10min', count: 1, percent: 10 },
      { key: '10-30min', count: 2, percent: 20 },
      { key: '30-60min', count: 2, percent: 20 },
      { key: '1-2h', count: 2, percent: 20 },
      { key: '2-4h', count: 2, percent: 20 },
      { key: '>4h', count: 1, percent: 10 }
    ]
  });
});

const LF = String.fromCharCode(10);
const BT = String.fromCharCode(96);
const BS = String.fromCharCode(92);

function translateFor(language) {
  return function (key, params) {
    return i18n.translate(language, key, params);
  };
}

function generate(options, language) {
  const lang = language || options.language || 'en';
  return dataExport.generateReport(Object.assign({}, options, { translate: translateFor(lang) }));
}

function isoLocal(secondsValue) {
  const date = new Date(secondsValue * 1000);
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const absolute = Math.abs(offset);
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + 'T' + pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds()) + sign + pad2(Math.floor(absolute / 60)) + ':' + pad2(absolute % 60);
}

function csvBlock(markdown, heading) {
  const lines = markdown.split(LF);
  const titleIndex = lines.indexOf('## ' + heading);
  assert.notEqual(titleIndex, -1, 'missing CSV heading ' + heading);
  let openIndex = -1;
  for (let i = titleIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 3 && line.endsWith('csv') && line.slice(0, -3).split('').every(ch => ch === BT)) {
      openIndex = i;
      break;
    }
  }
  assert.notEqual(openIndex, -1, 'missing CSV fence for ' + heading);
  const fence = lines[openIndex].slice(0, -3);
  let closeIndex = -1;
  for (let i = openIndex + 1; i < lines.length; i++) {
    if (lines[i] === fence) {
      closeIndex = i;
      break;
    }
  }
  assert.notEqual(closeIndex, -1, 'unclosed CSV fence for ' + heading);
  return { fence: fence, lines: lines.slice(openIndex + 1, closeIndex) };
}

test('renders complete English report with summary, sections, tables, and CSVs', () => {
  const result = generate(coreInput(core, { language: 'en' }));
  const markdown = result.markdown;
  assert.equal(markdown.split(LF)[0], '# Codeforces Study Data Export');
  assert.ok(markdown.includes('- Generated at: 2026-12-19 20:00:00'));
  assert.ok(markdown.includes('- Handle: TestUser'));
  assert.equal(markdown.includes('## Prompt for the AI'), false);
  assert.equal(markdown.includes('Analyze this Codeforces study data export'), false);
  assert.equal(markdown.includes('3-5 prioritized'), false);
  assert.equal(markdown.includes('code-level knowledge'), false);
  assert.ok(markdown.includes('## Scope and definitions'));
  assert.ok(markdown.includes('## Capability overview'));
  assert.ok(markdown.includes('## Period statistics'));
  assert.ok(markdown.includes('## Difficulty and efficiency'));
  assert.ok(markdown.includes('## Failures and verdicts'));
  assert.ok(markdown.includes('## Tag performance (weakness signals)'));
  assert.ok(markdown.includes('## Languages and habits'));
  assert.ok(markdown.includes('## Contests and VP'));
  assert.ok(markdown.includes('## First AC problems (CSV)'));
  assert.ok(markdown.includes('## Attempted but unsolved problems (CSV)'));
  assert.ok(markdown.includes('| Metric | Current | Previous | All-time |'));
  assert.ok(markdown.includes('| Valid submissions | 9 | 2 | 11 |'));
  assert.ok(markdown.includes('| 2026-12-02 | 2 | 0.0% | 0 | — | — | 0.0% | 1 / 0 |'));
  assert.ok(markdown.includes('| Current | 2 | 0 | 1500.0 | 1500 | 1800 |'));
  assert.ok(markdown.includes('| All-time | 3 | 0 | 1466.7 | 1400 | 1800 |'));
  assert.ok(markdown.includes('First AC in period: 2; all-time first AC: 3.'));
  assert.ok(markdown.includes('First AC in period: 2; valid relative times: 2.'));
  assert.ok(markdown.includes('| WRONG_ANSWER | WA | 5 | 55.6% |'));
  assert.ok(markdown.includes('| Tests 1-2 | 1 | 16.7% |'));
  assert.ok(markdown.includes('| dp | 1 | 0 | 0.0% | 3.00 | 5 | 2 | 1 | 3.00 |'));
  assert.ok(markdown.includes('| C++ | 6 | 2 | 1 | 1200.0 | 0.0% | 3.00 |'));
  assert.ok(markdown.includes('| Unknown | 1 | 0 | 0 | — | 0.0% | — |'));
  assert.ok(markdown.includes('| 08-11 | 8 | 88.9% |'));
  assert.ok(markdown.includes('| Mon | 2 | 22.2% |'));
  assert.ok(markdown.includes('| Total contests | 3 | 1 | 4 |'));
  assert.ok(markdown.includes('[Round 1](https://codeforces.com/contest/1001)'));
  assert.ok(markdown.includes('### Session details'));

  const firstAcCsv = csvBlock(markdown, 'First AC problems (CSV)');
  assert.equal(firstAcCsv.fence, BT.repeat(3));
  assert.equal(firstAcCsv.lines[0], 'problem_key,contest_id,index,name,url,rating,tags,first_ac_at,wrong_before_ac,wrong_in_period,relative_time_seconds,language');
  assert.equal(firstAcCsv.lines[1], '1-A,1,A,Problem A,https://codeforces.com/problemset/problem/1/A,1200,dp;math,' + isoLocal(seconds(coreRound(12, 3, 12, 0))) + ',2,1,3600,C++');
  assert.equal(firstAcCsv.lines[2], '2-B,2,B,Problem B,https://codeforces.com/problemset/problem/2/B,1800,graphs,' + isoLocal(seconds(coreRound(12, 5, 10, 0))) + ',0,0,600,Python');

  const unsolvedCsv = csvBlock(markdown, 'Attempted but unsolved problems (CSV)');
  assert.equal(unsolvedCsv.lines[0], 'problem_key,contest_id,index,name,url,rating,tags,failed_in_period,last_attempt_at,last_verdict,languages');
  assert.equal(unsolvedCsv.lines[1], '5-E,5,E,Problem E,https://codeforces.com/problemset/problem/5/E,1900,dp,2,' + isoLocal(seconds(coreRound(12, 7, 10, 0))) + ',TIME_LIMIT_EXCEEDED,C++;Python');
  assert.equal(unsolvedCsv.lines[2], '4-D,4,D,Problem D,https://codeforces.com/problemset/problem/4/D,1600,dp,1,' + isoLocal(seconds(coreRound(12, 6, 9, 30))) + ',WRONG_ANSWER,C++');

  const bytes = new TextEncoder().encode(markdown).length;
  assert.equal(result.filename, 'cf-data-export-TestUser-2026-12-01_2026-12-10.md');
  assert.deepEqual(result.summary, {
    granularity: 'day',
    requestedGranularity: 'day',
    segmentCount: 10,
    firstAcCount: 2,
    unsolvedCount: 2,
    contestCount: 3,
    vpCount: 1,
    bytes: bytes,
    kb: Math.round(bytes / 1024 * 10) / 10,
    range: { startDate: '2026-12-01', endDate: '2026-12-10', cutoffDate: '2026-12-10' }
  });
  assert.equal(result.summary.bytes, new TextEncoder().encode(markdown).length);
});

test('renders Chinese report and keeps tags, verdict codes, and CSV headers untranslated', () => {
  const result = generate(coreInput(core, { language: 'zh' }));
  const markdown = result.markdown;
  assert.equal(markdown.split(LF)[0], '# Codeforces 学习数据导出');
  assert.ok(markdown.includes('- 用户名: TestUser'));
  assert.equal(markdown.includes('## 给 AI 的提示词'), false);
  assert.equal(markdown.includes('请基于这份 Codeforces 学习数据导出'), false);
  assert.equal(markdown.includes('3–5 条'), false);
  assert.equal(markdown.includes('代码级知识'), false);
  assert.ok(markdown.includes('## 能力概览'));
  assert.ok(markdown.includes('## 周期数据统计'));
  assert.ok(markdown.includes('## 难度与解题效率'));
  assert.ok(markdown.includes('## 失败与提交结果'));
  assert.ok(markdown.includes('## 标签表现（薄弱点线索）'));
  assert.ok(markdown.includes('## 语言与习惯'));
  assert.ok(markdown.includes('## 比赛与 VP'));
  assert.ok(markdown.includes('## 本期首次 AC 题目（CSV）'));
  assert.ok(markdown.includes('## 本期尝试未解题目（CSV）'));
  assert.ok(markdown.includes('| 指标 | 本期 | 上一期 | 全期 |'));
  assert.ok(markdown.includes('| 有效提交 | 9 | 2 | 11 |'));
  assert.ok(markdown.includes('| WRONG_ANSWER | WA | 5 | 55.6% |'));
  assert.ok(markdown.includes('| dp | 1 | 0 | 0.0% | 3.00 | 5 | 2 | 1 | 3.00 |'));
  assert.ok(markdown.includes('problem_key,contest_id,index,name,url,rating,tags,first_ac_at,wrong_before_ac,wrong_in_period,relative_time_seconds,language'));
  assert.equal(result.filename, 'cf-data-export-TestUser-2026-12-01_2026-12-10.md');
  assert.equal(result.summary.granularity, 'day');
});

test('includes details only when requested, omits the segment table for none, and resolves auto', () => {
  const withoutDetails = generate(coreInput(core, { includeDetails: false }));
  assert.ok(!withoutDetails.markdown.includes('### Session details'));
  assert.ok(!withoutDetails.markdown.includes('## First AC problems (CSV)'));
  assert.ok(!withoutDetails.markdown.includes('## Attempted but unsolved problems (CSV)'));
  assert.ok(!withoutDetails.markdown.includes('problem_key,contest_id'));
  assert.ok(withoutDetails.markdown.includes('## Contests and VP'));
  assert.ok(withoutDetails.markdown.includes('| Total contests | 3 | 1 | 4 |'));
  assert.equal(withoutDetails.summary.contestCount, 3);

  const noSegments = generate(coreInput(core, { granularity: 'none' }));
  assert.ok(!noSegments.markdown.includes('## Period statistics'));
  assert.ok(noSegments.markdown.includes('## Capability overview'));
  assert.deepEqual(noSegments.summary.granularity, 'none');
  assert.equal(noSegments.summary.requestedGranularity, 'none');
  assert.equal(noSegments.summary.segmentCount, 0);

  const auto = generate(coreInput(core, { granularity: 'auto' }));
  assert.equal(auto.summary.granularity, 'day');
  assert.equal(auto.summary.requestedGranularity, 'auto');
  assert.equal(auto.summary.segmentCount, 10);
  assert.ok(auto.markdown.includes('Auto → Daily'));
});

test('reports zero activity with a notice and zero-valued period segments', () => {
  const result = generate({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-03',
    nowSeconds: NOW_SECONDS,
    granularity: 'day',
    handle: 'Nobody',
    language: 'en',
    includeDetails: true,
    submissions: [],
    ratings: [],
    sessions: []
  }, 'en');
  assert.ok(result.markdown.includes('No valid submissions or contest/VP activity in this period (pending submissions are excluded).'));
  assert.ok(result.markdown.includes('| 2026-12-01 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  assert.ok(result.markdown.includes('| 2026-12-02 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  assert.ok(result.markdown.includes('| 2026-12-03 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  assert.ok(result.markdown.includes('## First AC problems (CSV)'));
  const firstAcCsv = csvBlock(result.markdown, 'First AC problems (CSV)');
  assert.equal(firstAcCsv.lines.length, 1);
  assert.equal(firstAcCsv.lines[0], 'problem_key,contest_id,index,name,url,rating,tags,first_ac_at,wrong_before_ac,wrong_in_period,relative_time_seconds,language');
  const unsolvedCsv = csvBlock(result.markdown, 'Attempted but unsolved problems (CSV)');
  assert.equal(unsolvedCsv.lines.length, 1);
  assert.equal(unsolvedCsv.lines[0], 'problem_key,contest_id,index,name,url,rating,tags,failed_in_period,last_attempt_at,last_verdict,languages');
  assert.equal(result.summary.firstAcCount, 0);
  assert.equal(result.summary.unsolvedCount, 0);
  assert.equal(result.filename, 'cf-data-export-Nobody-2026-12-01_2026-12-03.md');
});

test('labels full and partial period segments', () => {
  const month = generate({ period: 'month', year: 2026, month: 11, nowSeconds: NOW_SECONDS, granularity: 'month', handle: 'H', language: 'en', submissions: [], ratings: [], sessions: [] }, 'en');
  assert.ok(month.markdown.includes('| 2026-11 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  const quarter = generate({ period: 'quarter', year: 2026, quarter: 3, nowSeconds: NOW_SECONDS, granularity: 'quarter', handle: 'H', language: 'en', submissions: [], ratings: [], sessions: [] }, 'en');
  assert.ok(quarter.markdown.includes('| 2026-Q3 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  const year = generate({ period: 'year', year: 2025, nowSeconds: NOW_SECONDS, granularity: 'year', handle: 'H', language: 'en', submissions: [], ratings: [], sessions: [] }, 'en');
  assert.ok(year.markdown.includes('| 2025 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  const full14 = generate({ period: 'custom', startDate: '2026-11-23', endDate: '2026-12-06', nowSeconds: NOW_SECONDS, granularity: '14d', handle: 'H', language: 'en', submissions: [], ratings: [], sessions: [] }, 'en');
  assert.ok(full14.markdown.includes('| 2026-11-23 – 2026-12-06 | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  const partialMonth = generate({ period: 'custom', startDate: '2026-12-01', endDate: '2026-12-10', nowSeconds: NOW_SECONDS, granularity: 'month', handle: 'H', language: 'en', submissions: [], ratings: [], sessions: [] }, 'en');
  assert.ok(partialMonth.markdown.includes('| 2026-12-01 – 2026-12-10 (partial) | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
  const partialZh = generate({ period: 'custom', startDate: '2026-12-01', endDate: '2026-12-10', nowSeconds: NOW_SECONDS, granularity: 'month', handle: 'H', language: 'zh', submissions: [], ratings: [], sessions: [] }, 'zh');
  assert.ok(partialZh.markdown.includes('| 2026-12-01 – 2026-12-10（部分） | 0 | 0.0% | 0 | — | — | 0.0% | 0 / 0 |'));
});

test('escapes Markdown table cells and CSV fields and sizes the CSV fence', () => {
  const specialName = 'A|B, "C"' + LF + 'D ' + BT.repeat(4) + ' E';
  const unsolvedName = 'Un|solved, "Q"' + LF + 'R';
  const specialProblem = problemMeta(77, 'A', specialName, 1200, ['dp', 'a,b']);
  const unsolvedProblem = problemMeta(undefined, 'Z', unsolvedName, undefined, ['x']);
  const noMetaProblem = problemMeta(88, 'B', 'No Meta', undefined, ['impl']);
  const submissions = [
    makeSubmission(new Date(2026, 11, 2, 10, 0, 0), 'WRONG_ANSWER', { problem: specialProblem, programmingLanguage: 'C++', passedTestCount: 1 }),
    makeSubmission(new Date(2026, 11, 2, 11, 0, 0), 'OK', { problem: specialProblem, programmingLanguage: 'C++', relativeTimeSeconds: 3600 }),
    makeSubmission(new Date(2026, 11, 2, 12, 0, 0), 'WRONG_ANSWER', { problem: unsolvedProblem, programmingLanguage: 'Python', passedTestCount: 0 }),
    makeSubmission(new Date(2026, 11, 2, 13, 0, 0), 'OK', { problem: noMetaProblem, programmingLanguage: 'Python' })
  ];
  const session = coreSession(100, 'Round | "X"' + LF + 'Y', new Date(2026, 11, 2, 15, 0, 0), {
    isRatedOfficial: true,
    estimatedPerf: 1400,
    oldRating: 1200,
    newRating: 1250,
    solvedProblems: [{ problemKey: '77-A', index: 'A', name: specialName, rating: 1200 }],
    maxSolvedRating: 1200
  });
  const result = generate({
    period: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    nowSeconds: NOW_SECONDS,
    granularity: 'day',
    handle: 'Special',
    language: 'en',
    includeDetails: true,
    submissions: submissions,
    ratings: [],
    sessions: [session]
  }, 'en');
  const markdown = result.markdown;
  assert.ok(markdown.includes('- Handle: Special'));
  assert.ok(markdown.includes('[' + 'Round ' + BS + '| "X" Y](https://codeforces.com/contest/100)'));

  const firstAcCsv = csvBlock(markdown, 'First AC problems (CSV)');
  assert.equal(firstAcCsv.fence, BT.repeat(5));
  assert.equal(firstAcCsv.lines[0], 'problem_key,contest_id,index,name,url,rating,tags,first_ac_at,wrong_before_ac,wrong_in_period,relative_time_seconds,language');
  assert.equal(firstAcCsv.lines[1], '77-A,77,A,"A|B, ""C"" D ' + BT.repeat(4) + ' E",https://codeforces.com/problemset/problem/77/A,1200,"dp;a,b",' + isoLocal(seconds(new Date(2026, 11, 2, 11, 0, 0))) + ',1,1,3600,C++');
  assert.equal(firstAcCsv.lines[2], '88-B,88,B,No Meta,https://codeforces.com/problemset/problem/88/B,,impl,' + isoLocal(seconds(new Date(2026, 11, 2, 13, 0, 0))) + ',0,0,,Python');

  const unsolvedCsv = csvBlock(markdown, 'Attempted but unsolved problems (CSV)');
  assert.equal(unsolvedCsv.fence, BT.repeat(3));
  assert.equal(unsolvedCsv.lines[0], 'problem_key,contest_id,index,name,url,rating,tags,failed_in_period,last_attempt_at,last_verdict,languages');
  assert.equal(unsolvedCsv.lines[1], '"Un|solved, ""Q"" R",,Z,"Un|solved, ""Q"" R",,,x,1,' + isoLocal(seconds(new Date(2026, 11, 2, 12, 0, 0))) + ',WRONG_ANSWER,Python');
  assert.equal(result.summary.firstAcCount, 2);
  assert.equal(result.summary.unsolvedCount, 1);
});

test('generates filenames from sanitized handles and selected range dates', () => {
  const sanitized = generate({ period: 'custom', startDate: '2026-12-01', endDate: '2026-12-10', nowSeconds: NOW_SECONDS, granularity: 'day', handle: 'a/b:c d', language: 'en', includeDetails: false, submissions: [], ratings: [], sessions: [] }, 'en');
  assert.equal(sanitized.filename, 'cf-data-export-a_b_c_d-2026-12-01_2026-12-10.md');

  const emptyHandle = generate({ period: 'month', year: 2026, month: 12, nowSeconds: NOW_SECONDS, granularity: 'month', handle: '', language: 'en', includeDetails: false, submissions: [], ratings: [], sessions: [] }, 'en');
  assert.equal(emptyHandle.filename, 'cf-data-export-user-2026-12-01_2026-12-31.md');
  assert.deepEqual(emptyHandle.summary.range, { startDate: '2026-12-01', endDate: '2026-12-31', cutoffDate: '2026-12-19' });

  const history = generate({ period: 'month', year: 2026, month: 11, nowSeconds: NOW_SECONDS, granularity: 'month', handle: 'TestUser', language: 'en', includeDetails: false, submissions: [], ratings: [], sessions: [] }, 'en');
  assert.equal(history.filename, 'cf-data-export-TestUser-2026-11-01_2026-11-30.md');

  const early = makeSubmission(new Date(2026, 10, 5, 10, 0, 0), 'OK');
  const late = makeSubmission(new Date(2026, 11, 3, 10, 0, 0), 'OK');
  const allHistory = generate({ period: 'all', nowSeconds: NOW_SECONDS, granularity: 'day', handle: 'AllUser', language: 'en', includeDetails: false, submissions: [early, late], ratings: [], sessions: [] }, 'en');
  assert.equal(allHistory.filename, 'cf-data-export-AllUser-2026-11-05_2026-12-19.md');
  assert.deepEqual(allHistory.summary.range, { startDate: '2026-11-05', endDate: '2026-12-19', cutoffDate: '2026-12-19' });

  const noActivity = generate({ period: 'all', nowSeconds: NOW_SECONDS, granularity: 'day', handle: '', language: 'en', includeDetails: false, submissions: [], ratings: [], sessions: [] }, 'en');
  assert.equal(noActivity.filename, 'cf-data-export-user-2026-12-19_2026-12-19.md');
});

test('renders all-history mode without a previous period', () => {
  const result = generate({
    period: 'all',
    nowSeconds: NOW_SECONDS,
    granularity: 'month',
    handle: 'AllUser',
    language: 'zh',
    includeDetails: false,
    submissions: [makeSubmission(new Date(2026, 10, 5, 10, 0, 0), 'OK')],
    ratings: [],
    sessions: []
  }, 'zh');
  assert.ok(result.markdown.includes('- 上一期: 无上一期（全部历史）'));
  assert.ok(result.markdown.includes('全部历史模式没有上一期，上一期列显示为 —。'));
  assert.ok(result.markdown.includes('| 有效提交 | 1 | — | 1 |'));
  assert.equal(result.summary.granularity, 'month');
});

test('propagates coded errors from report generation', () => {
  assert.throws(
    () => generate({ period: 'custom', startDate: '2025-12-18', endDate: '2026-12-19', nowSeconds: NOW_SECONDS, granularity: 'day', submissions: [], ratings: [], sessions: [] }, 'en'),
    error => error.code === 'too_many_segments' && error.count === 367
  );
  assert.throws(
    () => generate({ period: 'nope', nowSeconds: NOW_SECONDS, submissions: [], ratings: [], sessions: [] }, 'en'),
    error => error.code === 'invalid_period'
  );
});

test('keeps the report module free of browser and catalog dependencies', () => {
  const source = readFileSync(new URL('../src/data-export.js', import.meta.url), 'utf8');
  for (const forbidden of ['document', 'fetch', 'chrome', 'ensureCatalogData']) {
    assert.equal(source.includes(forbidden), false, 'unexpected ' + forbidden);
  }
  assert.equal(source.includes('TextEncoder'), true);
  assert.equal(source.includes('dePrompt'), false, 'report must not include an AI prompt');
});

test('registers the study data export module in the manifest and widget gallery', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const scripts = manifest.content_scripts[0].js;
  const exportIndex = scripts.indexOf('src/data-export.js');
  assert.notEqual(exportIndex, -1, 'manifest must load src/data-export.js');
  assert.equal(exportIndex, scripts.indexOf('src/widget-previews.js') + 1);
  assert.equal(scripts[exportIndex + 1], 'src/settings-modal.js');
  assert.equal(scripts[exportIndex + 2], 'src/data-export-modal.js');
  assert.equal(scripts[exportIndex + 3], 'src/library-modal.js');
  assert.equal(scripts[exportIndex + 4], 'src/chart-lifecycle.js');
  assert.equal(scripts[exportIndex + 5], 'src/export-stage.js');
  assert.equal(scripts[exportIndex + 6], 'src/layout-grid.js');
  assert.equal(scripts[exportIndex + 7], 'src/layout-editor.js');
  assert.equal(scripts[exportIndex + 8], 'src/bar-zoom.js');
  assert.equal(scripts[exportIndex + 9], 'content.js');

  const html = readFileSync(new URL('../dev/widget-gallery.html', import.meta.url), 'utf8');
  const galleryScripts = Array.from(html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g), match => match[1]);
  const galleryExportIndex = galleryScripts.indexOf('../src/data-export.js');
  assert.notEqual(galleryExportIndex, -1, 'gallery must load src/data-export.js');
  assert.equal(galleryExportIndex, galleryScripts.indexOf('../src/widget-previews.js') + 1);
  assert.equal(galleryScripts[galleryExportIndex + 1], '../src/settings-modal.js');
  assert.equal(galleryScripts[galleryExportIndex + 2], '../src/data-export-modal.js');
  assert.equal(galleryScripts[galleryExportIndex + 3], '../src/library-modal.js');
  assert.equal(galleryScripts[galleryExportIndex + 4], '../src/chart-lifecycle.js');
  assert.equal(galleryScripts[galleryExportIndex + 5], '../src/export-stage.js');
  assert.equal(galleryScripts[galleryExportIndex + 6], '../src/layout-grid.js');
  assert.equal(galleryScripts[galleryExportIndex + 7], '../src/layout-editor.js');
  assert.equal(galleryScripts[galleryExportIndex + 8], '../src/bar-zoom.js');
  assert.equal(galleryScripts[galleryExportIndex + 9], 'gallery-flag.js');
});

test('wires the export data button, dialog, clipboard, download, and i18n keys', () => {
  const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  const exportSource = readFileSync(new URL('../src/export-stage.js', import.meta.url), 'utf8');
  assert.match(source, /const \{[^}]*generateReport[^}]*\} = globalThis\.CFDataExport;/);
  assert.match(source, /makeHeaderButton\('cf-data-export-btn', t\('deBtn'\), openDataExportModal\)/);
  assert.match(source, /\['cf-share-btn', 'btnShare'\], \['cf-data-export-btn', 'deBtn'\]/);
  assert.match(source, /\['cf-edit-btn', 'cf-settings-btn', 'cf-share-btn', 'cf-data-export-btn'\]/);
  assert.doesNotMatch(source, /cf-lang-toggle/);
  assert.match(source, /makeHeaderButton\('cf-settings-btn', t\('btnSettings'\), openSettingsModal\)/);
  assert.match(source, /deBtnTitle/);
  const modal = readFileSync(new URL('../src/data-export-modal.js', import.meta.url), 'utf8');
  assert.match(source, /globalThis\.CFDataExportModal\.createDataExportModal\(/);
  assert.match(modal, /overlay\.id = 'cf-data-export-modal'/);
  assert.match(modal, /dialog\.setAttribute\('role', 'dialog'\)/);
  assert.match(modal, /dialog\.setAttribute\('aria-modal', 'true'\)/);
  assert.match(modal, /overlay\.appendChild\(dialog\)/);
  assert.match(source, /function openDataExportModal\(\)/);
  assert.match(source, /function closeDataExportModal\(\)/);
  assert.match(modal, /generateReport\(/);
  assert.match(modal, /const reportLanguageSelect = makeSelect\('cf-data-export-language'\);/);
  assert.match(modal, /reportLanguageSelect\.value = 'en';/);
  assert.match(modal, /\[\['en', 'deReportLanguageEnglish'\], \['zh', 'deReportLanguageChinese'\]\]/);
  assert.match(modal, /language: reportLanguageSelect\.value/);
  assert.match(modal, /translate: reportTranslate/);
  assert.equal(source.includes('dePrompt'), false);
  assert.match(source, /rebuildContestSessions: function \(\) \{ return rebuildContestSessions\(\); \}/);
  assert.match(modal, /rebuildContestSessions\(\)/);
  assert.match(modal, /navigator\.clipboard\.writeText/);
  assert.match(modal, /document\.execCommand\('copy'\)/);
  assert.match(modal, /downloadBlob\(new Blob\(\[report\.markdown\]/);
  assert.match(modal, /event\.key === 'Escape'/);
  assert.match(exportSource, /ctx\.downloadBlob\(blob, 'Codeforces_Analytics_Next_' \+ \(ctx\.getHandle\(\) \|\| 'profile'\) \+ '\.png'\);/);

  const requiredKeys = [
    'granAuto', 'granNone', 'granDay', 'granYear',
    'deBtn', 'deBtnTitle', 'deModalTitle', 'deModalIntro',
    'dePeriod', 'dePeriodLast7', 'dePeriodLast14', 'dePeriodLast30', 'dePeriodLast60', 'dePeriodLast90',
    'dePeriodMonth', 'dePeriodQuarter', 'dePeriodYear', 'dePeriodAll', 'dePeriodCustom',
    'deYear', 'deMonth', 'deQuarter', 'deQuarterOption',
    'deReportLanguage', 'deReportLanguageEnglish', 'deReportLanguageChinese',
    'deIncludeDetails', 'dePreview', 'deSummarySize', 'deNoExportData',
    'deErrInvalidPeriod', 'deErrInvalidYear', 'deErrInvalidMonth', 'deErrInvalidQuarter',
    'deErrFuturePeriod', 'deErrCustomRequired', 'deErrInvalidDate', 'deErrEndBeforeStart',
    'deErrFutureEnd', 'deErrTooManySegments', 'deErrUnknown',
    'deClose', 'deCopy', 'deDownload', 'deCopied', 'deCopyFailed', 'deDownloadStarted', 'deDownloadFailed',
    'deCustomStart', 'deCustomEnd',
  ];
  for (const key of requiredKeys) {
    assert.equal(typeof i18n.dictionaries.en[key], 'string', 'missing en key ' + key);
    assert.equal(typeof i18n.dictionaries.zh[key], 'string', 'missing zh key ' + key);
  }
  assert.ok(i18n.dictionaries.en.deErrTooManySegments.includes('{count}'));
  assert.ok(i18n.dictionaries.zh.deErrTooManySegments.includes('{count}'));
  assert.ok(i18n.dictionaries.en.deQuarterOption.includes('{quarter}'));
  assert.ok(i18n.dictionaries.zh.deQuarterOption.includes('{quarter}'));
});
