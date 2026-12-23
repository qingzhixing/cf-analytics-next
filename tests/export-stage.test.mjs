import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const exportStage = require('../src/export-stage.js');

function createElement(tag) {
  return {
    tagName: String(tag).toUpperCase(),
    id: '',
    className: '',
    children: [],
    style: {},
    attributes: {},
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; },
  };
}

function createDoc(extra) {
  const doc = {
    body: createElement('body'),
    createElement,
    getElementById: () => null,
    fonts: { ready: Promise.resolve() },
  };
  return Object.assign(doc, extra || {});
}

test('createExportStage builds the offscreen stage and keeps export ids isolated', () => {
  const wrapper = createElement('div');
  const doc = createDoc({ getElementById: id => (id === 'cf-analytics-wrapper' ? wrapper : null) });
  const tokens = { background: '#fafafa', text: '#222222', headerTitle: '#111111' };
  const stage = exportStage.createExportStage('tourist', tokens, {
    document: doc,
    translate: key => (key === 'titleText' ? 'Dashboard' : key),
    buildStyles: () => '#cf-analytics-wrapper { color: red; } #cf-analytics-wrapper .x { color: blue; }',
    window: { getComputedStyle: () => ({ fontFamily: '"Noto Sans", sans-serif' }) },
  });

  assert.equal(stage.stage.id, 'cf-export-stage');
  assert.equal(stage.stage.className, 'cf-export-mode');
  assert.match(stage.stage.style.cssText, /position: fixed; left: -10000px/);
  assert.ok(stage.stage.style.cssText.includes('background: #fafafa'));
  assert.ok(stage.stage.style.cssText.includes('color: #222222'));
  assert.equal(stage.stage.style.fontFamily, '"Noto Sans", sans-serif');
  assert.equal(stage.stage.children.length, 5);
  assert.equal(stage.stage.children[0].tagName, 'STYLE');
  assert.ok(stage.stage.children[0].textContent.includes('#cf-export-stage { color: red; }'));
  assert.ok(stage.stage.children[0].textContent.includes('#cf-export-stage .x { color: blue; }'));
  assert.ok(!stage.stage.children[0].textContent.includes('#cf-analytics-wrapper'));
  const header = stage.stage.children[1];
  assert.equal(header.children[0].textContent, 'Dashboard @tourist');
  assert.ok(header.children[0].style.cssText.includes('#111111'));
  assert.equal(stage.dashboard.id, 'cf-export-dashboard');
  assert.equal(stage.elements['cf-kpi-row'].id, 'cf-export-kpi-row');
  assert.equal(stage.elements['cf-filter-banner'].id, 'cf-export-filter-banner');
  assert.equal(stage.elements['cf-filter-banner'].style.display, 'none');
  assert.equal(doc.body.children[0], stage.stage);

  const noHandle = exportStage.createExportStage('', tokens, {
    document: createDoc(),
    translate: key => (key === 'titleText' ? 'Dashboard' : key),
    buildStyles: () => '',
  });
  assert.equal(noHandle.stage.children[1].children[0].textContent, 'Dashboard');
  assert.equal(noHandle.stage.style.fontFamily, undefined);
});

function createHarness(overrides) {
  const state = {
    viewport: null,
    renderStage: 'previous-stage',
    exporting: false,
    progressActive: false,
    hasData: true,
    catalogLoaded: false,
    ensureCalls: 0,
    rebuildCalls: 0,
    disposedScopes: [],
    downloads: [],
    alerts: [],
    reports: [],
    stageRemoved: false,
    canvasOptions: null,
    canvasScope: null,
    renderOptions: null,
    renderStageDuringRender: null,
    viewportDuringRender: null,
    waitScope: null,
    rafCalls: 0,
    createCalls: 0,
  };
  const btn = {
    textContent: 'Share',
    disabled: false,
    style: { opacity: '' },
    attributes: { 'aria-busy': 'false' },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; },
  };
  const wrapper = {
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; },
  };
  const stageDom = {
    remove() { state.stageRemoved = true; },
  };
  const stage = { stage: stageDom, dashboard: { id: 'export-dashboard' }, elements: { 'cf-kpi-row': {}, 'cf-filter-banner': {} } };
  const ctx = {
    document: { fonts: { ready: Promise.resolve() } },
    translate: key => 'tr:' + key,
    getShareButton: () => btn,
    getWrapper: () => wrapper,
    isProgressActive: () => state.progressActive,
    isExporting: () => state.exporting,
    setExporting: value => { state.exporting = value; },
    getViewportWidth: () => state.viewport,
    setViewportWidth: value => { state.viewport = value; },
    getRenderStage: () => state.renderStage,
    setRenderStage: value => { state.renderStage = value; },
    getHandle: () => 'tourist',
    hasData: () => state.hasData,
    isCatalogLoaded: () => state.catalogLoaded,
    ensureCatalogData: async () => { state.ensureCalls += 1; },
    getTheme: () => ({ background: '#fafafa', text: '#222222', headerTitle: '#111111' }),
    createStage: (handle, tokens) => {
      state.createCalls += 1;
      state.createdHandle = handle;
      state.createdTokens = tokens;
      return stage;
    },
    rebuildContestSessions: () => { state.rebuildCalls += 1; },
    renderDashboard: async options => {
      state.renderOptions = options;
      state.renderStageDuringRender = state.renderStage;
      state.viewportDuringRender = state.viewport;
    },
    waitForChartAnimations: async scope => { state.waitScope = scope; },
    disposeChartsInScope: scope => { state.disposedScopes.push(scope); },
    html2canvas: async (scope, options) => {
      state.canvasScope = scope;
      state.canvasOptions = options;
      return {
        toBlob(callback, type) {
          state.blobType = type;
          callback({ size: 123 });
        },
      };
    },
    downloadBlob: (blob, name) => { state.downloads.push([blob, name]); },
    alert: message => { state.alerts.push(message); },
    requestAnimationFrame: callback => { state.rafCalls += 1; callback(); },
    reportError: (message, error) => { state.reports.push([message, error]); },
  };
  Object.assign(ctx, overrides || {});
  return { ctx, state, btn, wrapper, stageDom, stage };
}

test('export coordinator runs the export sequence and restores page state', async () => {
  const harness = createHarness();
  const coordinator = exportStage.createExportCoordinator(harness.ctx);
  await coordinator.exportDashboardImage();
  const { state, btn, wrapper, stageDom, stage } = harness;

  assert.equal(state.ensureCalls, 1);
  assert.equal(state.createCalls, 1);
  assert.equal(state.createdHandle, 'tourist');
  assert.deepEqual(state.createdTokens, { background: '#fafafa', text: '#222222', headerTitle: '#111111' });
  assert.deepEqual(state.renderOptions, { progress: false, exporting: true });
  assert.equal(state.viewportDuringRender, 1200);
  assert.equal(state.renderStageDuringRender.dashboard, stage.dashboard);
  assert.equal(state.renderStageDuringRender.elements, stage.elements);
  assert.equal(state.rebuildCalls, 1);
  assert.equal(state.rafCalls, 3);
  assert.equal(state.waitScope, stageDom);
  assert.equal(state.canvasScope, stageDom);
  assert.deepEqual(state.canvasOptions, { scale: 2, useCORS: true, backgroundColor: '#fafafa', width: 1200 });
  assert.equal(state.blobType, 'image/png');
  assert.deepEqual(state.downloads, [[{ size: 123 }, 'Codeforces_Analytics_Next_tourist.png']]);
  assert.deepEqual(state.disposedScopes, [stageDom]);
  assert.equal(state.stageRemoved, true);
  assert.equal(state.renderStage, 'previous-stage');
  assert.equal(state.viewport, null);
  assert.equal(state.exporting, false);
  assert.equal(btn.textContent, 'Share');
  assert.equal(btn.disabled, false);
  assert.equal(btn.style.opacity, '');
  assert.equal(btn.attributes['aria-busy'], undefined);
  assert.equal(wrapper.attributes['aria-busy'], undefined);
  assert.deepEqual(state.reports, []);
  assert.deepEqual(state.alerts, []);
});

test('export coordinator ignores reentrant, progress, missing-data, and missing-button calls', async () => {
  const reentrant = createHarness({ isExporting: () => true });
  await exportStage.createExportCoordinator(reentrant.ctx).exportDashboardImage();
  assert.equal(reentrant.state.createCalls, 0);
  assert.equal(reentrant.btn.textContent, 'Share');

  const progress = createHarness({ isProgressActive: () => true });
  await exportStage.createExportCoordinator(progress.ctx).exportDashboardImage();
  assert.equal(progress.state.createCalls, 0);

  const noData = createHarness({ hasData: () => false });
  await exportStage.createExportCoordinator(noData.ctx).exportDashboardImage();
  assert.equal(noData.state.createCalls, 0);

  const noButton = createHarness({ getShareButton: () => null });
  await exportStage.createExportCoordinator(noButton.ctx).exportDashboardImage();
  assert.equal(noButton.state.createCalls, 0);
});

test('export coordinator restores page state and cleans up when rendering fails', async () => {
  const failure = new Error('boom');
  const harness = createHarness({ html2canvas: async () => { throw failure; } });
  const coordinator = exportStage.createExportCoordinator(harness.ctx);
  await coordinator.exportDashboardImage();
  const { state, btn, wrapper, stageDom } = harness;

  assert.equal(state.reports.length, 1);
  assert.equal(state.reports[0][0], 'tr:genErrorConsole');
  assert.equal(state.reports[0][1], failure);
  assert.deepEqual(state.alerts, ['tr:genErrorAlert']);
  assert.deepEqual(state.downloads, []);
  assert.deepEqual(state.disposedScopes, [stageDom]);
  assert.equal(state.stageRemoved, true);
  assert.equal(state.renderStage, 'previous-stage');
  assert.equal(state.viewport, null);
  assert.equal(state.exporting, false);
  assert.equal(btn.textContent, 'Share');
  assert.equal(btn.disabled, false);
  assert.equal(btn.style.opacity, '');
  assert.equal(btn.attributes['aria-busy'], undefined);
  assert.equal(wrapper.attributes['aria-busy'], undefined);
});

test('export coordinator skips loading the catalog when it is already loaded', async () => {
  const harness = createHarness({ isCatalogLoaded: () => true });
  await exportStage.createExportCoordinator(harness.ctx).exportDashboardImage();
  assert.equal(harness.state.ensureCalls, 0);
  assert.equal(harness.state.createCalls, 1);
});
