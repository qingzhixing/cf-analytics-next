(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFDataExportModal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // 学习数据导出弹窗（Markdown 报告预览 / 复制 / 下载）。
    // 状态由 content.js 单一持有；本模块只通过 ctx 读取，不持久化、不订阅存储。
    // DOM 构建代码从 content.js 原样移入，行为与抽取前一致。

    function createDataExportModal(ctx) {
        const t = ctx.t;
        const getTheme = ctx.getTheme;
        const rebuildContestSessions = ctx.rebuildContestSessions;
        const currentLang = ctx.getCurrentLang;
        const currentSubmissions = ctx.getCurrentSubmissions;
        const currentHandle = ctx.getCurrentHandle;
        const currentRatings = ctx.getCurrentRatings;
        const contestSessions = ctx.getContestSessions;
        const progressActive = ctx.isProgressActive;
        const normalizeLanguage = ctx.normalizeLanguage;
        const applySettings = ctx.applySettings;
        const downloadBlob = ctx.downloadBlob;
        const { getCalendarContext, resolveRange, generateReport } = ctx.dataExport;
        const i18n = ctx.i18n;

        let cleanupRef = null;

// --- 学习数据导出 ---
function dataExportGranularityKey(granularity) {
    if (granularity === 'none') return 'granNone';
    if (granularity === 'day') return 'granDay';
    if (granularity === '14d') return 'gran14d';
    if (granularity === 'month') return 'granMonth';
    if (granularity === 'quarter') return 'granQuarter';
    if (granularity === 'year') return 'granYear';
    return 'granAuto';
}

function dataExportErrorText(err) {
    const code = err && err.code ? err.code : '';
    if (code === 'too_many_segments') {
        return t('deErrTooManySegments', { count: err.count });
    }
    const keys = {
        invalid_period: 'deErrInvalidPeriod',
        invalid_year: 'deErrInvalidYear',
        invalid_month: 'deErrInvalidMonth',
        invalid_quarter: 'deErrInvalidQuarter',
        future_period: 'deErrFuturePeriod',
        custom_required: 'deErrCustomRequired',
        invalid_date: 'deErrInvalidDate',
        end_before_start: 'deErrEndBeforeStart',
        future_end: 'deErrFutureEnd',
    };
    return t(keys[code] || 'deErrUnknown');
}

function dataExportMonthLabel(month) {
    try {
        return new Intl.DateTimeFormat(currentLang() === 'zh' ? 'zh-CN' : 'en-US', { month: 'long' }).format(new Date(2000, month - 1, 1));
    } catch (err) {
        return String(month);
    }
}

function close() {
    if (typeof cleanupRef === 'function') {
        const cleanup = cleanupRef;
        cleanupRef = null;
        cleanup();
    }
}

function open() {
    if (progressActive()) return;
    close();
    if (Array.isArray(currentSubmissions()) && currentSubmissions().length > 0) {
        rebuildContestSessions();
    }
    const tokens = getTheme();
    const submissions = Array.isArray(currentSubmissions()) ? currentSubmissions() : [];
    const ratings = Array.isArray(currentRatings()) ? currentRatings() : [];
    const nowSeconds = Math.floor(Date.now() / 1000);
    const context = getCalendarContext({ submissions: submissions, ratings: ratings, nowSeconds: nowSeconds });
    const lastFocused = document.activeElement;
    let statusTimer = null;

    const overlay = document.createElement('div');
    overlay.id = 'cf-data-export-modal';
    overlay.style.cssText = 'position: fixed; inset: 0; background: ' + tokens.modalOverlay + '; z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px;';

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'cf-data-export-title');
    dialog.style.cssText = 'background: ' + tokens.modalBg + '; border: 1px solid ' + tokens.modalBorder + '; border-top: 3px solid ' + tokens.accent + '; color: ' + tokens.modalText + '; padding: 20px; width: min(620px, 100%); max-height: 85vh; overflow: auto; box-sizing: border-box;';

    const heading = document.createElement('h3');
    heading.id = 'cf-data-export-title';
    heading.textContent = t('deModalTitle');
    heading.style.cssText = 'margin: 0 0 10px; font-size: 1.15em;';
    dialog.appendChild(heading);

    const intro = document.createElement('p');
    intro.textContent = t('deModalIntro');
    intro.style.cssText = 'margin: 0 0 14px; font-size: 0.9em; line-height: 1.5; color: ' + tokens.muted + ';';
    dialog.appendChild(intro);

    function makeRow() {
        const row = document.createElement('label');
        row.style.cssText = 'display: flex; align-items: center; gap: 8px; margin: 10px 0; font-size: 0.9em; flex-wrap: wrap;';
        return row;
    }

    function makeSelect(id) {
        const select = document.createElement('select');
        select.id = id;
        select.style.cssText = 'padding: 4px 8px; background: ' + tokens.card + '; color: ' + tokens.text + '; border: 1px solid ' + tokens.border + '; border-radius: 0;';
        return select;
    }

    function makeLabelSpan(text) {
        const span = document.createElement('span');
        span.textContent = text;
        return span;
    }

    function addOption(select, value, label) {
        const option = document.createElement('option');
        option.value = String(value);
        option.textContent = String(label);
        select.appendChild(option);
    }

    const periodRow = makeRow();
    periodRow.appendChild(makeLabelSpan(t('dePeriod')));
    const periodSelect = makeSelect('cf-data-export-period');
    [['last7', 'dePeriodLast7'], ['last14', 'dePeriodLast14'], ['last30', 'dePeriodLast30'], ['last60', 'dePeriodLast60'], ['last90', 'dePeriodLast90'], ['month', 'dePeriodMonth'], ['quarter', 'dePeriodQuarter'], ['year', 'dePeriodYear'], ['all', 'dePeriodAll'], ['custom', 'dePeriodCustom']].forEach(function (item) {
        addOption(periodSelect, item[0], t(item[1]));
    });
    periodSelect.value = 'last90';
    periodRow.appendChild(periodSelect);
    dialog.appendChild(periodRow);

    const yearRow = makeRow();
    yearRow.appendChild(makeLabelSpan(t('deYear')));
    const yearSelect = makeSelect('cf-data-export-year');
    for (let y = context.earliestYear; y <= context.currentYear; y += 1) {
        addOption(yearSelect, y, y);
    }
    yearSelect.value = String(context.currentYear);
    yearRow.appendChild(yearSelect);
    dialog.appendChild(yearRow);

    const monthRow = makeRow();
    monthRow.appendChild(makeLabelSpan(t('deMonth')));
    const monthSelect = makeSelect('cf-data-export-month');
    monthRow.appendChild(monthSelect);
    dialog.appendChild(monthRow);

    const quarterRow = makeRow();
    quarterRow.appendChild(makeLabelSpan(t('deQuarter')));
    const quarterSelect = makeSelect('cf-data-export-quarter');
    quarterRow.appendChild(quarterSelect);
    dialog.appendChild(quarterRow);

    const customRow = document.createElement('div');
    customRow.style.cssText = 'display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 10px 0; font-size: 0.9em;';
    const dateInputStyle = 'padding: 4px 8px; background: ' + tokens.card + '; color: ' + tokens.text + '; border: 1px solid ' + tokens.border + '; border-radius: 0;';
    function appendDateField(labelText, input) {
        const label = document.createElement('label');
        label.style.cssText = 'display: flex; align-items: center; gap: 6px;';
        label.appendChild(makeLabelSpan(labelText));
        input.style.cssText = dateInputStyle;
        label.appendChild(input);
        customRow.appendChild(label);
    }
    const startInput = document.createElement('input');
    startInput.type = 'date';
    startInput.id = 'cf-data-export-start';
    startInput.max = context.today;
    const endInput = document.createElement('input');
    endInput.type = 'date';
    endInput.id = 'cf-data-export-end';
    endInput.max = context.today;
    let defaultRange = null;
    try {
        const probe = resolveRange({ period: 'last90', submissions: submissions, ratings: ratings, nowSeconds: nowSeconds });
        if (probe && probe.ok) defaultRange = probe.range;
    } catch (err) {
        defaultRange = null;
    }
    startInput.value = defaultRange ? defaultRange.startDate : context.today;
    endInput.value = defaultRange ? defaultRange.endDate : context.today;
    appendDateField(t('deCustomStart'), startInput);
    appendDateField(t('deCustomEnd'), endInput);
    dialog.appendChild(customRow);

    const granularityRow = makeRow();
    granularityRow.appendChild(makeLabelSpan(t('deGranularity')));
    const granularitySelect = makeSelect('cf-data-export-granularity');
    [['auto', 'granAuto'], ['none', 'granNone'], ['day', 'granDay'], ['14d', 'gran14d'], ['month', 'granMonth'], ['quarter', 'granQuarter'], ['year', 'granYear']].forEach(function (item) {
        addOption(granularitySelect, item[0], t(item[1]));
    });
    granularitySelect.value = 'auto';
    granularityRow.appendChild(granularitySelect);
    dialog.appendChild(granularityRow);

    const reportLanguageRow = makeRow();
    reportLanguageRow.appendChild(makeLabelSpan(t('deReportLanguage')));
    const reportLanguageSelect = makeSelect('cf-data-export-language');
    [['en', 'deReportLanguageEnglish'], ['zh', 'deReportLanguageChinese']].forEach(function (item) {
        addOption(reportLanguageSelect, item[0], t(item[1]));
    });
    reportLanguageSelect.value = 'en';
    reportLanguageRow.appendChild(reportLanguageSelect);
    dialog.appendChild(reportLanguageRow);

    const detailsRow = document.createElement('label');
    detailsRow.style.cssText = 'display: flex; align-items: center; gap: 8px; margin: 10px 0; font-size: 0.9em;';
    const detailsCheckbox = document.createElement('input');
    detailsCheckbox.type = 'checkbox';
    detailsCheckbox.id = 'cf-data-export-details';
    detailsCheckbox.checked = true;
    detailsRow.appendChild(detailsCheckbox);
    detailsRow.appendChild(makeLabelSpan(t('deIncludeDetails')));
    dialog.appendChild(detailsRow);

    const previewHeading = document.createElement('div');
    previewHeading.textContent = t('dePreview');
    previewHeading.style.cssText = 'margin: 14px 0 6px; font-weight: 600; font-size: 0.9em;';
    dialog.appendChild(previewHeading);

    const previewEl = document.createElement('div');
    previewEl.id = 'cf-data-export-preview';
    previewEl.setAttribute('role', 'status');
    previewEl.setAttribute('aria-live', 'polite');
    previewEl.style.cssText = 'white-space: pre-line; font-size: 0.88em; line-height: 1.55; padding: 10px 12px; border: 1px solid ' + tokens.border + '; border-radius: 0; background: ' + tokens.card + '; color: ' + tokens.text + ';';
    dialog.appendChild(previewEl);

    const statusEl = document.createElement('div');
    statusEl.id = 'cf-data-export-status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    statusEl.style.cssText = 'min-height: 1.2em; margin: 8px 0 0; font-size: 0.85em; color: ' + tokens.muted + ';';
    dialog.appendChild(statusEl);

    const footer = document.createElement('div');
    footer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; flex-wrap: wrap;';
    const cancelButtonStyle = 'padding: 6px 14px; border-radius: 0; cursor: pointer; background: ' + tokens.modalCancelBg + '; border: 1px solid ' + tokens.modalCancelBorder + '; color: ' + tokens.modalCancelText + ';';
    const primaryButtonStyle = 'padding: 6px 14px; border-radius: 0; cursor: pointer; background: ' + tokens.modalSaveBg + '; border: 1px solid ' + tokens.accent + '; color: ' + tokens.modalSaveText + ';';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'cf-data-export-close';
    closeBtn.textContent = t('deClose');
    closeBtn.style.cssText = cancelButtonStyle;
    closeBtn.addEventListener('click', close);
    footer.appendChild(closeBtn);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'cf-data-export-copy';
    copyBtn.textContent = t('deCopy');
    copyBtn.style.cssText = cancelButtonStyle;
    copyBtn.addEventListener('click', copyReport);
    footer.appendChild(copyBtn);

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.id = 'cf-data-export-download';
    downloadBtn.textContent = t('deDownload');
    downloadBtn.style.cssText = primaryButtonStyle;
    downloadBtn.addEventListener('click', downloadReport);
    footer.appendChild(downloadBtn);
    dialog.appendChild(footer);

    function populateMonthOptions() {
        const year = Number(yearSelect.value) || context.currentYear;
        const previous = Number(monthSelect.value) || context.currentMonth;
        const maxMonth = year === context.currentYear ? context.currentMonth : 12;
        const value = Math.min(Math.max(previous, 1), maxMonth);
        monthSelect.innerHTML = '';
        for (let month = 1; month <= maxMonth; month += 1) {
            addOption(monthSelect, month, dataExportMonthLabel(month));
        }
        monthSelect.value = String(value);
    }

    function populateQuarterOptions() {
        const year = Number(yearSelect.value) || context.currentYear;
        const previous = Number(quarterSelect.value) || context.currentQuarter;
        const maxQuarter = year === context.currentYear ? context.currentQuarter : 4;
        const value = Math.min(Math.max(previous, 1), maxQuarter);
        quarterSelect.innerHTML = '';
        for (let quarter = 1; quarter <= maxQuarter; quarter += 1) {
            addOption(quarterSelect, quarter, t('deQuarterOption', { quarter: quarter }));
        }
        quarterSelect.value = String(value);
    }

    function syncPeriodFields() {
        const period = periodSelect.value;
        yearRow.style.display = period === 'month' || period === 'quarter' || period === 'year' ? 'flex' : 'none';
        monthRow.style.display = period === 'month' ? 'flex' : 'none';
        quarterRow.style.display = period === 'quarter' ? 'flex' : 'none';
        customRow.style.display = period === 'custom' ? 'flex' : 'none';
    }

    function setActionButtonsEnabled(enabled) {
        [copyBtn, downloadBtn].forEach(function (button) {
            button.disabled = !enabled;
            button.style.opacity = enabled ? '' : '0.55';
            button.style.cursor = enabled ? 'pointer' : 'not-allowed';
        });
    }

    function clearStatus() {
        if (statusTimer) {
            clearTimeout(statusTimer);
            statusTimer = null;
        }
        statusEl.textContent = '';
    }

    function showStatus(text, isError, transient) {
        if (statusTimer) {
            clearTimeout(statusTimer);
            statusTimer = null;
        }
        statusEl.textContent = text;
        statusEl.style.color = isError ? tokens.summaryPoints : tokens.muted;
        if (transient) {
            statusTimer = setTimeout(function () {
                statusTimer = null;
                statusEl.textContent = '';
            }, 2000);
        }
    }

    function showPreview(text, isError) {
        previewEl.textContent = text;
        previewEl.style.color = isError ? tokens.summaryPoints : tokens.text;
    }

    function buildPreviewLines(summary) {
        const granText = summary.requestedGranularity === 'auto'
            ? t('deGranularityAuto', { resolved: t(dataExportGranularityKey(summary.granularity)) })
            : t(dataExportGranularityKey(summary.granularity));
        return [
            t('deSelectedRange') + ': ' + summary.range.startDate + ' – ' + summary.range.endDate,
            t('deDataCutoff') + ': ' + summary.range.cutoffDate,
            t('deGranularity') + ': ' + granText,
            t('deSegmentCount') + ': ' + summary.segmentCount,
            t('deFirstAc') + ': ' + summary.firstAcCount,
            t('deUnsolved') + ': ' + summary.unsolvedCount,
            t('deSegmentContests') + ': ' + summary.contestCount + ' / ' + summary.vpCount,
            t('deSummarySize', { kb: summary.kb }),
        ].join('\n');
    }

    function reportTranslate(key, params) {
        return i18n.translate(reportLanguageSelect.value === 'zh' ? 'zh' : 'en', key, params);
    }

    function createReport() {
        const period = periodSelect.value;
        const options = {
            period: period,
            granularity: granularitySelect.value,
            language: reportLanguageSelect.value,
            handle: currentHandle() || '',
            includeDetails: detailsCheckbox.checked,
            submissions: Array.isArray(currentSubmissions()) ? currentSubmissions() : [],
            ratings: Array.isArray(currentRatings()) ? currentRatings() : [],
            translate: reportTranslate,
        };
        if (period === 'month' || period === 'quarter' || period === 'year') {
            options.year = Number(yearSelect.value);
        }
        if (period === 'month') options.month = Number(monthSelect.value);
        if (period === 'quarter') options.quarter = Number(quarterSelect.value);
        if (period === 'custom') {
            options.startDate = startInput.value;
            options.endDate = endInput.value;
        }
        rebuildContestSessions();
        options.sessions = Array.isArray(contestSessions()) ? contestSessions() : [];
        return generateReport(options);
    }

    function refreshPreview() {
        clearStatus();
        if (!(Array.isArray(currentSubmissions()) && currentSubmissions().length > 0)) {
            showPreview(t('deNoExportData'), true);
            setActionButtonsEnabled(false);
            return null;
        }
        try {
            const report = createReport();
            showPreview(buildPreviewLines(report.summary), false);
            setActionButtonsEnabled(true);
            return report;
        } catch (err) {
            showPreview(dataExportErrorText(err), true);
            setActionButtonsEnabled(false);
            return null;
        }
    }

    function copyTextFallback(text) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', 'readonly');
        textarea.style.cssText = 'position: fixed; top: -1000px; left: -1000px; opacity: 0;';
        document.body.appendChild(textarea);
        try {
            textarea.focus();
            textarea.select();
            textarea.setSelectionRange(0, textarea.value.length);
            return document.execCommand('copy');
        } catch (err) {
            return false;
        } finally {
            textarea.remove();
        }
    }

    async function copyReport() {
        const report = refreshPreview();
        if (!report) return;
        try {
            if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
                throw new Error('clipboard unavailable');
            }
            await navigator.clipboard.writeText(report.markdown);
            showStatus(t('deCopied'), false, true);
        } catch (err) {
            if (copyTextFallback(report.markdown)) {
                showStatus(t('deCopied'), false, true);
            } else {
                showStatus(t('deCopyFailed'), true, false);
            }
        }
    }

    function downloadReport() {
        const report = refreshPreview();
        if (!report) return;
        try {
            downloadBlob(new Blob([report.markdown], { type: 'text/markdown;charset=utf-8' }), report.filename);
            showStatus(t('deDownloadStarted'), false, true);
        } catch (err) {
            showStatus(t('deDownloadFailed'), true, false);
        }
    }

    function handleKeydown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            close();
        }
    }

    function cleanup() {
        cleanupRef = null;
        document.removeEventListener('keydown', handleKeydown);
        if (statusTimer) {
            clearTimeout(statusTimer);
            statusTimer = null;
        }
        overlay.remove();
        if (lastFocused && typeof lastFocused.focus === 'function') {
            try { lastFocused.focus(); } catch (err) { /* ignore */ }
        }
    }

    periodSelect.addEventListener('change', function () {
        syncPeriodFields();
        refreshPreview();
    });
    yearSelect.addEventListener('change', function () {
        populateMonthOptions();
        populateQuarterOptions();
        refreshPreview();
    });
    monthSelect.addEventListener('change', refreshPreview);
    quarterSelect.addEventListener('change', refreshPreview);
    startInput.addEventListener('change', refreshPreview);
    endInput.addEventListener('change', refreshPreview);
    granularitySelect.addEventListener('change', refreshPreview);
    reportLanguageSelect.addEventListener('change', refreshPreview);
    detailsCheckbox.addEventListener('change', refreshPreview);
    overlay.addEventListener('click', function (event) {
        if (event.target === overlay) close();
    });

    populateMonthOptions();
    populateQuarterOptions();
    cleanupRef = cleanup;
    document.addEventListener('keydown', handleKeydown);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    syncPeriodFields();
    refreshPreview();
    periodSelect.focus();
}

        return { open, close };
    }

    return { createDataExportModal };
});
