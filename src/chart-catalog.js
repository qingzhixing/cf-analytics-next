(function (root, factory) {
    const catalog = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = catalog;
    }
    root.CFChartCatalog = catalog;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    return [
        { id: 'growthChart', labelKey: 'growthTrend', kind: 'growth', dataKey: 'periods', width: '100%', tab: 'growth' },
        { id: 'cumulativeChart', labelKey: 'cumulativeSolved', kind: 'cumulative', dataKey: 'periods', width: '100%', tab: 'growth' },
        { id: 'contestTrajectory', labelKey: 'contestTrajectory', kind: 'contestTrajectory', dataKey: 'contest', width: '100%', tab: 'contest' },
        { id: 'contestAbility', labelKey: 'contestAbility', kind: 'contestAbility', dataKey: 'contest', width: '100%', tab: 'contest' },
        { id: 'ratingChart', labelKey: 'ratings', kind: 'bar', dataKey: 'rating', width: '100%', tab: 'profile' },
        { id: 'tagsChart', labelKey: 'tags', kind: 'tagsBar', dataKey: 'tags', width: '100%', tab: 'profile' },
        { id: 'langChart', labelKey: 'lang', kind: 'pie', dataKey: 'lang', width: '49%', tab: 'profile' },
        { id: 'langDiffChart', labelKey: 'langDiff', kind: 'langDiff', dataKey: 'langDifficulty', width: '49%', tab: 'profile' },
        { id: 'verdictChart', labelKey: 'verdict', kind: 'pie', dataKey: 'verdicts', width: '49%', tab: 'profile' },
        { id: 'attemptsChart', labelKey: 'attempts', kind: 'segmented', dataKey: 'attempts', width: '49%', localizeKeys: true, tab: 'profile' },
        { id: 'participantChart', labelKey: 'participant', kind: 'segmented', dataKey: 'participantType', width: '49%', participantLabels: true, tab: 'profile' },
        { id: 'speedChart', labelKey: 'speed', kind: 'speed', dataKey: 'speedAnalysis', width: '49%', tab: 'profile' },
        { id: 'errorDiagChart', labelKey: 'errorDiag', kind: 'pie', dataKey: 'errorDiagnosis', width: '100%', localizeKeys: true, tab: 'profile' },
        { id: 'performanceChart', labelKey: 'performance', kind: 'scatter', dataKey: 'performance', width: '49%', metric: 'time', tab: 'profile' },
        { id: 'memoryChart', labelKey: 'memoryPerf', kind: 'scatter', dataKey: 'memoryPerformance', width: '49%', metric: 'memory', tab: 'profile' },
        { id: 'timeOfDayChart', labelKey: 'timeOfDay', kind: 'timeOfDay', dataKey: 'timeOfDay', width: '100%', tab: 'profile' },
        { id: 'weaknessChart', labelKey: 'weakness', kind: 'weakness', dataKey: 'tagStats', width: '100%', tab: 'profile' },
        { id: 'unsolvedChart', labelKey: 'unsolved', kind: 'unsolved', dataKey: 'unsolved', width: '100%', settingsParams: { n: '?' }, tab: 'profile' },
    ];
});
