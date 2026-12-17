import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../src/chart-catalog.js');

const expectedIds = [
    'timelineChart', 'ratingChart', 'tagsChart', 'langChart', 'langDiffChart',
    'verdictChart', 'attemptsChart', 'participantChart', 'speedChart',
    'errorDiagChart', 'performanceChart', 'memoryChart', 'maChart',
    'timeOfDayChart', 'weaknessChart', 'statsSummary', 'unsolvedChart',
];

test('chart catalog preserves render order and contract', () => {
    assert.equal(catalog.length, 17);
    assert.deepEqual(catalog.map(item => item.id), expectedIds);
    assert.equal(new Set(catalog.map(item => item.id)).size, 17);

    for (const item of catalog) {
        assert.ok(item.id);
        assert.ok(item.labelKey);
        assert.ok(item.kind);
        if (!item.always) {
            assert.ok(item.dataKey, `${item.id} needs dataKey`);
            assert.ok(item.width, `${item.id} needs width`);
        }
    }

    assert.equal(catalog.find(item => item.kind === 'scatter' && item.dataKey === 'performance').metric, 'time');
    assert.equal(catalog.find(item => item.kind === 'scatter' && item.dataKey === 'memoryPerformance').metric, 'memory');
    assert.deepEqual(catalog.find(item => item.id === 'unsolvedChart').settingsParams, { n: '?' });
    assert.equal(catalog.find(item => item.id === 'attemptsChart').localizeKeys, true);
    assert.equal(catalog.find(item => item.id === 'errorDiagChart').localizeKeys, true);
    assert.equal(catalog.find(item => item.id === 'tagsChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'langDiffChart').width, '49%');
    assert.equal(catalog.find(item => item.id === 'langDiffChart').kind, 'langDiff');
    assert.equal(catalog.find(item => item.id === 'errorDiagChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'timelineChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'weaknessChart').dataKey, 'tagStats');
});

test('half-width charts pair up without leaving an orphan row', () => {
    let run = 0;
    for (const item of catalog) {
        if (!item.width) continue;
        if (item.width === '49%') {
            run += 1;
        } else {
            assert.equal(run % 2, 0, `half-width row before ${item.id} is unpaired`);
            run = 0;
        }
    }
    assert.equal(run % 2, 0, 'half-width row at end is unpaired');
});

test('only statsSummary is always rendered and excluded from settings', () => {
    const always = catalog.filter(item => item.always);
    assert.deepEqual(always.map(item => item.id), ['statsSummary']);
    assert.equal(always[0].kind, 'summary');

    const settingsItems = catalog.filter(item => !item.always);
    assert.equal(settingsItems.length, 16);
    assert.ok(!settingsItems.some(item => item.id === 'statsSummary'));
});

test('manifest loads helper modules before content.js', () => {
    const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
    assert.deepEqual(manifest.content_scripts[0].js, [
        'lib/echarts.min.js',
        'lib/html2canvas.min.js',
        'src/analytics.js',
        'src/chart-catalog.js',
        'src/theme.js',
        'src/download.js',
        'src/cache.js',
        'content.js',
    ]);
});

test('content.js no longer defines local analytics functions', () => {
    const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /function processSubmissions\s*\(/);
    assert.doesNotMatch(source, /function calculateMaxStreak\s*\(/);
});
