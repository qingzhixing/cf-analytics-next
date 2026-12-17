(function (root, factory) {
    const catalog = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = catalog;
    }
    root.CFChartCatalog = catalog;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    return [
        { id: 'timelineChart', labelKey: 'timeline', kind: 'timeline', dataKey: 'timeline', width: '100%' },
        { id: 'ratingChart', labelKey: 'ratings', kind: 'bar', dataKey: 'rating', width: '100%' },
        { id: 'tagsChart', labelKey: 'tags', kind: 'pie', dataKey: 'tags', width: '100%' },
        { id: 'langChart', labelKey: 'lang', kind: 'pie', dataKey: 'lang', width: '49%' },
        { id: 'langDiffChart', labelKey: 'langDiff', kind: 'langDiff', dataKey: 'langDifficulty', width: '49%' },
        { id: 'verdictChart', labelKey: 'verdict', kind: 'pie', dataKey: 'verdicts', width: '49%' },
        { id: 'attemptsChart', labelKey: 'attempts', kind: 'pie', dataKey: 'attempts', width: '49%', localizeKeys: true },
        { id: 'participantChart', labelKey: 'participant', kind: 'pie', dataKey: 'participantType', width: '49%' },
        { id: 'speedChart', labelKey: 'speed', kind: 'speed', dataKey: 'speedAnalysis', width: '49%' },
        { id: 'errorDiagChart', labelKey: 'errorDiag', kind: 'pie', dataKey: 'errorDiagnosis', width: '100%', localizeKeys: true },
        { id: 'performanceChart', labelKey: 'performance', kind: 'scatter', dataKey: 'performance', width: '49%', metric: 'time' },
        { id: 'memoryChart', labelKey: 'memoryPerf', kind: 'scatter', dataKey: 'memoryPerformance', width: '49%', metric: 'memory' },
        { id: 'maChart', labelKey: 'maRating', kind: 'ma', dataKey: 'movingAverage', width: '100%' },
        { id: 'timeOfDayChart', labelKey: 'timeOfDay', kind: 'timeOfDay', dataKey: 'timeOfDay', width: '100%' },
        { id: 'weaknessChart', labelKey: 'weakness', kind: 'weakness', dataKey: 'tagAttemptsAvg', width: '100%' },
        { id: 'statsSummary', labelKey: 'statsSummary', kind: 'summary', always: true },
        { id: 'unsolvedChart', labelKey: 'unsolved', kind: 'unsolved', dataKey: 'unsolved', width: '100%', settingsParams: { n: '?' } },
    ];
});
