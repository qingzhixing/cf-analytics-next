import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dataExport = require('../src/data-export.js');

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
