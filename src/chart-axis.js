(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFChartAxis = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // Shared ECharts axis/tooltip/title builders and scatter tick math.
    // Pure helpers: theme tokens and axis formatters are injected by the caller.

    function getTooltipStyle(tokens) {
        return {
            backgroundColor: tokens.tooltipBg,
            borderColor: tokens.tooltipBorder,
            borderWidth: 1,
            padding: [10, 15],
            textStyle: { color: tokens.tooltipText },
            extraCssText: 'border-radius: 0; box-shadow: none;'
        };
    }

    function getTitleStyle(titleText, tokens, subtext) {
        const style = {
            text: titleText,
            left: 10,
            top: 0,
            textStyle: { fontSize: 14, fontWeight: 'bold', color: tokens.title }
        };
        if (subtext) {
            style.subtext = subtext;
            style.subtextStyle = { color: tokens.muted, fontSize: 11 };
            style.itemGap = 4;
        }
        return style;
    }

    function categoryAxis(tokens, extra) {
        return Object.assign({
            type: 'category',
            axisLine: { lineStyle: { color: tokens.axis } },
            axisTick: { show: false },
            axisLabel: { color: tokens.axis }
        }, extra || {});
    }

    function valueAxis(tokens, extra) {
        return Object.assign({
            type: 'value',
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { color: tokens.axis },
            splitLine: { lineStyle: { color: tokens.split } }
        }, extra || {});
    }

    // Evenly spaced axis ticks whose labels never overlap: the step is raised until
    // every label fits in its share of a chart this wide, and the whole axis keeps
    // one unit (seconds, or KB/MiB) so labels read consistently.
    function buildScatterTicks(dataArr, unit, chartWidth) {
        const values = dataArr.map(function (point) { return Number(point && point[0]); }).filter(function (value) { return Number.isFinite(value); });
        const upper = values.length ? Math.max.apply(null, values) : 0;
        const niceSteps = [1, 2, 5];
        const pickStep = function (raw, fallback) {
            if (!Number.isFinite(raw) || raw <= 0) return fallback;
            const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
            for (let index = 0; index < niceSteps.length; index++) {
                const candidate = niceSteps[index] * magnitude;
                if (candidate >= raw) return candidate;
            }
            return 10 * magnitude;
        };
        const scale = unit === 'bytes' ? 1024 * 1024 : 1000;
        const atomic = unit === 'bytes' ? 1024 : 1000;
        const plot = Math.max(100, (Number(chartWidth) || 320) - 70);
        const minSlot = 64;
        const maxTicks = Math.max(2, Math.min(7, Math.floor(plot / minSlot)));
        let step = unit === 'bytes' ? Math.max(Math.round(pickStep(upper / maxTicks, atomic) / atomic) * atomic, atomic) : pickStep(upper / maxTicks, 1);
        let max = Math.ceil(upper / step) * step;
        if (max <= 0) max = step;
        const steps = function () { return Math.round(max / step); };
        while (steps() + 1 > maxTicks) { step *= 2; max = Math.ceil(upper / step) * step; }
        while (steps() + 1 < 2) { step = step / 2; max = Math.ceil(upper / step) * step; }
        const tickUnit = unit === 'bytes' ? (max >= scale ? 'mib' : 'kib') : (max >= 1000 ? 'seconds' : 'millis');
        return { min: 0, max: max, interval: step, unit: tickUnit, count: steps() + 1, width: Math.max(40, Math.min(96, Math.floor(plot / Math.max(1, steps() + 1)) - 6)) };
    }

    // Maps the locked tick unit to a caller-injected formatter.
    function xTicksAxisFormatter(unit, formatters) {
        const f = formatters || {};
        if (unit === 'seconds') return f.seconds;
        if (unit === 'mib') return f.mib;
        if (unit === 'kib') return f.kib;
        if (unit === 'bytes') return f.bytes;
        return f.millis;
    }

    return {
        getTooltipStyle: getTooltipStyle,
        getTitleStyle: getTitleStyle,
        categoryAxis: categoryAxis,
        valueAxis: valueAxis,
        buildScatterTicks: buildScatterTicks,
        xTicksAxisFormatter: xTicksAxisFormatter
    };
});
