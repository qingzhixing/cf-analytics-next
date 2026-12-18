(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFMle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const PERF_SOURCES = ['official_derived', 'mle_v1', 'clist_api'];

    function probability(problemRating, performance) {
        return 1 / (1 + Math.pow(10, (problemRating - performance) / 400));
    }

    function identityOf(problem) {
        if (!problem) return '';
        if (problem.problemKey) return String(problem.problemKey);
        if (problem.contestId !== undefined && problem.contestId !== null && problem.contestId !== '') {
            return String(problem.contestId) + '-' + (problem.index !== undefined && problem.index !== null ? problem.index : '');
        }
        if (problem.index !== undefined && problem.index !== null) return String(problem.index);
        return problem.name || '';
    }

    function estimatePerformance(options) {
        const opts = options || {};
        const problems = Array.isArray(opts.problems) ? opts.problems : [];
        const solvedProblems = Array.isArray(opts.solvedProblems) ? opts.solvedProblems : [];
        const duration = Number(opts.durationSeconds);
        const D = Number.isFinite(duration) && duration > 0 ? duration : 7200;

        const rated = new Map();
        for (const problem of problems) {
            const rating = Number(problem && problem.rating);
            if (!Number.isFinite(rating) || rating <= 0) continue;
            const key = identityOf(problem);
            if (!key) continue;
            rated.set(key, { key, rating, problem });
        }
        const solved = new Map();
        for (const problem of solvedProblems) {
            const rating = Number(problem && problem.rating);
            if (!Number.isFinite(rating) || rating <= 0) continue;
            const key = identityOf(problem);
            if (!key) continue;
            if (!rated.has(key)) rated.set(key, { key, rating, problem });
            if (!solved.has(key)) solved.set(key, problem);
        }
        const ratedCount = rated.size;
        if (ratedCount < 3) {
            return {
                estimatedPerf: undefined,
                basePerf: undefined,
                ratedProblemCount: ratedCount,
                solvedRatedCount: 0,
                reason: 'insufficient-rated-problems'
            };
        }
        const ratings = Array.from(rated.values()).map(item => item.rating);
        const Rmin = Math.min.apply(null, ratings);
        const Rmax = Math.max.apply(null, ratings);
        const Rlow = Math.max(400, Rmin - 400);
        const Rhigh = Rmax + 400;
        const solvedList = Array.from(solved.values());
        const k = solvedList.length;
        const target = k + 1;
        let lo = 400;
        let hi = 4200;
        for (let i = 0; i < 25; i++) {
            const mid = (lo + hi) / 2;
            let total = probability(Rlow, mid) + probability(Rhigh, mid);
            for (const item of solvedList) {
                total += probability(Number(item.rating), mid);
            }
            if (total < target) lo = mid;
            else hi = mid;
        }
        const base = (lo + hi) / 2;
        let finalPerf;
        let avgTimeFactor;
        if (k > 0) {
            let sumR = 0;
            for (const item of solvedList) {
                let t = Number(item.relativeTimeSeconds);
                if (!Number.isFinite(t) || t < 0 || t >= 2147483647) t = D;
                const w = Number(item.wrongAttemptsBeforeAc) || 0;
                const r = Math.min(1, (t + 300 * w) / D);
                sumR += r;
            }
            avgTimeFactor = sumR / k;
            finalPerf = Math.round(base + (0.5 - avgTimeFactor) * 120);
        } else {
            finalPerf = Math.round(base);
        }
        finalPerf = Math.max(400, Math.min(4200, finalPerf));
        return {
            estimatedPerf: finalPerf,
            basePerf: Math.round(base),
            ratedProblemCount: ratedCount,
            solvedRatedCount: k,
            rmin: Rmin,
            rmax: Rmax,
            averageTimeFactor: avgTimeFactor
        };
    }

    function sortSessions(sessions) {
        return (Array.isArray(sessions) ? sessions : []).slice().sort((a, b) => {
            const timeDiff = (Number(a && a.startTimeSeconds) || 0) - (Number(b && b.startTimeSeconds) || 0);
            if (timeDiff !== 0) return timeDiff;
            return String(a && a.sessionId || '').localeCompare(String(b && b.sessionId || ''));
        });
    }

    function simulateVpRatings(sessions, options) {
        const opts = options || {};
        const initial = Number.isFinite(Number(opts.initialRating)) ? Number(opts.initialRating) : 1200;
        const firstKCount = Number.isFinite(Number(opts.firstKCount)) ? Number(opts.firstKCount) : 5;
        const firstK = Number.isFinite(Number(opts.firstK)) ? Number(opts.firstK) : 0.35;
        const laterK = Number.isFinite(Number(opts.laterK)) ? Number(opts.laterK) : 0.20;
        const valid = sortSessions(sessions).filter(session => {
            if (!session || session.participantType !== 'VIRTUAL') return false;
            const perf = Number(session.estimatedPerf);
            return Number.isFinite(perf);
        });
        let previous = initial;
        return valid.map((session, index) => {
            const perf = Number(session.estimatedPerf);
            const k = index < firstKCount ? firstK : laterK;
            const after = Math.round(previous + k * (perf - previous));
            const entry = {
                sessionId: session.sessionId,
                simulatedRatingBefore: previous,
                simulatedRatingAfter: after,
                performance: perf,
                k
            };
            previous = after;
            return entry;
        });
    }

    function simulateAllRatings(sessions, options) {
        const opts = options || {};
        const initial = Number.isFinite(Number(opts.initialRating)) ? Number(opts.initialRating) : 1200;
        const firstKCount = Number.isFinite(Number(opts.firstKCount)) ? Number(opts.firstKCount) : 5;
        const firstK = Number.isFinite(Number(opts.firstK)) ? Number(opts.firstK) : 0.35;
        const laterK = Number.isFinite(Number(opts.laterK)) ? Number(opts.laterK) : 0.20;
        const gapK = Number.isFinite(Number(opts.gapK)) ? Number(opts.gapK) : 0.22;
        let previous = initial;
        let vpCount = 0;
        let seenOfficial = false;
        const result = [];
        for (const session of sortSessions(sessions)) {
            const before = previous;
            const officialRating = Number(session && session.newRating);
            let k = 0;
            let anchored = false;
            if (session && session.isRatedOfficial && Number.isFinite(officialRating)) {
                previous = officialRating;
                anchored = true;
                seenOfficial = true;
            } else {
                const perf = Number(session && session.estimatedPerf);
                if (Number.isFinite(perf)) {
                    if (!seenOfficial) {
                        k = vpCount < firstKCount ? firstK : laterK;
                        vpCount += 1;
                    } else {
                        k = gapK;
                    }
                    previous = Math.round(previous + k * (perf - previous));
                }
            }
            result.push({
                sessionId: session && session.sessionId,
                simulatedRatingBefore: before,
                simulatedRatingAfter: previous,
                k,
                anchored
            });
        }
        return result;
    }

    function simulateRatings(sessions, options) {
        const opts = options || {};
        if (opts.mode === 'vp') return simulateVpRatings(sessions, opts);
        return simulateAllRatings(sessions, opts);
    }

    function createPerformanceResolver(options) {
        const opts = options || {};
        let problemsByContest = opts.problemsByContest || {};
        let clistProvider = typeof opts.clistProvider === 'function' ? opts.clistProvider : null;
        const lookupProblems = (contestId) => {
            if (!problemsByContest) return [];
            if (typeof problemsByContest.get === 'function') {
                const value = problemsByContest.get(contestId) || problemsByContest.get(String(contestId));
                return Array.isArray(value) ? value : [];
            }
            const value = problemsByContest[contestId] || problemsByContest[String(contestId)];
            return Array.isArray(value) ? value : [];
        };
        return {
            resolveSync(session) {
                if (!session) return null;
                if (session.perfSource === 'clist_api' && Number.isFinite(Number(session.estimatedPerf))) {
                    return {
                        estimatedPerf: Number(session.estimatedPerf),
                        perfSource: 'clist_api',
                        virtualRank: session.virtualRank
                    };
                }
                if (session.isGym) {
                    return {
                        estimatedPerf: Number.isFinite(Number(session.estimatedPerf)) ? Number(session.estimatedPerf) : undefined,
                        perfSource: 'official_derived',
                        virtualRank: session.virtualRank
                    };
                }
                if (Number.isFinite(Number(session.estimatedPerf)) && session.perfSource) {
                    return {
                        estimatedPerf: Number(session.estimatedPerf),
                        perfSource: session.perfSource,
                        virtualRank: session.virtualRank
                    };
                }
                const result = estimatePerformance({
                    problems: lookupProblems(session.contestId),
                    solvedProblems: session.solvedProblems || [],
                    durationSeconds: session.durationSeconds
                });
                return {
                    estimatedPerf: result.estimatedPerf,
                    perfSource: 'mle_v1',
                    virtualRank: session.virtualRank,
                    basePerf: result.basePerf,
                    ratedProblemCount: result.ratedProblemCount,
                    solvedRatedCount: result.solvedRatedCount
                };
            },
            async enrichSessionWithClist(sessionId) {
                if (typeof clistProvider !== 'function') return null;
                const raw = await clistProvider(sessionId);
                if (!raw) return null;
                const estimatedPerf = Number(raw.estimatedPerf !== undefined ? raw.estimatedPerf : raw.performance);
                if (!Number.isFinite(estimatedPerf)) return null;
                const virtualRank = Number(raw.virtualRank);
                return {
                    sessionId,
                    perfSource: 'clist_api',
                    estimatedPerf,
                    virtualRank: Number.isFinite(virtualRank) ? virtualRank : undefined
                };
            },
            setClistProvider(provider) {
                clistProvider = typeof provider === 'function' ? provider : null;
            },
            setProblemsByContest(value) {
                problemsByContest = value || {};
            }
        };
    }

    return {
        PERF_SOURCES,
        probability,
        estimatePerformance,
        simulateRatings,
        simulateVpRatings,
        simulateAllRatings,
        createPerformanceResolver
    };
});
