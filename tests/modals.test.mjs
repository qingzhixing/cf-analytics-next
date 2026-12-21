import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);

test('settings modal module exposes a createSettingsModal factory and keeps DOM ids', () => {
  const mod = require('../src/settings-modal.js');
  assert.equal(typeof mod.createSettingsModal, 'function');
  const source = readFileSync(new URL('../src/settings-modal.js', import.meta.url), 'utf8');
  for (const id of ['cf-settings-modal', 'cf-settings-title', 'cf-theme-select', 'cf-language-select', 'cf-settings-save']) {
    assert.ok(source.includes("'" + id + "'"), 'settings modal must render #' + id);
  }
  assert.match(source, /const cleanupRef = null|let cleanupRef = null;/);
  assert.doesNotMatch(source, /settingsModalCleanup/);
});

test('settings modal factory does not touch DOM until opened', () => {
  const { createSettingsModal } = require('../src/settings-modal.js');
  const modal = createSettingsModal({
    t: key => key,
    getTheme: () => ({}),
    getThemeSetting: () => 'auto',
    getCurrentLang: () => 'en',
    getCurrentAnalytics: () => null,
    getCurrentSubmissions: () => null,
    isProgressActive: () => false,
    redrawCurrent: async () => {},
    applyWrapperTheme: () => {},
    renderLayoutToolbar: () => {},
    syncCardEditBars: () => {},
  });
  assert.equal(typeof modal.open, 'function');
  assert.equal(typeof modal.close, 'function');
  assert.doesNotThrow(() => modal.close());
});

test('data export modal module exposes a createDataExportModal factory and reads state through ctx', () => {
  const mod = require('../src/data-export-modal.js');
  assert.equal(typeof mod.createDataExportModal, 'function');
  const source = readFileSync(new URL('../src/data-export-modal.js', import.meta.url), 'utf8');
  assert.ok(source.includes("'cf-data-export-modal'"), 'export modal must render #cf-data-export-modal');
  for (const accessor of ['getCurrentSubmissions', 'getCurrentRatings', 'getCurrentHandle', 'getContestSessions', 'isProgressActive', 'rebuildContestSessions']) {
    assert.match(source, new RegExp('ctx\\.' + accessor));
  }
  assert.doesNotMatch(source, /^\s*let currentSubmissions/m, 'module must not own submissions state');
  assert.doesNotMatch(source, /dataExportModalCleanup/);
});

test('data export modal factory defers DOM work and tolerates missing state', () => {
  const { createDataExportModal } = require('../src/data-export-modal.js');
  const modal = createDataExportModal({
    t: key => key,
    getTheme: () => ({}),
    rebuildContestSessions: () => {},
    getCurrentLang: () => 'en',
    getCurrentSubmissions: () => null,
    getCurrentHandle: () => '',
    getCurrentRatings: () => [],
    getContestSessions: () => [],
    isProgressActive: () => false,
    downloadBlob: () => {},
    dataExport: {},
  });
  assert.equal(typeof modal.open, 'function');
  assert.equal(typeof modal.close, 'function');
  assert.doesNotThrow(() => modal.close());
});

test('data export modal translates report keys through ctx.i18n instead of a global', () => {
  const source = readFileSync(new URL('../src/data-export-modal.js', import.meta.url), 'utf8');
  assert.ok(source.includes('const i18n = ctx.i18n;'), 'modal must take i18n from ctx');
  assert.ok(source.includes("i18n.translate(reportLanguageSelect.value"), 'report translation must use the ctx copy');
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /i18n: \{ translate: function \(lang, key, params\)/);
});

test('both dialog modules load before content.js in the manifest and the widget gallery', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const scripts = manifest.content_scripts[0].js;
  const contentIndex = scripts.indexOf('content.js');
  assert.ok(contentIndex > 0);
  assert.ok(scripts.indexOf('src/settings-modal.js') < contentIndex);
  assert.ok(scripts.indexOf('src/data-export-modal.js') < contentIndex);
  const gallery = readFileSync(new URL('../dev/widget-gallery.html', import.meta.url), 'utf8');
  const galleryScripts = Array.from(gallery.matchAll(/<script[^>]*\bsrc="([^"]+)"/g), m => m[1]);
  const galleryContentIndex = galleryScripts.indexOf('../content.js');
  assert.ok(galleryScripts.indexOf('../src/settings-modal.js') < galleryContentIndex);
  assert.ok(galleryScripts.indexOf('../src/data-export-modal.js') < galleryContentIndex);
  assert.ok(scripts.indexOf('src/library-modal.js') < contentIndex);
  assert.ok(galleryScripts.indexOf('../src/library-modal.js') < galleryContentIndex);
});
test('widget library module exposes a factory and keeps previews inside its own scope', () => {
  const mod = require('../src/library-modal.js');
  assert.equal(typeof mod.createLibraryModal, 'function');
  assert.equal(mod.MODAL_ID, 'cf-library-modal');
  const source = readFileSync(new URL('../src/library-modal.js', import.meta.url), 'utf8');
  assert.ok(source.includes("'cf-library-modal'"));
  for (const accessor of ['getChartCatalog', 'isOnDashboard', 'getSpecTitle', 'addWidget', 'getTheme', 'translate']) {
    assert.match(source, new RegExp('ctx\\.' + accessor));
  }
  assert.doesNotMatch(source, /libraryPreviewCharts/, 'preview charts must stay module-local');
  assert.doesNotMatch(source, /layoutEntryIndex|widgetLayout/, 'module must not reach into dashboard state');
  assert.match(source, /function disposePreviews\(\)/, 'previews must be disposed with the modal');
});

test('widget library module uses its own open and close handlers', () => {
  const source = readFileSync(new URL('../src/library-modal.js', import.meta.url), 'utf8');
  assert.match(source, /closeBtn\.addEventListener\('click', close\)/);
  assert.doesNotMatch(source, /addEventListener\('click', closeLibraryModal\)/);
  assert.doesNotMatch(source, /openLibraryModal/, 'module must not call back into content.js globals');
});

test('widget library module defers DOM work until opened', () => {
  const { createLibraryModal } = require('../src/library-modal.js');
  const modal = createLibraryModal({
    translate: key => key,
    getTheme: () => ({}),
    getChartCatalog: () => [],
    isOnDashboard: () => false,
    getSpecTitle: spec => spec.id,
    addWidget: () => {},
    createPreviewOptions: () => ({ buildWidgetPreviewOption: () => ({}) }),
  });
  assert.equal(typeof modal.open, 'function');
  assert.equal(typeof modal.close, 'function');
  assert.doesNotThrow(() => modal.close());
});
