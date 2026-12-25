(function (root, factory) {
    const catalog = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = catalog;
    }
    root.CFChartCatalog = catalog;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const widthKeys = ['third', 'half', 'twoThirds', 'full'];
    const widthStyles = {
        third: 'calc(33.333% - 8px)',
        half: 'calc(50% - 6px)',
        twoThirds: 'calc(66.666% - 4px)',
        full: '100%'
    };

    const catalog = [
        { id: 'growthVolumeChart', labelKey: 'growthVolume', kind: 'growth', dataKey: 'periods', defaultWidth: 'full', metrics: ['solved', 'submissions'] },
        { id: 'growthRatingChart', labelKey: 'growthRating', kind: 'growth', dataKey: 'periods', defaultWidth: 'full', metrics: ['avg', 'max'] },
        { id: 'growthAcRateChart', labelKey: 'growthAcRate', kind: 'growth', dataKey: 'periods', defaultWidth: 'full', metrics: ['acRate'] },
        { id: 'growthContestsChart', labelKey: 'growthContests', kind: 'growth', dataKey: 'periods', defaultWidth: 'full', metrics: ['contests'] },
        { id: 'contestAbility', labelKey: 'contestAbility', kind: 'contestAbility', dataKey: 'contest', defaultWidth: 'full' },
        { id: 'ratingChartBar', labelKey: 'ratings', kind: 'rating', dataKey: 'rating', view: 'bar', viewLabelKey: 'chartBar', defaultWidth: 'half' },
        { id: 'ratingChartPie', labelKey: 'ratings', kind: 'rating', dataKey: 'rating', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'half' },
        { id: 'tagsChartBar', labelKey: 'tags', kind: 'tagsBar', dataKey: 'tags', view: 'bar', viewLabelKey: 'chartBar', defaultWidth: 'half' },
        { id: 'tagsChartPie', labelKey: 'tags', kind: 'tagsBar', dataKey: 'tags', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'half' },
        { id: 'weaknessChartBar', labelKey: 'weakness', kind: 'weakness', dataKey: 'tagStats', view: 'bar', viewLabelKey: 'chartBar', defaultWidth: 'half' },
        { id: 'weaknessChartPie', labelKey: 'weakness', kind: 'weakness', dataKey: 'tagStats', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'half' },
        { id: 'contestTrajectory', labelKey: 'contestTrajectory', kind: 'contestTrajectory', dataKey: 'contest', defaultWidth: 'full' },
        { id: 'cumulativeChart', labelKey: 'cumulativeSolved', kind: 'cumulative', dataKey: 'periods', defaultWidth: 'full' },
        { id: 'langChart', labelKey: 'lang', kind: 'langStats', dataKey: 'lang', defaultWidth: 'half' },
        { id: 'verdictChartPie', labelKey: 'verdict', kind: 'categorical', dataKey: 'verdicts', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'half' },
        { id: 'verdictChartHBar', labelKey: 'verdict', kind: 'categorical', dataKey: 'verdicts', view: 'hBar', viewLabelKey: 'chartHBar', defaultWidth: 'half' },
        { id: 'verdictChartVBar', labelKey: 'verdict', kind: 'categorical', dataKey: 'verdicts', view: 'vBar', viewLabelKey: 'chartVBar', defaultWidth: 'half' },
        { id: 'speedChartPie', labelKey: 'speed', kind: 'categorical', dataKey: 'speedAnalysis', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'full' },
        { id: 'speedChartHBar', labelKey: 'speed', kind: 'categorical', dataKey: 'speedAnalysis', view: 'hBar', viewLabelKey: 'chartHBar', defaultWidth: 'full' },
        { id: 'speedChartVBar', labelKey: 'speed', kind: 'categorical', dataKey: 'speedAnalysis', view: 'vBar', viewLabelKey: 'chartVBar', defaultWidth: 'full' },
        { id: 'attemptsChartPie', labelKey: 'attempts', kind: 'categorical', dataKey: 'attempts', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'full' },
        { id: 'attemptsChartHBar', labelKey: 'attempts', kind: 'categorical', dataKey: 'attempts', view: 'hBar', viewLabelKey: 'chartHBar', defaultWidth: 'full' },
        { id: 'attemptsChartVBar', labelKey: 'attempts', kind: 'categorical', dataKey: 'attempts', view: 'vBar', viewLabelKey: 'chartVBar', defaultWidth: 'full' },
        { id: 'participantChartPie', labelKey: 'participant', kind: 'categorical', dataKey: 'participantType', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'full' },
        { id: 'participantChartHBar', labelKey: 'participant', kind: 'categorical', dataKey: 'participantType', view: 'hBar', viewLabelKey: 'chartHBar', defaultWidth: 'full' },
        { id: 'participantChartVBar', labelKey: 'participant', kind: 'categorical', dataKey: 'participantType', view: 'vBar', viewLabelKey: 'chartVBar', defaultWidth: 'full' },
        { id: 'errorDiagChartPie', labelKey: 'errorDiag', kind: 'categorical', dataKey: 'errorDiagnosis', view: 'pie', viewLabelKey: 'chartPie', defaultWidth: 'full', localizeKeys: true },
        { id: 'errorDiagChartHBar', labelKey: 'errorDiag', kind: 'categorical', dataKey: 'errorDiagnosis', view: 'hBar', viewLabelKey: 'chartHBar', defaultWidth: 'full', localizeKeys: true },
        { id: 'errorDiagChartVBar', labelKey: 'errorDiag', kind: 'categorical', dataKey: 'errorDiagnosis', view: 'vBar', viewLabelKey: 'chartVBar', defaultWidth: 'full', localizeKeys: true },
        { id: 'performanceChart', labelKey: 'performance', kind: 'scatter', dataKey: 'performance', defaultWidth: 'half', metric: 'time' },
        { id: 'memoryChart', labelKey: 'memoryPerf', kind: 'scatter', dataKey: 'memoryPerformance', defaultWidth: 'half', metric: 'memory' },
        { id: 'timeOfDayChart', labelKey: 'timeOfDay', kind: 'timeOfDay', dataKey: 'timeOfDay', defaultWidth: 'full' },
        { id: 'unsolvedChart', labelKey: 'unsolved', kind: 'unsolved', dataKey: 'unsolved', defaultWidth: 'full', settingsParams: { n: '?' } },
    ];

    const byId = {};
    catalog.forEach(function (item) {
        byId[item.id] = item;
    });

    const legacyWidgetIds = {
        growthChart: 'growthVolumeChart',
        attemptsParticipantChartPie: ['attemptsChartPie', 'participantChartPie'],
        attemptsParticipantChartHBar: ['attemptsChartHBar', 'participantChartHBar'],
        attemptsParticipantChartVBar: ['attemptsChartVBar', 'participantChartVBar']
    };

    const defaultWidgetLayout = [
        { id: 'ratingChartBar', width: 'full' },
        { id: 'tagsChartBar', width: 'full' },
        { id: 'growthVolumeChart', width: 'half' },
        { id: 'growthRatingChart', width: 'half' },
        { id: 'performanceChart', width: 'half' },
        { id: 'memoryChart', width: 'half' },
        { id: 'weaknessChartBar', width: 'twoThirds' },
        { id: 'unsolvedChart', width: 'third' },
        { id: 'cumulativeChart', width: 'full' },
    ];

    function widgetWidthStyle(widthKey, compact) {
        if (compact) return '100%';
        return widthStyles[widthKey] || '100%';
    }

    function normalizeWidgetLayout(raw) {
        if (!Array.isArray(raw)) return null;
        const seen = new Set();
        const entries = [];
        raw.forEach(function (item) {
            if (!item || typeof item !== 'object') return;
            const requestedId = String(item.id || '');
            let ids = [requestedId];
            if (!byId[requestedId] && legacyWidgetIds[requestedId]) {
                const mapped = legacyWidgetIds[requestedId];
                ids = Array.isArray(mapped) ? mapped : [mapped];
            }
            ids.forEach(function (id) {
                const spec = byId[id];
                if (!spec || seen.has(id)) return;
                seen.add(id);
                const entry = {
                    id: id,
                    width: widthKeys.includes(item.width) ? item.width : spec.defaultWidth
                };
                ['x', 'y', 'w', 'h'].forEach(function (key) {
                    if (typeof item[key] === 'number' && Number.isFinite(item[key])) {
                        entry[key] = Math.max(key === 'w' || key === 'h' ? 1 : 0, Math.round(item[key]));
                    }
                });
                entries.push(entry);
            });
        });
        return entries;
    }

    catalog.byId = byId;
    catalog.widthKeys = widthKeys;
    catalog.defaultWidgetLayout = defaultWidgetLayout;
    catalog.widgetWidthStyle = widgetWidthStyle;
    catalog.normalizeWidgetLayout = normalizeWidgetLayout;
    return catalog;
});
