(function () {
  'use strict';

  const i18n = globalThis.CFI18n;
  const themeApi = globalThis.CFTheme;
  const settingsApi = globalThis.CFSettings;
  const THEME_KEYS = ['auto', 'light', 'dark'];

  let settings = { language: 'en', theme: 'auto' };
  let unsubscribe = null;
  let darkQuery = null;

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' ? Object.assign({}, raw) : {};
    source.language = source.language === 'zh' ? 'zh' : 'en';
    source.theme = THEME_KEYS.indexOf(source.theme) !== -1 ? source.theme : 'auto';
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

  function renderGeneral() {
    populateSelect(document.getElementById('popup-language'), [['en', 'English'], ['zh', '中文']], settings.language);
    populateSelect(document.getElementById('popup-theme'), THEME_KEYS.map(function (key) {
      return [key, translate(key === 'auto' ? 'themeAuto' : key === 'light' ? 'themeLight' : 'themeDark')];
    }), settings.theme);
  }

  function render() {
    applyTheme();
    applyStaticText();
    renderGeneral();
  }

  function persist() {
    if (!settingsApi || typeof settingsApi.save !== 'function') return;
    try {
      const pending = settingsApi.save(Object.assign({}, settings));
      if (pending && typeof pending.catch === 'function') {
        pending.catch(function (err) { console.warn('Failed to save settings', err); });
      }
    } catch (err) {
      console.warn('Failed to save settings', err);
    }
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(); });
  } else {
    init();
  }
})();
