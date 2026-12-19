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

    return {
        PERIODS: PERIODS,
        GRANULARITY_OPTIONS: GRANULARITY_OPTIONS,
        SEGMENT_LIMIT: SEGMENT_LIMIT,
        getCalendarContext: getCalendarContext,
        resolveRange: resolveRange,
        resolveGranularity: resolveGranularity
    };
});
