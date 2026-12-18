import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contest = require('../src/contest.js');
const mle = require('../src/mle.js');

function localSeconds(year, monthIndex, day, hour = 12) {
  return Math.floor(new Date(year, monthIndex, day, hour, 0, 0, 0).getTime() / 1000);
}

function makeSubmission(options = {}) {
  const author = { participantType: options.participantType || 'CONTESTANT' };
  if (options.startTimeSeconds !== undefined) author.startTimeSeconds = options.startTimeSeconds;
  const problem = {
    contestId: options.contestId !== undefined ? options.contestId : 100,
    index: options.index || 'A',
    name: options.name || ('Problem ' + (options.index || 'A')),
    tags: options.tags || ['math']
  };
  if (options.rating !== undefined) problem.rating = options.rating;
  return {
    id: options.id || 1,
    creationTimeSeconds: options.creationTimeSeconds || 0,
    verdict: options.verdict || 'OK',
    relativeTimeSeconds: options.relativeTimeSeconds,
    author,
    problem
  };
}

test('exports live types, default duration and helpers', () => {
  assert.deepEqual(contest.LIVE_TYPES, ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL']);
  assert.equal(contest.DEFAULT_DURATION, 7200);
  assert.equal(contest.getProblemKey({ contestId: 100, index: 'A' }), '100-A');
  assert.equal(contest.getProblemKey({ name: 'Named' }), 'Named');
});

test('buildContestSessions merges live submissions, ratings, practice upsolves and MLE simulation', () => {
  const contestStart = localSeconds(2026, 0, 10);
  const contestEnd = contestStart + 7200;
  const rating200Update = localSeconds(2026, 2, 1) + 3600;
  const contestsById = {
    '100': { id: 100, name: 'Codeforces Round 100', durationSeconds: 7200, startTimeSeconds: contestStart },
    '200': { id: 200, name: 'Round 200', durationSeconds: 3600 }
  };
  const catalog = [
    { contestId: 100, index: 'A', name: 'Problem A', rating: 800, tags: ['math'] },
    { contestId: 100, index: 'B', name: 'Problem B', rating: 1200, tags: ['dp'] },
    { contestId: 100, index: 'C', name: 'Problem C', rating: 1500, tags: ['graph'] },
    { contestId: 100, index: 'D', name: 'Problem D', rating: 2000, tags: ['tree'] }
  ];
  const problemsByContest = { '100': catalog };
  const live = (id, index, name, rating, creation, verdict, relative) => makeSubmission({
    id,
    contestId: 100,
    index,
    name,
    rating,
    creationTimeSeconds: creation,
    verdict,
    relativeTimeSeconds: relative,
    participantType: 'CONTESTANT',
    startTimeSeconds: contestStart
  });
  const submissions = [
    live(1, 'A', 'Problem A', 800, contestStart + 100, 'WRONG_ANSWER', 100),
    live(2, 'A', 'Problem A', 800, contestStart + 200, 'OK', 200),
    live(3, 'B', 'Problem B', 1200, contestStart + 300, 'OK', 300),
    live(4, 'A', 'Problem A', 800, contestStart + 400, 'OK', 400),
    live(5, 'C', 'Problem C', 1500, contestStart + 500, 'WRONG_ANSWER', 500),
    makeSubmission({
      id: 6,
      contestId: 100,
      index: 'C',
      name: 'Problem C',
      rating: 1500,
      creationTimeSeconds: contestEnd + 1000,
      verdict: 'WRONG_ANSWER',
      participantType: 'PRACTICE'
    }),
    makeSubmission({
      id: 7,
      contestId: 100,
      index: 'C',
      name: 'Problem C',
      rating: 1500,
      creationTimeSeconds: contestEnd + 86400,
      verdict: 'OK',
      participantType: 'PRACTICE'
    })
  ];
  const ratings = [
    {
      contestId: 100,
      contestName: 'Old Name',
      rank: 42,
      oldRating: 1200,
      newRating: 1300,
      ratingUpdateTimeSeconds: contestEnd
    },
    {
      contestId: 200,
      rank: 7,
      oldRating: 1300,
      newRating: 1400,
      ratingUpdateTimeSeconds: rating200Update
    }
  ];

  const sessions = contest.buildContestSessions({
    submissions,
    ratings,
    contestsById,
    problemsByContest,
    defaultDurationSeconds: 7200
  });

  assert.equal(sessions.length, 2);
  const s100 = sessions.find(session => session.contestId === 100);
  const s200 = sessions.find(session => session.contestId === 200);
  assert.ok(s100 && s200);

  assert.equal(s100.sessionId, '100_CONTESTANT_' + contestStart);
  assert.equal(s100.contestName, 'Codeforces Round 100');
  assert.equal(s100.participantType, 'CONTESTANT');
  assert.equal(s100.isRatedOfficial, true);
  assert.equal(s100.isGym, false);
  assert.equal(s100.startTimeSeconds, contestStart);
  assert.equal(s100.durationSeconds, 7200);
  assert.equal(s100.oldRating, 1200);
  assert.equal(s100.newRating, 1300);
  assert.equal(s100.officialRank, 42);
  assert.equal(s100.totalLiveSubmissions, 5);
  assert.equal(s100.perfSource, 'mle_v1');
  assert.equal(s100.maxSolvedRating, 1200);
  assert.equal(s100.top2AvgRating, 1000);
  assert.equal(s100.simulatedRatingAfter, 1300);
  assert.equal(s100.solvedProblems.length, 2);
  assert.deepEqual(s100.solvedProblems.map(item => item.problemKey), ['100-A', '100-B']);
  assert.equal(s100.solvedProblems[0].wrongAttemptsBeforeAc, 1);
  assert.equal(s100.solvedProblems[0].relativeTimeSeconds, 200);
  assert.equal(s100.solvedProblems[1].wrongAttemptsBeforeAc, 0);

  const expectedPerf = mle.estimatePerformance({
    problems: catalog,
    solvedProblems: s100.solvedProblems,
    durationSeconds: 7200
  });
  assert.equal(s100.estimatedPerf, expectedPerf.estimatedPerf);
  assert.equal(typeof s100.estimatedPerf, 'number');

  assert.equal(s100.upsolvedProblems.length, 1);
  assert.equal(s100.upsolvedProblems[0].problemKey, '100-C');
  assert.equal(s100.upsolvedProblems[0].wrongAttemptsBeforeAc, 1);
  assert.equal(s100.upsolvedProblems[0].firstAcTimeSeconds, contestEnd + 86400);
  assert.equal(s100.upsolvedProblems[0].rating, 1500);
  assert.equal(s100.upsolvedProblems[0].relativeTimeSeconds, undefined);

  assert.equal(s200.sessionId, '200_CONTESTANT_' + (rating200Update - 3600));
  assert.equal(s200.contestName, 'Round 200');
  assert.equal(s200.participantType, 'CONTESTANT');
  assert.equal(s200.isRatedOfficial, true);
  assert.equal(s200.startTimeSeconds, rating200Update - 3600);
  assert.equal(s200.durationSeconds, 3600);
  assert.equal(s200.oldRating, 1300);
  assert.equal(s200.newRating, 1400);
  assert.equal(s200.officialRank, 7);
  assert.equal(s200.totalLiveSubmissions, 0);
  assert.deepEqual(s200.solvedProblems, []);
  assert.deepEqual(s200.upsolvedProblems, []);
  assert.equal(s200.estimatedPerf, undefined);
  assert.equal(s200.perfSource, 'mle_v1');
  assert.equal(s200.simulatedRatingAfter, 1400);
});

test('buildContestSessions splits VIRTUAL runs by startTimeSeconds and skips MLE for gyms', () => {
  const submissions = [
    makeSubmission({ id: 1, contestId: 400, index: 'A', name: 'A', rating: 1000, creationTimeSeconds: 500100, relativeTimeSeconds: 100, verdict: 'OK', participantType: 'VIRTUAL', startTimeSeconds: 500000 }),
    makeSubmission({ id: 2, contestId: 400, index: 'B', name: 'B', rating: 1200, creationTimeSeconds: 600100, relativeTimeSeconds: 100, verdict: 'OK', participantType: 'VIRTUAL', startTimeSeconds: 600000 }),
    makeSubmission({ id: 3, contestId: 100000, index: 'A', name: 'Gym A', rating: 1400, creationTimeSeconds: 700100, relativeTimeSeconds: 100, verdict: 'OK', participantType: 'CONTESTANT', startTimeSeconds: 700000 })
  ];
  const sessions = contest.buildContestSessions({ submissions, ratings: [] });
  assert.equal(sessions.length, 3);
  assert.deepEqual(sessions.map(session => session.sessionId), ['400_VIRTUAL_500000', '400_VIRTUAL_600000', '100000_CONTESTANT_700000']);

  const firstVp = sessions[0];
  const secondVp = sessions[1];
  const gym = sessions[2];
  assert.equal(firstVp.participantType, 'VIRTUAL');
  assert.equal(firstVp.isGym, false);
  assert.equal(firstVp.solvedProblems.length, 1);
  assert.equal(firstVp.solvedProblems[0].problemKey, '400-A');
  assert.equal(firstVp.estimatedPerf, undefined);
  assert.equal(secondVp.solvedProblems.length, 1);
  assert.equal(secondVp.solvedProblems[0].problemKey, '400-B');
  assert.equal(secondVp.estimatedPerf, undefined);

  assert.equal(gym.isGym, true);
  assert.equal(gym.perfSource, 'official_derived');
  assert.equal('estimatedPerf' in gym, false);

  assert.deepEqual(contest.filterSessionsByMode(sessions, 'vp').map(session => session.sessionId), ['400_VIRTUAL_500000', '400_VIRTUAL_600000']);
  assert.deepEqual(contest.filterSessionsByMode(sessions, 'contest').map(session => session.sessionId), ['100000_CONTESTANT_700000']);
  assert.equal(contest.filterSessionsByMode(sessions, 'all').length, 3);
  assert.equal(contest.filterSessionsByMode(sessions, undefined).length, 3);
});

test('buildContestSessions keeps OUT_OF_COMPETITION ratings unanchored and creates default 0-AC sessions', () => {
  const submissions = [
    makeSubmission({
      id: 1,
      contestId: 300,
      index: 'A',
      name: 'A',
      rating: 1000,
      creationTimeSeconds: 800100,
      relativeTimeSeconds: 100,
      verdict: 'OK',
      participantType: 'OUT_OF_COMPETITION',
      startTimeSeconds: 800000
    })
  ];
  const ratings = [
    {
      contestId: 300,
      rank: 99,
      oldRating: 1500,
      newRating: 1550,
      ratingUpdateTimeSeconds: 800000 + 7200
    },
    {
      contestId: 301,
      rank: 5,
      oldRating: 1550,
      newRating: 1600,
      ratingUpdateTimeSeconds: 900000
    }
  ];
  const contestsById = { '300': { id: 300, name: 'Round 300', durationSeconds: 7200 } };
  const sessions = contest.buildContestSessions({ submissions, ratings, contestsById });
  assert.equal(sessions.length, 2);
  const out = sessions.find(session => session.contestId === 300);
  const zeroAc = sessions.find(session => session.contestId === 301);
  assert.ok(out && zeroAc);

  assert.equal(out.participantType, 'OUT_OF_COMPETITION');
  assert.equal(out.contestName, 'Round 300');
  assert.equal(out.isRatedOfficial, false);
  assert.equal(out.oldRating, 1500);
  assert.equal(out.newRating, 1550);
  assert.equal(out.officialRank, 99);
  assert.equal(out.estimatedPerf, undefined);
  assert.equal(out.simulatedRatingAfter, 1200);
  assert.equal(out.solvedProblems[0].relativeTimeSeconds, 100);

  assert.equal(zeroAc.sessionId, '301_CONTESTANT_892800');
  assert.equal(zeroAc.contestName, 'Contest 301');
  assert.equal(zeroAc.isRatedOfficial, true);
  assert.equal(zeroAc.startTimeSeconds, 892800);
  assert.equal(zeroAc.durationSeconds, 7200);
  assert.deepEqual(zeroAc.solvedProblems, []);
  assert.equal(zeroAc.oldRating, 1550);
  assert.equal(zeroAc.newRating, 1600);
  assert.equal(zeroAc.officialRank, 5);
  assert.equal(zeroAc.simulatedRatingAfter, 1600);
  assert.ok(sessions[0].contestId === 300 && sessions[1].contestId === 301);
});

test('buildContestSessions derives relative time from author.startTimeSeconds when needed', () => {
  const submissions = [
    makeSubmission({ id: 1, contestId: 500, index: 'A', name: 'A', rating: 1000, creationTimeSeconds: 950500, relativeTimeSeconds: 2147483647, verdict: 'OK', participantType: 'CONTESTANT', startTimeSeconds: 950000 }),
    makeSubmission({ id: 2, contestId: 500, index: 'B', name: 'B', rating: 1100, creationTimeSeconds: 951000, relativeTimeSeconds: 50, verdict: 'OK', participantType: 'CONTESTANT', startTimeSeconds: 950000 }),
    makeSubmission({ id: 3, contestId: 501, index: 'A', name: 'A', rating: 1200, creationTimeSeconds: 30, relativeTimeSeconds: 2147483647, verdict: 'OK', participantType: 'VIRTUAL' })
  ];
  const sessions = contest.buildContestSessions({ submissions, ratings: [] });
  assert.equal(sessions.length, 2);
  const s500 = sessions.find(session => session.contestId === 500);
  const s501 = sessions.find(session => session.contestId === 501);
  assert.ok(s500 && s501);
  const problemA = s500.solvedProblems.find(item => item.index === 'A');
  const problemB = s500.solvedProblems.find(item => item.index === 'B');
  assert.equal(problemA.relativeTimeSeconds, 500);
  assert.equal(problemB.relativeTimeSeconds, 50);
  assert.equal(s501.solvedProblems[0].relativeTimeSeconds, undefined);
});

test('buildContestAbilityBuckets aggregates tiers, one-shot rate, penalties and mode filters', () => {
  const jan10 = localSeconds(2026, 0, 10);
  const jan20 = localSeconds(2026, 0, 20);
  const jan21 = localSeconds(2026, 0, 21);
  const mar5 = localSeconds(2026, 2, 5);
  const now = localSeconds(2026, 0, 15);
  const sessions = [
    {
      sessionId: 's1',
      startTimeSeconds: jan10,
      participantType: 'CONTESTANT',
      isGym: false,
      top2AvgRating: 1000,
      solvedProblems: [
        { rating: 800, relativeTimeSeconds: 600, wrongAttemptsBeforeAc: 0 },
        { rating: 1200, relativeTimeSeconds: 1200, wrongAttemptsBeforeAc: 2 }
      ],
      upsolvedProblems: [{}, {}]
    },
    {
      sessionId: 's2',
      startTimeSeconds: jan20,
      participantType: 'VIRTUAL',
      isGym: false,
      top2AvgRating: 1500,
      solvedProblems: [
        { rating: 1500, relativeTimeSeconds: 1800, wrongAttemptsBeforeAc: 1 }
      ],
      upsolvedProblems: []
    },
    {
      sessionId: 's3',
      startTimeSeconds: jan21,
      participantType: 'CONTESTANT',
      isGym: true,
      top2AvgRating: 2000,
      solvedProblems: [
        { rating: 2000, relativeTimeSeconds: 10, wrongAttemptsBeforeAc: 0 }
      ],
      upsolvedProblems: []
    },
    {
      sessionId: 's4',
      startTimeSeconds: mar5,
      participantType: 'CONTESTANT',
      isGym: false,
      top2AvgRating: 2000,
      solvedProblems: [
        { rating: 2000, relativeTimeSeconds: 3600, wrongAttemptsBeforeAc: 0 }
      ],
      upsolvedProblems: [{}]
    }
  ];

  const all = contest.buildContestAbilityBuckets(sessions, { granularity: 'month', mode: 'all', nowSeconds: now });
  assert.equal(all.length, 2);
  const jan = all[0];
  const mar = all[1];

  assert.equal(jan.bucketKey, '2026-01');
  assert.equal(jan.label, '2026-01');
  assert.equal(jan.startSeconds, new Date(2026, 0, 1, 0, 0, 0, 0).getTime() / 1000);
  assert.equal(jan.endSeconds, new Date(2026, 1, 1, 0, 0, 0, 0).getTime() / 1000);
  assert.equal(jan.isCurrentPeriod, true);
  assert.equal(jan.hasGapBefore, false);
  assert.equal(jan.sessionCount, 2);
  assert.equal(jan.liveSolvedCount, 3);
  assert.equal(jan.upsolveCount, 2);
  assert.equal(jan.maxSolvedRating, 1500);
  assert.equal(jan.top2AvgRating, 1250);
  assert.deepEqual(jan.solveTimeByTier, {
    '<=1100': 10,
    '1200-1499': 20,
    '1500-1799': 30,
    '>=1800': undefined
  });
  assert.equal(jan.oneShotRate, 33.3);
  assert.equal(jan.avgPenaltyAttempts, 1);

  assert.equal(mar.bucketKey, '2026-03');
  assert.equal(mar.isCurrentPeriod, false);
  assert.equal(mar.hasGapBefore, true);
  assert.equal(mar.sessionCount, 1);
  assert.equal(mar.liveSolvedCount, 1);
  assert.equal(mar.upsolveCount, 1);
  assert.equal(mar.maxSolvedRating, 2000);
  assert.equal(mar.top2AvgRating, 2000);
  assert.deepEqual(mar.solveTimeByTier, {
    '<=1100': undefined,
    '1200-1499': undefined,
    '1500-1799': undefined,
    '>=1800': 60
  });
  assert.equal(mar.oneShotRate, 100);
  assert.equal(mar.avgPenaltyAttempts, 0);

  const vp = contest.buildContestAbilityBuckets(sessions, { granularity: 'month', mode: 'vp', nowSeconds: now });
  assert.equal(vp.length, 1);
  assert.equal(vp[0].sessionCount, 1);
  assert.equal(vp[0].liveSolvedCount, 1);
  assert.equal(vp[0].upsolveCount, 0);
  assert.equal(vp[0].maxSolvedRating, 1500);
  assert.equal(vp[0].top2AvgRating, 1500);
  assert.deepEqual(vp[0].solveTimeByTier, {
    '<=1100': undefined,
    '1200-1499': undefined,
    '1500-1799': 30,
    '>=1800': undefined
  });
  assert.equal(vp[0].oneShotRate, 0);
  assert.equal(vp[0].avgPenaltyAttempts, 1);

  const ratedOnly = contest.buildContestAbilityBuckets(sessions, { granularity: 'month', mode: 'contest', nowSeconds: now });
  assert.equal(ratedOnly.length, 2);
  assert.equal(ratedOnly[0].sessionCount, 1);
  assert.equal(ratedOnly[0].liveSolvedCount, 2);
  assert.equal(ratedOnly[0].upsolveCount, 2);
  assert.equal(ratedOnly[0].maxSolvedRating, 1200);
  assert.equal(ratedOnly[0].top2AvgRating, 1000);
  assert.deepEqual(ratedOnly[0].solveTimeByTier, {
    '<=1100': 10,
    '1200-1499': 20,
    '1500-1799': undefined,
    '>=1800': undefined
  });
  assert.equal(ratedOnly[0].oneShotRate, 50);
  assert.equal(ratedOnly[0].avgPenaltyAttempts, 1);
  assert.equal(ratedOnly[1].sessionCount, 1);
  assert.equal(ratedOnly[1].liveSolvedCount, 1);
  assert.equal(ratedOnly[1].upsolveCount, 1);
});
