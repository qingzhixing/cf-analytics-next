import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const periods = require('../src/periods.js');

function localSeconds(year, monthIndex, day, hour = 12) {
  return Math.floor(new Date(year, monthIndex, day, hour, 0, 0, 0).getTime() / 1000);
}

function makeSubmission(options = {}) {
  const problem = Object.assign({ contestId: 100, index: 'A', name: 'Problem A', rating: 800, tags: ['math'] }, options.problem || {});
  const sub = {
    id: 1,
    creationTimeSeconds: localSeconds(2026, 0, 5),
    verdict: 'OK',
    relativeTimeSeconds: 100,
    author: { participantType: 'CONTESTANT' },
    ...options
  };
  sub.problem = problem;
  return sub;
}

test('exports expected API and pending verdict classification', () => {
  assert.deepEqual(periods.GRANULARITIES, ['14d', 'month', 'quarter']);
  for (const verdict of [undefined, '', 'TESTING', 'IN_QUEUE']) {
    assert.equal(periods.isPendingVerdict(verdict), true, String(verdict));
  }
  for (const verdict of ['OK', 'WRONG_ANSWER', 'TIME_LIMIT_EXCEEDED']) {
    assert.equal(periods.isPendingVerdict(verdict), false, verdict);
  }
  assert.equal(periods.getProblemKey({ contestId: 100, index: 'A' }), '100-A');
  assert.equal(periods.getProblemKey({ name: 'Named Problem' }), 'Named Problem');
  assert.equal(periods.getProblemKey(null), '');
});

test('getPeriodRange handles month, quarter and fixed 14-day buckets', () => {
  const month = periods.getPeriodRange(localSeconds(2026, 0, 15), 'month');
  assert.equal(month.bucketKey, '2026-01');
  assert.equal(month.label, '2026-01');
  assert.equal(month.startSeconds, new Date(2026, 0, 1, 0, 0, 0, 0).getTime() / 1000);
  assert.equal(month.endSeconds, new Date(2026, 1, 1, 0, 0, 0, 0).getTime() / 1000);

  const quarter = periods.getPeriodRange(localSeconds(2026, 4, 20), 'quarter');
  assert.equal(quarter.bucketKey, '2026-Q2');
  assert.equal(quarter.label, '2026-Q2');
  assert.equal(quarter.startSeconds, new Date(2026, 3, 1, 0, 0, 0, 0).getTime() / 1000);
  assert.equal(quarter.endSeconds, new Date(2026, 6, 1, 0, 0, 0, 0).getTime() / 1000);

  const fallback = periods.getPeriodRange(localSeconds(2026, 0, 15), 'unknown');
  assert.equal(fallback.bucketKey, '2026-01');

  const biweek = periods.getPeriodRange(localSeconds(2026, 0, 7), '14d');
  assert.equal(biweek.bucketKey, '14d:2026-01-05');
  assert.equal(biweek.label, '01/05–01/18');
  assert.equal(biweek.startSeconds, new Date(2026, 0, 5, 0, 0, 0, 0).getTime() / 1000);
  assert.equal(biweek.endSeconds, new Date(2026, 0, 19, 0, 0, 0, 0).getTime() / 1000);

  const crossYear = periods.getPeriodRange(localSeconds(2025, 11, 31), '14d');
  assert.equal(crossYear.bucketKey, '14d:2025-12-22');
  assert.equal(crossYear.label, '2025-12-22–2026-01-04');
  assert.equal(crossYear.startSeconds, new Date(2025, 11, 22, 0, 0, 0, 0).getTime() / 1000);
  assert.equal(crossYear.endSeconds, new Date(2026, 0, 5, 0, 0, 0, 0).getTime() / 1000);
});

test('buildSolvedRecords keeps only first AC and counts non-pending wrong attempts', () => {
  const base = localSeconds(2026, 0, 5);
  const records = periods.buildSolvedRecords([
    makeSubmission({ id: 1, creationTimeSeconds: base, verdict: 'WRONG_ANSWER', problem: { index: 'A', name: 'Alpha', rating: 800 } }),
    makeSubmission({ id: 2, creationTimeSeconds: base + 10, verdict: 'TESTING', problem: { index: 'A', name: 'Alpha', rating: 800 } }),
    makeSubmission({ id: 3, creationTimeSeconds: base + 20, verdict: 'OK', relativeTimeSeconds: 50, problem: { index: 'A', name: 'Alpha', rating: 800 } }),
    makeSubmission({ id: 4, creationTimeSeconds: base + 30, verdict: 'OK', problem: { index: 'A', name: 'Alpha', rating: 800 } }),
    makeSubmission({ id: 5, creationTimeSeconds: base + 15, verdict: 'OK', problem: { contestId: undefined, index: undefined, name: 'Named', rating: undefined, tags: undefined } }),
    makeSubmission({ id: 6, creationTimeSeconds: base + 25, verdict: 'OK', problem: { index: 'B', name: 'Beta', rating: undefined } })
  ]);

  assert.equal(records.length, 3);
  assert.equal(records[0].problemKey, 'Named');
  assert.equal(records[0].firstAcTimeSeconds, base + 15);
  assert.equal(records[0].wrongAttemptsBeforeAc, 0);
  assert.equal(records[0].index, undefined);
  assert.deepEqual(records[0].tags, []);
  assert.equal('rating' in records[0], false);
  assert.equal('contestId' in records[0], false);

  assert.equal(records[1].problemKey, '100-A');
  assert.equal(records[1].firstAcTimeSeconds, base + 20);
  assert.equal(records[1].wrongAttemptsBeforeAc, 1);
  assert.equal(records[1].rating, 800);
  assert.equal(records[1].contestId, 100);
  assert.equal(records[1].relativeTimeSeconds, 50);
  assert.deepEqual(records[1].tags, ['math']);

  assert.equal(records[2].problemKey, '100-B');
  assert.equal(records[2].name, 'Beta');
  assert.equal('rating' in records[2], false);
});

test('buildActiveBuckets computes active periods, ratings, deltas and gaps', () => {
  const jan5 = localSeconds(2026, 0, 5);
  const jan6 = localSeconds(2026, 0, 6);
  const jan7 = localSeconds(2026, 0, 7);
  const jan8 = localSeconds(2026, 0, 8);
  const jan9 = localSeconds(2026, 0, 9);
  const mar2 = localSeconds(2026, 2, 2);
  const submissions = [
    makeSubmission({ id: 1, creationTimeSeconds: jan5, verdict: 'WRONG_ANSWER', problem: { index: 'A', name: 'A', rating: 800 } }),
    makeSubmission({ id: 2, creationTimeSeconds: jan6, verdict: 'OK', problem: { index: 'A', name: 'A', rating: 800 } }),
    makeSubmission({ id: 3, creationTimeSeconds: jan7, verdict: 'OK', problem: { index: 'B', name: 'B', rating: 1200 } }),
    makeSubmission({ id: 4, creationTimeSeconds: jan8, verdict: 'OK', problem: { index: 'B', name: 'B', rating: 1200 } }),
    makeSubmission({ id: 5, creationTimeSeconds: jan9, verdict: 'OK', problem: { index: 'C', name: 'C', rating: undefined } }),
    makeSubmission({ id: 6, creationTimeSeconds: mar2, verdict: 'OK', problem: { contestId: 200, index: 'D', name: 'D', rating: 1500 } }),
    makeSubmission({ id: 7, creationTimeSeconds: mar2 + 100, verdict: 'OK', problem: { index: 'A', name: 'A', rating: 800 } })
  ];
  const sessions = [
    { startTimeSeconds: localSeconds(2026, 0, 10), participantType: 'CONTESTANT', sessionId: 's1' },
    { startTimeSeconds: localSeconds(2026, 0, 11), participantType: 'VIRTUAL', sessionId: 's2' },
    { startTimeSeconds: localSeconds(2026, 2, 3), participantType: 'CONTESTANT', sessionId: 's3' }
  ];

  const buckets = periods.buildActiveBuckets({
    submissions,
    sessions,
    granularity: 'month',
    nowSeconds: localSeconds(2026, 0, 15)
  });

  assert.equal(buckets.length, 2);
  const jan = buckets[0];
  const mar = buckets[1];

  assert.equal(jan.bucketKey, '2026-01');
  assert.equal(jan.isCurrentPeriod, true);
  assert.equal(jan.hasGapBefore, false);
  assert.equal(jan.solvedCount, 3);
  assert.equal(jan.submissionCount, 5);
  assert.equal(jan.acRate, 80);
  assert.equal(jan.contestCount, 1);
  assert.equal(jan.vpCount, 1);
  assert.equal(jan.avgProblemRating, 1000);
  assert.equal(jan.maxProblem.problemKey, '100-B');
  assert.equal(jan.maxProblem.rating, 1200);
  assert.deepEqual(jan.solvedList.map(item => item.problemKey), ['100-A', '100-B', '100-C']);
  assert.deepEqual(jan.deltas, {});

  assert.equal(mar.bucketKey, '2026-03');
  assert.equal(mar.isCurrentPeriod, false);
  assert.equal(mar.hasGapBefore, true);
  assert.equal(mar.solvedCount, 1);
  assert.equal(mar.submissionCount, 2);
  assert.equal(mar.acRate, 100);
  assert.equal(mar.contestCount, 1);
  assert.equal(mar.vpCount, 0);
  assert.equal(mar.avgProblemRating, 1500);
  assert.equal(mar.maxProblem.problemKey, '200-D');
  assert.deepEqual(mar.solvedList.map(item => item.problemKey), ['200-D']);
  assert.deepEqual(mar.deltas, {
    solvedCount: { diff: -2, direction: 'down' },
    avgProblemRating: { diff: 500, direction: 'up' },
    maxProblemRating: { diff: 300, direction: 'up' },
    acRate: { diff: 20, direction: 'up' },
    submissionCount: { diff: -3, direction: 'down' },
    contestCount: { diff: 0, direction: 'flat' },
    vpCount: { diff: -1, direction: 'down' }
  });

  const cumulative = periods.buildCumulativeSeries(buckets);
  assert.equal(cumulative.length, 2);
  assert.equal(cumulative[0].cumulativeSolved, 3);
  assert.equal(cumulative[1].cumulativeSolved, 4);
  assert.equal(cumulative[1].hasGapBefore, true);
  assert.equal(cumulative[1].solvedCount, 1);

  const filtered = periods.filterSubmissionsByRange(submissions, jan5, jan8);
  assert.deepEqual(filtered.map(item => item.id), [1, 2, 3]);
  assert.deepEqual(periods.filterSubmissionsByRange(submissions, jan8, jan9).map(item => item.id), [4]);
  assert.deepEqual(periods.filterSubmissionsByRange(null, 0, 10), []);
  assert.deepEqual(periods.filterSubmissionsByRange([{ creationTimeSeconds: 'bad' }], 0, 10), []);
});
