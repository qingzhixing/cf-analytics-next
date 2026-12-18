import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const cache = require('../src/cache.js');

const rawSubmission = {
    id: 1001,
    creationTimeSeconds: 1700000000,
    verdict: 'OK',
    relativeTimeSeconds: 300,
    passedTestCount: 10,
    timeConsumedMillis: 120,
    memoryConsumedBytes: 2048,
    programmingLanguage: 'GNU C++17',
    author: { participantType: 'CONTESTANT', members: [{ handle: 'tourist' }], ghost: false },
    problem: {
        contestId: 100,
        index: 'A',
        name: 'Test Problem',
        rating: 800,
        tags: ['greedy', 'math'],
        points: 500,
        type: 'PROGRAMMING',
    },
    teamId: 42,
};

test('normalizeSubmission keeps only analysis fields used by the dashboard', () => {
    const normalized = cache.normalizeSubmission(rawSubmission);

    assert.deepEqual(normalized, {
        id: 1001,
        creationTimeSeconds: 1700000000,
        verdict: 'OK',
        relativeTimeSeconds: 300,
        passedTestCount: 10,
        timeConsumedMillis: 120,
        memoryConsumedBytes: 2048,
        programmingLanguage: 'GNU C++17',
        author: { participantType: 'CONTESTANT' },
        problem: {
            contestId: 100,
            index: 'A',
            name: 'Test Problem',
            rating: 800,
            points: 500,
            tags: ['greedy', 'math'],
        },
    });
    assert.notEqual(normalized.problem.tags, rawSubmission.problem.tags);

    assert.equal(cache.normalizeSubmission(null), null);
    assert.equal(cache.normalizeSubmission({ id: 1 }), null);
    assert.deepEqual(cache.normalizeSubmissions('nope'), []);
    assert.deepEqual(cache.normalizeSubmissions([null, {}, rawSubmission]).length, 1);
});

test('normalizeHandle trims and lowercases profile handles', () => {
    assert.equal(cache.normalizeHandle(' Tourist '), 'tourist');
    assert.equal(cache.normalizeHandle(''), '');
    assert.equal(cache.normalizeHandle(null), '');
    assert.equal(cache.normalizeHandle(42), '');
});

test('mergeSubmissions deduplicates by id and lets newer copies win', () => {
    const cached = [
        { ...rawSubmission, id: 1, verdict: 'WRONG_ANSWER' },
        { ...rawSubmission, id: 2, verdict: 'OK' },
    ];
    const incoming = [
        { ...rawSubmission, id: 1, verdict: 'OK' },
        { ...rawSubmission, id: 3, verdict: 'OK' },
    ];

    const merged = cache.mergeSubmissions(cached, incoming);

    assert.deepEqual(merged.map(sub => sub.id), [1, 2, 3]);
    assert.equal(merged[0].verdict, 'OK');
    assert.equal(merged.length, 3);
});

test('mergeSubmissions sorts by creation time and id and deduplicates fallback keys', () => {
    const withoutIds = [
        { ...rawSubmission, id: undefined, creationTimeSeconds: 2000, verdict: 'OK' },
        { ...rawSubmission, id: undefined, creationTimeSeconds: 1000, verdict: 'WRONG_ANSWER' },
        { ...rawSubmission, id: undefined, creationTimeSeconds: 1000, verdict: 'OK' },
    ];

    const merged = cache.mergeSubmissions([], withoutIds);

    assert.equal(merged.length, 2);
    assert.deepEqual(merged.map(sub => sub.verdict), ['OK', 'OK']);
    assert.deepEqual(merged.map(sub => sub.creationTimeSeconds), [1000, 2000]);
});

test('latestSubmissionId returns the highest numeric submission id', () => {
    assert.equal(cache.latestSubmissionId([{ id: 5 }, { id: 42 }, { id: 17 }]), 42);
    assert.equal(cache.latestSubmissionId([{ id: '9' }, { id: 10 }]), 10);
    assert.equal(cache.latestSubmissionId([{}, { id: null }, { id: 'nope' }]), null);
    assert.equal(cache.latestSubmissionId(null), null);
});

test('isSameSubmission compares normalized content so extra API fields do not count as a change', () => {
    assert.equal(cache.isSameSubmission(rawSubmission, { ...rawSubmission, author: { participantType: 'CONTESTANT' } }), true);
    assert.equal(cache.isSameSubmission(rawSubmission, { ...rawSubmission, verdict: 'WRONG_ANSWER' }), false);
    assert.equal(cache.isSameSubmission(rawSubmission, null), false);
});

test('normalizeRating keeps history fields and normalizeRatings sorts by update time', () => {
    const normalized = cache.normalizeRating({
        contestId: 2000,
        contestName: 'Round 2000',
        rank: 10,
        oldRating: 1500,
        newRating: 1510,
        ratingUpdateTimeSeconds: 1700000000,
        extra: 'ignored',
    });
    assert.deepEqual(normalized, {
        contestId: 2000,
        contestName: 'Round 2000',
        rank: 10,
        oldRating: 1500,
        newRating: 1510,
        ratingUpdateTimeSeconds: 1700000000,
    });
    assert.equal(cache.normalizeRating(null), null);
    assert.equal(cache.normalizeRating({ contestId: 'bad' }), null);

    const ratings = cache.normalizeRatings([
        { contestId: 2, ratingUpdateTimeSeconds: 200 },
        { contestId: 1, ratingUpdateTimeSeconds: 100 },
        null,
    ]);
    assert.deepEqual(ratings.map(item => item.contestId), [1, 2]);
    assert.deepEqual(cache.normalizeRatings('nope'), []);
});

test('normalizeSubmission preserves participant start time when present', () => {
    const normalized = cache.normalizeSubmission({
        ...rawSubmission,
        author: { participantType: 'VIRTUAL', startTimeSeconds: 1699999999, members: [] },
    });
    assert.deepEqual(normalized.author, { participantType: 'VIRTUAL', startTimeSeconds: 1699999999 });
});

test('dataset cache helpers are exported', () => {
    assert.equal(cache.DATASET_STORE_NAME, 'datasets');
    assert.equal(typeof cache.getDataset, 'function');
    assert.equal(typeof cache.putDataset, 'function');
});

test('manifest loads cache.js after analytics helpers and before content.js', () => {
    const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
    const scripts = manifest.content_scripts[0].js;
    assert.ok(scripts.includes('src/cache.js'));
    assert.ok(scripts.indexOf('src/cache.js') < scripts.indexOf('content.js'));
    const cacheIndex = scripts.indexOf('src/cache.js');
    for (const moduleFile of ['src/periods.js', 'src/mle.js', 'src/contest.js']) {
        const index = scripts.indexOf(moduleFile);
        assert.ok(index > cacheIndex && index < scripts.indexOf('content.js'), moduleFile + ' must load after cache.js and before content.js');
    }
    assert.equal(cache.CACHE_SCHEMA_VERSION, 2);
    assert.equal(cache.DB_NAME, 'cf-analytics-next-cache');
    assert.equal(cache.MAX_PROFILES, 5);
});
