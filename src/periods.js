(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFPeriods = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DAY_SECONDS = 86400;
    const DAY_MS = 86400000;
    const GRANULARITIES = ['14d', 'month', 'quarter'];

    function isPendingVerdict(verdict) {
        return !verdict || verdict === 'TESTING' || verdict === 'IN_QUEUE';
    }

    function pad2(value) {
        return String(value).padStart(2, '0');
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
        return String(a && a.id || '').localeCompare(String(b && b.id || ''));
    }

    function dayIndexOfLocalDate(date) {
        return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
    }

    function localDateFromDay(dayIndex) {
        const utc = new Date(dayIndex * DAY_MS);
        return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
    }

    function formatDate(date) {
        return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
    }

    function formatShort(date) {
        return pad2(date.getMonth() + 1) + '/' + pad2(date.getDate());
    }

    function getPeriodRange(timestampSeconds, granularity) {
        const ts = Number(timestampSeconds);
        const date = new Date((Number.isFinite(ts) ? ts : 0) * 1000);
        const g = GRANULARITIES.indexOf(granularity) >= 0 ? granularity : 'month';
        const year = date.getFullYear();
        const month = date.getMonth();
        if (g === 'month') {
            const start = new Date(year, month, 1, 0, 0, 0, 0);
            const end = new Date(year, month + 1, 1, 0, 0, 0, 0);
            const bucketKey = year + '-' + pad2(month + 1);
            return { bucketKey, label: bucketKey, startSeconds: start.getTime() / 1000, endSeconds: end.getTime() / 1000 };
        }
        if (g === 'quarter') {
            const quarter = Math.floor(month / 3);
            const start = new Date(year, quarter * 3, 1, 0, 0, 0, 0);
            const end = new Date(year, quarter * 3 + 3, 1, 0, 0, 0, 0);
            const bucketKey = year + '-Q' + (quarter + 1);
            return { bucketKey, label: bucketKey, startSeconds: start.getTime() / 1000, endSeconds: end.getTime() / 1000 };
        }
        // 14-day buckets are fixed Monday-anchored biweeks.
        const dayIndex = dayIndexOfLocalDate(date);
        const weekIndex = Math.floor((dayIndex - 4) / 7);
        const biweekIndex = Math.floor(weekIndex / 2);
        const startDay = 4 + biweekIndex * 14;
        const startDate = localDateFromDay(startDay);
        const endDate = localDateFromDay(startDay + 13);
        const nextStartDate = localDateFromDay(startDay + 14);
        const bucketKey = '14d:' + formatDate(startDate);
        let label = formatShort(startDate) + '–' + formatShort(endDate);
        if (startDate.getFullYear() !== endDate.getFullYear()) {
            label = formatDate(startDate) + '–' + formatDate(endDate);
        }
        return {
            bucketKey,
            label,
            startSeconds: startDate.getTime() / 1000,
            endSeconds: nextStartDate.getTime() / 1000
        };
    }

    function buildSolvedRecords(submissions) {
        const sorted = (Array.isArray(submissions) ? submissions : [])
            .filter(sub => sub && sub.problem)
            .slice()
            .sort(compareSubmissions);
        const states = new Map();
        const records = [];
        for (const sub of sorted) {
            const problem = sub.problem;
            const key = getProblemKey(problem);
            if (!key) continue;
            let state = states.get(key);
            if (!state) {
                state = { found: false, wrong: 0 };
                states.set(key, state);
            }
            if (state.found) continue;
            if (sub.verdict === 'OK') {
                state.found = true;
                const record = {
                    problemKey: key,
                    index: problem.index,
                    name: problem.name || String(problem.index || key),
                    tags: Array.isArray(problem.tags) ? problem.tags.slice() : [],
                    firstAcTimeSeconds: Number(sub.creationTimeSeconds),
                    wrongAttemptsBeforeAc: state.wrong
                };
                if (problem.contestId !== undefined && problem.contestId !== null && problem.contestId !== '') {
                    record.contestId = problem.contestId;
                }
                const rating = Number(problem.rating);
                if (Number.isFinite(rating) && rating > 0) record.rating = rating;
                const relative = Number(sub.relativeTimeSeconds);
                if (sub.relativeTimeSeconds !== undefined && sub.relativeTimeSeconds !== null && Number.isFinite(relative)) {
                    record.relativeTimeSeconds = relative;
                }
                records.push(record);
            } else if (!isPendingVerdict(sub.verdict)) {
                state.wrong += 1;
            }
        }
        records.sort((a, b) => a.firstAcTimeSeconds - b.firstAcTimeSeconds || a.problemKey.localeCompare(b.problemKey));
        return records;
    }

    function round(value, digits) {
        const factor = Math.pow(10, digits);
        return Math.round(value * factor) / factor;
    }

    function makeDelta(current, previous, digits) {
        if (!Number.isFinite(current) || !Number.isFinite(previous)) return undefined;
        const diff = round(current - previous, digits === undefined ? 2 : digits);
        return {
            diff,
            direction: diff > 0 ? 'up' : (diff < 0 ? 'down' : 'flat')
        };
    }

    function buildActiveBuckets(options) {
        const opts = options || {};
        const submissions = Array.isArray(opts.submissions) ? opts.submissions : [];
        const sessions = Array.isArray(opts.sessions) ? opts.sessions : [];
        const granularity = GRANULARITIES.indexOf(opts.granularity) >= 0 ? opts.granularity : 'month';
        const nowSeconds = Number.isFinite(Number(opts.nowSeconds)) ? Number(opts.nowSeconds) : Math.floor(Date.now() / 1000);
        const solvedRecords = buildSolvedRecords(submissions);
        const buckets = new Map();

        const ensureBucket = (range) => {
            let bucket = buckets.get(range.bucketKey);
            if (!bucket) {
                bucket = {
                    range,
                    submissionCount: 0,
                    acCount: 0,
                    solvedList: [],
                    contestCount: 0,
                    vpCount: 0
                };
                buckets.set(range.bucketKey, bucket);
            }
            return bucket;
        };

        for (const sub of submissions) {
            if (!sub || !sub.problem) continue;
            const range = getPeriodRange(sub.creationTimeSeconds, granularity);
            const bucket = ensureBucket(range);
            bucket.submissionCount += 1;
            if (sub.verdict === 'OK') bucket.acCount += 1;
        }
        for (const record of solvedRecords) {
            const range = getPeriodRange(record.firstAcTimeSeconds, granularity);
            ensureBucket(range).solvedList.push(record);
        }
        for (const session of sessions) {
            if (!session) continue;
            const range = getPeriodRange(session.startTimeSeconds, granularity);
            const bucket = ensureBucket(range);
            if (session.participantType === 'VIRTUAL') bucket.vpCount += 1;
            else bucket.contestCount += 1;
        }

        const active = Array.from(buckets.values())
            .filter(bucket => bucket.submissionCount > 0 || bucket.solvedList.length > 0 || bucket.contestCount > 0 || bucket.vpCount > 0)
            .sort((a, b) => a.range.startSeconds - b.range.startSeconds);

        const result = [];
        let previous = null;
        for (const bucket of active) {
            const range = bucket.range;
            if (!range) continue;
            const solvedList = bucket.solvedList.slice().sort((a, b) => a.firstAcTimeSeconds - b.firstAcTimeSeconds || a.problemKey.localeCompare(b.problemKey));
            const ratedSolved = solvedList.filter(record => Number.isFinite(Number(record.rating)) && Number(record.rating) > 0);
            let avgProblemRating;
            if (ratedSolved.length > 0) {
                avgProblemRating = round(ratedSolved.reduce((sum, record) => sum + Number(record.rating), 0) / ratedSolved.length, 1);
            }
            let maxProblem;
            for (const record of ratedSolved) {
                if (!maxProblem || Number(record.rating) > Number(maxProblem.rating)) maxProblem = record;
            }
            const acRate = bucket.submissionCount > 0 ? round((bucket.acCount / bucket.submissionCount) * 100, 1) : 0;
            const deltas = {};
            if (previous) {
                const solvedDelta = makeDelta(solvedList.length, previous.solvedCount, 0);
                const avgDelta = makeDelta(avgProblemRating, previous.avgProblemRating, 1);
                const prevMaxRating = previous.maxProblem ? Number(previous.maxProblem.rating) : undefined;
                const maxDelta = makeDelta(maxProblem ? Number(maxProblem.rating) : undefined, prevMaxRating, 0);
                const acDelta = makeDelta(acRate, previous.acRate, 1);
                const submissionDelta = makeDelta(bucket.submissionCount, previous.submissionCount, 0);
                const contestDelta = makeDelta(bucket.contestCount, previous.contestCount, 0);
                const vpDelta = makeDelta(bucket.vpCount, previous.vpCount, 0);
                if (solvedDelta) deltas.solvedCount = solvedDelta;
                if (avgDelta) deltas.avgProblemRating = avgDelta;
                if (maxDelta) deltas.maxProblemRating = maxDelta;
                if (acDelta) deltas.acRate = acDelta;
                if (submissionDelta) deltas.submissionCount = submissionDelta;
                if (contestDelta) deltas.contestCount = contestDelta;
                if (vpDelta) deltas.vpCount = vpDelta;
            }
            const out = {
                bucketKey: range.bucketKey,
                label: range.label,
                startSeconds: range.startSeconds,
                endSeconds: range.endSeconds,
                isCurrentPeriod: nowSeconds >= range.startSeconds && nowSeconds < range.endSeconds,
                hasGapBefore: previous ? range.startSeconds > previous.endSeconds + 1 : false,
                solvedCount: solvedList.length,
                submissionCount: bucket.submissionCount,
                acRate,
                contestCount: bucket.contestCount,
                vpCount: bucket.vpCount,
                solvedList,
                deltas
            };
            if (avgProblemRating !== undefined) out.avgProblemRating = avgProblemRating;
            if (maxProblem) out.maxProblem = maxProblem;
            result.push(out);
            previous = out;
        }
        return result;
    }

    function buildCumulativeSeries(buckets) {
        let cumulative = 0;
        return (Array.isArray(buckets) ? buckets : []).map(bucket => {
            cumulative += Number(bucket.solvedCount) || 0;
            return {
                bucketKey: bucket.bucketKey,
                label: bucket.label,
                startSeconds: bucket.startSeconds,
                endSeconds: bucket.endSeconds,
                isCurrentPeriod: bucket.isCurrentPeriod,
                solvedCount: bucket.solvedCount,
                cumulativeSolved: cumulative,
                hasGapBefore: bucket.hasGapBefore
            };
        });
    }

    function filterSubmissionsByRange(submissions, startSeconds, endSeconds) {
        const start = Number(startSeconds);
        const end = Number(endSeconds);
        if (!Array.isArray(submissions)) return [];
        return submissions.filter(sub => {
            const time = Number(sub && sub.creationTimeSeconds);
            return Number.isFinite(time) && time >= start && time < end;
        });
    }

    return {
        GRANULARITIES,
        getProblemKey,
        isPendingVerdict,
        getPeriodRange,
        buildSolvedRecords,
        buildActiveBuckets,
        buildCumulativeSeries,
        filterSubmissionsByRange
    };
});
