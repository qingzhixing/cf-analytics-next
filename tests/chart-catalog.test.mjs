import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../src/chart-catalog.js');

const expectedIds = [
    'growthVolumeChart', 'growthRatingChart', 'growthAcRateChart', 'growthContestsChart', 'contestAbility',
    'ratingChartBar', 'ratingChartPie',
    'tagsChartBar', 'tagsChartPie',
    'weaknessChartBar', 'weaknessChartPie',
    'contestTrajectory', 'cumulativeChart', 'langChart',
    'verdictChartPie', 'verdictChartHBar', 'verdictChartVBar',
    'speedChartPie', 'speedChartHBar', 'speedChartVBar',
    'attemptsChartPie', 'attemptsChartHBar', 'attemptsChartVBar',
    'participantChartPie', 'participantChartHBar', 'participantChartVBar',
    'errorDiagChartPie', 'errorDiagChartHBar', 'errorDiagChartVBar',
    'performanceChart', 'memoryChart', 'timeOfDayChart', 'unsolvedChart',
];

const expectedDefaults = [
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

const viewItems = [
    ['ratingChartBar', 'bar', 'chartBar'], ['ratingChartPie', 'pie', 'chartPie'],
    ['tagsChartBar', 'bar', 'chartBar'], ['tagsChartPie', 'pie', 'chartPie'],
    ['weaknessChartBar', 'bar', 'chartBar'], ['weaknessChartPie', 'pie', 'chartPie'],
    ['verdictChartPie', 'pie', 'chartPie'], ['verdictChartHBar', 'hBar', 'chartHBar'], ['verdictChartVBar', 'vBar', 'chartVBar'],
    ['speedChartPie', 'pie', 'chartPie'], ['speedChartHBar', 'hBar', 'chartHBar'], ['speedChartVBar', 'vBar', 'chartVBar'],
    ['attemptsChartPie', 'pie', 'chartPie'], ['attemptsChartHBar', 'hBar', 'chartHBar'], ['attemptsChartVBar', 'vBar', 'chartVBar'],
    ['participantChartPie', 'pie', 'chartPie'], ['participantChartHBar', 'hBar', 'chartHBar'], ['participantChartVBar', 'vBar', 'chartVBar'],
    ['errorDiagChartPie', 'pie', 'chartPie'], ['errorDiagChartHBar', 'hBar', 'chartHBar'], ['errorDiagChartVBar', 'vBar', 'chartVBar'],
];

test('chart catalog lists independent widgets in display order', () => {
    assert.equal(catalog.length, 33);
    assert.deepEqual(catalog.map(item => item.id), expectedIds);
    assert.equal(new Set(catalog.map(item => item.id)).size, 33);

    for (const item of catalog) {
        assert.ok(item.id);
        assert.ok(item.labelKey);
        assert.ok(item.kind);
        assert.ok(item.dataKey);
        assert.ok(catalog.widthKeys.includes(item.defaultWidth), `${item.id} needs a valid defaultWidth`);
        assert.equal(item.width, undefined, `${item.id} should not keep legacy width`);
        assert.equal(item.tab, undefined, `${item.id} should not keep tabs`);
        assert.equal(item.always, undefined, `${item.id} should be optional`);
    }

    const growthSpecs = catalog.filter(item => item.kind === 'growth');
    assert.deepEqual(growthSpecs.map(item => item.id), [
        'growthVolumeChart', 'growthRatingChart', 'growthAcRateChart', 'growthContestsChart',
    ]);
    assert.deepEqual(growthSpecs.map(item => item.metrics), [
        ['solved', 'submissions'], ['avg', 'max'], ['acRate'], ['contests'],
    ]);
    for (const spec of growthSpecs) assert.equal(spec.dataKey, 'periods');

    assert.equal(catalog.find(item => item.kind === 'scatter' && item.dataKey === 'performance').metric, 'time');
    assert.equal(catalog.find(item => item.kind === 'scatter' && item.dataKey === 'memoryPerformance').metric, 'memory');
    assert.deepEqual(catalog.find(item => item.id === 'unsolvedChart').settingsParams, { n: '?' });
    assert.equal(catalog.find(item => item.id === 'tagsChartBar').kind, 'tagsBar');
    assert.equal(catalog.find(item => item.id === 'weaknessChartBar').kind, 'weakness');
    assert.equal(catalog.find(item => item.id === 'weaknessChartBar').dataKey, 'tagStats');
    assert.equal(catalog.find(item => item.id === 'errorDiagChartPie').localizeKeys, true);
    assert.equal(catalog.find(item => item.id === 'ratingChartBar').kind, 'rating');
    assert.equal(catalog.find(item => item.id === 'ratingChartPie').kind, 'rating');
    assert.equal(catalog.find(item => item.id === 'langChart').kind, 'langStats');
    assert.equal(catalog.find(item => item.id === 'verdictChartPie').kind, 'categorical');
    for (const id of ['attemptsChartPie', 'attemptsChartHBar', 'attemptsChartVBar']) {
        const spec = catalog.find(item => item.id === id);
        assert.equal(spec.kind, 'categorical');
        assert.equal(spec.labelKey, 'attempts');
        assert.equal(spec.dataKey, 'attempts');
    }
    for (const id of ['participantChartPie', 'participantChartHBar', 'participantChartVBar']) {
        const spec = catalog.find(item => item.id === id);
        assert.equal(spec.kind, 'categorical');
        assert.equal(spec.labelKey, 'participant');
        assert.equal(spec.dataKey, 'participantType');
    }
    assert.equal(catalog.find(item => item.kind === 'categoricalPair'), undefined);
    assert.equal(catalog.find(item => item.id === 'attemptsParticipantChartPie'), undefined);
    for (const [id, view, key] of viewItems) {
        const spec = catalog.find(item => item.id === id);
        assert.equal(spec.view, view, `${id} view`);
        assert.equal(spec.viewLabelKey, key, `${id} view label`);
    }
});

test('default widget layout matches the common dashboard', () => {
    assert.deepEqual(catalog.defaultWidgetLayout, expectedDefaults);
    for (const entry of catalog.defaultWidgetLayout) {
        assert.ok(catalog.byId[entry.id]);
        assert.ok(catalog.widthKeys.includes(entry.width));
    }
    assert.equal(new Set(catalog.defaultWidgetLayout.map(entry => entry.id)).size, catalog.defaultWidgetLayout.length);
});

test('width presets and persisted layout normalization are deterministic', () => {
    assert.deepEqual(catalog.widthKeys, ['third', 'half', 'twoThirds', 'full']);
    assert.equal(catalog.widgetWidthStyle('full', false), '100%');
    assert.equal(catalog.widgetWidthStyle('half', false), 'calc(50% - 6px)');
    assert.equal(catalog.widgetWidthStyle('third', false), 'calc(33.333% - 8px)');
    assert.equal(catalog.widgetWidthStyle('twoThirds', false), 'calc(66.666% - 4px)');
    assert.equal(catalog.widgetWidthStyle('full', false), '100%');
    assert.equal(catalog.widgetWidthStyle('third', true), '100%');
    assert.equal(catalog.widgetWidthStyle('bogus', false), '100%');

    const raw = [
        { id: 'tagsChartPie', width: 'third' },
        { id: 'tagsChartPie', width: 'full' },
        { id: 'missingWidget', width: 'full' },
        null,
        { id: 'growthVolumeChart', width: 'bogus' },
        'bad',
    ];
    assert.deepEqual(catalog.normalizeWidgetLayout(raw), [
        { id: 'tagsChartPie', width: 'third' },
        { id: 'growthVolumeChart', width: 'full' },
    ]);
    assert.deepEqual(catalog.normalizeWidgetLayout([{ id: 'growthChart', width: 'half' }]), [
        { id: 'growthVolumeChart', width: 'half' },
    ]);
    assert.deepEqual(catalog.normalizeWidgetLayout([{ id: 'attemptsParticipantChartPie', width: 'half' }]), [
        { id: 'attemptsChartPie', width: 'half' },
        { id: 'participantChartPie', width: 'half' },
    ]);
    assert.deepEqual(catalog.normalizeWidgetLayout([
        { id: 'attemptsParticipantChartHBar', width: 'full' },
        { id: 'participantChartHBar', width: 'third' },
    ]), [
        { id: 'attemptsChartHBar', width: 'full' },
        { id: 'participantChartHBar', width: 'full' },
    ]);
    assert.deepEqual(catalog.normalizeWidgetLayout([
        { id: 'growthChart', width: 'full' },
        { id: 'growthVolumeChart', width: 'half' },
    ]), [{ id: 'growthVolumeChart', width: 'full' }]);
    assert.equal(catalog.normalizeWidgetLayout(null), null);
    assert.equal(catalog.normalizeWidgetLayout('x'), null);
    assert.deepEqual(catalog.normalizeWidgetLayout([]), []);
    assert.notEqual(catalog.normalizeWidgetLayout(raw)[0], raw[0]);
    assert.equal(catalog.byId.tagsChartPie.id, 'tagsChartPie');
    assert.equal(catalog.resolveEffectiveWidths, undefined);
});

test('manifest loads helper modules before content.js', () => {
    const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
    assert.deepEqual(manifest.content_scripts[0].js, [
        'lib/echarts.min.js',
        'lib/html2canvas.min.js',
        'lib/gridstack-all.min.js',
        'src/analytics.js',
        'src/chart-catalog.js',
        'src/theme.js',
        'src/download.js',
        'src/cache.js',
        'src/settings.js',
        'src/periods.js',
        'src/mle.js',
        'src/contest.js',
        'src/pie-merge.js',
        'src/i18n.js',
        'src/format.js',
        'src/chart-axis.js',
        'src/growth-rating-series.js',
        'src/chart-entries.js',
        'src/widget-previews.js',
        'src/data-export.js',
        'src/settings-modal.js',
        'src/data-export-modal.js',
        'src/library-modal.js',
        'src/chart-lifecycle.js',
        'src/export-stage.js',
        'src/layout-grid.js',
        'src/layout-editor.js',
        'src/bar-zoom.js',
        'content.js',
    ]);
});

test('content.js no longer defines local analytics functions', () => {
    const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /function processSubmissions\s*\(/);
    assert.doesNotMatch(source, /function calculateMaxStreak\s*\(/);
});
