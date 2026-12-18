import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mle = require('../src/mle.js');

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' != ' + expected);
}

const problems = [
  { problemKey: 'a', rating: 1000 },
  { problemKey: 'b', rating: 1200 },
  { problemKey: 'c', rating: 1400 }
];

function solvedList(values, overrides = {}) {
  return values.map(item => Object.assign({}, item, overrides));
}

test('probability and exported constants', () => {
  assert.deepEqual(mle.PERF_SOURCES, ['official_derived', 'mle_v1', 'clist_api']);
  assert.equal(mle.probability(1000, 1000), 0.5);
  near(mle.probability(1200, 1000), 1 / (1 + Math.pow(10, 0.5)), 1e-12);
  near(mle.probability(800, 1200), 1 / (1 + Math.pow(10, -1)), 1e-12);
});

test('estimatePerformance returns undefined when fewer than three rated problems exist', () => {
  const result = mle.estimatePerformance({
    problems: [
      { problemKey: 'a', rating: 1000 },
      { problemKey: 'b', rating: 1200 },
      { problemKey: 'c', rating: 0 },
      { problemKey: 'd' }
    ],
    solvedProblems: []
  });
  assert.equal(result.estimatedPerf, undefined);
  assert.equal(result.basePerf, undefined);
  assert.equal(result.ratedProblemCount, 2);
  assert.equal(result.solvedRatedCount, 0);
  assert.equal(result.reason, 'insufficient-rated-problems');

  const fromSolved = mle.estimatePerformance({
    problems: problems.slice(0, 2),
    solvedProblems: problems
  });
  assert.equal(fromSolved.ratedProblemCount, 3);
  assert.equal(fromSolved.solvedRatedCount, 3);
  assert.equal(typeof fromSolved.estimatedPerf, 'number');
});

test('estimatePerformance solves the no-AC case and applies time and wrong-attempt adjustments', () => {
  const unsolved = mle.estimatePerformance({ problems, solvedProblems: [] });
  assert.deepEqual(unsolved, {
    estimatedPerf: 1200,
    basePerf: 1200,
    ratedProblemCount: 3,
    solvedRatedCount: 0,
    rmin: 1000,
    rmax: 1400,
    averageTimeFactor: undefined
  });

  const halfTime = mle.estimatePerformance({
    problems,
    solvedProblems: solvedList(problems, { relativeTimeSeconds: 3600, wrongAttemptsBeforeAc: 0 }),
    durationSeconds: 7200
  });
  assert.equal(halfTime.estimatedPerf, 1646);
  assert.equal(halfTime.basePerf, 1646);
  assert.equal(halfTime.ratedProblemCount, 3);
  assert.equal(halfTime.solvedRatedCount, 3);
  assert.equal(halfTime.rmin, 1000);
  assert.equal(halfTime.rmax, 1400);
  assert.equal(halfTime.averageTimeFactor, 0.5);

  const fast = mle.estimatePerformance({
    problems,
    solvedProblems: solvedList(problems, { relativeTimeSeconds: 0, wrongAttemptsBeforeAc: 0 }),
    durationSeconds: 7200
  });
  assert.equal(fast.estimatedPerf, 1706);
  assert.equal(fast.basePerf, 1646);
  assert.equal(fast.averageTimeFactor, 0);

  const slowAndWrong = mle.estimatePerformance({
    problems,
    solvedProblems: solvedList(problems, { relativeTimeSeconds: 7200, wrongAttemptsBeforeAc: 10 }),
    durationSeconds: 7200
  });
  assert.equal(slowAndWrong.estimatedPerf, 1586);
  assert.equal(slowAndWrong.averageTimeFactor, 1);

  const missingRelative = mle.estimatePerformance({
    problems,
    solvedProblems: solvedList(problems, { wrongAttemptsBeforeAc: 0 }),
    durationSeconds: 7200
  });
  assert.equal(missingRelative.estimatedPerf, 1586);
  assert.equal(missingRelative.averageTimeFactor, 1);

  const mildWrong = mle.estimatePerformance({
    problems,
    solvedProblems: solvedList(problems, { relativeTimeSeconds: 3600, wrongAttemptsBeforeAc: 2 }),
    durationSeconds: 7200
  });
  assert.equal(mildWrong.basePerf, 1646);
  assert.equal(mildWrong.estimatedPerf, 1636);
  near(mildWrong.averageTimeFactor, 7 / 12, 1e-12);

  const defaultDuration = mle.estimatePerformance({
    problems,
    solvedProblems: solvedList(problems, { relativeTimeSeconds: 7200, wrongAttemptsBeforeAc: 0 })
  });
  assert.equal(defaultDuration.averageTimeFactor, 1);
  assert.equal(defaultDuration.estimatedPerf, 1586);
});

test('estimatePerformance deduplicates solved problems and clamps the result', () => {
  const duplicate = mle.estimatePerformance({
    problems,
    solvedProblems: [
      { problemKey: 'a', rating: 1000, relativeTimeSeconds: 100, wrongAttemptsBeforeAc: 0 },
      { problemKey: 'a', rating: 1000, relativeTimeSeconds: 200, wrongAttemptsBeforeAc: 5 }
    ]
  });
  assert.equal(duplicate.solvedRatedCount, 1);
  assert.equal(duplicate.basePerf, 1410);
  assert.equal(duplicate.estimatedPerf, 1468);
  near(duplicate.averageTimeFactor, 100 / 7200, 1e-12);

  const hard = [4200, 4200, 4200].map((rating, index) => ({ problemKey: 'h' + index, rating }));
  const clamped = mle.estimatePerformance({
    problems: hard,
    solvedProblems: solvedList(hard, { relativeTimeSeconds: 0, wrongAttemptsBeforeAc: 0 }),
    durationSeconds: 7200
  });
  assert.equal(clamped.basePerf, 4200);
  assert.equal(clamped.estimatedPerf, 4200);
});

test('simulateVpRatings applies first-five 0.35 and later 0.20 EMA steps in chronological order', () => {
  const sessions = [
    { sessionId: 'vp6', participantType: 'VIRTUAL', estimatedPerf: 2000, startTimeSeconds: 600 },
    { sessionId: 'ignore1', participantType: 'CONTESTANT', estimatedPerf: 2100, startTimeSeconds: 50 },
    { sessionId: 'vp1', participantType: 'VIRTUAL', estimatedPerf: 1500, startTimeSeconds: 100 },
    { sessionId: 'ignore2', participantType: 'VIRTUAL', startTimeSeconds: 70 },
    { sessionId: 'vp2', participantType: 'VIRTUAL', estimatedPerf: 1600, startTimeSeconds: 200 },
    { sessionId: 'vp3', participantType: 'VIRTUAL', estimatedPerf: 1700, startTimeSeconds: 300 },
    { sessionId: 'vp4', participantType: 'VIRTUAL', estimatedPerf: 1800, startTimeSeconds: 400 },
    { sessionId: 'vp5', participantType: 'VIRTUAL', estimatedPerf: 1900, startTimeSeconds: 500 }
  ];
  const history = mle.simulateVpRatings(sessions);
  assert.equal(history.length, 6);
  assert.deepEqual(history[0], {
    sessionId: 'vp1',
    simulatedRatingBefore: 1200,
    simulatedRatingAfter: 1305,
    performance: 1500,
    k: 0.35
  });
  assert.deepEqual(history.map(item => item.sessionId), ['vp1', 'vp2', 'vp3', 'vp4', 'vp5', 'vp6']);
  assert.deepEqual(history.map(item => item.simulatedRatingAfter), [1305, 1408, 1510, 1612, 1713, 1770]);
  assert.deepEqual(history.map(item => item.simulatedRatingBefore), [1200, 1305, 1408, 1510, 1612, 1713]);
  assert.equal(history[4].k, 0.35);
  assert.equal(history[5].k, 0.2);
  assert.equal(history[5].performance, 2000);
});

test('simulateAllRatings anchors official results and uses vp/gap K factors', () => {
  const sessions = [
    { sessionId: 'b', startTimeSeconds: 200, isRatedOfficial: true, newRating: 1400, estimatedPerf: 1600, participantType: 'CONTESTANT' },
    { sessionId: 'a', startTimeSeconds: 100, participantType: 'VIRTUAL', estimatedPerf: 1500 },
    { sessionId: 'c', startTimeSeconds: 300, participantType: 'VIRTUAL', estimatedPerf: 1500 },
    { sessionId: 'd', startTimeSeconds: 400, participantType: 'CONTESTANT', isRatedOfficial: false, estimatedPerf: 1600 },
    { sessionId: 'e', startTimeSeconds: 500, participantType: 'CONTESTANT', isRatedOfficial: false }
  ];
  const all = mle.simulateAllRatings(sessions);
  assert.deepEqual(all.map(item => item.sessionId), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(all[0], {
    sessionId: 'a',
    simulatedRatingBefore: 1200,
    simulatedRatingAfter: 1305,
    k: 0.35,
    anchored: false
  });
  assert.deepEqual(all[1], {
    sessionId: 'b',
    simulatedRatingBefore: 1305,
    simulatedRatingAfter: 1400,
    k: 0,
    anchored: true
  });
  assert.deepEqual(all[2], {
    sessionId: 'c',
    simulatedRatingBefore: 1400,
    simulatedRatingAfter: 1422,
    k: 0.22,
    anchored: false
  });
  assert.deepEqual(all[3], {
    sessionId: 'd',
    simulatedRatingBefore: 1422,
    simulatedRatingAfter: 1461,
    k: 0.22,
    anchored: false
  });
  assert.deepEqual(all[4], {
    sessionId: 'e',
    simulatedRatingBefore: 1461,
    simulatedRatingAfter: 1461,
    k: 0,
    anchored: false
  });

  const preOfficial = Array.from({ length: 6 }, (_, index) => ({
    sessionId: 'v' + index,
    startTimeSeconds: 100 + index,
    participantType: 'VIRTUAL',
    estimatedPerf: 1500
  }));
  const allPre = mle.simulateAllRatings(preOfficial);
  const vpPre = mle.simulateVpRatings(preOfficial);
  assert.deepEqual(allPre.map(item => item.simulatedRatingAfter), vpPre.map(item => item.simulatedRatingAfter));
  assert.deepEqual(allPre.map(item => item.k), [0.35, 0.35, 0.35, 0.35, 0.35, 0.2]);
});

test('simulateRatings dispatches vp and all modes', () => {
  const sessions = [
    { sessionId: 'vp', participantType: 'VIRTUAL', estimatedPerf: 1500, startTimeSeconds: 1 },
    { sessionId: 'contest', participantType: 'CONTESTANT', estimatedPerf: 1600, startTimeSeconds: 2 }
  ];
  const onlyVp = mle.simulateRatings(sessions, { mode: 'vp' });
  const everything = mle.simulateRatings(sessions, { mode: 'all' });
  const fallback = mle.simulateRatings(sessions);
  assert.deepEqual(onlyVp.map(item => item.sessionId), ['vp']);
  assert.deepEqual(everything.map(item => item.sessionId), ['vp', 'contest']);
  assert.deepEqual(fallback.map(item => item.sessionId), ['vp', 'contest']);
  assert.equal(everything[0].k, 0.35);
  assert.equal(everything[1].k, 0.35);
});

test('createPerformanceResolver resolves cached, gym, official and MLE sources', () => {
  const catalog = [
    { contestId: 100, index: 'A', rating: 1000 },
    { contestId: 100, index: 'B', rating: 1200 },
    { contestId: 100, index: 'C', rating: 1400 }
  ];
  const resolver = mle.createPerformanceResolver({
    problemsByContest: new Map([['100', catalog]])
  });

  const clist = resolver.resolveSync({ sessionId: 's1', contestId: 100, estimatedPerf: 1600, perfSource: 'clist_api', virtualRank: 20 });
  assert.deepEqual(clist, { estimatedPerf: 1600, perfSource: 'clist_api', virtualRank: 20 });

  const gym = resolver.resolveSync({ sessionId: 'g', contestId: 100001, isGym: true, estimatedPerf: 1700, perfSource: 'mle_v1' });
  assert.equal(gym.perfSource, 'official_derived');
  assert.equal(gym.estimatedPerf, 1700);

  const gymNoPerf = resolver.resolveSync({ sessionId: 'g2', contestId: 100001, isGym: true });
  assert.equal(gymNoPerf.perfSource, 'official_derived');
  assert.equal(gymNoPerf.estimatedPerf, undefined);

  const existing = resolver.resolveSync({ sessionId: 's2', contestId: 100, estimatedPerf: 1555, perfSource: 'mle_v1' });
  assert.equal(existing.estimatedPerf, 1555);
  assert.equal(existing.perfSource, 'mle_v1');

  const session = {
    sessionId: 's3',
    contestId: 100,
    durationSeconds: 7200,
    solvedProblems: [
      { problemKey: '100-A', contestId: 100, index: 'A', rating: 1000, relativeTimeSeconds: 0, wrongAttemptsBeforeAc: 0 }
    ]
  };
  const computed = resolver.resolveSync(session);
  const expected = mle.estimatePerformance({ problems: catalog, solvedProblems: session.solvedProblems, durationSeconds: 7200 });
  assert.equal(computed.perfSource, 'mle_v1');
  assert.equal(computed.estimatedPerf, expected.estimatedPerf);
  assert.equal(computed.basePerf, expected.basePerf);
  assert.equal(computed.ratedProblemCount, 3);
  assert.equal(computed.solvedRatedCount, 1);

  const objectResolver = mle.createPerformanceResolver({ problemsByContest: { '100': catalog } });
  const fromObject = objectResolver.resolveSync({ ...session, solvedProblems: session.solvedProblems });
  assert.equal(fromObject.estimatedPerf, expected.estimatedPerf);
  objectResolver.setProblemsByContest({});
  const empty = objectResolver.resolveSync(session);
  assert.equal(empty.perfSource, 'mle_v1');
  assert.equal(empty.estimatedPerf, undefined);
});

test('enrichSessionWithClist uses the async provider and validates results', async () => {
  const noProvider = mle.createPerformanceResolver({});
  assert.equal(await noProvider.enrichSessionWithClist('x'), null);

  let requestedId = null;
  const resolver = mle.createPerformanceResolver({
    clistProvider: async (sessionId) => {
      requestedId = sessionId;
      return { performance: 1800, virtualRank: 321 };
    }
  });
  const enriched = await resolver.enrichSessionWithClist('session-1');
  assert.equal(requestedId, 'session-1');
  assert.deepEqual(enriched, {
    sessionId: 'session-1',
    perfSource: 'clist_api',
    estimatedPerf: 1800,
    virtualRank: 321
  });

  const estimatedResolver = mle.createPerformanceResolver({
    clistProvider: async () => ({ estimatedPerf: 1900 })
  });
  const estimated = await estimatedResolver.enrichSessionWithClist('session-2');
  assert.equal(estimated.estimatedPerf, 1900);
  assert.equal(estimated.virtualRank, undefined);

  const invalidResolver = mle.createPerformanceResolver({
    clistProvider: async () => ({ performance: 'not-a-number' })
  });
  assert.equal(await invalidResolver.enrichSessionWithClist('session-3'), null);

  resolver.setClistProvider(async () => null);
  assert.equal(await resolver.enrichSessionWithClist('session-4'), null);
});
