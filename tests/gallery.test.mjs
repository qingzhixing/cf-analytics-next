import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const analyticsApi = require('../src/analytics.js');
const periodsApi = require('../src/periods.js');
const contestApi = require('../src/contest.js');
const chartCatalog = require('../src/chart-catalog.js');
const { buildGalleryData } = require('../dev/gallery-data.js');

function read(relativePath) {
  return readFileSync(new URL('../' + relativePath, import.meta.url), 'utf8');
}

test('dev gallery page loads local scripts in dependency order and mounts every widget', () => {
  const html = read('dev/widget-gallery.html');
  const scripts = Array.from(html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g), match => match[1]);
  assert.deepEqual(scripts, [
    '../lib/echarts.min.js',
    '../lib/html2canvas.min.js',
    '../lib/gridstack-all.min.js',
    '../src/analytics.js',
    '../src/chart-catalog.js',
    '../src/theme.js',
    '../src/download.js',
    '../src/cache.js',
    '../src/settings.js',
    '../src/periods.js',
    '../src/mle.js',
    '../src/contest.js',
    '../src/pie-merge.js',
    '../src/i18n.js',
    '../src/format.js',
    '../src/chart-axis.js',
    '../src/growth-rating-series.js',
    '../src/chart-entries.js',
    '../src/widget-previews.js',
    '../src/data-export.js',
    '../src/settings-modal.js',
    '../src/data-export-modal.js',
    '../src/library-modal.js',
    '../src/chart-lifecycle.js',
    '../src/export-stage.js',
    '../src/layout-grid.js',
    '../src/layout-editor.js',
    '../src/bar-zoom.js',
    'gallery-flag.js',
    'gallery-data.js',
    '../content.js',
    'gallery.js',
  ]);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  for (const id of ['pageContent', 'gallery-status', 'gallery-show-all', 'gallery-default-layout']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(read('dev/gallery-flag.js'), /globalThis\.__CF_WIDGET_GALLERY__ = true;/);
  const content = read('content.js');
  assert.match(content, /if \(globalThis\.__CF_WIDGET_GALLERY__\) \{/);
  assert.match(content, /globalThis\.CFWidgetGallery = \{/);
  assert.match(content, /widgetCount: chartCatalog\.length,/);
  assert.match(content, /mount: async function \(data\) \{/);
  assert.match(content, /showAll: async function \(\) \{/);
  assert.match(content, /resetLayout: async function \(\) \{/);
  assert.match(content, /catalogState\.loaded = true;/);
  assert.match(content, /await redrawCurrent\(\);/);
  const hookIndex = content.indexOf('if (globalThis.__CF_WIDGET_GALLERY__)');
  const initIndex = content.lastIndexOf('\n    init();');
  assert.ok(hookIndex > -1 && initIndex > hookIndex, 'gallery hook must return before the production init');
  const galleryScript = read('dev/gallery.js');
  assert.match(galleryScript, /CFGalleryData\.buildGalleryData\(/);
  assert.match(galleryScript, /CFWidgetGallery\.mount\(/);
  assert.match(galleryScript, /data-gallery-ready/);
  assert.match(galleryScript, /gallery-show-all/);
  assert.match(galleryScript, /gallery-default-layout/);
  assert.match(galleryScript, /runLayoutAction\(function \(\) \{ return globalThis\.CFWidgetGallery\.showAll\(\); \}, '全部控件'\);/);
  assert.match(galleryScript, /runLayoutAction\(function \(\) \{ return globalThis\.CFWidgetGallery\.resetLayout\(\); \}, '默认布局'\);/);
  assert.doesNotMatch(galleryScript, /action === globalThis\.CFWidgetGallery\.resetLayout/);
});

test('gallery dataset exercises every widget family and growth metric', () => {
  const reference = Math.floor(Date.UTC(2026, 11, 18, 12, 0, 0) / 1000);
  const data = buildGalleryData(reference);
  assert.equal(data.contests.length, 9);
  assert.equal(data.ratings.length, 8);
  assert.ok(data.submissions.length > 800);
  assert.ok(data.problemsByContest && typeof data.problemsByContest === 'object');

  const analytics = analyticsApi.processSubmissions(data.submissions);
  assert.ok(analytics.stats.solvedProblems > 400);
  assert.ok(Object.keys(analytics.rating).length > 8);
  assert.ok(Object.keys(analytics.tags).length > 8);
  assert.ok(Object.keys(analytics.tagStats).length > 8);
  assert.ok(Object.keys(analytics.verdicts).length > 8);
  assert.ok(Object.keys(analytics.lang).length > 0);
  assert.ok(Object.keys(analytics.langDifficulty).length > 0);
  assert.ok(Object.keys(analytics.unsolved).length > 0);
  assert.ok(analytics.performance.length > 0);
  assert.ok(analytics.memoryPerformance.length > 0);
  assert.ok(analytics.timeOfDay.reduce((sum, value) => sum + value, 0) > 0);
  assert.ok(analytics.timeOfDay.filter(value => value > 0).length >= 6);

  for (const key of ['try1', 'try2', 'try3_5', 'tryMore']) {
    assert.ok(analytics.attempts[key] > 0, key + ' should be exercised');
  }
  for (const key of ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL', 'PRACTICE']) {
    assert.ok(analytics.participantType[key] > 0, key + ' should be exercised');
  }
  for (const key of ['test1_2', 'test3_10', 'test11_50', 'test50plus']) {
    assert.ok(analytics.errorDiagnosis[key] > 0, key + ' should be exercised');
  }
  for (const key of ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h']) {
    assert.ok(analytics.speedAnalysis[key] > 0, key + ' should be exercised');
  }

  const contestsById = new Map(data.contests.map(contest => [String(contest.id), {
    id: contest.id,
    name: contest.name,
    durationSeconds: contest.durationSeconds,
    startTimeSeconds: contest.startTimeSeconds,
  }]));
  const problemsByContest = new Map(Object.keys(data.problemsByContest).map(key => [key, data.problemsByContest[key].map(problem => ({
    contestId: Number(problem.contestId),
    index: problem.index,
    name: problem.name,
    rating: Number(problem.rating),
  }))]));
  const sessions = contestApi.buildContestSessions({
    submissions: data.submissions,
    ratings: data.ratings,
    contestsById,
    problemsByContest,
    defaultDurationSeconds: 7200,
  });
  assert.ok(sessions.length >= 8);
  assert.ok(sessions.some(session => session.isRatedOfficial && session.solvedProblems.length > 0));
  assert.ok(sessions.some(session => session.participantType === 'VIRTUAL'));
  assert.ok(sessions.some(session => session.participantType === 'OUT_OF_COMPETITION'));

  const buckets = periodsApi.buildActiveBuckets({
    submissions: data.submissions,
    sessions,
    granularity: 'month',
    nowSeconds: reference,
  });
  assert.ok(buckets.length >= 3);
  assert.ok(buckets.some(bucket => bucket.solvedCount > 0 && bucket.submissionCount > 0));
  assert.ok(buckets.some(bucket => bucket.avgProblemRating > 0 && bucket.maxProblem));
  assert.ok(buckets.some(bucket => bucket.acRate > 0));
  assert.ok(buckets.some(bucket => bucket.contestCount > 0));
  assert.ok(buckets.some(bucket => bucket.vpCount > 0));

  const specs = Array.from(chartCatalog);
  assert.equal(specs.length, 33);
  for (const spec of specs) {
    if (spec.kind === 'growth') {
      assert.ok(Array.isArray(spec.metrics) && spec.metrics.length > 0, spec.id);
      continue;
    }
    if (spec.kind === 'contestAbility' || spec.kind === 'contestTrajectory') {
      continue;
    }
    if (spec.kind === 'rating') {
      assert.ok(Object.keys(analytics.rating).length > 8, spec.id);
    } else if (spec.kind === 'tagsBar') {
      assert.ok(Object.keys(analytics.tags).length > 8, spec.id);
    } else if (spec.kind === 'weakness') {
      assert.ok(Object.keys(analytics.tagStats).length > 8, spec.id);
    } else if (spec.kind === 'langStats') {
      assert.ok(Object.keys(analytics.lang).length > 0 && Object.keys(analytics.langDifficulty).length > 0, spec.id);
    } else if (spec.kind === 'categorical') {
      assert.ok(analytics[spec.dataKey] && Object.keys(analytics[spec.dataKey]).length > 0, spec.id + ' ' + spec.dataKey);
    } else if (spec.kind === 'scatter') {
      assert.ok(Array.isArray(analytics[spec.dataKey]) && analytics[spec.dataKey].length > 0, spec.id + ' ' + spec.dataKey);
    } else if (spec.kind === 'timeOfDay') {
      assert.ok(analytics.timeOfDay.some(value => value > 0), spec.id);
    } else if (spec.kind === 'unsolved') {
      assert.ok(Object.keys(analytics.unsolved).length > 0, spec.id);
    } else if (spec.kind === 'cumulative') {
      assert.ok(buckets.some(bucket => bucket.solvedCount > 0), spec.id);
    }
  }
  for (const spec of specs.filter(item => item.kind === 'growth')) {
    if (spec.metrics.includes('acRate')) {
      assert.ok(buckets.some(bucket => bucket.acRate > 0), spec.id);
    }
    if (spec.metrics.includes('avg') || spec.metrics.includes('max')) {
      assert.ok(buckets.some(bucket => bucket.avgProblemRating > 0 && bucket.maxProblem), spec.id);
    }
    if (spec.metrics.includes('contests')) {
      assert.ok(buckets.some(bucket => bucket.contestCount > 0) && buckets.some(bucket => bucket.vpCount > 0), spec.id);
    }
    if (spec.metrics.includes('solved') || spec.metrics.includes('submissions')) {
      assert.ok(buckets.some(bucket => bucket.solvedCount > 0 && bucket.submissionCount > 0), spec.id);
    }
  }
});
