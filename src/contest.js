(function (root, factory) {
    const periods = root.CFPeriods || (typeof require === 'function' ? require('./periods.js') : null);
    const mle = root.CFMle || (typeof require === 'function' ? require('./mle.js') : null);
    const api = factory(periods, mle);
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFContest = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (periods, mle) {
    'use strict';

    const LIVE_TYPES = ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL'];
    const DEFAULT_DURATION = 7200;

    function isPendingVerdict(verdict) {
        return !verdict || verdict === 'TESTING' || verdict === 'IN_QUEUE';
    }

    function getProblemKey(problem) {
        if (!problem) return '';
        if (problem.contestId !== undefined && problem.contestId !== null && problem.contestId !== '') {
            return String(problem.contestId) + '-' + (problem.index !== undefined && problem.index !== null ? problem.index : '');
        }
        return problem.name || '';
    }

    function compareSubmissions(a, b) {
        const timeDiff = (Number(a && a.creationTimeSeconds) || 0) - (Number(b && b.creationTimeSeconds) || 0);
        if (timeDiff !== 0) return timeDiff;
        const aId = Number(a && a.id);
        const bId = Number(b && b.id);
        if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) return aId - bId;
        return String(a && b && a.id || '').localeCompare(String(b && b.id || ''));
    }

    function round(value, digits) {
        const factor = Math.pow(10, digits);
        return Math.round(value * factor) / factor;
    }

    function asMap(input) {
        if (!input) return new Map();
        if (typeof input.get === 'function' && typeof input.forEach === 'function') return input;
        const map = new Map();
        if (Array.isArray(input)) {
            for (const item of input) {
                if (item && item.contestId !== undefined && item.contestId !== null) {
                    const key = String(item.contestId);
                    if (!map.has(key)) map.set(key, []);
                    map.get(key).push(item);
                } else if (item && item.id !== undefined) {
                    map.set(String(item.id), item);
                }
            }
            return map;
        }
        for (const [key, value] of Object.entries(input)) map.set(String(key), value);
        return map;
    }

    function normalizeContestMap(input) {
        const map = asMap(input);
        const out = new Map();
        map.forEach((value, key) => {
            if (value && typeof value === 'object') out.set(String(key), value);
        });
        return out;
    }

    function normalizeProblemsByContest(input) {
        const map = asMap(input);
        const out = new Map();
        map.forEach((value, key) => {
            out.set(String(key), Array.isArray(value) ? value : []);
        });
        return out;
    }

    function normalizeRatingRecord(record) {
        if (!record) return null;
        const contestId = Number(record.contestId);
        if (!Number.isFinite(contestId)) return null;
        return {
            contestId,
            contestName: record.contestName || ('Contest ' + contestId),
            rank: Number.isFinite(Number(record.rank)) ? Number(record.rank) : undefined,
            oldRating: Number.isFinite(Number(record.oldRating)) ? Number(record.oldRating) : undefined,
            newRating: Number.isFinite(Number(record.newRating)) ? Number(record.newRating) : undefined,
            ratingUpdateTimeSeconds: Number.isFinite(Number(record.ratingUpdateTimeSeconds)) ? Number(record.ratingUpdateTimeSeconds) : undefined
        };
    }

    function extractSolvedProblems(submissions, contestId, durationSeconds, problemLookup) {
        const sorted = submissions.slice().sort(compareSubmissions);
        const states = new Map();
        const solved = [];
        for (const sub of sorted) {
            const problem = sub.problem;
            if (!problem) continue;
            const key = getProblemKey(problem);
            let state = states.get(key);
            if (!state) {
                state = { wrong: 0, found: false };
                states.set(key, state);
            }
            if (state.found) continue;
            if (sub.verdict === 'OK') {
                state.found = true;
                const catalog = problemLookup ? problemLookup(problem) : null;
                const rating = Number(problem.rating !== undefined ? problem.rating : (catalog && catalog.rating));
                let relative = Number(sub.relativeTimeSeconds);
                if (!Number.isFinite(relative) || relative < 0 || relative >= 2147483647) {
                    const start = Number(sub.author && sub.author.startTimeSeconds);
                    relative = Number.isFinite(start) && start > 0
                        ? Math.max(0, Number(sub.creationTimeSeconds) - start)
                        : undefined;
                }
                const record = {
                    problemKey: key,
                    contestId: problem.contestId,
                    index: problem.index,
                    name: problem.name || (catalog && catalog.name) || String(problem.index || key),
                    tags: Array.isArray(problem.tags) ? problem.tags.slice() : (catalog && Array.isArray(catalog.tags) ? catalog.tags.slice() : []),
                    firstAcTimeSeconds: Number(sub.creationTimeSeconds),
                    wrongAttemptsBeforeAc: state.wrong
                };
                if (Number.isFinite(rating) && rating > 0) record.rating = rating;
                if (relative !== undefined) record.relativeTimeSeconds = relative;
                solved.push(record);
            } else if (!isPendingVerdict(sub.verdict)) {
                state.wrong += 1;
            }
        }
        return solved;
    }

    function buildContestSessions(options) {
        const opts = options || {};
        const submissions = Array.isArray(opts.submissions) ? opts.submissions : [];
        const ratings = Array.isArray(opts.ratings) ? opts.ratings : [];
        const defaultDuration = Number.isFinite(Number(opts.defaultDurationSeconds)) && Number(opts.defaultDurationSeconds) > 0
            ? Number(opts.defaultDurationSeconds) : DEFAULT_DURATION;
        const contestsById = normalizeContestMap(opts.contestsById);
        const problemsByContest = normalizeProblemsByContest(opts.problemsByContest);

        const contestInfo = (contestId) => {
            const info = contestsById.get(String(contestId)) || {};
            const duration = Number(info.durationSeconds);
            return {
                name: info.name,
                durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : defaultDuration
            };
        };

        const groups = new Map();
        for (const sub of submissions) {
            if (!sub || !sub.problem || sub.problem.contestId === undefined || sub.problem.contestId === null) continue;
            const participantType = sub.author && sub.author.participantType;
            if (LIVE_TYPES.indexOf(participantType) < 0) continue;
            const contestId = sub.problem.contestId;
            const rawStart = Number(sub.author && sub.author.startTimeSeconds);
            const start = Number.isFinite(rawStart) ? rawStart : 0;
            const key = contestId + '_' + participantType + '_' + start;
            let group = groups.get(key);
            if (!group) {
                group = {
                    sessionId: key,
                    contestId,
                    participantType,
                    startTimeSeconds: start,
                    submissions: [],
                    submittedProblems: new Map()
                };
                groups.set(key, group);
            }
            group.submissions.push(sub);
            const problem = sub.problem;
            const pk = getProblemKey(problem);
            if (pk && !group.submittedProblems.has(pk)) {
                const problemRating = Number(problem.rating);
                const entry = {
                    contestId: problem.contestId,
                    index: problem.index,
                    name: problem.name,
                    tags: Array.isArray(problem.tags) ? problem.tags.slice() : []
                };
                if (Number.isFinite(problemRating) && problemRating > 0) entry.rating = problemRating;
                group.submittedProblems.set(pk, entry);
            }
        }

        const catalogProblemLookup = (contestId) => (problem) => {
            const list = problemsByContest.get(String(contestId)) || [];
            if (!problem) return null;
            const key = getProblemKey(problem);
            for (const item of list) {
                if (getProblemKey(item) === key || (item.index !== undefined && item.index === problem.index && Number(item.contestId) === Number(contestId))) {
                    return item;
                }
            }
            return null;
        };

        const sessions = [];
        const sessionByKey = new Map();
        const submittedBySession = new Map();
        for (const group of groups.values()) {
            const contest = contestsById.get(String(group.contestId)) || {};
            const info = contestInfo(group.contestId);
            const duration = info.durationSeconds;
            const lookup = catalogProblemLookup(group.contestId);
            const solvedProblems = extractSolvedProblems(group.submissions, group.contestId, duration, lookup);
            const session = {
                sessionId: group.sessionId,
                contestId: group.contestId,
                contestName: info.name || contest.name || ('Contest ' + group.contestId),
                participantType: group.participantType,
                isRatedOfficial: false,
                isGym: Number(group.contestId) >= 100000,
                startTimeSeconds: group.startTimeSeconds,
                durationSeconds: duration,
                perfSource: 'mle_v1',
                solvedProblems,
                upsolvedProblems: [],
                totalLiveSubmissions: group.submissions.length,
                simulatedRatingAfter: undefined
            };
            updateSolvedSummary(session);
            sessions.push(session);
            sessionByKey.set(session.sessionId, session);
            submittedBySession.set(session.sessionId, group.submittedProblems);
        }

        // Merge official rating history; create 0-AC sessions for rated contests without submissions.
        const normalizedRatings = ratings.map(normalizeRatingRecord).filter(Boolean)
            .sort((a, b) => (a.ratingUpdateTimeSeconds || 0) - (b.ratingUpdateTimeSeconds || 0));
        for (const rating of normalizedRatings) {
            const info = contestInfo(rating.contestId);
            const duration = info.durationSeconds;
            const expectedStart = Number.isFinite(rating.ratingUpdateTimeSeconds)
                ? rating.ratingUpdateTimeSeconds - duration
                : 0;
            let candidate = null;
            let bestDistance = Infinity;
            for (const session of sessions) {
                if (Number(session.contestId) !== rating.contestId) continue;
                if (session.participantType === 'VIRTUAL') continue;
                if (session.participantType !== 'CONTESTANT' && session.participantType !== 'OUT_OF_COMPETITION') continue;
                const distance = Math.abs((Number(session.startTimeSeconds) || 0) - expectedStart);
                if (session.participantType === 'CONTESTANT' && (!candidate || candidate.participantType !== 'CONTESTANT' || distance < bestDistance)) {
                    candidate = session;
                    bestDistance = distance;
                } else if (!candidate && distance < bestDistance) {
                    candidate = session;
                    bestDistance = distance;
                }
            }
            if (candidate) {
                candidate.contestName = info.name || rating.contestName || candidate.contestName;
                candidate.oldRating = rating.oldRating;
                candidate.newRating = rating.newRating;
                candidate.officialRank = rating.rank;
                candidate.isRatedOfficial = candidate.participantType === 'CONTESTANT' && Number.isFinite(rating.newRating);
            } else {
                const start = Math.max(0, expectedStart);
                const sessionId = rating.contestId + '_CONTESTANT_' + start;
                const session = {
                    sessionId,
                    contestId: rating.contestId,
                    contestName: info.name || rating.contestName || ('Contest ' + rating.contestId),
                    participantType: 'CONTESTANT',
                    isRatedOfficial: true,
                    isGym: Number(rating.contestId) >= 100000,
                    startTimeSeconds: start,
                    durationSeconds: duration,
                    oldRating: rating.oldRating,
                    newRating: rating.newRating,
                    officialRank: rating.rank,
                    perfSource: 'mle_v1',
                    solvedProblems: [],
                    upsolvedProblems: [],
                    totalLiveSubmissions: 0,
                    simulatedRatingAfter: undefined
                };
                sessions.push(session);
                sessionByKey.set(sessionId, session);
                submittedBySession.set(sessionId, new Map());
            }
        }

        // Associate PRACTICE submissions with the latest session of the same contest that had already ended.
        const practiceByContest = new Map();
        for (const sub of submissions) {
            if (!sub || !sub.problem || sub.problem.contestId === undefined || sub.problem.contestId === null) continue;
            if (!sub.author || sub.author.participantType !== 'PRACTICE') continue;
            const key = String(sub.problem.contestId);
            if (!practiceByContest.has(key)) practiceByContest.set(key, []);
            practiceByContest.get(key).push(sub);
        }
        for (const [contestId, practiceList] of practiceByContest.entries()) {
            const candidateSessions = sessions.filter(session => String(session.contestId) === contestId)
                .sort((a, b) => (a.startTimeSeconds + a.durationSeconds) - (b.startTimeSeconds + b.durationSeconds));
            if (candidateSessions.length === 0) continue;
            const practiceStates = new Map();
            const sortedPractice = practiceList.slice().sort(compareSubmissions);
            for (const sub of sortedPractice) {
                const problem = sub.problem;
                const key = getProblemKey(problem);
                let state = practiceStates.get(key);
                if (!state) {
                    state = { wrong: 0, found: false };
                    practiceStates.set(key, state);
                }
                if (state.found) continue;
                if (sub.verdict === 'OK') {
                    state.found = true;
                    const time = Number(sub.creationTimeSeconds);
                    let chosen = null;
                    for (const session of candidateSessions) {
                        const end = Number(session.startTimeSeconds) + Number(session.durationSeconds);
                        if (Number.isFinite(end) && end <= time) chosen = session;
                    }
                    if (!chosen) continue;
                    const solvedKeys = new Set((chosen.solvedProblems || []).map(p => p.problemKey));
                    const upsolvedKeys = new Set((chosen.upsolvedProblems || []).map(p => p.problemKey));
                    if (solvedKeys.has(key) || upsolvedKeys.has(key)) continue;
                    const contestProblems = problemsByContest.get(contestId) || [];
                    const catalog = contestProblems.find(item => getProblemKey(item) === key);
                    const rating = Number(problem.rating !== undefined ? problem.rating : (catalog && catalog.rating));
                    const record = {
                        problemKey: key,
                        contestId: problem.contestId,
                        index: problem.index,
                        name: problem.name || (catalog && catalog.name) || String(problem.index || key),
                        tags: Array.isArray(problem.tags) ? problem.tags.slice() : (catalog && Array.isArray(catalog.tags) ? catalog.tags.slice() : []),
                        firstAcTimeSeconds: time,
                        wrongAttemptsBeforeAc: state.wrong
                    };
                    if (Number.isFinite(rating) && rating > 0) record.rating = rating;
                    chosen.upsolvedProblems.push(record);
                } else if (!isPendingVerdict(sub.verdict)) {
                    state.wrong += 1;
                }
            }
        }

        // Compute MLE performance and simulation.
        for (const session of sessions) {
            session.upsolvedProblems.sort((a, b) => a.firstAcTimeSeconds - b.firstAcTimeSeconds);
            updateSolvedSummary(session);
            if (session.isGym) {
                session.perfSource = 'official_derived';
                delete session.estimatedPerf;
            } else {
                const ratedProblems = new Map();
                const catalog = problemsByContest.get(String(session.contestId)) || [];
                for (const p of catalog) {
                    const rating = Number(p && p.rating);
                    if (!Number.isFinite(rating) || rating <= 0) continue;
                    const key = getProblemKey(p);
                    ratedProblems.set(key, { ...p, rating });
                }
                const submitted = submittedBySession.get(session.sessionId);
                if (submitted) {
                    for (const [key, p] of submitted.entries()) {
                        const rating = Number(p && p.rating);
                        if (Number.isFinite(rating) && rating > 0) ratedProblems.set(key, { ...(ratedProblems.get(key) || {}), ...p, rating });
                    }
                }
                const result = mle.estimatePerformance({
                    problems: Array.from(ratedProblems.values()),
                    solvedProblems: session.solvedProblems,
                    durationSeconds: session.durationSeconds
                });
                session.perfSource = 'mle_v1';
                if (Number.isFinite(result.estimatedPerf)) session.estimatedPerf = result.estimatedPerf;
                else delete session.estimatedPerf;
            }
        }

        sessions.sort((a, b) => (a.startTimeSeconds - b.startTimeSeconds) || (a.contestId - b.contestId) || String(a.sessionId).localeCompare(String(b.sessionId)));
        const simulated = mle.simulateRatings(sessions, { mode: 'all' });
        const simulatedById = new Map(simulated.map(item => [item.sessionId, item.simulatedRatingAfter]));
        for (const session of sessions) {
            if (simulatedById.has(session.sessionId)) session.simulatedRatingAfter = simulatedById.get(session.sessionId);
        }
        return sessions;
    }

    function updateSolvedSummary(session) {
        const ratings = (session.solvedProblems || [])
            .map(problem => Number(problem.rating))
            .filter(rating => Number.isFinite(rating) && rating > 0)
            .sort((a, b) => b - a);
        if (ratings.length > 0) {
            session.maxSolvedRating = ratings[0];
            const top = ratings.slice(0, 2);
            session.top2AvgRating = round(top.reduce((sum, value) => sum + value, 0) / top.length, 1);
        } else {
            delete session.maxSolvedRating;
            delete session.top2AvgRating;
        }
    }

    function matchesMode(session, mode) {
        if (!session) return false;
        if (mode === 'vp') return session.participantType === 'VIRTUAL';
        if (mode === 'contest') return session.participantType !== 'VIRTUAL';
        return true;
    }

    function filterSessionsByMode(sessions, mode) {
        return (Array.isArray(sessions) ? sessions : []).filter(session => matchesMode(session, mode));
    }

    function buildContestAbilityBuckets(sessions, options) {
        const opts = options || {};
        const granularity = opts.granularity || 'month';
        const mode = opts.mode || 'all';
        const nowSeconds = Number.isFinite(Number(opts.nowSeconds)) ? Number(opts.nowSeconds) : Math.floor(Date.now() / 1000);
        const filtered = (Array.isArray(sessions) ? sessions : []).filter(session => session && !session.isGym && matchesMode(session, mode));
        const groups = new Map();
        for (const session of filtered) {
            const range = periods.getPeriodRange(session.startTimeSeconds, granularity);
            let group = groups.get(range.bucketKey);
            if (!group) {
                group = { range, sessions: [] };
                groups.set(range.bucketKey, group);
            }
            group.sessions.push(session);
        }
        const sorted = Array.from(groups.values()).sort((a, b) => a.range.startSeconds - b.range.startSeconds);
        const tierDefs = [
            { key: '<=1100', test: rating => rating <= 1100 },
            { key: '1200-1499', test: rating => rating > 1100 && rating <= 1499 },
            { key: '1500-1799', test: rating => rating > 1499 && rating <= 1799 },
            { key: '>=1800', test: rating => rating > 1799 }
        ];
        let previousEnd = null;
        const result = [];
        for (const group of sorted) {
            const solved = [];
            for (const session of group.sessions) {
                for (const problem of session.solvedProblems || []) solved.push(problem);
            }
            const tierSums = {};
            const tierCounts = {};
            for (const problem of solved) {
                const rating = Number(problem.rating);
                if (!Number.isFinite(rating) || rating <= 0) continue;
                const time = Number(problem.relativeTimeSeconds);
                if (!Number.isFinite(time) || time < 0 || time >= 2147483647) continue;
                const tier = tierDefs.find(item => item.test(rating));
                if (!tier) continue;
                tierSums[tier.key] = (tierSums[tier.key] || 0) + time;
                tierCounts[tier.key] = (tierCounts[tier.key] || 0) + 1;
            }
            const solveTimeByTier = {};
            for (const tier of tierDefs) {
                solveTimeByTier[tier.key] = tierCounts[tier.key]
                    ? round(tierSums[tier.key] / tierCounts[tier.key] / 60, 1)
                    : undefined;
            }
            const top2Values = group.sessions
                .map(session => Number(session.top2AvgRating))
                .filter(value => Number.isFinite(value));
            const top2AvgRating = top2Values.length
                ? round(top2Values.reduce((sum, value) => sum + value, 0) / top2Values.length, 1)
                : undefined;
            const ratedSolved = solved.map(problem => Number(problem.rating)).filter(rating => Number.isFinite(rating) && rating > 0);
            const maxSolvedRating = ratedSolved.length ? Math.max.apply(null, ratedSolved) : undefined;
            const oneShotCount = solved.filter(problem => (Number(problem.wrongAttemptsBeforeAc) || 0) === 0).length;
            const oneShotRate = solved.length ? round((oneShotCount / solved.length) * 100, 1) : undefined;
            const avgPenaltyAttempts = solved.length
                ? round(solved.reduce((sum, problem) => sum + (Number(problem.wrongAttemptsBeforeAc) || 0), 0) / solved.length, 2)
                : undefined;
            const liveSolvedCount = solved.length;
            const upsolveCount = group.sessions.reduce((sum, session) => sum + ((session.upsolvedProblems || []).length), 0);
            const bucket = {
                bucketKey: group.range.bucketKey,
                label: group.range.label,
                startSeconds: group.range.startSeconds,
                endSeconds: group.range.endSeconds,
                isCurrentPeriod: nowSeconds >= group.range.startSeconds && nowSeconds < group.range.endSeconds,
                hasGapBefore: previousEnd !== null && group.range.startSeconds > previousEnd + 1,
                sessionCount: group.sessions.length,
                liveSolvedCount,
                upsolveCount,
                maxSolvedRating,
                top2AvgRating,
                solveTimeByTier,
                oneShotRate,
                avgPenaltyAttempts
            };
            result.push(bucket);
            previousEnd = group.range.endSeconds;
        }
        return result;
    }

    return {
        LIVE_TYPES,
        DEFAULT_DURATION,
        getProblemKey,
        buildContestSessions,
        filterSessionsByMode,
        buildContestAbilityBuckets
    };
});
