(function (root, factory) {
    const catalog = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = catalog;
    }
    root.CFChartCatalog = catalog;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const catalog = [
        { id: 'growthChart', labelKey: 'growthTrend', kind: 'growth', dataKey: 'periods', width: '100%', tab: 'growth' },
        { id: 'contestAbility', labelKey: 'contestAbility', kind: 'contestAbility', dataKey: 'contest', width: '100%', tab: 'growth' },
        { id: 'ratingChart', labelKey: 'ratings', kind: 'bar', dataKey: 'rating', width: '100%', tab: 'profile' },
        { id: 'tagsChart', labelKey: 'tags', kind: 'tagsBar', dataKey: 'tags', width: '100%', tab: 'profile' },
        { id: 'weaknessChart', labelKey: 'weakness', kind: 'weakness', dataKey: 'tagStats', width: '100%', tab: 'profile' },
        { id: 'contestTrajectory', labelKey: 'contestTrajectory', kind: 'contestTrajectory', dataKey: 'contest', width: '100%', tab: 'profile' },
        { id: 'cumulativeChart', labelKey: 'cumulativeSolved', kind: 'cumulative', dataKey: 'periods', width: '100%', tab: 'profile' },
        { id: 'langChart', labelKey: 'lang', kind: 'langStats', dataKey: 'lang', width: '49%', tab: 'profile' },
        { id: 'verdictChart', labelKey: 'verdict', kind: 'categorical', dataKey: 'verdicts', width: '49%', tab: 'profile' },
        { id: 'speedChart', labelKey: 'speed', kind: 'categorical', dataKey: 'speedAnalysis', width: '100%', tab: 'profile' },
        { id: 'attemptsParticipantChart', labelKey: 'attemptsParticipant', kind: 'categoricalPair', dataKey: 'attempts', width: '100%', tab: 'profile' },
        { id: 'errorDiagChart', labelKey: 'errorDiag', kind: 'categorical', dataKey: 'errorDiagnosis', width: '100%', localizeKeys: true, tab: 'profile' },
        { id: 'performanceChart', labelKey: 'performance', kind: 'scatter', dataKey: 'performance', width: '49%', metric: 'time', tab: 'profile' },
        { id: 'memoryChart', labelKey: 'memoryPerf', kind: 'scatter', dataKey: 'memoryPerformance', width: '49%', metric: 'memory', tab: 'profile' },
        { id: 'timeOfDayChart', labelKey: 'timeOfDay', kind: 'timeOfDay', dataKey: 'timeOfDay', width: '100%', tab: 'profile' },
        { id: 'unsolvedChart', labelKey: 'unsolved', kind: 'unsolved', dataKey: 'unsolved', width: '100%', settingsParams: { n: '?' }, tab: 'profile' },
    ];

    function resolveEffectiveWidths(specs) {
        const list = Array.isArray(specs) ? specs : [];
        const widths = new Map();
        let index = 0;
        while (index < list.length) {
            const spec = list[index];
            if (!spec || !spec.id) {
                index += 1;
                continue;
            }
            if (spec.width !== '49%') {
                widths.set(spec.id, spec.width);
                index += 1;
                continue;
            }
            let end = index;
            while (end < list.length && list[end] && list[end].width === '49%') end += 1;
            const run = list.slice(index, end).filter(item => item && item.id);
            run.forEach(function (item, runIndex) {
                const promoted = run.length % 2 === 1 && runIndex === run.length - 1;
                widths.set(item.id, promoted ? '100%' : '49%');
            });
            index = end;
        }
        return widths;
    }

    catalog.resolveEffectiveWidths = resolveEffectiveWidths;
    return catalog;
});
