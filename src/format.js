(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFText = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // Text formatting helpers. The caller injects translation and HTML escaping.
    function createText(deps) {
        const escapeHtml = deps.escapeHtml;
        const translate = deps.translate;

        function getRatingColor(rating) {
            if (rating >= 3000) return '#FF0000';
            if (rating >= 2600) return '#FF3333';
            if (rating >= 2400) return '#FF7777';
            if (rating >= 2300) return '#FFBB55';
            if (rating >= 2100) return '#FFCC88';
            if (rating >= 1900) return '#FF88FF';
            if (rating >= 1600) return '#CCCCFF';
            if (rating >= 1400) return '#77DDBB';
            if (rating >= 1200) return '#77FF77';
            return '#CCCCCC';
        }

        function formatDate(seconds) {
            const n = Number(seconds);
            if (!Number.isFinite(n)) return '';
            try { return new Date(n * 1000).toLocaleDateString(); } catch (err) { return ''; }
        }

        function formatClock(seconds) {
            const total = Number(seconds);
            if (!Number.isFinite(total) || total < 0 || total >= 2147483647) return '';
            const rounded = Math.max(0, Math.round(total));
            const h = Math.floor(rounded / 3600);
            const m = Math.floor((rounded % 3600) / 60);
            const s = rounded % 60;
            const mm = (m < 10 ? '0' : '') + m;
            const ss = (s < 10 ? '0' : '') + s;
            return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
        }

        // Axis ticks for millisecond values, switching to seconds only for long runs.
        function formatAxisMillis(value) {
            const ms = Number(value);
            if (!Number.isFinite(ms)) return '';
            const abs = Math.abs(ms);
            if (abs >= 10000) {
                const seconds = Math.round(ms / 1000 * 10) / 10;
                return (Number.isInteger(seconds) ? seconds : seconds.toFixed(1)) + ' s';
            }
            return Math.round(ms) + ' ms';
        }

        // Axis ticks locked to one unit so a single axis never mixes ms with s or KB with MiB.
        function formatAxisSeconds(value) {
            const seconds = Number(value) / 1000;
            if (!Number.isFinite(seconds)) return '';
            const rounded = Math.round(seconds * 10) / 10;
            return (Number.isInteger(rounded) ? rounded : rounded.toFixed(1)) + ' s';
        }

        function formatAxisKibibytes(value) {
            const kibibytes = Number(value) / 1024;
            if (!Number.isFinite(kibibytes)) return '';
            const rounded = Math.round(kibibytes * 10) / 10;
            return (Number.isInteger(rounded) ? rounded : rounded.toFixed(1)) + ' KB';
        }

        function formatAxisMebibytes(value) {
            const mebibytes = Number(value) / (1024 * 1024);
            if (!Number.isFinite(mebibytes)) return '';
            const rounded = Math.round(mebibytes * 10) / 10;
            return (Number.isInteger(rounded) ? rounded : rounded.toFixed(1)) + ' MiB';
        }

        // Axis ticks for memory bytes: B below 1 KiB, KB below 512 KiB, MiB above.
        function formatAxisBytes(value) {
            const bytes = Number(value);
            if (!Number.isFinite(bytes)) return '';
            const abs = Math.abs(bytes);
            const round = function (n) { return Math.round(n * 10) / 10; };
            if (abs >= 512 * 1024) return round(bytes / (1024 * 1024)) + ' MiB';
            if (abs >= 1024) return round(bytes / 1024) + ' KB';
            return Math.round(bytes) + ' B';
        }

        // Exact values for tooltips: milliseconds below one second, formatted time otherwise.
        function formatConsumedMillis(value) {
            const ms = Number(value);
            if (!Number.isFinite(ms)) return '';
            if (Math.abs(ms) < 1000) return Math.round(ms) + ' ms';
            const totalSeconds = Math.round(ms / 1000);
            const h = Math.floor(totalSeconds / 3600);
            const m = Math.floor((totalSeconds % 3600) / 60);
            const s = totalSeconds % 60;
            const mm = (m < 10 ? '0' : '') + m;
            const ss = (s < 10 ? '0' : '') + s;
            if (h > 0) return h + ':' + mm + ':' + ss;
            if (m > 0) return m + ':' + ss;
            return totalSeconds >= 60 ? totalSeconds + ' s' : (ms / 1000).toFixed(1) + ' s';
        }

        function validRelativeSeconds(problem) {
            const rel = Number(problem && problem.relativeTimeSeconds);
            return Number.isFinite(rel) && rel >= 0 && rel < 2147483647 ? rel : null;
        }

        function problemUrl(contestId, index) {
            const id = Number(contestId);
            if (!Number.isFinite(id) || index === undefined || index === null || index === '') return '';
            return 'https://codeforces.com/' + (id < 10000 ? 'problemset/problem/' : 'problemset/gymProblem/') + id + '/' + encodeURIComponent(String(index));
        }

        function contestUrl(contestId) {
            const id = Number(contestId);
            if (!Number.isFinite(id)) return '';
            return 'https://codeforces.com/' + (id < 10000 ? 'contest/' : 'gym/') + id;
        }

        function ratingBadgeHtml(rating) {
            const value = Number(rating);
            if (!Number.isFinite(value) || value <= 0) return '';
            return '<span class="cf-badge cf-badge-rating" style="background: ' + getRatingColor(value) + ';">' + value + '</span>';
        }

        function problemRowHtml(problem, options) {
            const opts = options || {};
            const name = escapeHtml((problem.index ? problem.index + '. ' : '') + (problem.name || problem.problemKey || ''));
            const hasUrl = problem.contestId !== undefined && problem.contestId !== null && problem.index !== undefined && problem.index !== null;
            const url = hasUrl ? problemUrl(problem.contestId, problem.index) : '';
            const rating = ratingBadgeHtml(problem.rating);
            let extra = '';
            if (opts.extraText) extra += ' ' + opts.extraText;
            if (opts.attemptText) extra += ' <span class="cf-badge' + (opts.attemptOk ? ' cf-badge-ok' : '') + '">' + escapeHtml(opts.attemptText) + '</span>';
            return '<div class="cf-problem-row">' + (url ? '<a class="cf-problem-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' + name + '</a>' : '<span>' + name + '</span>') + rating + extra + '</div>';
        }

        function deltaHtml(delta, currentPeriod, isTotal, tokens) {
            if (!delta || !delta.direction) return '';
            if (isTotal && currentPeriod && delta.direction === 'down') {
                return ' <span style="color:' + tokens.muted + ';">· ' + escapeHtml(translate('inProgress')) + '</span>';
            }
            let arrow = '–';
            let color = tokens.muted;
            if (delta.direction === 'up') { arrow = '▲'; color = '#2da44e'; }
            else if (delta.direction === 'down') { arrow = '▼'; color = '#f85149'; }
            const diff = Number(delta.diff);
            let diffText = '';
            if (Number.isFinite(diff)) {
                const rounded = Math.abs(diff) >= 10 ? Math.round(diff) : Math.round(diff * 100) / 100;
                diffText = (rounded > 0 ? '+' : '') + rounded;
            }
            return ' <span style="color:' + color + '; font-weight: bold;">' + arrow + ' ' + diffText + '</span>';
        }

        return {
            formatDate: formatDate,
            formatClock: formatClock,
            formatAxisMillis: formatAxisMillis,
            formatAxisSeconds: formatAxisSeconds,
            formatAxisBytes: formatAxisBytes,
            formatAxisKibibytes: formatAxisKibibytes,
            formatAxisMebibytes: formatAxisMebibytes,
            formatConsumedMillis: formatConsumedMillis,
            validRelativeSeconds: validRelativeSeconds,
            problemUrl: problemUrl,
            contestUrl: contestUrl,
            getRatingColor: getRatingColor,
            ratingBadgeHtml: ratingBadgeHtml,
            problemRowHtml: problemRowHtml,
            deltaHtml: deltaHtml,
        };
    }

    return { createText: createText };
});
