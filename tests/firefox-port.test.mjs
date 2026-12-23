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

test('popup owns language and theme UI and uses browser namespace with chrome fallback', async () => {
  const contents = {
    'src/i18n.js': readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8'),
    'src/theme.js': readFileSync(new URL('../src/theme.js', import.meta.url), 'utf8'),
    'src/settings.js': readFileSync(new URL('../src/settings.js', import.meta.url), 'utf8'),
    'popup.js': readFileSync(new URL('../popup.js', import.meta.url), 'utf8'),
  };
  assert.doesNotMatch(contents['src/i18n.js'], /popupWidgetsTitle|popupLayoutHint|popupLibraryTitle|popupNoWidgets/);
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
    const stats = { writes: 0 };
    const api = {
      storage: {
        local: {
          get: async (key, callback) => {
            const out = {};
            if (Object.prototype.hasOwnProperty.call(store, key)) out[key] = store[key];
            if (typeof callback === 'function') callback(out);
            return out;
          },
          set: async (value, callback) => {
            stats.writes += 1;
            Object.assign(store, value);
            if (typeof callback === 'function') callback();
          },
        },
        onChanged: { addListener() {}, removeListener() {} },
      },
    };
    return { api, stats };
  }
  async function runPopup(globals) {
    const elements = {};
    for (const id of ['popup-language', 'popup-theme']) elements[id] = makeElement('select');
    const title = makeElement('h1');
    title.setAttribute('data-i18n', 'popupTitle');
    const footer = makeElement('a');
    footer.setAttribute('data-i18n', 'btnGoToCF');
    const document = {
      readyState: 'complete',
      documentElement: makeElement('html'),
      getElementById: (id) => elements[id] || null,
      querySelectorAll: (selector) => (selector === '[data-i18n]' ? [title, footer] : []),
      createElement: makeElement,
      addEventListener() {},
    };
    const window = { matchMedia: () => ({ matches: false, addEventListener() {} }) };
    const context = vm.createContext(Object.assign({ console, document, window }, globals));
    for (const file of Object.keys(contents)) vm.runInContext(contents[file], context, { filename: file });
    await new Promise((resolve) => setTimeout(resolve, 25));
    return { context, document, elements, title, footer };
  }

  const browserStore = { cf_analytics_settings: { language: 'zh', theme: 'dark', widgetLayout: [{ id: 'ratingChartBar', width: 'full' }] } };
  const browserExtension = makeExtension(browserStore);
  const fromBrowser = await runPopup({ browser: browserExtension.api, chrome: makeExtension({}).api });
  assert.equal(fromBrowser.title.textContent, 'Codeforces Analytics Next');
  assert.equal(fromBrowser.footer.textContent, '前往 Codeforces');
  assert.equal(fromBrowser.document.documentElement.getAttribute('lang'), 'zh-CN');
  assert.equal(fromBrowser.document.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(fromBrowser.elements['popup-language'].value, 'zh');
  assert.equal(fromBrowser.elements['popup-theme'].value, 'dark');
  assert.equal(fromBrowser.elements['popup-widget-list'], undefined);
  assert.equal(browserExtension.stats.writes, 0);

  const layout = [{ id: 'tagsChartBar', width: 'half' }];
  const fallbackStore = { cf_analytics_settings: { language: 'en', theme: 'light', widgetLayout: layout } };
  const fallbackExtension = makeExtension(fallbackStore);
  const fromChrome = await runPopup({ chrome: fallbackExtension.api });
  assert.equal(fromChrome.title.textContent, 'Codeforces Analytics Next');
  assert.equal(fromChrome.footer.textContent, 'Go to Codeforces');
  assert.equal(fromChrome.document.documentElement.getAttribute('lang'), 'en');
  assert.equal(fromChrome.document.documentElement.getAttribute('data-theme'), 'light');
  fromChrome.elements['popup-language'].value = 'zh';
  fromChrome.elements['popup-language'].dispatch('change', { target: { value: 'zh' } });
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fromChrome.footer.textContent, '前往 Codeforces');
  assert.equal(fromChrome.document.documentElement.getAttribute('lang'), 'zh-CN');
  assert.equal(fallbackExtension.stats.writes, 1);
  assert.equal(fallbackStore.cf_analytics_settings.language, 'zh');
  assert.equal(JSON.stringify(fallbackStore.cf_analytics_settings.widgetLayout), JSON.stringify(layout));
  fromChrome.elements['popup-theme'].value = 'dark';
  fromChrome.elements['popup-theme'].dispatch('change', { target: { value: 'dark' } });
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fromChrome.document.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(fallbackExtension.stats.writes, 2);
  assert.equal(fallbackStore.cf_analytics_settings.theme, 'dark');
  assert.equal(JSON.stringify(fallbackStore.cf_analytics_settings.widgetLayout), JSON.stringify(layout));
});

test('vendored html2canvas patches document.open for Firefox content scripts', () => {
  const lib = readFileSync(new URL('../lib/html2canvas.min.js', import.meta.url), 'utf8');
  assert.match(lib, /\(o\.wrappedJSObject\|\|o\)\.open\(\)/);
  assert.doesNotMatch(lib, /return o\.open\(\),o\.write\(/);
});

test('content image export uses Blob URLs through the download module', () => {
  const content = readFileSync(new URL('../src/export-stage.js', import.meta.url), 'utf8');
  assert.match(content, /canvas\.toBlob\(/);
  assert.match(content, /ctx\.downloadBlob\(/);
  assert.doesNotMatch(content, /downloadDataUrl\(/);
  const download = readFileSync(new URL('../src/download.js', import.meta.url), 'utf8');
  assert.match(download, /createObjectURL\(/);
  assert.match(download, /revokeObjectURL\(/);
});
