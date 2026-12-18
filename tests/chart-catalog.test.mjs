import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../src/chart-catalog.js');

const expectedIds = [
    'growthChart', 'contestAbility',
    'ratingChart', 'tagsChart', 'weaknessChart', 'contestTrajectory',
    'cumulativeChart', 'langChart', 'verdictChart', 'speedChart',
    'attemptsParticipantChart', 'errorDiagChart',
    'performanceChart', 'memoryChart', 'timeOfDayChart', 'unsolvedChart',
];

test('chart catalog preserves render order and contract', () => {
    assert.equal(catalog.length, 16);
    assert.deepEqual(catalog.map(item => item.id), expectedIds);
    assert.equal(new Set(catalog.map(item => item.id)).size, 16);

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
    assert.equal(catalog.find(item => item.id === 'attemptsParticipantChart').kind, 'categoricalPair');
    assert.equal(catalog.find(item => item.id === 'attemptsParticipantChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'attemptsParticipantChart').labelKey, 'attemptsParticipant');
    assert.equal(catalog.find(item => item.id === 'errorDiagChart').localizeKeys, true);
    assert.equal(catalog.find(item => item.id === 'tagsChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'langChart').width, '49%');
    assert.equal(catalog.find(item => item.id === 'langChart').kind, 'langStats');
    assert.equal(catalog.find(item => item.id === 'verdictChart').kind, 'categorical');
    assert.equal(catalog.find(item => item.id === 'speedChart').kind, 'categorical');
    assert.equal(catalog.find(item => item.id === 'speedChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'errorDiagChart').kind, 'categorical');
    assert.equal(catalog.find(item => item.id === 'errorDiagChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'growthChart').width, '100%');
    assert.equal(catalog.find(item => item.id === 'tagsChart').kind, 'tagsBar');
    assert.equal(catalog.find(item => item.id === 'growthChart').tab, 'growth');
    assert.equal(catalog.find(item => item.id === 'contestAbility').tab, 'growth');
    assert.equal(catalog.find(item => item.id === 'contestTrajectory').tab, 'profile');
    assert.equal(catalog.find(item => item.id === 'cumulativeChart').tab, 'profile');
    assert.equal(catalog.filter(item => item.tab === 'growth').length, 2);
    assert.equal(catalog.filter(item => item.tab === 'profile').length, 14);
    assert.equal(catalog.find(item => item.id === 'weaknessChart').dataKey, 'tagStats');
    assert.equal(catalog.indexOf(catalog.find(item => item.id === 'weaknessChart')), catalog.indexOf(catalog.find(item => item.id === 'tagsChart')) + 1);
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

test('resolveEffectiveWidths promotes odd half-width runs and respects disabled items', () => {
    const byId = Object.fromEntries(catalog.map(item => [item.id, item]));
    const full = catalog.resolveEffectiveWidths(catalog.filter(item => item.tab === 'profile'));
    assert.equal(full.get('langChart'), '49%');
    assert.equal(full.get('verdictChart'), '49%');
    assert.equal(full.get('performanceChart'), '49%');
    assert.equal(full.get('memoryChart'), '49%');
    assert.equal(full.get('speedChart'), '100%');
    assert.equal(full.get('ratingChart'), '100%');

    const langOnly = catalog.resolveEffectiveWidths([byId.langChart]);
    assert.equal(langOnly.get('langChart'), '100%');

    const langVerdict = catalog.resolveEffectiveWidths([byId.langChart, byId.verdictChart]);
    assert.equal(langVerdict.get('langChart'), '49%');
    assert.equal(langVerdict.get('verdictChart'), '49%');

    const odd = catalog.resolveEffectiveWidths([byId.langChart, byId.verdictChart, byId.performanceChart]);
    assert.equal(odd.get('langChart'), '49%');
    assert.equal(odd.get('verdictChart'), '49%');
    assert.equal(odd.get('performanceChart'), '100%');

    const disabledVerdict = catalog.resolveEffectiveWidths([byId.langChart, byId.speedChart, byId.performanceChart, byId.memoryChart]);
    assert.equal(disabledVerdict.get('langChart'), '100%');
    assert.equal(disabledVerdict.get('speedChart'), '100%');
    assert.equal(disabledVerdict.get('performanceChart'), '49%');
    assert.equal(disabledVerdict.get('memoryChart'), '49%');
});

test('every chart is configurable and optional', () => {
    const always = catalog.filter(item => item.always);
    assert.deepEqual(always, []);

    const settingsItems = catalog.filter(item => !item.always);
    assert.equal(settingsItems.length, 16);
    assert.ok(settingsItems.every(item => item.dataKey && item.width && item.tab));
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
        'src/periods.js',
        'src/mle.js',
        'src/contest.js',
        'content.js',
    ]);
});

test('content.js no longer defines local analytics functions', () => {
    const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /function processSubmissions\s*\(/);
    assert.doesNotMatch(source, /function calculateMaxStreak\s*\(/);
});
