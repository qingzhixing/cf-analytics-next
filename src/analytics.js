(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFAnalytics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const ANALYTICS_VERSION = 2;

    function calculateMaxStreak(submissions) {
        if (!Array.isArray(submissions) || submissions.length === 0) return 0;

        const activeDays = new Set();
        for (const sub of submissions) {
            const rawTimestamp = sub && sub.creationTimeSeconds;
            if (rawTimestamp === null || rawTimestamp === undefined || rawTimestamp === '') continue;
            const timestamp = Number(rawTimestamp);
            if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
            const date = new Date(timestamp * 1000);
            if (Number.isNaN(date.getTime())) continue;
            // Convert the local calendar date to a UTC day number so DST does not break streaks.
            activeDays.add(Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000));
        }

        if (activeDays.size === 0) return 0;

        const sortedDays = Array.from(activeDays).sort((a, b) => a - b);
        let maxStreak = 1;
        let currentStreak = 1;

        for (let i = 1; i < sortedDays.length; i++) {
            if (sortedDays[i] === sortedDays[i - 1] + 1) {
                currentStreak++;
                maxStreak = Math.max(maxStreak, currentStreak);
            } else {
                currentStreak = 1;
            }
        }

        return maxStreak;
    }

    function processSubmissions(submissions) {
        const sortedSubmissions = [...submissions].sort((a, b) => a.creationTimeSeconds - b.creationTimeSeconds);

        const res = {
            analyticsVersion: ANALYTICS_VERSION,
            rating: {},
            tags: {},
            lang: {},
            unsolved: {},
            verdicts: {},
            participantType: {},
            attempts: {},
            timeline: {},
            performance: [],
            memoryPerformance: [],
            speedAnalysis: {},
            movingAverage: [],
            tagAttemptsAvg: {},
            tagStats: {},
            timeOfDay: new Array(24).fill(0),
            errorDiagnosis: {},
            langDifficulty: {},
            stats: {
                totalSubmissions: 0,
                solvedProblems: 0,
                maxStreak: 0,
                totalPoints: 0,
                acRate: 0,
                highestRating: 0
            }
        };
        const acRatingsTimeline = [];
        const tagTriesAgg = {};
        const langRatingAgg = {};
        const problemState = new Map();
        const solvedProblems = new Map();
        let totalAC = 0;
        const totalSubmissions = submissions.length;

        sortedSubmissions.forEach(sub => {
            const problem = sub.problem;
            if (!problem || !problem.contestId) return;
            const problemId = `${problem.contestId}${problem.index}`;

            // Count total submissions
            res.stats.totalSubmissions++;

            let v = sub.verdict;
            if (v) {
                if (v === 'WRONG_ANSWER') v = 'WA';
                else if (v === 'TIME_LIMIT_EXCEEDED') v = 'TLE';
                else if (v === 'MEMORY_LIMIT_EXCEEDED') v = 'MLE';
                else if (v === 'COMPILATION_ERROR') v = 'CE';
                else if (v === 'RUNTIME_ERROR') v = 'RE';
                else if (v === 'OK') {
                    v = 'AC';
                    totalAC++;
                }
                else if (v === 'PASSED_PRETESTS') v = 'Pretest OK';
                res.verdicts[v] = (res.verdicts[v] || 0) + 1;
            }

            if (sub.author && sub.author.participantType) {
                res.participantType[sub.author.participantType] = (res.participantType[sub.author.participantType] || 0) + 1;
            }

            // Timeline data (monthly)
            const date = new Date(sub.creationTimeSeconds * 1000);
            const monthStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            res.timeline[monthStr] = (res.timeline[monthStr] || 0) + 1;

            // Time of day
            res.timeOfDay[date.getHours()]++;

            // Error diagnosis
            if (sub.verdict === 'WRONG_ANSWER' || sub.verdict === 'TIME_LIMIT_EXCEEDED') {
                const passed = sub.passedTestCount || 0;
                let bucket = 'test1_2';
                if (passed >= 2 && passed < 10) bucket = 'test3_10';
                else if (passed >= 10 && passed < 50) bucket = 'test11_50';
                else if (passed >= 50) bucket = 'test50plus';
                res.errorDiagnosis[bucket] = (res.errorDiagnosis[bucket] || 0) + 1;
            }

            // Contest speed analysis
            if (sub.relativeTimeSeconds && sub.relativeTimeSeconds < 2147483647) {
                const minutes = sub.relativeTimeSeconds / 60;
                let speedCategory;
                if (minutes <= 10) speedCategory = '0-10min';
                else if (minutes <= 30) speedCategory = '10-30min';
                else if (minutes <= 60) speedCategory = '30-60min';
                else if (minutes <= 120) speedCategory = '1-2h';
                else if (minutes <= 240) speedCategory = '2-4h';
                else speedCategory = '>4h';
                res.speedAnalysis[speedCategory] = (res.speedAnalysis[speedCategory] || 0) + 1;
            }

            if (!problemState.has(problemId)) problemState.set(problemId, { ac: false, tries: 0 });
            const pState = problemState.get(problemId);
            // Submissions still being judged are neither failed attempts nor wrong problems.
            const pending = !sub.verdict || sub.verdict === 'TESTING' || sub.verdict === 'IN_QUEUE';

            if (!pState.ac && !pending) {
                pState.tries++;
                if (sub.verdict === 'OK') {
                    pState.ac = true;
                    let tryKey = pState.tries === 1 ? 'try1' : pState.tries === 2 ? 'try2' : pState.tries <= 5 ? 'try3_5' : 'tryMore';
                    res.attempts[tryKey] = (res.attempts[tryKey] || 0) + 1;

                    // Performance data
                    if (problem.rating && sub.timeConsumedMillis !== undefined) {
                        res.performance.push([sub.timeConsumedMillis, problem.rating, problem.name]);
                    }

                    // Memory performance data
                    if (problem.rating && sub.memoryConsumedBytes !== undefined) {
                        const memoryKB = Math.round(sub.memoryConsumedBytes / 1024);
                        res.memoryPerformance.push([memoryKB, problem.rating, problem.name]);
                    }

                    // Points tracking
                    if (problem.points) {
                        res.stats.totalPoints += problem.points;
                    }

                    // Track highest rating
                    if (problem.rating && problem.rating > res.stats.highestRating) {
                        res.stats.highestRating = problem.rating;
                    }

                    // Moving Average
                    if (problem.rating) {
                        acRatingsTimeline.push({ date: date, rating: problem.rating });
                    }

                    // Tag weakness analysis excludes first-try solves.
                    if (problem.tags && pState.tries > 1) {
                        problem.tags.forEach(tag => {
                            if (!tagTriesAgg[tag]) tagTriesAgg[tag] = { tries: 0, ac: 0 };
                            tagTriesAgg[tag].tries += pState.tries;
                            tagTriesAgg[tag].ac += 1;
                        });
                    }

                    // Language difficulty
                    if (problem.rating && sub.programmingLanguage) {
                        if (!langRatingAgg[sub.programmingLanguage]) langRatingAgg[sub.programmingLanguage] = { sum: 0, count: 0 };
                        langRatingAgg[sub.programmingLanguage].sum += problem.rating;
                        langRatingAgg[sub.programmingLanguage].count += 1;
                    }

                    solvedProblems.set(problemId, sub);
                    if (res.unsolved[problemId]) delete res.unsolved[problemId];
                } else {
                    res.unsolved[problemId] = { contestId: problem.contestId, problemIndex: problem.index };
                }
            }
        });

        // Process solved problems
        solvedProblems.forEach(sub => {
            const { rating, tags } = sub.problem;
            const lang = sub.programmingLanguage;
            if (rating) res.rating[rating] = (res.rating[rating] || 0) + 1;
            if (lang) res.lang[lang] = (res.lang[lang] || 0) + 1;
            if (tags && tags.length > 0) tags.forEach(tag => { res.tags[tag] = (res.tags[tag] || 0) + 1; });
        });

        // Post-process new analytics
        const windowSize = 20;
        let sum = 0;
        for (let i = 0; i < acRatingsTimeline.length; i++) {
            sum += acRatingsTimeline[i].rating;
            if (i >= windowSize) {
                sum -= acRatingsTimeline[i - windowSize].rating;
            }
            const count = Math.min(i + 1, windowSize);
            const dateStr = acRatingsTimeline[i].date.toISOString().split('T')[0];
            res.movingAverage.push([dateStr, Math.round(sum / count)]);
        }

        for (const [tag, agg] of Object.entries(tagTriesAgg)) {
            if (agg.ac > 0) {
                res.tagAttemptsAvg[tag] = agg.tries / agg.ac;
                res.tagStats[tag] = { solved: agg.ac, tries: agg.tries, avg: agg.tries / agg.ac };
            }
        }

        for (const [lang, agg] of Object.entries(langRatingAgg)) {
            if (agg.count > 0) {
                res.langDifficulty[lang] = Math.round(agg.sum / agg.count);
            }
        }

        // Calculate stats
        res.stats.solvedProblems = solvedProblems.size;
        res.stats.acRate = totalSubmissions > 0 ? (totalAC / totalSubmissions * 100) : 0;

        // Calculate max streak from calendar days with at least one submission
        res.stats.maxStreak = calculateMaxStreak(
            sortedSubmissions.filter(sub => sub.problem && sub.problem.contestId),
        );

        return res;
    }

    return { processSubmissions, calculateMaxStreak, ANALYTICS_VERSION };
});
