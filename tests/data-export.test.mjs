import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dataExport = require('../src/data-export.js');
const periods = require('../src/periods.js');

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
