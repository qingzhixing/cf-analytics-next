(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFSettingsModal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // 页面内设置弹窗（语言 / 主题）。
    // 状态由 content.js 单一持有；本模块只通过 ctx 读写，不订阅存储。
    // DOM 构建代码从 content.js 原样移入，行为与抽取前一致。

    function createSettingsModal(ctx) {
        const t = ctx.t;
        const getTheme = ctx.getTheme;
        const getThemeSetting = ctx.getThemeSetting;
        const currentLang = ctx.getCurrentLang;
        const currentAnalytics = ctx.getCurrentAnalytics;
        const currentSubmissions = ctx.getCurrentSubmissions;
        const progressActive = ctx.isProgressActive;
        const redrawCurrent = ctx.redrawCurrent;
        const applyWrapperTheme = ctx.applyWrapperTheme;
        const renderLayoutToolbar = ctx.renderLayoutToolbar;
        const syncCardEditBars = ctx.syncCardEditBars;
        const normalizeLanguage = ctx.normalizeLanguage;
        const getUserSettings = ctx.getUserSettings;
        const applySettings = ctx.applySettings;
        const saveUserSettings = ctx.saveUserSettings;
        const setCurrentLang = ctx.setCurrentLang;

        let cleanupRef = null;

function close() {
    if (typeof cleanupRef === 'function') {
        const cleanup = cleanupRef;
        cleanupRef = null;
        cleanup();
    }
}

function open() {
    close();
    const tokens = getTheme();
    const lastFocused = document.activeElement;
    const overlay = document.createElement('div');
    overlay.id = 'cf-settings-modal';
    overlay.style.cssText = 'position: fixed; inset: 0; background: ' + tokens.modalOverlay + '; z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px;';
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'cf-settings-title');
    dialog.style.cssText = 'background: ' + tokens.modalBg + '; border: 1px solid ' + tokens.modalBorder + '; border-top: 3px solid ' + tokens.accent + '; color: ' + tokens.modalText + '; padding: 18px 20px 20px; width: min(420px, 100%); max-height: 85vh; overflow: auto; box-sizing: border-box;';
    const heading = document.createElement('h3');
    heading.id = 'cf-settings-title';
    heading.textContent = t('settingsTitle');
    heading.style.cssText = 'margin: 0 0 14px; font-size: 1.15em;';
    dialog.appendChild(heading);
    const fields = document.createElement('div');
    fields.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px;';
    function makeField(labelText, control) {
        const label = document.createElement('label');
        label.style.cssText = 'display: flex; flex-direction: column; gap: 6px; font-size: 0.9em; color: ' + tokens.text + ';';
        const text = document.createElement('span');
        text.textContent = labelText;
        label.appendChild(text);
        label.appendChild(control);
        fields.appendChild(label);
    }
    const themeSelect = document.createElement('select');
    themeSelect.id = 'cf-theme-select';
    themeSelect.style.cssText = 'height: 32px; padding: 0 8px; background: ' + tokens.card + '; color: ' + tokens.text + '; border: 1px solid ' + tokens.border + '; border-radius: 0; font: inherit;';
    [['auto', 'themeAuto'], ['light', 'themeLight'], ['dark', 'themeDark']].forEach(function (entry) {
        const option = document.createElement('option');
        option.value = entry[0];
        option.textContent = t(entry[1]);
        themeSelect.appendChild(option);
    });
    themeSelect.value = getThemeSetting();
    makeField(t('themeLabel'), themeSelect);
    const languageSelect = document.createElement('select');
    languageSelect.id = 'cf-language-select';
    languageSelect.style.cssText = 'height: 32px; padding: 0 8px; background: ' + tokens.card + '; color: ' + tokens.text + '; border: 1px solid ' + tokens.border + '; border-radius: 0; font: inherit;';
    [['en', 'English'], ['zh', '中文']].forEach(function (entry) {
        const option = document.createElement('option');
        option.value = entry[0];
        option.textContent = entry[1];
        languageSelect.appendChild(option);
    });
    languageSelect.value = currentLang();
    makeField(t('languageLabel'), languageSelect);
    dialog.appendChild(fields);
    const footer = document.createElement('div');
    footer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px;';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.id = 'cf-settings-cancel';
    cancelBtn.textContent = t('settingsCancel');
    cancelBtn.style.cssText = 'padding: 6px 14px; border: 1px solid ' + tokens.modalCancelBorder + '; background: ' + tokens.modalCancelBg + '; color: ' + tokens.modalCancelText + '; border-radius: 0; cursor: pointer; font-size: 0.9em;';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.id = 'cf-settings-save';
    saveBtn.textContent = t('settingsSave');
    saveBtn.style.cssText = 'padding: 6px 14px; border: 1px solid ' + tokens.accent + '; background: ' + tokens.modalSaveBg + '; color: ' + tokens.modalSaveText + '; border-radius: 0; cursor: pointer; font-size: 0.9em; font-weight: bold;';
    footer.appendChild(cancelBtn);
    footer.appendChild(saveBtn);
    dialog.appendChild(footer);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    let closed = false;
    function cleanup() {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKeyDown);
        overlay.remove();
        if (cleanupRef === cleanup) cleanupRef = null;
        if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
            try { lastFocused.focus(); } catch (err) { /* ignore */ }
        }
    }
    function onKeyDown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            close();
        }
    }
    cleanupRef = cleanup;
    function applyAndClose() {
        const nextTheme = themeSelect.value === 'light' || themeSelect.value === 'dark' ? themeSelect.value : 'auto';
        const nextLanguage = normalizeLanguage(languageSelect.value);
        const changed = getThemeSetting() !== nextTheme || currentLang() !== nextLanguage;
        const userSettings = getUserSettings();
        userSettings.theme = nextTheme;
        setCurrentLang(nextLanguage);
        userSettings.language = nextLanguage;
        if (changed) saveUserSettings();
        close();
        if (!changed) return;
        if (currentAnalytics() && currentSubmissions() && !progressActive()) {
            redrawCurrent().catch(function (err) { console.error(err); });
        } else {
            const wrapper = document.getElementById('cf-analytics-wrapper');
            if (wrapper) applyWrapperTheme(wrapper);
            renderLayoutToolbar();
            syncCardEditBars();
        }
    }
    cancelBtn.addEventListener('click', close);
    saveBtn.addEventListener('click', applyAndClose);
    overlay.addEventListener('click', function (event) {
        if (event.target === overlay) close();
    });
    document.addEventListener('keydown', onKeyDown);
    themeSelect.focus();
}

        return { open, close };
    }

    return { createSettingsModal };
});
