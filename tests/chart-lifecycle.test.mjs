import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const lifecycle = require('../src/chart-lifecycle.js');

function fakeChart(dom, opts) {
  const options = opts || {};
  const state = { disposed: 0, resized: 0, dom };
  return {
    state,
    getDom: () => state.dom,
    dispose: () => { state.disposed += 1; },
    resize: () => { state.resized += 1; },
    getZr: () => ({ animation: { isFinished: () => options.animFinished !== false } }),
  };
}

function fakeScope() {
  const nodes = new Set();
  return {
    nodes,
    contains: node => nodes.has(node),
    attach(node) { nodes.add(node); return node; },
  };
}

test('registry tracks every instance it creates and disposes scope by containment', () => {
  const live = fakeScope();
  const offscreen = fakeScope();
  const registry = lifecycle.createChartRegistry({ scopeOf: () => live });
  const a = registry.add(fakeChart(live.attach({ id: 'a' })));
  const b = registry.add(fakeChart(offscreen.attach({ id: 'b' })));
  assert.equal(registry.count(), 2);
  registry.dispose(live);
  assert.equal(a.state.disposed, 1);
  assert.equal(b.state.disposed, 0);
  assert.equal(registry.count(), 1);
  registry.dispose();
  assert.equal(b.state.disposed, 1);
  assert.equal(registry.count(), 0);
});

test('resizeAll ignores a broken instance so one failure cannot stop a redraw', () => {
  const registry = lifecycle.createChartRegistry();
  const good = fakeChart({});
  const bad = { getDom: () => ({}), dispose() {}, resize() { throw new Error('detached'); } };
  registry.add(good);
  registry.add(bad);
  assert.doesNotThrow(() => registry.resizeAll());
  assert.equal(good.state.resized, 1);
});

test('resizeScope only resizes charts in the given scope and swallows failures', () => {
  const registry = lifecycle.createChartRegistry();
  const inside = fakeScope();
  const outside = fakeScope();
  const a = registry.add(fakeChart(inside.attach({ id: 'a' })));
  const b = registry.add(fakeChart(outside.attach({ id: 'b' })));
  registry.add({ getDom: () => inside.attach({ id: 'bad' }), dispose() {}, resize() { throw new Error('detached'); } });
  assert.doesNotThrow(() => registry.resizeScope(inside));
  assert.equal(a.state.resized, 1);
  assert.equal(b.state.resized, 0);
  assert.doesNotThrow(() => registry.resizeScope(null));
});

test('initChart reuses the card host for widget cards and replaces an existing instance', () => {
  const registry = lifecycle.createChartRegistry();
  const cardDom = { id: 'card', hasAttribute: name => name === 'data-cf-widget-id' };
  const hostDom = { id: 'host' };
  const created = [];
  const stale = fakeChart(hostDom);
  const echarts = {
    getInstanceByDom: dom => (dom === hostDom && created.length === 0 ? stale : null),
    init: dom => {
      const chart = fakeChart(dom);
      created.push(chart);
      return chart;
    },
  };
  const chart = registry.initChart(echarts, cardDom, () => hostDom);
  assert.equal(chart.state.dom, hostDom);
  assert.equal(stale.state.disposed, 1, 'an existing instance on the same dom must be disposed first');
  assert.equal(registry.count(), 1);
  assert.equal(registry.initChart(echarts, null), null);
});

test('waitForAnimations resolves immediately when nothing is animating or the scope is empty', async () => {
  const scope = fakeScope();
  const registry = lifecycle.createChartRegistry();
  registry.add(fakeChart(scope.attach({ id: 'done' })));
  await registry.waitForAnimations(scope, 100);

  const other = fakeScope();
  await lifecycle.createChartRegistry().waitForAnimations(other, 100);

  const running = fakeScope();
  const slow = lifecycle.createChartRegistry();
  slow.add(fakeChart(running.attach({ id: 'slow' }), { animFinished: false }));
  const startedAt = Date.now();
  await slow.waitForAnimations(running, 60);
  assert.ok(Date.now() - startedAt >= 50, 'a running animation must wait for the timeout');
});

test('createChartHost appends a div with the card chart class', () => {
  const appended = [];
  const card = {
    ownerDocument: { createElement: tag => ({ tag, className: '' }) },
    appendChild: node => { appended.push(node); return node; },
  };
  const host = lifecycle.createChartHost(card);
  assert.equal(host.tag, 'div');
  assert.equal(host.className, 'cf-card-chart');
  assert.equal(appended.length, 1);
  assert.equal(lifecycle.createChartHost(null), null);
});

test('content.js delegates chart lifecycle to src/chart-lifecycle.js', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /globalThis\.CFChartLifecycle/);
  assert.match(content, /function disposeCharts\(scope\) \{\s*chartRegistry\.dispose\(scope\);\s*\}/);
  assert.doesNotMatch(content, /chart\.getDom\(\)/);
  assert.doesNotMatch(content, /echarts\.init\(dom\)/);
  assert.match(content, /chartRegistry\.initChart\(/);
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const scripts = manifest.content_scripts[0].js;
  assert.ok(scripts.indexOf('src/chart-lifecycle.js') > scripts.indexOf('src/library-modal.js'));
  assert.ok(scripts.indexOf('src/chart-lifecycle.js') < scripts.indexOf('content.js'));
});
