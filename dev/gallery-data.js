(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFGalleryData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const MAX_RELATIVE_TIME = 2147483647;
    const DURATION = 7200;
    const TAGS = [
        'implementation', 'math', 'greedy', 'dp', 'graphs', 'trees', 'strings',
        'binary search', 'data structures', 'number theory', 'geometry',
        'combinatorics', 'sortings', 'two pointers'
    ];
    const LANGUAGES = ['C++20', 'Python 3', 'Java 21', 'C# 12', 'Rust 1.75'];
    const RATING_BUCKETS = [
        [800, 6], [900, 12], [1000, 20], [1100, 28], [1200, 36], [1300, 44],
        [1400, 52], [1500, 50], [1600, 44], [1700, 38], [1800, 30], [1900, 22],
        [2000, 12], [2100, 8], [2200, 4], [2400, 2]
    ];
    const CONTESTS = [
        { id: 2001, daysAgo: 2, hour: 1, ratingDelta: 18 },
        { id: 2002, daysAgo: 9, hour: 5, ratingDelta: -12 },
        { id: 2003, daysAgo: 16, hour: 9, ratingDelta: 24 },
        { id: 2004, daysAgo: 30, hour: 13, ratingDelta: 8 },
        { id: 2005, daysAgo: 44, hour: 17, ratingDelta: 31 },
        { id: 2006, daysAgo: 58, hour: 21, ratingDelta: -20 },
        { id: 2007, daysAgo: 72, hour: 3, ratingDelta: 15 },
        { id: 2008, daysAgo: 86, hour: 15, ratingDelta: 26 }
    ];
    const EXTRA_VERDICTS = [
        'MEMORY_LIMIT_EXCEEDED', 'COMPILATION_ERROR', 'RUNTIME_ERROR', 'PARTIAL',
        'FAILED', 'SECURITY_VIOLATED', 'CRASHED', 'IDLENESS_LIMIT_EXCEEDED'
    ];

    function buildGalleryData(referenceSeconds) {
        const parsed = Number(referenceSeconds);
        const now = Number.isFinite(parsed) ? Math.floor(parsed) : Math.floor(Date.now() / 1000);
        const dayStart = Math.floor(now / 86400) * 86400;
        let submissionId = 0;
        let problemNumber = 0;
        const submissions = [];
        const problemsByContest = {};
        const contests = [];
        const ratings = [];
        let currentRating = 1500;

        CONTESTS.forEach(function (config, index) {
            const start = dayStart - config.daysAgo * 86400 + config.hour * 3600;
            const name = 'Gallery Round ' + (index + 1);
            contests.push({
                id: config.id,
                name: name,
                durationSeconds: DURATION,
                startTimeSeconds: start
            });
            const oldRating = currentRating;
            currentRating += config.ratingDelta;
            ratings.push({
                contestId: config.id,
                contestName: name,
                rank: 1200 - index * 97,
                oldRating: oldRating,
                newRating: currentRating,
                ratingUpdateTimeSeconds: start + DURATION
            });
        });

        function addSubmission(contest, creationTimeSeconds, relativeTimeSeconds, verdict, passedTestCount, problem, participantType, language) {
            submissionId += 1;
            submissions.push({
                id: submissionId,
                creationTimeSeconds: creationTimeSeconds,
                relativeTimeSeconds: relativeTimeSeconds,
                verdict: verdict,
                passedTestCount: passedTestCount,
                timeConsumedMillis: verdict === 'OK' ? 60000 + (submissionId * 7919) % 5400000 : 0,
                memoryConsumedBytes: verdict === 'OK' ? (256 + (submissionId * 37) % 512) * 1024 : 0,
                programmingLanguage: language,
                author: {
                    participantType: participantType,
                    startTimeSeconds: contest.startTimeSeconds,
                    members: []
                },
                problem: {
                    contestId: contest.id,
                    index: problem.index,
                    name: problem.name,
                    rating: problem.rating,
                    points: problem.points,
                    tags: problem.tags.slice()
                }
            });
        }

        const byContest = CONTESTS.map(function () { return []; });
        let definitionIndex = 0;
        RATING_BUCKETS.forEach(function (bucket) {
            for (let count = 0; count < bucket[1]; count += 1) {
                byContest[definitionIndex % CONTESTS.length].push({
                    rating: bucket[0],
                    tags: [TAGS[definitionIndex % TAGS.length], TAGS[(definitionIndex + 5) % TAGS.length]],
                    language: LANGUAGES[definitionIndex % LANGUAGES.length]
                });
                definitionIndex += 1;
            }
        });

        const solvedProblemsByContest = [];
        byContest.forEach(function (problemDefs, contestIndex) {
            const contest = contests[contestIndex];
            const start = contest.startTimeSeconds;
            const fullProblems = [];
            problemsByContest[contest.id] = [];
            problemDefs.forEach(function (def, ordinal) {
                problemNumber += 1;
                const tries = problemNumber % 10 === 0 ? 7 : (problemNumber % 4 === 0 ? 3 : (problemNumber % 2 === 0 ? 2 : 1));
                const fullProblem = {
                    contestId: contest.id,
                    index: 'P' + (ordinal + 1),
                    name: 'Gallery Problem ' + problemNumber,
                    rating: def.rating,
                    points: Math.max(500, def.rating),
                    tags: def.tags
                };
                fullProblems.push(fullProblem);
                problemsByContest[contest.id].push({
                    contestId: fullProblem.contestId,
                    index: fullProblem.index,
                    name: fullProblem.name,
                    rating: fullProblem.rating
                });
                const base = 60 + Math.floor(ordinal * (DURATION - 300) / problemDefs.length);
                for (let attempt = 0; attempt < tries - 1; attempt += 1) {
                    const verdict = attempt % 2 === 0 ? 'WRONG_ANSWER' : 'TIME_LIMIT_EXCEEDED';
                    const passed = [1, 5, 20, 60][attempt % 4];
                    const relative = base + attempt * 15;
                    addSubmission(contest, start + relative, relative, verdict, passed, fullProblem, 'CONTESTANT', def.language);
                }
                const finalRelative = base + (tries - 1) * 15;
                addSubmission(contest, start + finalRelative, finalRelative, 'OK', 0, fullProblem, 'CONTESTANT', def.language);
            });
            solvedProblemsByContest.push(fullProblems);
        });

        const optionalContest = contests[0];
        ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'].forEach(function (index, offset) {
            const fullProblem = {
                contestId: optionalContest.id,
                index: index,
                name: 'Gallery Unsolved ' + (offset + 1),
                rating: 1300 + offset * 150,
                points: 1300 + offset * 150,
                tags: [TAGS[offset % TAGS.length], TAGS[(offset + 3) % TAGS.length]]
            };
            problemsByContest[optionalContest.id].push({
                contestId: fullProblem.contestId,
                index: fullProblem.index,
                name: fullProblem.name,
                rating: fullProblem.rating
            });
            addSubmission(optionalContest, optionalContest.startTimeSeconds + 6400 + offset * 80, 6400 + offset * 80, 'WRONG_ANSWER', 20, fullProblem, 'CONTESTANT', 'C++20');
            addSubmission(optionalContest, optionalContest.startTimeSeconds + 6410 + offset * 80, 6410 + offset * 80, 'TIME_LIMIT_EXCEEDED', 60, fullProblem, 'CONTESTANT', 'C++20');
        });

        const practiceContest = contests[1];
        EXTRA_VERDICTS.forEach(function (verdict, offset) {
            const fullProblem = {
                contestId: practiceContest.id,
                index: 'X' + (offset + 1),
                name: 'Gallery Practice ' + (offset + 1),
                rating: 1500 + offset * 50,
                points: 1500 + offset * 50,
                tags: ['implementation', TAGS[offset % TAGS.length]]
            };
            problemsByContest[practiceContest.id].push({
                contestId: fullProblem.contestId,
                index: fullProblem.index,
                name: fullProblem.name,
                rating: fullProblem.rating
            });
            const creation = practiceContest.startTimeSeconds + DURATION + 3600 + offset * 300;
            addSubmission(practiceContest, creation, MAX_RELATIVE_TIME, verdict, 0, fullProblem, 'PRACTICE', LANGUAGES[offset % LANGUAGES.length]);
        });

        const practiceSolved = solvedProblemsByContest[0][0];
        addSubmission(optionalContest, optionalContest.startTimeSeconds + DURATION + 7200, MAX_RELATIVE_TIME, 'OK', 0, practiceSolved, 'PRACTICE', 'Python 3');

        const oocContest = contests[contests.length - 1];
        [0, 1].forEach(function (offset) {
            const problem = solvedProblemsByContest[7][offset];
            const relative = 6000 + offset * 100;
            addSubmission(oocContest, oocContest.startTimeSeconds + relative, relative, 'OK', 0, problem, 'OUT_OF_COMPETITION', 'C++20');
        });

        const virtualStart = dayStart - 23 * 86400 + 4 * 3600;
        const virtualContest = {
            id: 7001,
            name: 'Gallery Virtual Round',
            durationSeconds: 18000,
            startTimeSeconds: virtualStart
        };
        contests.push(virtualContest);
        problemsByContest[virtualContest.id] = [];
        [9000, 15000].forEach(function (relative, offset) {
            const fullProblem = {
                contestId: virtualContest.id,
                index: 'V' + (offset + 1),
                name: 'Gallery Virtual ' + (offset + 1),
                rating: 1900 + offset * 300,
                points: 1900 + offset * 300,
                tags: ['graphs', 'dp']
            };
            problemsByContest[virtualContest.id].push({
                contestId: fullProblem.contestId,
                index: fullProblem.index,
                name: fullProblem.name,
                rating: fullProblem.rating
            });
            addSubmission(virtualContest, virtualStart + relative, relative, 'OK', 0, fullProblem, 'VIRTUAL', 'C++20');
        });

        submissions.sort(function (a, b) {
            return a.creationTimeSeconds - b.creationTimeSeconds || a.id - b.id;
        });

        return {
            handle: 'gallery_demo',
            generatedAt: now,
            submissions: submissions,
            ratings: ratings,
            contests: contests,
            problemsByContest: problemsByContest
        };
    }

    return { buildGalleryData: buildGalleryData };
});
