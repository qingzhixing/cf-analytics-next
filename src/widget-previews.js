(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFWidgetPreviews = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function createPreviewOptions(deps) {
        const t = deps.translate;
        const pieColors = deps.pieColors;
        const growthSpecHasMetric = deps.growthSpecHasMetric;
        const getRatingColor = deps.getRatingColor;

    function buildWidgetPreviewOption(spec, tokens) {
        const axisLabel = { color: tokens.muted, fontSize: 10 };
        function splitLine() {
            return { lineStyle: { color: tokens.split } };
        }
        function xAxis(labels, extra) {
            return Object.assign({
                type: 'category',
                data: labels,
                axisLabel: Object.assign({}, axisLabel, { interval: 0, hideOverlap: true }),
                axisLine: { lineStyle: { color: tokens.border } },
                axisTick: { show: false }
            }, extra || {});
        }
        function yAxis(extra) {
            return Object.assign({
                type: 'value',
                axisLabel: Object.assign({}, axisLabel),
                splitLine: splitLine(),
                axisLine: { show: false },
                axisTick: { show: false }
            }, extra || {});
        }
        function line(name, data, color, extra) {
            return Object.assign({
                name: name,
                type: 'line',
                data: data,
                symbol: 'none',
                lineStyle: { width: 1.5, color: color },
                itemStyle: { color: color }
            }, extra || {});
        }
        function pieOption(entries, title) {
            const colors = pieColors(entries.length);
            const option = {
                animation: false,
                tooltip: { show: false },
                series: [{
                    type: 'pie',
                    radius: ['46%', '72%'],
                    center: ['50%', '54%'],
                    label: { show: false },
                    labelLine: { show: false },
                    data: entries.map(function (entry, index) {
                        return { name: entry[0], value: entry[1], itemStyle: { color: colors[index % colors.length] } };
                    })
                }]
            };
            if (title) {
                option.title = { text: title, left: 'center', top: 2, textStyle: { color: tokens.muted, fontSize: 10, fontWeight: 'normal' } };
            }
            return option;
        }
        function verticalBars(entries, colors, horizontal, title) {
            const labels = entries.map(function (entry) { return entry[0]; });
            const values = entries.map(function (entry, index) {
                return { value: entry[1], itemStyle: { color: colors ? colors[index % colors.length] : tokens.accent } };
            });
            if (horizontal) {
                const option = {
                    animation: false,
                    tooltip: { show: false },
                    grid: { left: 56, right: 14, top: title ? 24 : 12, bottom: 20, containLabel: false },
                    xAxis: yAxis(),
                    yAxis: {
                        type: 'category',
                        inverse: true,
                        data: labels,
                        axisLabel: Object.assign({}, axisLabel),
                        axisLine: { show: false },
                        axisTick: { show: false }
                    },
                    series: [{ type: 'bar', barMaxWidth: 10, data: values }]
                };
                if (title) {
                    option.title = { text: title, left: 'center', top: 2, textStyle: { color: tokens.muted, fontSize: 10, fontWeight: 'normal' } };
                }
                return option;
            }
            const option = {
                animation: false,
                tooltip: { show: false },
                grid: { left: 34, right: 14, top: title ? 24 : 12, bottom: 22, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis(),
                series: [{ type: 'bar', barMaxWidth: 14, data: values }]
            };
            if (title) {
                option.title = { text: title, left: 'center', top: 2, textStyle: { color: tokens.muted, fontSize: 10, fontWeight: 'normal' } };
            }
            return option;
        }
        const labels = ['1', '2', '3', '4', '5', '6'];
        if (spec.kind === 'growth') {
            const option = {
                animation: false,
                tooltip: { show: false },
                grid: { left: 38, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis(),
                series: []
            };
            if (growthSpecHasMetric(spec, 'solved')) {
                option.series.push({ name: 'Solved', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [4, 7, 3, 9, 6, 8] });
            }
            if (growthSpecHasMetric(spec, 'submissions')) {
                option.series.push(line('Submissions', [12, 21, 9, 27, 18, 24], '#90a4ae'));
            }
            if (growthSpecHasMetric(spec, 'avg')) {
                option.series.push(line('Avg', [1100, 1250, 1180, 1400, 1350, 1500], tokens.accent));
            }
            if (growthSpecHasMetric(spec, 'max')) {
                option.series.push(line('Max', [1400, 1600, 1500, 1800, 1750, 1900], '#ff867c'));
            }
            if (growthSpecHasMetric(spec, 'acRate')) {
                option.yAxis.max = 100;
                option.series.push(line('AC Rate', [42, 55, 48, 63, 58, 71], '#2da44e'));
            }
            if (growthSpecHasMetric(spec, 'contests')) {
                option.series.push({ name: 'Contests', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [1, 3, 2, 4, 2, 3] });
            }
            return option;
        }
        if (spec.kind === 'cumulative') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 38, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis(),
                series: [line('Cumulative', [3, 7, 12, 18, 25, 31], tokens.accent, { areaStyle: { color: tokens.accentSoft } })]
            };
        }
        if (spec.kind === 'contestTrajectory') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 42, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis({ scale: true }),
                series: [
                    line('Official', [1400, 1430, 1470, 1520, 1550, 1590], '#2da44e', { symbol: 'circle', symbolSize: 4 }),
                    line('Simulated', [1380, 1410, 1460, 1500, 1540, 1570], '#ff867c', { lineStyle: { width: 1.5, type: 'dashed', color: '#ff867c' } })
                ]
            };
        }
        if (spec.kind === 'contestAbility') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 34, right: 34, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(['1', '2', '3', '4', '5']),
                yAxis: [yAxis(), yAxis({ position: 'right', splitLine: { show: false } })],
                series: [
                    { name: 'Solved', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [3, 5, 4, 6, 7] },
                    line('Rating', [1450, 1520, 1480, 1600, 1650], '#ff867c', { yAxisIndex: 1, symbol: 'circle', symbolSize: 3 })
                ]
            };
        }
        if (spec.kind === 'rating') {
            const entries = [['800', 2], ['1100', 6], ['1400', 9], ['1700', 7], ['2000', 4], ['2300', 1]];
            if (spec.view === 'pie') return pieOption(entries);
            return verticalBars(entries, entries.map(function (entry) { return getRatingColor(Number(entry[0])); }), false);
        }
        if (spec.kind === 'tagsBar' || spec.kind === 'weakness') {
            const entries = spec.kind === 'tagsBar'
                ? [['DP', 18], ['Greedy', 14], ['Math', 11], ['Graph', 8], ['String', 6]]
                : [['DP', 2.1], ['Greedy', 1.8], ['Math', 1.6], ['Graph', 1.4], ['String', 1.2]];
            if (spec.view === 'pie') return pieOption(entries);
            return verticalBars(entries, spec.kind === 'weakness' ? ['#ff867c', '#ffa270', '#ffd95b', '#8e99f3', '#64d8cb'] : null, true);
        }
        if (spec.kind === 'langStats') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 32, right: 34, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(['C++', 'Py', 'Java', 'C#', 'Rust']),
                yAxis: [yAxis(), yAxis({ position: 'right', splitLine: { show: false } })],
                series: [
                    { name: 'Solved', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [42, 28, 12, 8, 5] },
                    line('Avg', [1350, 1200, 1150, 1300, 1600], '#ff867c', { yAxisIndex: 1, symbol: 'diamond', symbolSize: 5, lineStyle: { width: 1.5, type: 'dashed', color: '#ff867c' } })
                ]
            };
        }
        if (spec.kind === 'categorical') {
            let entries = [];
            let title = '';
            if (spec.dataKey === 'verdicts') entries = [['OK', 42], ['WA', 18], ['TLE', 7], ['MLE', 3]];
            else if (spec.dataKey === 'speedAnalysis' || spec.dataKey === 'attempts') {
                entries = [[t('try1'), 12], [t('try2'), 8], [t('try3_5'), 5], [t('tryMore'), 2]];
                title = spec.dataKey === 'attempts' ? t('attempts') : '';
            } else if (spec.dataKey === 'participantType') {
                entries = [[t('typeContestant'), 15], [t('typeVirtual'), 8], [t('typePractice'), 4], [t('typeOther'), 1]];
                title = t('participant');
            } else if (spec.dataKey === 'errorDiagnosis') {
                entries = [['WA 1', 9], ['WA 2', 6], ['RE', 4], ['TLE', 2]];
            } else {
                entries = [['A', 4], ['B', 2], ['C', 1]];
            }
            if (spec.view === 'pie') return pieOption(entries, title);
            return verticalBars(entries, null, spec.view === 'hBar', title);
        }
        if (spec.kind === 'scatter') {
            const memory = spec.metric === 'memory';
            const xs = [900, 1100, 1300, 1500, 1700, 1900, 2100, 2300];
            const ys = memory ? [12000 * 1024, 18000 * 1024, 9000 * 1024, 22000 * 1024, 15000 * 1024, 26000 * 1024, 14000 * 1024, 20000 * 1024] : [12000, 25000, 18000, 45000, 30000, 62000, 40000, 55000];
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 42, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: yAxis({ min: 800, max: 2400 }),
                yAxis: yAxis({ scale: true }),
                series: [{
                    type: 'scatter',
                    symbolSize: 5,
                    itemStyle: { color: tokens.accent },
                    data: xs.map(function (x, index) { return [x, ys[index]]; })
                }]
            };
        }
        if (spec.kind === 'timeOfDay') {
            const values = [1, 0, 0, 0, 0, 1, 2, 4, 6, 7, 8, 9, 7, 6, 8, 10, 11, 9, 12, 15, 14, 11, 7, 3];
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 30, right: 12, top: 12, bottom: 22, containLabel: false },
                xAxis: xAxis(values.map(function (_, index) { return String(index); }), {
                    axisLabel: { color: tokens.muted, fontSize: 10, interval: 5 }
                }),
                yAxis: yAxis(),
                series: [{ type: 'bar', barMaxWidth: 8, itemStyle: { color: tokens.accent }, data: values }]
            };
        }
        return pieOption([['A', 3], ['B', 2], ['C', 1]]);
    }

        return { buildWidgetPreviewOption: buildWidgetPreviewOption };
    }

    return { createPreviewOptions: createPreviewOptions };
});
