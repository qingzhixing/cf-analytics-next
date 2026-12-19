(function (root, factory) {
    const api = factory(root);
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFDataExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';

    const PERIODS = ['last7', 'last14', 'last30', 'last60', 'last90', 'month', 'quarter', 'year', 'all', 'custom'];
    const GRANULARITY_OPTIONS = ['auto', 'none', 'day', '14d', 'month', 'quarter', 'year'];
    const SEGMENT_LIMIT = 366;
    const LAST_PERIOD_DAYS = { last7: 7, last14: 14, last30: 30, last60: 60, last90: 90 };
    const MIN_YEAR = 1970;
    const MS_PER_DAY = 86400000;

    const periods = (root && root.CFPeriods) || (typeof require === 'function' ? require('./periods.js') : null);

    function pad2(value) {
        return String(value).padStart(2, '0');
    }

    function dateKey(date) {
        return String(date.getFullYear()).padStart(4, '0') + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
    }

    function localDate(year, monthIndex, day) {
        const date = new Date(year, monthIndex, day, 0, 0, 0, 0);
        if (year >= 0 && year < 100) date.setFullYear(year, monthIndex, day);
        date.setHours(0, 0, 0, 0);
        return date;
    }

    function localDateFromSeconds(secondsValue) {
        const date = new Date(Number(secondsValue) * 1000);
        return localDate(date.getFullYear(), date.getMonth(), date.getDate());
    }

    function secondsOf(date) {
        return Math.floor(date.getTime() / 1000);
    }

    function addDays(date, days) {
        return localDate(date.getFullYear(), date.getMonth(), date.getDate() + days);
    }

    function utcDayNumber(date) {
        const utc = new Date(0);
        utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
        utc.setUTCHours(0, 0, 0, 0);
        return Math.floor(utc.getTime() / MS_PER_DAY);
    }

    function dayCountInclusive(start, endInclusive) {
        return utcDayNumber(endInclusive) - utcDayNumber(start) + 1;
    }

    function compareLocalDates(a, b) {
        if (a.getFullYear() !== b.getFullYear()) return a.getFullYear() - b.getFullYear();
        if (a.getMonth() !== b.getMonth()) return a.getMonth() - b.getMonth();
        return a.getDate() - b.getDate();
    }

    function parseLocalDate(value) {
        if (typeof value !== 'string') return null;
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!match) return null;
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
        const date = localDate(year, month - 1, day);
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
        return date;
    }

    function resolveNowSeconds(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number : Date.now() / 1000;
    }

    function parseIntegerOption(value, fallback) {
        if (value === undefined || value === null) return fallback;
        if (typeof value === 'string' && value.trim() === '') return NaN;
        const number = Number(value);
        return Number.isInteger(number) ? number : NaN;
    }

    function isPendingVerdict(verdict) {
        if (periods && typeof periods.isPendingVerdict === 'function') {
            return periods.isPendingVerdict(verdict);
        }
        return !verdict || verdict === 'TESTING' || verdict === 'IN_QUEUE';
    }

    function problemKey(problem) {
        if (!problem) return '';
        if (periods && typeof periods.getProblemKey === 'function') {
            return periods.getProblemKey(problem);
        }
        if (problem.contestId !== undefined && problem.contestId !== null && problem.contestId !== '') {
            return String(problem.contestId) + '-' + (problem.index !== undefined && problem.index !== null ? problem.index : '');
        }
        return problem.name || '';
    }

    function isJudgeableSubmission(submission) {
        if (!submission || typeof submission !== 'object') return false;
        if (!submission.problem) return false;
        if (!problemKey(submission.problem)) return false;
        const time = Number(submission.creationTimeSeconds);
        if (!Number.isFinite(time)) return false;
        return !isPendingVerdict(submission.verdict);
    }

    function earliestActivitySeconds(submissions, ratings, generatedAtSeconds) {
        let earliest = null;
        const consider = value => {
            const time = Number(value);
            if (!Number.isFinite(time)) return;
            if (time > generatedAtSeconds) return;
            if (earliest === null || time < earliest) earliest = time;
        };
        if (Array.isArray(submissions)) {
            for (const submission of submissions) {
                if (isJudgeableSubmission(submission)) consider(submission.creationTimeSeconds);
            }
        }
        if (Array.isArray(ratings)) {
            for (const rating of ratings) {
                if (!rating || typeof rating !== 'object') continue;
                consider(rating.ratingUpdateTimeSeconds);
            }
        }
        return earliest;
    }

    function getCalendarContext(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const generatedAtSeconds = Math.floor(resolveNowSeconds(opts.nowSeconds));
        const nowDate = new Date(generatedAtSeconds * 1000);
        const currentYear = nowDate.getFullYear();
        const currentMonth = nowDate.getMonth() + 1;
        const currentQuarter = Math.floor(nowDate.getMonth() / 3) + 1;
        const today = dateKey(localDate(currentYear, currentMonth - 1, nowDate.getDate()));
        const earliest = earliestActivitySeconds(opts.submissions, opts.ratings, generatedAtSeconds);
        let earliestYear = currentYear;
        if (earliest !== null) {
            const earliestYearValue = new Date(earliest * 1000).getFullYear();
            if (earliestYearValue <= currentYear) earliestYear = earliestYearValue;
        }
        return {
            today: today,
            currentYear: currentYear,
            currentMonth: currentMonth,
            currentQuarter: currentQuarter,
            earliestYear: earliestYear
        };
    }

    function fail(code) {
        return { ok: false, error: { code: code } };
    }

    function createPrevious(startDate, endDateExclusive) {
        const endInclusive = addDays(endDateExclusive, -1);
        return {
            startSeconds: secondsOf(startDate),
            endSeconds: secondsOf(endDateExclusive),
            cutoffSeconds: secondsOf(endDateExclusive),
            startDate: dateKey(startDate),
            endDate: dateKey(endInclusive),
            cutoffDate: dateKey(endInclusive),
            calendarDays: dayCountInclusive(startDate, endInclusive),
            isPartial: false
        };
    }

    function createRange(period, startDate, endDateExclusive, endOverride, cutoffSeconds, generatedAtSeconds, previousSpec) {
        const endSeconds = endOverride === undefined ? secondsOf(endDateExclusive) : endOverride;
        const endInclusive = addDays(endDateExclusive, -1);
        const range = {
            period: period,
            startSeconds: secondsOf(startDate),
            endSeconds: endSeconds,
            cutoffSeconds: cutoffSeconds,
            generatedAtSeconds: generatedAtSeconds,
            startDate: dateKey(startDate),
            endDate: dateKey(endInclusive),
            cutoffDate: dateKey(localDateFromSeconds(cutoffSeconds - 1)),
            calendarDays: dayCountInclusive(startDate, endInclusive),
            isPartial: cutoffSeconds < endSeconds,
            previous: previousSpec ? createPrevious(previousSpec.startDate, previousSpec.endDateExclusive) : null
        };
        return range;
    }

    function normalizeGranularity(value) {
        return GRANULARITY_OPTIONS.indexOf(value) >= 0 ? value : 'auto';
    }

    function autoResolvedGranularity(calendarDays) {
        const days = Number(calendarDays);
        if (days <= 14) return 'day';
        if (days <= 31) return '14d';
        if (days <= 366) return 'month';
        if (days <= 1826) return 'quarter';
        return 'year';
    }

    function naturalPeriodAt(timestamp, granularity) {
        if (granularity === 'day') {
            const startDate = localDateFromSeconds(timestamp);
            const endDate = addDays(startDate, 1);
            return {
                key: 'day:' + dateKey(startDate),
                startSeconds: secondsOf(startDate),
                endSeconds: secondsOf(endDate)
            };
        }
        if (granularity === 'year') {
            const date = localDateFromSeconds(timestamp);
            const year = date.getFullYear();
            return {
                key: 'year:' + String(year).padStart(4, '0'),
                startSeconds: secondsOf(localDate(year, 0, 1)),
                endSeconds: secondsOf(localDate(year + 1, 0, 1))
            };
        }
        const bucket = periods.getPeriodRange(timestamp, granularity === '14d' ? '14d' : granularity);
        return {
            key: granularity === '14d' ? bucket.bucketKey : granularity + ':' + bucket.bucketKey,
            startSeconds: Math.floor(bucket.startSeconds),
            endSeconds: Math.floor(bucket.endSeconds)
        };
    }

    function countSegments(rangeValue, granularity) {
        let cursor = rangeValue.startSeconds;
        let count = 0;
        while (cursor < rangeValue.cutoffSeconds) {
            const natural = naturalPeriodAt(cursor, granularity);
            if (!(natural.endSeconds > cursor)) {
                throw new Error('Unable to advance ' + granularity + ' segment');
            }
            count += 1;
            cursor = natural.endSeconds;
        }
        return count;
    }

    function resolveGranularity(rangeValue, granularity) {
        const requested = normalizeGranularity(granularity);
        if (requested === 'none') {
            return {
                requested: 'none',
                resolved: 'none',
                segmentCount: 0,
                segments: [],
                error: undefined
            };
        }
        let resolved = requested;
        if (requested === 'auto') {
            let days = Number(rangeValue && rangeValue.calendarDays);
            if (!Number.isFinite(days)) {
                const startDate = localDateFromSeconds(rangeValue.startSeconds);
                const endInclusive = localDateFromSeconds(rangeValue.endSeconds - 1);
                days = dayCountInclusive(startDate, endInclusive);
            }
            resolved = autoResolvedGranularity(days);
        }
        const count = countSegments(rangeValue, resolved);
        if (count > SEGMENT_LIMIT) {
            return {
                requested: requested,
                resolved: resolved,
                segmentCount: count,
                segments: [],
                error: { code: 'too_many_segments', count: count }
            };
        }
        const segments = [];
        let cursor = rangeValue.startSeconds;
        while (cursor < rangeValue.cutoffSeconds) {
            const natural = naturalPeriodAt(cursor, resolved);
            const startSeconds = Math.max(natural.startSeconds, rangeValue.startSeconds);
            const endSeconds = Math.min(natural.endSeconds, rangeValue.cutoffSeconds);
            const fullStartDate = localDateFromSeconds(natural.startSeconds);
            const fullEndDate = localDateFromSeconds(natural.endSeconds - 1);
            segments.push({
                key: natural.key,
                startSeconds: startSeconds,
                endSeconds: endSeconds,
                startDate: dateKey(localDateFromSeconds(startSeconds)),
                endDate: dateKey(localDateFromSeconds(endSeconds - 1)),
                fullStartSeconds: natural.startSeconds,
                fullEndSeconds: natural.endSeconds,
                fullStartDate: dateKey(fullStartDate),
                fullEndDate: dateKey(fullEndDate),
                isPartial: startSeconds !== natural.startSeconds || endSeconds !== natural.endSeconds
            });
            cursor = natural.endSeconds;
        }
        return {
            requested: requested,
            resolved: resolved,
            segmentCount: segments.length,
            segments: segments,
            error: undefined
        };
    }

    const DIFFICULTY_KEYS = ['<1200', '1200-1399', '1400-1599', '1600-1799', '1800-1999', '2000-2199', '2200-2399', '>=2400'];
    const ATTEMPT_KEYS = ['1', '2', '3-5', '>5'];
    const SPEED_KEYS = ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h'];
    const TIME_OF_DAY_KEYS = ['00-03', '04-07', '08-11', '12-15', '16-19', '20-23'];
    const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const ERROR_DIAGNOSIS_KEYS = ['test1_2', 'test3_10', 'test11_50', 'test50plus'];
    const VERDICT_LABELS = {
        OK: 'AC',
        WRONG_ANSWER: 'WA',
        TIME_LIMIT_EXCEEDED: 'TLE',
        MEMORY_LIMIT_EXCEEDED: 'MLE',
        COMPILATION_ERROR: 'CE',
        RUNTIME_ERROR: 'RE',
        PASSED_PRETESTS: 'PRETEST'
    };

    function roundTo(value, digits) {
        const factor = Math.pow(10, digits);
        return Math.round(value * factor) / factor;
    }

    function meanOf(values) {
        if (!Array.isArray(values) || values.length === 0) return null;
        let sum = 0;
        for (const value of values) sum += value;
        return sum / values.length;
    }

    function medianOf(values) {
        if (!Array.isArray(values) || values.length === 0) return null;
        const sorted = values.slice().sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        if (sorted.length % 2 === 1) return sorted[middle];
        return (sorted[middle - 1] + sorted[middle]) / 2;
    }

    function compareSubmissionOrder(a, b) {
        const timeDiff = (Number(a && a.creationTimeSeconds) || 0) - (Number(b && b.creationTimeSeconds) || 0);
        if (timeDiff !== 0) return timeDiff;
        const aId = Number(a && a.id);
        const bId = Number(b && b.id);
        if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) return aId - bId;
        return String(a && a.id || '').localeCompare(String(b && b.id || ''));
    }

    function problemUrl(contestId, index) {
        const id = Number(contestId);
        if (!Number.isFinite(id) || index === undefined || index === null || index === '') return '';
        return 'https://codeforces.com/' + (id < 10000 ? 'problemset/problem/' : 'problemset/gymProblem/') + id + '/' + encodeURIComponent(String(index));
    }

    function isPendingSubmission(submission) {
        return Boolean(submission && typeof submission === 'object' && isPendingVerdict(submission.verdict));
    }

    function maxFiniteField(items, field) {
        let max = null;
        if (!Array.isArray(items)) return max;
        for (const item of items) {
            if (!item || typeof item !== 'object') continue;
            const value = Number(item[field]);
            if (!Number.isFinite(value)) continue;
            if (max === null || value > max) max = value;
        }
        return max;
    }

    function solvedRecordsUpTo(submissions, cutoffSeconds) {
        const filtered = [];
        if (Array.isArray(submissions)) {
            for (const submission of submissions) {
                if (!submission || typeof submission !== 'object') continue;
                const time = Number(submission.creationTimeSeconds);
                if (!Number.isFinite(time) || time >= cutoffSeconds) continue;
                filtered.push(submission);
            }
        }
        return periods.buildSolvedRecords(filtered);
    }

    function collectValidUpTo(submissions, cutoffSeconds) {
        const collected = [];
        if (Array.isArray(submissions)) {
            for (const submission of submissions) {
                if (!isJudgeableSubmission(submission)) continue;
                const time = Number(submission.creationTimeSeconds);
                if (time >= cutoffSeconds) continue;
                collected.push(submission);
            }
        }
        collected.sort(compareSubmissionOrder);
        return collected;
    }

    function buildFirstOkByProblem(validSubmissions) {
        const firstOk = new Map();
        for (const submission of validSubmissions) {
            const key = problemKey(submission.problem);
            if (!key) continue;
            if (submission.verdict === 'OK' && !firstOk.has(key)) firstOk.set(key, submission);
        }
        return firstOk;
    }

    function groupAttemptsByProblem(validSubmissions) {
        const grouped = new Map();
        for (const submission of validSubmissions) {
            const key = problemKey(submission.problem);
            if (!key) continue;
            let list = grouped.get(key);
            if (!list) {
                list = [];
                grouped.set(key, list);
            }
            list.push(submission);
        }
        return grouped;
    }

    function normalizedRatingEntries(ratings) {
        const entries = [];
        if (Array.isArray(ratings)) {
            ratings.forEach((rating, index) => {
                if (!rating || typeof rating !== 'object') return;
                const time = Number(rating.ratingUpdateTimeSeconds);
                const value = Number(rating.newRating);
                if (!Number.isFinite(time) || !Number.isFinite(value)) return;
                entries.push({ time: time, value: value, contestId: rating.contestId, index: index });
            });
        }
        entries.sort((a, b) => {
            if (a.time !== b.time) return a.time - b.time;
            const aId = Number(a.contestId);
            const bId = Number(b.contestId);
            if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) return aId - bId;
            const idDiff = String(a.contestId === undefined ? '' : a.contestId).localeCompare(String(b.contestId === undefined ? '' : b.contestId));
            if (idDiff !== 0) return idDiff;
            return a.index - b.index;
        });
        return entries;
    }

    function ratingAt(entries, bound) {
        let value = null;
        for (const entry of entries) {
            if (entry.time >= bound) break;
            value = entry.value;
        }
        return value;
    }

    function classifySession(session) {
        if (!session || typeof session !== 'object' || session.isGym) return null;
        const time = Number(session.startTimeSeconds);
        if (!Number.isFinite(time)) return null;
        if (session.participantType === 'VIRTUAL') return 'vp';
        if (session.isRatedOfficial) return 'official';
        return 'other';
    }

    function countContests(sessions, startSeconds, cutoffSeconds) {
        let official = 0;
        let other = 0;
        let vp = 0;
        if (Array.isArray(sessions)) {
            for (const session of sessions) {
                const type = classifySession(session);
                if (!type) continue;
                const time = Number(session.startTimeSeconds);
                if (time < startSeconds || time >= cutoffSeconds) continue;
                if (type === 'vp') vp += 1;
                else if (type === 'official') official += 1;
                else other += 1;
            }
        }
        return {
            totalContestCount: official + other,
            officialRatedCount: official,
            otherContestCount: other,
            vpCount: vp,
            allSessionCount: official + other + vp
        };
    }

    function uniqueTags(tags) {
        const result = [];
        const seen = new Set();
        if (!Array.isArray(tags)) return result;
        for (const tag of tags) {
            if (tag === undefined || tag === null || tag === '') continue;
            const value = String(tag);
            if (seen.has(value)) continue;
            seen.add(value);
            result.push(value);
        }
        return result;
    }

    function collectFirstAcRecords(solvedRecords, startSeconds, cutoffSeconds) {
        const records = [];
        if (!Array.isArray(solvedRecords)) return records;
        for (const record of solvedRecords) {
            if (!record) continue;
            const time = Number(record.firstAcTimeSeconds);
            if (!Number.isFinite(time) || time < startSeconds || time >= cutoffSeconds) continue;
            records.push(record);
        }
        return records;
    }

    function collectValidSubmissionsInWindow(submissions, startSeconds, cutoffSeconds) {
        const valid = [];
        if (!Array.isArray(submissions)) return valid;
        for (const submission of submissions) {
            if (!isJudgeableSubmission(submission)) continue;
            const time = Number(submission.creationTimeSeconds);
            if (!Number.isFinite(time) || time < startSeconds || time >= cutoffSeconds) continue;
            valid.push(submission);
        }
        return valid;
    }

    function difficultyBucketIndex(rating) {
        if (rating < 1200) return 0;
        if (rating < 1400) return 1;
        if (rating < 1600) return 2;
        if (rating < 1800) return 3;
        if (rating < 2000) return 4;
        if (rating < 2200) return 5;
        if (rating < 2400) return 6;
        return 7;
    }

    function buildDifficulty(records, stats) {
        const rated = records.filter(record => Number.isFinite(Number(record.rating)) && Number(record.rating) > 0);
        const counts = DIFFICULTY_KEYS.map(() => 0);
        for (const record of rated) counts[difficultyBucketIndex(Number(record.rating))] += 1;
        return {
            ratedCount: rated.length,
            unratedCount: records.length - rated.length,
            bins: DIFFICULTY_KEYS.map((key, index) => ({
                key: key,
                count: counts[index],
                percent: rated.length > 0 ? roundTo(counts[index] / rated.length * 100, 1) : 0
            })),
            meanRating: stats ? stats.avgRating : null,
            medianRating: stats ? stats.medianRating : null,
            maxRating: stats ? stats.maxRating : null
        };
    }

    function attemptBucketIndex(attempts) {
        if (attempts <= 1) return 0;
        if (attempts === 2) return 1;
        if (attempts <= 5) return 2;
        return 3;
    }

    function buildAttempts(records) {
        const total = records.length;
        const counts = ATTEMPT_KEYS.map(() => 0);
        for (const record of records) {
            const attempts = 1 + (Number(record.wrongAttemptsBeforeAc) || 0);
            counts[attemptBucketIndex(attempts)] += 1;
        }
        return {
            total: total,
            bins: ATTEMPT_KEYS.map((key, index) => ({
                key: key,
                count: counts[index],
                percent: total > 0 ? roundTo(counts[index] / total * 100, 1) : 0
            }))
        };
    }

    function speedBucketIndex(minutes) {
        if (minutes <= 10) return 0;
        if (minutes <= 30) return 1;
        if (minutes <= 60) return 2;
        if (minutes <= 120) return 3;
        if (minutes <= 240) return 4;
        return 5;
    }

    function buildSpeed(records) {
        const total = records.length;
        const counts = SPEED_KEYS.map(() => 0);
        let validCount = 0;
        for (const record of records) {
            if (record.relativeTimeSeconds === undefined || record.relativeTimeSeconds === null || record.relativeTimeSeconds === '') continue;
            const relative = Number(record.relativeTimeSeconds);
            if (!Number.isFinite(relative) || relative < 0 || relative >= 2147483647) continue;
            counts[speedBucketIndex(relative / 60)] += 1;
            validCount += 1;
        }
        return {
            total: total,
            validCount: validCount,
            bins: SPEED_KEYS.map((key, index) => ({
                key: key,
                count: counts[index],
                percent: validCount > 0 ? roundTo(counts[index] / validCount * 100, 1) : 0
            }))
        };
    }

    function verdictLabel(code) {
        return Object.prototype.hasOwnProperty.call(VERDICT_LABELS, code) ? VERDICT_LABELS[code] : code;
    }

    function buildVerdicts(validSubmissions) {
        const total = validSubmissions.length;
        const counts = new Map();
        for (const submission of validSubmissions) {
            const code = submission.verdict;
            if (!code) continue;
            counts.set(code, (counts.get(code) || 0) + 1);
        }
        const rows = [];
        counts.forEach((count, code) => {
            rows.push({
                code: code,
                label: verdictLabel(code),
                count: count,
                percent: total > 0 ? roundTo(count / total * 100, 1) : 0
            });
        });
        rows.sort((a, b) => {
            if (b.count !== a.count) return b.count - a.count;
            const labelDiff = String(a.label).localeCompare(String(b.label));
            if (labelDiff !== 0) return labelDiff;
            return String(a.code).localeCompare(String(b.code));
        });
        return { total: total, rows: rows };
    }

    function buildErrorDiagnosis(validSubmissions) {
        const counts = ERROR_DIAGNOSIS_KEYS.map(() => 0);
        let total = 0;
        for (const submission of validSubmissions) {
            if (submission.verdict !== 'WRONG_ANSWER' && submission.verdict !== 'TIME_LIMIT_EXCEEDED') continue;
            const passed = Number(submission.passedTestCount) || 0;
            let index = 0;
            if (passed >= 50) index = 3;
            else if (passed >= 10) index = 2;
            else if (passed >= 2) index = 1;
            counts[index] += 1;
            total += 1;
        }
        return {
            total: total,
            rows: ERROR_DIAGNOSIS_KEYS.map((key, index) => ({
                key: key,
                count: counts[index],
                percent: total > 0 ? roundTo(counts[index] / total * 100, 1) : 0
            }))
        };
    }

    function buildTags(currentFirstAcProblems, allTimeFirstAcRecords, currentValidSubmissions, unsolvedProblems) {
        const rows = new Map();
        function ensure(tag) {
            let row = rows.get(tag);
            if (!row) {
                row = {
                    tag: tag,
                    periodFirstAc: 0,
                    periodOneShot: 0,
                    periodTriesSum: 0,
                    periodTriesCount: 0,
                    periodFailedSubmissions: 0,
                    periodUnsolvedProblems: 0,
                    allTimeFirstAc: 0,
                    allTimeTriesSum: 0,
                    allTimeTriesCount: 0
                };
                rows.set(tag, row);
            }
            return row;
        }
        for (const problem of currentFirstAcProblems) {
            const wrong = Number(problem.wrongBeforeAc) || 0;
            for (const tag of uniqueTags(problem.tags)) {
                const row = ensure(tag);
                row.periodFirstAc += 1;
                if (wrong === 0) row.periodOneShot += 1;
                row.periodTriesSum += 1 + wrong;
                row.periodTriesCount += 1;
            }
        }
        for (const submission of currentValidSubmissions) {
            if (submission.verdict === 'OK') continue;
            const tags = submission.problem && Array.isArray(submission.problem.tags) ? submission.problem.tags : [];
            for (const tag of uniqueTags(tags)) ensure(tag).periodFailedSubmissions += 1;
        }
        for (const problem of unsolvedProblems) {
            for (const tag of uniqueTags(problem.tags)) ensure(tag).periodUnsolvedProblems += 1;
        }
        for (const record of allTimeFirstAcRecords) {
            const wrong = Number(record.wrongAttemptsBeforeAc) || 0;
            for (const tag of uniqueTags(record.tags)) {
                const row = ensure(tag);
                row.allTimeFirstAc += 1;
                row.allTimeTriesSum += 1 + wrong;
                row.allTimeTriesCount += 1;
            }
        }
        const result = [];
        rows.forEach(row => {
            if (row.periodFirstAc === 0 && row.periodFailedSubmissions === 0 && row.periodUnsolvedProblems === 0) return;
            result.push({
                tag: row.tag,
                periodFirstAc: row.periodFirstAc,
                periodOneShot: row.periodOneShot,
                periodOneShotRate: row.periodFirstAc > 0 ? roundTo(row.periodOneShot / row.periodFirstAc * 100, 1) : 0,
                periodAvgTries: row.periodTriesCount > 0 ? roundTo(row.periodTriesSum / row.periodTriesCount, 2) : null,
                periodFailedSubmissions: row.periodFailedSubmissions,
                periodUnsolvedProblems: row.periodUnsolvedProblems,
                allTimeFirstAc: row.allTimeFirstAc,
                allTimeAvgTries: row.allTimeTriesCount > 0 ? roundTo(row.allTimeTriesSum / row.allTimeTriesCount, 2) : null
            });
        });
        result.sort((a, b) => {
            if (b.periodFirstAc !== a.periodFirstAc) return b.periodFirstAc - a.periodFirstAc;
            if (b.periodFailedSubmissions !== a.periodFailedSubmissions) return b.periodFailedSubmissions - a.periodFailedSubmissions;
            return a.tag.localeCompare(b.tag);
        });
        return result;
    }

    function buildLanguages(currentValidSubmissions, currentFirstAcProblems) {
        const groups = new Map();
        function ensure(language) {
            let row = groups.get(language);
            if (!row) {
                row = {
                    language: language,
                    validSubmissions: 0,
                    acSubmissions: 0,
                    firstAcCount: 0,
                    firstAcRatingSum: 0,
                    firstAcRatedCount: 0,
                    oneShotCount: 0,
                    firstAcTriesSum: 0
                };
                groups.set(language, row);
            }
            return row;
        }
        for (const submission of currentValidSubmissions) {
            const language = submission.programmingLanguage === undefined || submission.programmingLanguage === null ? '' : String(submission.programmingLanguage);
            const row = ensure(language);
            row.validSubmissions += 1;
            if (submission.verdict === 'OK') row.acSubmissions += 1;
        }
        for (const problem of currentFirstAcProblems) {
            const language = problem.language === undefined || problem.language === null ? '' : String(problem.language);
            const row = ensure(language);
            const wrong = Number(problem.wrongBeforeAc) || 0;
            row.firstAcCount += 1;
            row.firstAcTriesSum += 1 + wrong;
            if (wrong === 0) row.oneShotCount += 1;
            const rating = Number(problem.rating);
            if (problem.rating !== null && problem.rating !== undefined && Number.isFinite(rating)) {
                row.firstAcRatingSum += rating;
                row.firstAcRatedCount += 1;
            }
        }
        const result = [];
        groups.forEach(row => {
            result.push({
                language: row.language,
                validSubmissions: row.validSubmissions,
                acSubmissions: row.acSubmissions,
                firstAcCount: row.firstAcCount,
                avgFirstAcRating: row.firstAcRatedCount > 0 ? roundTo(row.firstAcRatingSum / row.firstAcRatedCount, 1) : null,
                oneShotRate: row.firstAcCount > 0 ? roundTo(row.oneShotCount / row.firstAcCount * 100, 1) : 0,
                avgAttempts: row.firstAcCount > 0 ? roundTo(row.firstAcTriesSum / row.firstAcCount, 2) : null
            });
        });
        result.sort((a, b) => {
            if (b.validSubmissions !== a.validSubmissions) return b.validSubmissions - a.validSubmissions;
            return a.language.localeCompare(b.language);
        });
        return result;
    }

    function buildHabits(validSubmissions) {
        const total = validSubmissions.length;
        const timeCounts = TIME_OF_DAY_KEYS.map(() => 0);
        const weekdayCounts = WEEKDAY_KEYS.map(() => 0);
        for (const submission of validSubmissions) {
            const date = new Date(Number(submission.creationTimeSeconds) * 1000);
            timeCounts[Math.min(5, Math.floor(date.getHours() / 4))] += 1;
            weekdayCounts[(date.getDay() + 6) % 7] += 1;
        }
        return {
            timeOfDay: TIME_OF_DAY_KEYS.map((key, index) => ({
                key: key,
                count: timeCounts[index],
                percent: total > 0 ? roundTo(timeCounts[index] / total * 100, 1) : 0
            })),
            weekdays: WEEKDAY_KEYS.map((key, index) => ({
                key: key,
                count: weekdayCounts[index],
                percent: total > 0 ? roundTo(weekdayCounts[index] / total * 100, 1) : 0
            }))
        };
    }

    function finiteOrNull(value) {
        if (value === undefined || value === null || value === '') return null;
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    function positiveOrNull(value) {
        const number = finiteOrNull(value);
        return number !== null && number > 0 ? number : null;
    }

    function compareContestIds(a, b) {
        const aNum = Number(a);
        const bNum = Number(b);
        if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) return aNum - bNum;
        return String(a === undefined || a === null ? '' : a).localeCompare(String(b === undefined || b === null ? '' : b));
    }

    function contestWindowSummary(sessions, startSeconds, cutoffSeconds) {
        const counts = countContests(sessions, startSeconds, cutoffSeconds);
        return {
            totalContestCount: counts.totalContestCount,
            officialRatedCount: counts.officialRatedCount,
            otherContestCount: counts.otherContestCount,
            vpCount: counts.vpCount,
            allSessionCount: counts.allSessionCount
        };
    }

    function buildContestSessionDetails(sessions, startSeconds, cutoffSeconds) {
        const result = [];
        if (!Array.isArray(sessions)) return result;
        for (const session of sessions) {
            if (!session || typeof session !== 'object' || session.isGym) continue;
            const time = Number(session.startTimeSeconds);
            if (!Number.isFinite(time) || time < startSeconds || time >= cutoffSeconds) continue;
            const hasId = session.contestId !== undefined && session.contestId !== null && session.contestId !== '';
            const contestId = hasId ? session.contestId : null;
            const name = session.contestName || (hasId ? 'Contest ' + String(session.contestId) : 'Contest');
            const url = hasId ? 'https://codeforces.com/contest/' + encodeURIComponent(String(session.contestId)) : '';
            const oldRating = finiteOrNull(session.oldRating);
            const newRating = finiteOrNull(session.newRating);
            const ratingDelta = session.isRatedOfficial && oldRating !== null && newRating !== null ? newRating - oldRating : null;
            result.push({
                contestId: contestId,
                name: name,
                url: url,
                participantType: session.participantType || '',
                startSeconds: time,
                date: dateKey(localDateFromSeconds(time)),
                solvedCount: Array.isArray(session.solvedProblems) ? session.solvedProblems.length : 0,
                upsolvedCount: Array.isArray(session.upsolvedProblems) ? session.upsolvedProblems.length : 0,
                estimatedPerf: finiteOrNull(session.estimatedPerf),
                oldRating: oldRating,
                newRating: newRating,
                ratingDelta: ratingDelta,
                maxSolvedRating: positiveOrNull(session.maxSolvedRating)
            });
        }
        result.sort((a, b) => a.startSeconds - b.startSeconds || compareContestIds(a.contestId, b.contestId));
        return result;
    }

    function maxConsecutiveDays(dayNumbers) {
        if (!dayNumbers || dayNumbers.length === 0) return 0;
        const sorted = dayNumbers.slice().sort((a, b) => a - b);
        let best = 1;
        let current = 1;
        for (let i = 1; i < sorted.length; i += 1) {
            if (sorted[i] === sorted[i - 1]) continue;
            if (sorted[i] === sorted[i - 1] + 1) current += 1;
            else current = 1;
            if (current > best) best = current;
        }
        return best;
    }

    function windowStats(options) {
        const opts = options || {};
        const startSeconds = opts.startSeconds;
        const cutoffSeconds = opts.cutoffSeconds;
        const submissions = Array.isArray(opts.submissions) ? opts.submissions : [];
        const solvedRecords = Array.isArray(opts.solvedRecords) ? opts.solvedRecords : [];
        const sessions = Array.isArray(opts.sessions) ? opts.sessions : [];
        const ratingEntries = Array.isArray(opts.ratingEntries) ? opts.ratingEntries : [];
        const solvedKeys = new Set();
        for (const record of solvedRecords) {
            if (record && record.problemKey) solvedKeys.add(record.problemKey);
        }
        let validCount = 0;
        let okCount = 0;
        let pendingCount = 0;
        const activeDays = new Set();
        const unsolvedKeys = new Set();
        for (const submission of submissions) {
            if (!submission || typeof submission !== 'object') continue;
            const time = Number(submission.creationTimeSeconds);
            if (!Number.isFinite(time) || time < startSeconds || time >= cutoffSeconds) continue;
            if (isPendingVerdict(submission.verdict)) {
                pendingCount += 1;
                continue;
            }
            if (!isJudgeableSubmission(submission)) continue;
            validCount += 1;
            if (submission.verdict === 'OK') okCount += 1;
            activeDays.add(utcDayNumber(localDateFromSeconds(time)));
            const key = problemKey(submission.problem);
            if (key && !solvedKeys.has(key)) unsolvedKeys.add(key);
        }
        const firstAcRecords = [];
        for (const record of solvedRecords) {
            if (!record) continue;
            const time = Number(record.firstAcTimeSeconds);
            if (Number.isFinite(time) && time >= startSeconds && time < cutoffSeconds) firstAcRecords.push(record);
        }
        const ratings = [];
        const attempts = [];
        const effectiveMinutes = [];
        let oneShotCount = 0;
        for (const record of firstAcRecords) {
            const rating = Number(record.rating);
            if (Number.isFinite(rating) && rating > 0) ratings.push(rating);
            const wrong = Number(record.wrongAttemptsBeforeAc) || 0;
            attempts.push(1 + wrong);
            if (wrong === 0) oneShotCount += 1;
            if (record.relativeTimeSeconds !== undefined && record.relativeTimeSeconds !== null) {
                const relative = Number(record.relativeTimeSeconds);
                if (Number.isFinite(relative) && relative >= 0 && relative < 2147483647) {
                    effectiveMinutes.push(relative / 60);
                }
            }
        }
        const firstAcCount = firstAcRecords.length;
        const contestCounts = countContests(sessions, startSeconds, cutoffSeconds);
        const ratingStart = ratingAt(ratingEntries, startSeconds);
        const ratingEnd = ratingAt(ratingEntries, cutoffSeconds);
        return {
            validSubmissions: validCount,
            okSubmissions: okCount,
            acRate: validCount > 0 ? roundTo(okCount / validCount * 100, 1) : 0,
            pendingSubmissions: pendingCount,
            firstAcCount: firstAcCount,
            ratedFirstAcCount: ratings.length,
            unratedFirstAcCount: firstAcCount - ratings.length,
            avgRating: ratings.length > 0 ? roundTo(meanOf(ratings), 1) : null,
            medianRating: ratings.length > 0 ? roundTo(medianOf(ratings), 1) : null,
            maxRating: ratings.length > 0 ? Math.max.apply(null, ratings) : null,
            oneShotCount: oneShotCount,
            oneShotRate: firstAcCount > 0 ? roundTo(oneShotCount / firstAcCount * 100, 1) : 0,
            avgAttempts: attempts.length > 0 ? roundTo(meanOf(attempts), 2) : null,
            medianEffectiveMinutes: effectiveMinutes.length > 0 ? roundTo(medianOf(effectiveMinutes), 1) : null,
            effectiveTimeCount: effectiveMinutes.length,
            activeDays: activeDays.size,
            maxStreak: maxConsecutiveDays(Array.from(activeDays)),
            unsolvedCount: unsolvedKeys.size,
            totalContestCount: contestCounts.totalContestCount,
            officialRatedCount: contestCounts.officialRatedCount,
            otherContestCount: contestCounts.otherContestCount,
            vpCount: contestCounts.vpCount,
            ratingStart: ratingStart,
            ratingEnd: ratingEnd,
            ratingChange: ratingStart !== null && ratingEnd !== null ? roundTo(ratingEnd - ratingStart, 1) : null
        };
    }

    function allTimeStartSeconds(rangeValue, submissions, ratings) {
        const earliest = earliestActivitySeconds(submissions, ratings, rangeValue.cutoffSeconds - 1);
        if (earliest === null) return rangeValue.startSeconds;
        return secondsOf(localDateFromSeconds(earliest));
    }

    function buildFirstAcProblems(rangeValue, solvedRecords, firstOkByProblem, attemptsByProblem) {
        const problems = [];
        for (const record of solvedRecords) {
            if (!record) continue;
            const firstAcTimeSeconds = Number(record.firstAcTimeSeconds);
            if (!Number.isFinite(firstAcTimeSeconds) || firstAcTimeSeconds < rangeValue.startSeconds || firstAcTimeSeconds >= rangeValue.cutoffSeconds) continue;
            const key = record.problemKey;
            const firstOk = firstOkByProblem.get(key) || null;
            let wrongInPeriod = 0;
            const attempts = attemptsByProblem.get(key) || [];
            for (const submission of attempts) {
                if (submission.verdict === 'OK') break;
                if (Number(submission.creationTimeSeconds) >= rangeValue.startSeconds) wrongInPeriod += 1;
            }
            const hasContestId = record.contestId !== undefined && record.contestId !== null && record.contestId !== '';
            problems.push({
                problemKey: key,
                contestId: hasContestId ? record.contestId : null,
                index: record.index !== undefined && record.index !== null ? record.index : null,
                name: record.name,
                url: problemUrl(hasContestId ? record.contestId : null, record.index),
                rating: record.rating === undefined || record.rating === null ? null : Number(record.rating),
                tags: Array.isArray(record.tags) ? record.tags.slice() : [],
                firstAcTimeSeconds: firstAcTimeSeconds,
                wrongBeforeAc: Number(record.wrongAttemptsBeforeAc) || 0,
                wrongInPeriod: wrongInPeriod,
                relativeTimeSeconds: record.relativeTimeSeconds === undefined ? null : record.relativeTimeSeconds,
                language: firstOk && firstOk.programmingLanguage ? String(firstOk.programmingLanguage) : ''
            });
        }
        problems.sort((a, b) => a.firstAcTimeSeconds - b.firstAcTimeSeconds || a.problemKey.localeCompare(b.problemKey));
        return problems;
    }

    function buildUnsolvedProblems(rangeValue, solvedRecords, submissions) {
        const solvedKeys = new Set();
        for (const record of solvedRecords) {
            if (record && record.problemKey) solvedKeys.add(record.problemKey);
        }
        const grouped = new Map();
        for (const submission of submissions) {
            if (!isJudgeableSubmission(submission)) continue;
            const time = Number(submission.creationTimeSeconds);
            if (time < rangeValue.startSeconds || time >= rangeValue.cutoffSeconds) continue;
            const key = problemKey(submission.problem);
            if (!key || solvedKeys.has(key)) continue;
            let list = grouped.get(key);
            if (!list) {
                list = [];
                grouped.set(key, list);
            }
            list.push(submission);
        }
        const problems = [];
        for (const [key, group] of grouped) {
            group.sort(compareSubmissionOrder);
            const latest = group[group.length - 1];
            const latestProblem = latest.problem || {};
            const tags = [];
            const languageSet = new Set();
            for (const submission of group) {
                const problem = submission.problem || {};
                const problemTags = Array.isArray(problem.tags) ? problem.tags : [];
                for (const tag of problemTags) {
                    if (tag !== undefined && tag !== null && tag !== '' && tags.indexOf(tag) < 0) tags.push(tag);
                }
                const language = submission.programmingLanguage === undefined || submission.programmingLanguage === null ? '' : String(submission.programmingLanguage);
                if (language) languageSet.add(language);
            }
            const hasContestId = latestProblem.contestId !== undefined && latestProblem.contestId !== null && latestProblem.contestId !== '';
            const index = latestProblem.index !== undefined && latestProblem.index !== null ? latestProblem.index : null;
            const rating = Number(latestProblem.rating);
            const name = latestProblem.name || (index !== null ? String(index) : key);
            problems.push({
                problemKey: key,
                contestId: hasContestId ? latestProblem.contestId : null,
                index: index,
                name: name,
                url: problemUrl(hasContestId ? latestProblem.contestId : null, index),
                rating: Number.isFinite(rating) && rating > 0 ? rating : null,
                tags: tags,
                failedInPeriod: group.length,
                lastAttemptTimeSeconds: Number(latest.creationTimeSeconds),
                lastVerdict: latest.verdict || '',
                languages: Array.from(languageSet).sort()
            });
        }
        problems.sort((a, b) => {
            if (b.failedInPeriod !== a.failedInPeriod) return b.failedInPeriod - a.failedInPeriod;
            if (b.lastAttemptTimeSeconds !== a.lastAttemptTimeSeconds) return b.lastAttemptTimeSeconds - a.lastAttemptTimeSeconds;
            return a.problemKey.localeCompare(b.problemKey);
        });
        return problems;
    }

    function resolveRange(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const period = opts.period;
        if (PERIODS.indexOf(period) < 0) return fail('invalid_period');

        const nowSeconds = resolveNowSeconds(opts.nowSeconds);
        const generatedAtSeconds = Math.floor(nowSeconds);
        const nowDate = new Date(generatedAtSeconds * 1000);
        const currentYear = nowDate.getFullYear();
        const currentMonth = nowDate.getMonth() + 1;
        const currentQuarter = Math.floor(nowDate.getMonth() / 3) + 1;
        const today = localDate(currentYear, currentMonth - 1, nowDate.getDate());
        const cutoffLimit = generatedAtSeconds + 1;

        if (period === 'all') {
            const earliest = earliestActivitySeconds(opts.submissions, opts.ratings, generatedAtSeconds);
            const startDate = earliest === null ? today : localDateFromSeconds(earliest);
            const endDateExclusive = addDays(today, 1);
            return {
                ok: true,
                range: createRange('all', startDate, endDateExclusive, cutoffLimit, cutoffLimit, generatedAtSeconds, null)
            };
        }

        if (period === 'custom') {
            if (opts.startDate === undefined || opts.startDate === null || opts.startDate === '' ||
                opts.endDate === undefined || opts.endDate === null || opts.endDate === '') {
                return fail('custom_required');
            }
            const startDate = parseLocalDate(opts.startDate);
            const endDate = parseLocalDate(opts.endDate);
            if (!startDate || !endDate) return fail('invalid_date');
            if (compareLocalDates(startDate, endDate) > 0) return fail('end_before_start');
            if (compareLocalDates(endDate, today) > 0) return fail('future_end');
            const endDateExclusive = addDays(endDate, 1);
            const endSeconds = secondsOf(endDateExclusive);
            const cutoffSeconds = Math.min(endSeconds, cutoffLimit);
            const calendarDays = dayCountInclusive(startDate, endDate);
            const previousSpec = {
                startDate: addDays(startDate, -calendarDays),
                endDateExclusive: startDate
            };
            return {
                ok: true,
                range: createRange('custom', startDate, endDateExclusive, undefined, cutoffSeconds, generatedAtSeconds, previousSpec)
            };
        }

        if (Object.prototype.hasOwnProperty.call(LAST_PERIOD_DAYS, period)) {
            const count = LAST_PERIOD_DAYS[period];
            const startDate = addDays(today, -(count - 1));
            const endDateExclusive = addDays(today, 1);
            const previousSpec = {
                startDate: addDays(startDate, -count),
                endDateExclusive: startDate
            };
            return {
                ok: true,
                range: createRange(period, startDate, endDateExclusive, undefined, Math.min(secondsOf(endDateExclusive), cutoffLimit), generatedAtSeconds, previousSpec)
            };
        }

        let year = parseIntegerOption(opts.year, currentYear);
        if (!Number.isInteger(year) || year < MIN_YEAR) return fail('invalid_year');

        if (period === 'month') {
            let month = parseIntegerOption(opts.month, currentMonth);
            if (!Number.isInteger(month) || month < 1 || month > 12) return fail('invalid_month');
            if (year > currentYear || (year === currentYear && month > currentMonth)) return fail('future_period');
            const startDate = localDate(year, month - 1, 1);
            const endDateExclusive = localDate(year, month, 1);
            const previousStart = localDate(year, month - 2, 1);
            return {
                ok: true,
                range: createRange('month', startDate, endDateExclusive, undefined, Math.min(secondsOf(endDateExclusive), cutoffLimit), generatedAtSeconds, {
                    startDate: previousStart,
                    endDateExclusive: startDate
                })
            };
        }

        if (period === 'quarter') {
            let quarter = parseIntegerOption(opts.quarter, currentQuarter);
            if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) return fail('invalid_quarter');
            if (year > currentYear || (year === currentYear && quarter > currentQuarter)) return fail('future_period');
            const startMonth = (quarter - 1) * 3;
            const startDate = localDate(year, startMonth, 1);
            const endDateExclusive = localDate(year, startMonth + 3, 1);
            const previousStart = localDate(year, startMonth - 3, 1);
            return {
                ok: true,
                range: createRange('quarter', startDate, endDateExclusive, undefined, Math.min(secondsOf(endDateExclusive), cutoffLimit), generatedAtSeconds, {
                    startDate: previousStart,
                    endDateExclusive: startDate
                })
            };
        }

        if (period === 'year') {
            if (year > currentYear) return fail('future_period');
            const startDate = localDate(year, 0, 1);
            const endDateExclusive = localDate(year + 1, 0, 1);
            const previousStart = localDate(year - 1, 0, 1);
            return {
                ok: true,
                range: createRange('year', startDate, endDateExclusive, undefined, Math.min(secondsOf(endDateExclusive), cutoffLimit), generatedAtSeconds, {
                    startDate: previousStart,
                    endDateExclusive: startDate
                })
            };
        }

        return fail('invalid_period');
    }

    function buildReportModel(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const submissions = Array.isArray(opts.submissions) ? opts.submissions : [];
        const ratings = Array.isArray(opts.ratings) ? opts.ratings : [];
        const sessions = Array.isArray(opts.sessions) ? opts.sessions : [];
        const rangeResult = resolveRange({
            period: opts.period,
            year: opts.year,
            month: opts.month,
            quarter: opts.quarter,
            startDate: opts.startDate,
            endDate: opts.endDate,
            nowSeconds: opts.nowSeconds,
            submissions: submissions,
            ratings: ratings
        });
        if (!rangeResult.ok) {
            const error = new Error(rangeResult.error.code);
            error.code = rangeResult.error.code;
            throw error;
        }
        const rangeValue = rangeResult.range;
        const granularityResult = resolveGranularity(rangeValue, opts.granularity);
        if (granularityResult.error) {
            const error = new Error(granularityResult.error.code);
            error.code = granularityResult.error.code;
            if (granularityResult.error.count !== undefined) error.count = granularityResult.error.count;
            throw error;
        }
        const currentCutoff = rangeValue.cutoffSeconds;
        const solvedAtCurrent = solvedRecordsUpTo(submissions, currentCutoff);
        const validUpToCurrent = collectValidUpTo(submissions, currentCutoff);
        const firstOkByProblem = buildFirstOkByProblem(validUpToCurrent);
        const attemptsByProblem = groupAttemptsByProblem(validUpToCurrent);
        const ratingEntries = normalizedRatingEntries(ratings);
        const currentStats = windowStats({
            startSeconds: rangeValue.startSeconds,
            cutoffSeconds: currentCutoff,
            submissions: submissions,
            solvedRecords: solvedAtCurrent,
            sessions: sessions,
            ratingEntries: ratingEntries
        });
        let previousStats = null;
        if (rangeValue.previous) {
            const previousSolved = solvedRecordsUpTo(submissions, rangeValue.previous.cutoffSeconds);
            previousStats = windowStats({
                startSeconds: rangeValue.previous.startSeconds,
                cutoffSeconds: rangeValue.previous.cutoffSeconds,
                submissions: submissions,
                solvedRecords: previousSolved,
                sessions: sessions,
                ratingEntries: ratingEntries
            });
        }
        const allTimeStart = allTimeStartSeconds(rangeValue, submissions, ratings);
        const allTimeStats = windowStats({
            startSeconds: allTimeStart,
            cutoffSeconds: currentCutoff,
            submissions: submissions,
            solvedRecords: solvedAtCurrent,
            sessions: sessions,
            ratingEntries: ratingEntries
        });
        const firstAcProblems = buildFirstAcProblems(rangeValue, solvedAtCurrent, firstOkByProblem, attemptsByProblem);
        const unsolvedProblems = buildUnsolvedProblems(rangeValue, solvedAtCurrent, submissions);
        const currentFirstAcRecords = collectFirstAcRecords(solvedAtCurrent, rangeValue.startSeconds, currentCutoff);
        const allTimeFirstAcRecords = collectFirstAcRecords(solvedAtCurrent, allTimeStart, currentCutoff);
        const currentValidSubmissions = collectValidSubmissionsInWindow(submissions, rangeValue.startSeconds, currentCutoff);
        const difficulty = {
            current: buildDifficulty(currentFirstAcRecords, currentStats),
            allTime: buildDifficulty(allTimeFirstAcRecords, allTimeStats)
        };
        const attempts = {
            current: buildAttempts(currentFirstAcRecords),
            allTime: buildAttempts(allTimeFirstAcRecords)
        };
        const speed = buildSpeed(currentFirstAcRecords);
        const verdicts = buildVerdicts(currentValidSubmissions);
        const errorDiagnosis = buildErrorDiagnosis(currentValidSubmissions);
        const tags = buildTags(firstAcProblems, allTimeFirstAcRecords, currentValidSubmissions, unsolvedProblems);
        const languages = buildLanguages(currentValidSubmissions, firstAcProblems);
        const habits = buildHabits(currentValidSubmissions);
        const contests = {
            current: contestWindowSummary(sessions, rangeValue.startSeconds, currentCutoff),
            previous: rangeValue.previous ? contestWindowSummary(sessions, rangeValue.previous.startSeconds, rangeValue.previous.cutoffSeconds) : null,
            allTime: contestWindowSummary(sessions, allTimeStart, currentCutoff),
            sessions: buildContestSessionDetails(sessions, rangeValue.startSeconds, currentCutoff)
        };
        const segments = granularityResult.segments.map(segment => {
            const stats = windowStats({
                startSeconds: segment.startSeconds,
                cutoffSeconds: segment.endSeconds,
                submissions: submissions,
                solvedRecords: solvedAtCurrent,
                sessions: sessions,
                ratingEntries: ratingEntries
            });
            return Object.assign({}, segment, {
                stats: {
                    validSubmissions: stats.validSubmissions,
                    okSubmissions: stats.okSubmissions,
                    acRate: stats.acRate,
                    firstAcCount: stats.firstAcCount,
                    avgRating: stats.avgRating,
                    avgAttempts: stats.avgAttempts,
                    oneShotRate: stats.oneShotRate,
                    contestCount: stats.totalContestCount,
                    vpCount: stats.vpCount
                }
            });
        });
        let pendingTotal = 0;
        for (const submission of submissions) {
            if (isPendingSubmission(submission)) pendingTotal += 1;
        }
        const snapshot = {
            submissionCount: submissions.length,
            ratingCount: ratings.length,
            latestSubmissionSeconds: maxFiniteField(submissions, 'creationTimeSeconds'),
            latestRatingSeconds: maxFiniteField(ratings, 'ratingUpdateTimeSeconds'),
            pendingTotal: pendingTotal,
            pendingPeriod: currentStats.pendingSubmissions
        };
        return {
            language: opts.language === 'zh' ? 'zh' : 'en',
            handle: typeof opts.handle === 'string' ? opts.handle : '',
            includeDetails: opts.includeDetails !== false,
            generatedAtSeconds: rangeValue.generatedAtSeconds,
            timezoneOffsetMinutes: -new Date(rangeValue.generatedAtSeconds * 1000).getTimezoneOffset(),
            range: rangeValue,
            granularity: {
                requested: granularityResult.requested,
                resolved: granularityResult.resolved,
                segmentCount: granularityResult.segmentCount
            },
            snapshot: snapshot,
            overview: {
                current: currentStats,
                previous: previousStats,
                allTime: allTimeStats
            },
            segments: segments,
            difficulty: difficulty,
            attempts: attempts,
            speed: speed,
            verdicts: verdicts,
            errorDiagnosis: errorDiagnosis,
            tags: tags,
            languages: languages,
            habits: habits,
            contests: contests,
            firstAcProblems: firstAcProblems,
            unsolvedProblems: unsolvedProblems
        };
    }

    return {
        PERIODS: PERIODS,
        GRANULARITY_OPTIONS: GRANULARITY_OPTIONS,
        SEGMENT_LIMIT: SEGMENT_LIMIT,
        getCalendarContext: getCalendarContext,
        resolveRange: resolveRange,
        resolveGranularity: resolveGranularity,
        buildReportModel: buildReportModel
    };
});
