(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFChartEntries = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const SPEED_BUCKETS = ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h'];
    const ATTEMPT_KEYS = ['try1', 'try2', 'try3_5', 'tryMore'];
    const PARTICIPANT_PRIORITY = ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL', 'PRACTICE'];

    function buildOrderedEntries(data, keys, labelFor) {
        const source = data || {};
        const ordered = [];
        (keys || []).forEach(function (key) { ordered.push(key); });
        Object.keys(source).forEach(function (key) {
            if (ordered.indexOf(key) === -1) ordered.push(key);
        });
        return ordered.map(function (key) {
            return { key: key, label: labelFor(key), value: Number(source[key]) || 0 };
        });
    }

    function buildSpeedEntries(data) {
        return SPEED_BUCKETS.map(function (key) {
            return { key: key, label: key, value: Number(data && data[key]) || 0 };
        });
    }

    function buildSortedCountEntries(data, labelFor) {
        return Object.keys(data || {}).map(function (key) {
            return { key: key, label: labelFor ? labelFor(key) : key, value: Number(data[key]) || 0 };
        }).filter(function (entry) { return entry.value > 0; }).sort(function (a, b) {
            return (b.value - a.value) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
        });
    }

    function categoricalVBarLabel(tokens, entries, compact) {
        const maxLength = entries.reduce(function (max, entry) { return Math.max(max, String(entry.label).length); }, 0);
        const rotate = entries.length > 6 || maxLength > 8 ? 28 : 0;
        return { color: tokens.axis, interval: entries.length <= 6 ? 0 : 'auto', rotate: rotate, width: compact ? 80 : 110, overflow: 'truncate', fontSize: compact ? 10 : 11 };
    }

    // Entry builders. The caller injects labels, localization, tooltip styling, and escaping.
    function createEntries(deps) {
        const t = deps.translate;
        const typeLabel = deps.typeLabel;
        const localizeData = deps.localizeData;
        const getTooltipStyle = deps.getTooltipStyle;
        const escapeHtml = deps.escapeHtml;

        function buildAttemptEntries(data) {
            return buildOrderedEntries(data, ATTEMPT_KEYS, function (key) { return t(key); })
                .filter(function (entry) { return entry.value > 0; });
        }

        function buildParticipantEntries(data) {
            return buildOrderedEntries(data, PARTICIPANT_PRIORITY, typeLabel)
                .filter(function (entry) { return entry.value > 0; });
        }

        function buildCategoricalEntries(spec, raw) {
            if (spec.dataKey === 'speedAnalysis') return buildSpeedEntries(raw || {});
            if (spec.dataKey === 'attempts') return buildAttemptEntries(raw || {});
            if (spec.dataKey === 'participantType') return buildParticipantEntries(raw || {});
            if (spec.dataKey === 'verdicts') return buildSortedCountEntries(raw || {}, function (key) { return t(key); });
            if (spec.dataKey === 'errorDiagnosis') {
                const localized = spec.localizeKeys ? localizeData(raw) : raw;
                return buildSortedCountEntries(localized || {});
            }
            return [];
        }

        function categoricalBarTooltip(tokens, entries, axisName) {
            const total = entries.reduce(function (sum, entry) { return sum + entry.value; }, 0);
            return Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const first = Array.isArray(params) ? params[0] : params;
                    if (!first) return '';
                    const entry = entries[first.dataIndex];
                    if (!entry) return '';
                    const pct = total > 0 ? (entry.value / total * 100).toFixed(1) : '0.0';
                    return '<b>' + escapeHtml(entry.label) + '</b><br/>' + axisName + ': ' + entry.value + ' (' + pct + '%)';
                }
            });
        }

        return {
            buildAttemptEntries: buildAttemptEntries,
            buildParticipantEntries: buildParticipantEntries,
            buildCategoricalEntries: buildCategoricalEntries,
            categoricalBarTooltip: categoricalBarTooltip,
        };
    }

    return {
        SPEED_BUCKETS: SPEED_BUCKETS,
        ATTEMPT_KEYS: ATTEMPT_KEYS,
        PARTICIPANT_PRIORITY: PARTICIPANT_PRIORITY,
        buildOrderedEntries: buildOrderedEntries,
        buildSpeedEntries: buildSpeedEntries,
        buildSortedCountEntries: buildSortedCountEntries,
        categoricalVBarLabel: categoricalVBarLabel,
        createEntries: createEntries,
    };
});
