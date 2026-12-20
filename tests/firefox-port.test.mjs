import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('manifest has Firefox/AMO metadata', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const gecko = manifest.browser_specific_settings?.gecko;
  assert.equal(gecko?.id, 'cf-analytics-next@qingzhixing.dev');
  assert.equal(gecko?.strict_min_version, '140.0');
  assert.deepEqual(gecko?.data_collection_permissions, { required: ['none'] });
});

test('popup owns settings UI and uses browser namespace with chrome fallback', async () => {
  const contents = {
    'src/i18n.js': readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8'),
    'src/chart-catalog.js': readFileSync(new URL('../src/chart-catalog.js', import.meta.url), 'utf8'),
    'src/theme.js': readFileSync(new URL('../src/theme.js', import.meta.url), 'utf8'),
    'src/settings.js': readFileSync(new URL('../src/settings.js', import.meta.url), 'utf8'),
    'popup.js': readFileSync(new URL('../popup.js', import.meta.url), 'utf8'),
  };
  function makeElement(tag) {
    const element = {
      tagName: tag.toUpperCase(),
      children: [],
      attributes: {},
      listeners: {},
      style: {},
      className: '',
      title: '',
      type: '',
      disabled: false,
      value: '',
      _text: '',
    };
    Object.defineProperty(element, 'textContent', {
      get() { return element._text; },
      set(value) { element._text = String(value); element.children.length = 0; },
    });
    element.appendChild = (child) => { element.children.push(child); return child; };
    element.setAttribute = (key, value) => { element.attributes[key] = String(value); };
    element.getAttribute = (key) => (Object.prototype.hasOwnProperty.call(element.attributes, key) ? element.attributes[key] : null);
    element.addEventListener = (type, listener) => { (element.listeners[type] = element.listeners[type] || []).push(listener); };
    element.dispatch = (type, event) => { (element.listeners[type] || []).forEach((listener) => listener(event || { target: element })); };
    return element;
  }
  function makeExtension(store) {
    return {
      storage: {
        local: {
          get: async (key, callback) => {
            const out = {};
            if (Object.prototype.hasOwnProperty.call(store, key)) out[key] = store[key];
            if (typeof callback === 'function') callback(out);
            return out;
          },
          set: async (value, callback) => {
            Object.assign(store, value);
            if (typeof callback === 'function') callback();
          },
        },
        onChanged: { addListener() {}, removeListener() {} },
      },
    };
  }
  async function runPopup(globals) {
    const elements = {};
    for (const id of ['popup-language', 'popup-theme', 'popup-widget-list', 'popup-widget-library', 'popup-reset']) {
      elements[id] = makeElement(id === 'popup-language' || id === 'popup-theme' ? 'select' : id === 'popup-reset' ? 'button' : 'div');
    }
    const title = makeElement('h1');
    title.setAttribute('data-i18n', 'popupTitle');
    const document = {
      readyState: 'complete',
      documentElement: makeElement('html'),
      getElementById: (id) => elements[id] || null,
      querySelectorAll: (selector) => (selector === '[data-i18n]' ? [title] : []),
      createElement: makeElement,
      addEventListener() {},
    };
    const window = { matchMedia: () => ({ matches: false, addEventListener() {} }) };
    const context = vm.createContext(Object.assign({ console, document, window }, globals));
    for (const file of Object.keys(contents)) vm.runInContext(contents[file], context, { filename: file });
    await new Promise((resolve) => setTimeout(resolve, 25));
    return { context, document, elements, title };
  }

  const store = { cf_analytics_settings: { language: 'zh', theme: 'dark' } };
  const chromeStore = { cf_analytics_settings: { language: 'en', theme: 'light' } };
  const fromBrowser = await runPopup({ browser: makeExtension(store), chrome: makeExtension(chromeStore) });
  assert.equal(fromBrowser.title.textContent, fromBrowser.context.CFI18n.translate('zh', 'popupTitle'));
  assert.equal(fromBrowser.document.documentElement.getAttribute('lang'), 'zh-CN');
  assert.equal(fromBrowser.document.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(fromBrowser.elements['popup-language'].value, 'zh');
  assert.equal(fromBrowser.elements['popup-theme'].value, 'dark');
  const defaultCount = fromBrowser.context.CFChartCatalog.defaultWidgetLayout.length;
  assert.equal(fromBrowser.elements['popup-widget-list'].children.length, defaultCount);
  assert.equal(fromBrowser.elements['popup-widget-library'].children.length, fromBrowser.context.CFChartCatalog.length - defaultCount);

  const fallbackStore = {};
  const fromChrome = await runPopup({ chrome: makeExtension(fallbackStore) });
  assert.equal(fromChrome.title.textContent, fromChrome.context.CFI18n.translate('en', 'popupTitle'));
  assert.equal(fromChrome.document.documentElement.getAttribute('lang'), 'en');
  assert.equal(fromChrome.document.documentElement.getAttribute('data-theme'), 'light');
  fromChrome.elements['popup-language'].value = 'zh';
  fromChrome.elements['popup-language'].dispatch('change', { target: { value: 'zh' } });
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fromChrome.title.textContent, fromChrome.context.CFI18n.translate('zh', 'popupTitle'));
  assert.equal(fromChrome.document.documentElement.getAttribute('lang'), 'zh-CN');
  assert.equal(fallbackStore.cf_analytics_settings.language, 'zh');
  fromChrome.elements['popup-theme'].value = 'dark';
  fromChrome.elements['popup-theme'].dispatch('change', { target: { value: 'dark' } });
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fromChrome.document.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(fallbackStore.cf_analytics_settings.theme, 'dark');

  const firstRow = fromChrome.elements['popup-widget-list'].children[0];
  firstRow.children[1].children[3].dispatch('click');
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fromChrome.elements['popup-widget-list'].children.length, defaultCount - 1);
  assert.equal(fallbackStore.cf_analytics_settings.widgetLayout.length, defaultCount - 1);
  fromChrome.elements['popup-reset'].dispatch('click');
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fromChrome.elements['popup-widget-list'].children.length, defaultCount);
  assert.equal(fallbackStore.cf_analytics_settings.widgetLayout.length, defaultCount);
});

test('vendored html2canvas patches document.open for Firefox content scripts', () => {
  const lib = readFileSync(new URL('../lib/html2canvas.min.js', import.meta.url), 'utf8');
  assert.match(lib, /\(o\.wrappedJSObject\|\|o\)\.open\(\)/);
  assert.doesNotMatch(lib, /return o\.open\(\),o\.write\(/);
});

test('content image export uses Blob URLs through the download module', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /canvas\.toBlob\(/);
  assert.match(content, /downloadBlob\(/);
  assert.doesNotMatch(content, /downloadDataUrl\(/);
  const download = readFileSync(new URL('../src/download.js', import.meta.url), 'utf8');
  assert.match(download, /createObjectURL\(/);
  assert.match(download, /revokeObjectURL\(/);
});
