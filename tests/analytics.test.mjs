import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { processSubmissions, calculateMaxStreak, ANALYTICS_VERSION } = require('../src/analytics.js');

const baseSec = Date.UTC(2024, 0, 15, 2, 0, 0) / 1000;

function submission({
    creationTimeSeconds = baseSec,
    verdict = 'OK',
    contestId = 100,
    index = 'A',
    rating = 800,
    tags = ['greedy'],
    points = 0,
    timeConsumedMillis = 100,
    memoryKB = 1024,
    relativeTimeSeconds = 0,
    passedTestCount = 0,
    programmingLanguage = 'GNU C++17',
    participantType = 'CONTESTANT',
} = {}) {
    return {
        creationTimeSeconds,
        verdict,
        relativeTimeSeconds,
        passedTestCount,
        timeConsumedMillis,
        memoryConsumedBytes: memoryKB * 1024,
        programmingLanguage,
        author: { participantType },
        problem: {
            contestId,
            index,
            name: `${contestId}${index}`,
            rating,
            tags,
            points,
        },
    };
}

function localNoon(year, month, day) {
    return new Date(year, month, day, 12, 0, 0, 0).getTime() / 1000;
}

test('calculateMaxStreak counts consecutive local calendar days of submissions', () => {
    assert.equal(calculateMaxStreak([]), 0);
    assert.equal(calculateMaxStreak([{ creationTimeSeconds: localNoon(2024, 0, 15) }]), 1);

    const daily = [];
    for (let i = 0; i < 65; i++) {
        daily.push({ creationTimeSeconds: localNoon(2024, 0, 1 + i), verdict: i === 0 ? 'WRONG_ANSWER' : 'OK' });
    }
    // Multiple submissions on the same day only count that day once.
    daily.push({ creationTimeSeconds: localNoon(2024, 0, 5) + 3600 });
    assert.equal(calculateMaxStreak(daily), 65);

    const gapped = [
        { creationTimeSeconds: localNoon(2024, 0, 1) },
        { creationTimeSeconds: localNoon(2024, 0, 2) },
        { creationTimeSeconds: localNoon(2024, 0, 4) },
        { creationTimeSeconds: localNoon(2024, 0, 5) },
        { creationTimeSeconds: localNoon(2024, 0, 6) },
    ];
    assert.equal(calculateMaxStreak(gapped), 3);

    // Submissions without a usable timestamp are ignored.
    assert.equal(calculateMaxStreak([{ creationTimeSeconds: 'nope' }, null, {}]), 0);
});

test('processSubmissions reports the longest daily streak in stats', () => {
    const submissions = [];
    for (let i = 0; i < 63; i++) {
        submissions.push(submission({
            creationTimeSeconds: localNoon(2024, 0, 1 + i),
            contestId: 1000 + i,
            index: 'A',
            rating: 800,
            tags: ['math'],
        }));
    }

    const res = processSubmissions(submissions);

    assert.equal(res.stats.maxStreak, 63);
    assert.equal(res.stats.totalSubmissions, 63);
});

test('processSubmissions aggregates all analytics without mutating the input array', () => {
    const s1 = submission({ creationTimeSeconds: baseSec, contestId: 100, index: 'A', rating: 800, tags: ['greedy'], points: 500, timeConsumedMillis: 100, memoryKB: 1024, relativeTimeSeconds: 300, programmingLanguage: 'GNU C++17' });
    const s1Second = submission({ creationTimeSeconds: baseSec + 60, contestId: 100, index: 'A', rating: 800, tags: ['greedy'], points: 500, timeConsumedMillis: 110, memoryKB: 1024, relativeTimeSeconds: 0, programmingLanguage: 'GNU C++17' });
    const s2a = submission({ creationTimeSeconds: baseSec + 120, verdict: 'WRONG_ANSWER', contestId: 200, index: 'B', rating: 1200, tags: ['dp'], points: 1000, relativeTimeSeconds: 0, passedTestCount: 1, programmingLanguage: 'PyPy 3' });
    const s2b = submission({ creationTimeSeconds: baseSec + 180, verdict: 'TIME_LIMIT_EXCEEDED', contestId: 200, index: 'B', rating: 1200, tags: ['dp'], points: 1000, relativeTimeSeconds: 1200, passedTestCount: 2, programmingLanguage: 'PyPy 3' });
    const s2c = submission({ creationTimeSeconds: baseSec + 240, verdict: 'OK', contestId: 200, index: 'B', rating: 1200, tags: ['dp'], points: 1000, timeConsumedMillis: 250, memoryKB: 2048, relativeTimeSeconds: 3600, programmingLanguage: 'PyPy 3' });
    const s3 = submission({ creationTimeSeconds: baseSec + 300, verdict: 'OK', contestId: 300, index: 'C', rating: 1600, tags: ['graphs', 'dp'], points: 1500, timeConsumedMillis: 300, memoryKB: 4096, relativeTimeSeconds: 7200, programmingLanguage: 'GNU C++17' });
    const s4 = submission({ creationTimeSeconds: baseSec + 360, verdict: 'WRONG_ANSWER', contestId: 400, index: 'D', rating: 800, tags: ['math'], points: 0, relativeTimeSeconds: 30000, passedTestCount: 60, programmingLanguage: 'GNU C++17' });

    const input = [s3, s1, s4, s2b, s2a, s2c, s1Second];
    const originalOrder = input.map(item => item.creationTimeSeconds);

    const res = processSubmissions(input);

    assert.equal(ANALYTICS_VERSION, 2);
    assert.equal(res.analyticsVersion, 2);
    assert.deepEqual(input.map(item => item.creationTimeSeconds), originalOrder);

    assert.equal(res.stats.totalSubmissions, 7);
    assert.equal(res.stats.solvedProblems, 3);
    assert.equal(res.stats.totalPoints, 3000);
    assert.equal(res.stats.highestRating, 1600);
    assert.ok(Math.abs(res.stats.acRate - (4 / 7 * 100)) < 1e-9);
    assert.equal(res.stats.maxStreak, 1);

    assert.deepEqual(res.verdicts, { AC: 4, WA: 2, TLE: 1 });
    assert.equal(res.participantType.CONTESTANT, 7);
    assert.deepEqual(res.attempts, { try1: 2, try3_5: 1 });
    assert.deepEqual(res.rating, { 800: 1, 1200: 1, 1600: 1 });
    assert.deepEqual(res.tags, { greedy: 1, dp: 2, graphs: 1 });
    assert.deepEqual(res.lang, { 'GNU C++17': 2, 'PyPy 3': 1 });
    assert.deepEqual(res.unsolved, { '400D': { contestId: 400, problemIndex: 'D' } });
    assert.deepEqual(res.errorDiagnosis, { test1_2: 1, test3_10: 1, test50plus: 1 });
    assert.deepEqual(res.speedAnalysis, { '0-10min': 1, '10-30min': 1, '30-60min': 1, '1-2h': 1, '>4h': 1 });
    assert.equal(res.timeOfDay.reduce((sum, count) => sum + count, 0), 7);
    assert.equal(res.timeOfDay.length, 24);

    const d = new Date(baseSec * 1000);
    const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    assert.deepEqual(res.timeline, { [monthStr]: 7 });

    assert.deepEqual(res.performance, [
        [100, 800, '100A'],
        [250, 1200, '200B'],
        [300, 1600, '300C'],
    ]);
    // Memory points keep raw byte values; charts format them as KB/MiB.
    assert.deepEqual(res.memoryPerformance, [
        [1024 * 1024, 800, '100A'],
        [2048 * 1024, 1200, '200B'],
        [4096 * 1024, 1600, '300C'],
    ]);
    assert.deepEqual(res.movingAverage.map(item => item[1]), [800, 1000, 1200]);
    assert.deepEqual(res.tagAttemptsAvg, { dp: 3 });
    assert.deepEqual(res.tagStats, {
        dp: { solved: 1, tries: 3, avg: 3 },
    });
    assert.deepEqual(res.langDifficulty, { 'GNU C++17': 1200, 'PyPy 3': 1200 });
});

test('processSubmissions does not treat pending submissions as wrong', () => {
    const testingOnly = submission({ creationTimeSeconds: baseSec, contestId: 500, index: 'A', verdict: 'TESTING' });
    const queuedOnly = submission({ creationTimeSeconds: baseSec + 1, contestId: 501, index: 'A', verdict: 'IN_QUEUE' });
    const noVerdict = submission({ creationTimeSeconds: baseSec + 2, contestId: 502, index: 'A' });
    delete noVerdict.verdict;
    const pendingThenOK = submission({ creationTimeSeconds: baseSec + 3, contestId: 600, index: 'B', verdict: 'TESTING' });
    const okAfterPending = submission({ creationTimeSeconds: baseSec + 4, contestId: 600, index: 'B' });
    const wrongThenPending = submission({ creationTimeSeconds: baseSec + 5, contestId: 700, index: 'C', verdict: 'WRONG_ANSWER' });
    const pendingAfterWrong = submission({ creationTimeSeconds: baseSec + 6, contestId: 700, index: 'C', verdict: 'TESTING' });
    const okAfterWrong = submission({ creationTimeSeconds: baseSec + 7, contestId: 700, index: 'C' });

    const res = processSubmissions([
        testingOnly,
        queuedOnly,
        noVerdict,
        pendingThenOK,
        okAfterPending,
        wrongThenPending,
        pendingAfterWrong,
        okAfterWrong,
    ]);

    assert.equal(res.stats.totalSubmissions, 8);
    assert.equal(res.stats.solvedProblems, 2);
    assert.ok(Math.abs(res.stats.acRate - 25) < 1e-9);
    assert.deepEqual(res.unsolved, {});
    assert.deepEqual(res.attempts, { try1: 1, try2: 1 });
    assert.deepEqual(res.verdicts, { TESTING: 3, IN_QUEUE: 1, AC: 2, WA: 1 });
    assert.deepEqual(res.rating, { 800: 2 });
    assert.deepEqual(res.tags, { greedy: 2 });
});
test('processSubmissions ignores submissions without a valid problem', () => {
    const res = processSubmissions([
        { creationTimeSeconds: baseSec, verdict: 'OK', problem: {} },
        { creationTimeSeconds: baseSec + 1, verdict: 'OK' },
    ]);

    assert.equal(res.stats.totalSubmissions, 0);
    assert.equal(res.stats.solvedProblems, 0);
    assert.equal(res.stats.acRate, 0);
    assert.deepEqual(res.verdicts, {});
    assert.deepEqual(res.unsolved, {});
});

test('movingAverage uses a rolling 20-solved window', () => {
    const submissions = [];
    for (let i = 0; i < 21; i++) {
        submissions.push(submission({
            creationTimeSeconds: baseSec + i * 60,
            contestId: 1000 + i,
            index: 'A',
            rating: 1000 + i * 10,
            tags: [],
            timeConsumedMillis: 10,
            memoryKB: 512,
        }));
    }

    const res = processSubmissions(submissions);

    assert.equal(res.movingAverage.length, 21);
    assert.equal(res.movingAverage[0][1], 1000);
    assert.equal(res.movingAverage[19][1], 1095);
    assert.equal(res.movingAverage[20][1], 1105);
});
