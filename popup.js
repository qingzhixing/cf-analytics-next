(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const i18n = globalThis.CFI18n;
  const catalog = globalThis.CFChartCatalog;
  const themeApi = globalThis.CFTheme;
  const settingsApi = globalThis.CFSettings;
  const WIDTH_KEYS = ['third', 'half', 'twoThirds', 'full'];
  const WIDTH_LABELS = { third: '1/3', half: '1/2', twoThirds: '2/3', full: '100%' };
  const THEME_KEYS = ['auto', 'light', 'dark'];

  let settings = { language: 'en', theme: 'auto', widgetLayout: [] };
  let unsubscribe = null;
  let darkQuery = null;

  function cloneLayout(list) {
    return list.map(function (entry) { return { id: entry.id, width: entry.width }; });
  }

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' ? Object.assign({}, raw) : {};
    source.language = source.language === 'zh' ? 'zh' : 'en';
    source.theme = THEME_KEYS.indexOf(source.theme) !== -1 ? source.theme : 'auto';
    const normalized = catalog.normalizeWidgetLayout(source.widgetLayout);
    source.widgetLayout = normalized ? cloneLayout(normalized) : cloneLayout(catalog.defaultWidgetLayout);
    return source;
  }

  function translate(key, params) {
    return i18n.translate(settings.language, key, params);
  }

  function applyTheme() {
    const dark = !!(darkQuery && darkQuery.matches);
    const name = themeApi && typeof themeApi.resolveName === 'function'
      ? themeApi.resolveName(settings.theme, dark)
      : (settings.theme === 'dark' || (settings.theme === 'auto' && dark) ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', name);
  }

  function applyStaticText() {
    document.querySelectorAll('[data-i18n]').forEach(function (element) {
      element.textContent = translate(element.getAttribute('data-i18n'));
    });
    document.documentElement.setAttribute('lang', settings.language === 'zh' ? 'zh-CN' : 'en');
  }

  function populateSelect(select, entries, value) {
    select.textContent = '';
    entries.forEach(function (entry) {
      const option = document.createElement('option');
      option.value = entry[0];
      option.textContent = entry[1];
      select.appendChild(option);
    });
    select.value = value;
  }

  function widgetLabel(spec) {
    const base = translate(spec.labelKey);
    return spec.viewLabelKey ? base + ' · ' + translate(spec.viewLabelKey) : base;
  }

  function renderGeneral() {
    populateSelect(document.getElementById('popup-language'), [['en', 'English'], ['zh', '中文']], settings.language);
    populateSelect(document.getElementById('popup-theme'), THEME_KEYS.map(function (key) {
      return [key, translate(key === 'auto' ? 'themeAuto' : key === 'light' ? 'themeLight' : 'themeDark')];
    }), settings.theme);
  }

  function makeButton(text, className, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    if (className) button.className = className;
    button.addEventListener('click', onClick);
    return button;
  }

  function renderWidgetList() {
    const container = document.getElementById('popup-widget-list');
    container.textContent = '';
    if (settings.widgetLayout.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = translate('popupNoWidgets');
      container.appendChild(empty);
      return;
    }
    settings.widgetLayout.forEach(function (entry, index) {
      const spec = catalog.byId[entry.id];
      if (!spec) return;
      const row = document.createElement('div');
      row.className = 'widget-row';
      row.setAttribute('data-widget-id', entry.id);

      const name = document.createElement('span');
      name.className = 'widget-name';
      name.textContent = widgetLabel(spec);
      name.title = widgetLabel(spec);
      row.appendChild(name);

      const actions = document.createElement('div');
      actions.className = 'widget-actions';

      const width = document.createElement('select');
      width.className = 'width-select';
      width.setAttribute('aria-label', translate('widgetWidth') + ': ' + widgetLabel(spec));
      WIDTH_KEYS.forEach(function (key) {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = WIDTH_LABELS[key];
        width.appendChild(option);
      });
      width.value = entry.width;
      width.addEventListener('change', function () {
        updateLayout(entry.id, { width: width.value });
      });
      actions.appendChild(width);

      const up = makeButton('↑', 'icon-btn', function () { moveWidget(index, -1); });
      up.setAttribute('aria-label', translate('widgetMoveUp') + ': ' + widgetLabel(spec));
      up.title = translate('widgetMoveUp');
      up.disabled = index === 0;
      actions.appendChild(up);

      const down = makeButton('↓', 'icon-btn', function () { moveWidget(index, 1); });
      down.setAttribute('aria-label', translate('widgetMoveDown') + ': ' + widgetLabel(spec));
      down.title = translate('widgetMoveDown');
      down.disabled = index === settings.widgetLayout.length - 1;
      actions.appendChild(down);

      const hide = makeButton(translate('widgetHide'), '', function () {
        updateLayout(entry.id, null);
      });
      hide.setAttribute('aria-label', translate('widgetHide') + ': ' + widgetLabel(spec));
      actions.appendChild(hide);

      row.appendChild(actions);
      container.appendChild(row);
    });
  }

  function renderLibrary() {
    const container = document.getElementById('popup-widget-library');
    container.textContent = '';
    const shown = {};
    settings.widgetLayout.forEach(function (entry) { shown[entry.id] = true; });
    const hidden = catalog.filter(function (spec) { return !shown[spec.id]; });
    if (hidden.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = translate('libraryEmpty');
      container.appendChild(empty);
      return;
    }
    hidden.forEach(function (spec) {
      const row = document.createElement('div');
      row.className = 'library-row';
      row.setAttribute('data-widget-id', spec.id);
      const name = document.createElement('span');
      name.className = 'widget-name';
      name.textContent = widgetLabel(spec);
      name.title = widgetLabel(spec);
      row.appendChild(name);
      const add = makeButton(translate('widgetAdd'), 'btn-add', function () {
        updateLayout(spec.id, { add: true });
      });
      add.setAttribute('aria-label', translate('widgetAdd') + ': ' + widgetLabel(spec));
      row.appendChild(add);
      container.appendChild(row);
    });
  }

  function render() {
    applyTheme();
    applyStaticText();
    renderGeneral();
    renderWidgetList();
    renderLibrary();
  }

  function persist() {
    if (!settingsApi || typeof settingsApi.update !== 'function') return;
    settingsApi.update({
      language: settings.language,
      theme: settings.theme,
      widgetLayout: cloneLayout(settings.widgetLayout),
    }).catch(function (err) { console.warn('Failed to save settings', err); });
  }

  function moveWidget(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= settings.widgetLayout.length) return;
    const list = settings.widgetLayout.slice();
    const moved = list[index];
    list[index] = list[target];
    list[target] = moved;
    settings.widgetLayout = list;
    persist();
    renderWidgetList();
    renderLibrary();
  }

  function updateLayout(id, change) {
    if (change && change.add) {
      const spec = catalog.byId[id];
      if (!spec) return;
      settings.widgetLayout.push({ id: id, width: spec.defaultWidth || 'full' });
    } else if (change === null) {
      settings.widgetLayout = settings.widgetLayout.filter(function (entry) { return entry.id !== id; });
    } else {
      settings.widgetLayout = settings.widgetLayout.map(function (entry) {
        return entry.id === id ? { id: entry.id, width: change.width } : entry;
      });
    }
    persist();
    renderWidgetList();
    renderLibrary();
  }

  function resetLayout() {
    settings.widgetLayout = cloneLayout(catalog.defaultWidgetLayout);
    persist();
    renderWidgetList();
    renderLibrary();
  }

  function subscribeSettings() {
    if (unsubscribe || !settingsApi || typeof settingsApi.subscribe !== 'function') return;
    unsubscribe = settingsApi.subscribe(function (raw) {
      const next = normalizeSettings(raw);
      if (JSON.stringify(next) === JSON.stringify(settings)) return;
      settings = next;
      render();
    });
  }

  async function init() {
    let loaded = {};
    if (settingsApi && typeof settingsApi.load === 'function') {
      try { loaded = await settingsApi.load(); } catch (err) { loaded = {}; }
    }
    settings = normalizeSettings(loaded);
    darkQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
    if (darkQuery) {
      if (typeof darkQuery.addEventListener === 'function') darkQuery.addEventListener('change', applyTheme);
      else if (typeof darkQuery.addListener === 'function') darkQuery.addListener(applyTheme);
    }
    render();
    subscribeSettings();

    document.getElementById('popup-language').addEventListener('change', function (event) {
      settings.language = event.target.value === 'zh' ? 'zh' : 'en';
      persist();
      render();
    });
    document.getElementById('popup-theme').addEventListener('change', function (event) {
      settings.theme = THEME_KEYS.indexOf(event.target.value) !== -1 ? event.target.value : 'auto';
      persist();
      applyTheme();
    });
    document.getElementById('popup-reset').addEventListener('click', resetLayout);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(); });
  } else {
    init();
  }
})();
