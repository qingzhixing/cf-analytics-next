(function () {
    'use strict';

    const { processSubmissions, ANALYTICS_VERSION } = globalThis.CFAnalytics;
    const chartCatalog = globalThis.CFChartCatalog;
    const pieMerge = globalThis.CFPieMerge;
    const { downloadBlob } = globalThis.CFDownload;
    const { FLAT_COLORS, pieColors } = globalThis.CFTheme;
    const {
        getProfile,
        putProfile,
        normalizeSubmission,
        normalizeSubmissions,
        mergeSubmissions,
        latestSubmissionId,
        isSameSubmission,
        submissionKey,
        getDataset,
        putDataset,
        normalizeRatings,
    } = globalThis.CFCache;
    const {
        buildSolvedRecords,
        buildActiveBuckets,
        buildCumulativeSeries,
        filterSubmissionsByRange,
        getProblemKey,
        isPendingVerdict,
    } = globalThis.CFPeriods;
    const {
        simulateRatings,
        simulateVpRatings,
        simulateAllRatings,
    } = globalThis.CFMle;
    const {
        buildContestSessions,
        filterSessionsByMode,
        buildContestAbilityBuckets,
        DEFAULT_DURATION,
    } = globalThis.CFContest;
    const {
        getCalendarContext,
        resolveRange,
        generateReport,
    } = globalThis.CFDataExport;
    const settingsApi = globalThis.CFSettings;

    const INCREMENTAL_PAGE_SIZE = 100;
    const MAX_INCREMENTAL_PAGES = 20;
    const CATALOG_TTL_MS = 7 * 24 * 60 * 60 * 1000;
    const darkModeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    // --- 国际化 (i18n) 配置 ---
    const i18n = globalThis.CFI18n;
    let currentLang = 'en';

    function t(key, params) {
        return i18n.translate(currentLang, key, params);
    }

    function escapeHtml(value) {
        return i18n.escapeHtml(value);
    }

    function typeLabel(participantType) {
        return i18n.typeLabel(participantType, currentLang);
    }

    function granularityLabel(granularity) {
        return i18n.granularityLabel(granularity, currentLang);
    }

    // --- 文本与格式化 (CFText) ---
    const textHelpers = globalThis.CFText.createText({
        escapeHtml: escapeHtml,
        translate: t,
    });

    function getRatingColor(rating) { return textHelpers.getRatingColor(rating); }
    function formatDate(seconds) { return textHelpers.formatDate(seconds); }
    function formatClock(seconds) { return textHelpers.formatClock(seconds); }
    function formatAxisMillis(value) { return textHelpers.formatAxisMillis(value); }
    function formatAxisSeconds(value) { return textHelpers.formatAxisSeconds(value); }
    function formatAxisBytes(value) { return textHelpers.formatAxisBytes(value); }
    function formatAxisMebibytes(value) { return textHelpers.formatAxisMebibytes(value); }
    function formatAxisKibibytes(value) { return textHelpers.formatAxisKibibytes(value); }
    function formatConsumedMillis(value) { return textHelpers.formatConsumedMillis(value); }
    function validRelativeSeconds(problem) { return textHelpers.validRelativeSeconds(problem); }
    function problemUrl(contestId, index) { return textHelpers.problemUrl(contestId, index); }
    function contestUrl(contestId) { return textHelpers.contestUrl(contestId); }
    function ratingBadgeHtml(rating) { return textHelpers.ratingBadgeHtml(rating); }
    function problemRowHtml(problem, options) { return textHelpers.problemRowHtml(problem, options); }
    function deltaHtml(delta, currentPeriod, isTotal, tokens) { return textHelpers.deltaHtml(delta, currentPeriod, isTotal, tokens); }

    // --- 设置与全局状态 ---
    const GRANULARITY_OPTIONS = ['14d', 'month', 'quarter'];
    const CONTEST_MODE_OPTIONS = ['contest', 'vp', 'all'];
    const ABILITY_METRIC_OPTIONS = ['ratings', 'speed', 'oneShot', 'liveUpsolve'];
    const LEGACY_WIDGET_FLAGS = {
        growthVolumeChart: 'growthChart',
        ratingChartBar: 'ratingChart',
        tagsChartBar: 'tagsChart',
        cumulativeChart: 'cumulativeChart',
        timeOfDayChart: 'timeOfDayChart',
        performanceChart: 'performanceChart',
        memoryChart: 'memoryChart'
    };

    function normalizeLanguage(value) {
        return value === 'zh' ? 'zh' : 'en';
    }

    function normalizeSettings(raw) {
        const source = raw && typeof raw === 'object' ? Object.assign({}, raw) : {};
        source.language = normalizeLanguage(source.language);
        if (source.theme !== 'light' && source.theme !== 'dark') source.theme = 'auto';
        if (typeof source.tagsChartShowAll !== 'boolean') source.tagsChartShowAll = false;
        if (typeof source.weaknessChartShowAll !== 'boolean') source.weaknessChartShowAll = false;
        source.growthGranularity = GRANULARITY_OPTIONS.indexOf(source.growthGranularity) !== -1 ? source.growthGranularity : 'month';
        source.contestAbilityMode = CONTEST_MODE_OPTIONS.indexOf(source.contestAbilityMode) !== -1 ? source.contestAbilityMode : 'all';
        source.contestAbilityGranularity = GRANULARITY_OPTIONS.indexOf(source.contestAbilityGranularity) !== -1 ? source.contestAbilityGranularity : 'month';
        source.contestAbilityMetric = ABILITY_METRIC_OPTIONS.indexOf(source.contestAbilityMetric) !== -1 ? source.contestAbilityMetric : 'ratings';
        source.contestTrajectoryMode = CONTEST_MODE_OPTIONS.indexOf(source.contestTrajectoryMode) !== -1 ? source.contestTrajectoryMode : 'all';
        source.growthRatingSeries = normalizeGrowthRatingSeries(source.growthRatingSeries);
        const normalizedLayout = chartCatalog.normalizeWidgetLayout(source.widgetLayout);
        source.widgetLayout = normalizedLayout
            ? normalizedLayout.map(function (entry) { return { id: entry.id, width: entry.width }; })
            : chartCatalog.defaultWidgetLayout.filter(function (entry) {
                const legacyFlag = LEGACY_WIDGET_FLAGS[entry.id];
                return !legacyFlag || source[legacyFlag] !== false;
            }).map(function (entry) { return { id: entry.id, width: entry.width }; });
        return source;
    }

    const chartInstances = [];
    let settingsSnapshot = '{}';
    let settingsSubscribed = false;
    let userSettings = {};
    let widgetLayout = [];
    let layoutEditing = false;
    let dragWidgetId = null;
    let libraryPreviewCharts = [];
    let lastRenderedData = null;
    let currentAnalytics = null;
    let currentSubmissions = null;
    let currentHandle = '';
    let currentRatings = [];
    let contestSessions = [];
    let dataExportModalCleanup = null;
    let settingsModalCleanup = null;
    let growthGranularity = 'month';
    let growthRatingSeries = { avg: true, max: true };
    let contestAbilityMode = 'all';
    let contestAbilityGranularity = 'month';
    let contestAbilityMetric = 'ratings';
    let contestTrajectoryMode = 'all';
    let tagsChartShowAll = false;
    let weaknessChartShowAll = false;
    let timeFilter = null;
    let selectedPeriodKey = null;
    let selectedSessionId = null;
    let catalogState = { loaded: false, loading: false, error: null, problemsByContest: new Map(), contestsById: new Map() };
    let catalogPromise = null;
    let progressActive = false;
    let progressStep = 0;
    let progressTotal = 0;
    let progressHideTimer = null;
    let loadGeneration = 0;

    function applySettings(raw) {
        userSettings = normalizeSettings(raw);
        currentLang = normalizeLanguage(userSettings.language);
        userSettings.language = currentLang;
        widgetLayout = userSettings.widgetLayout.map(function (entry) { return { id: entry.id, width: entry.width }; });
        growthGranularity = userSettings.growthGranularity;
        growthRatingSeries = normalizeGrowthRatingSeries(userSettings.growthRatingSeries);
        userSettings.growthRatingSeries = growthRatingSeries;
        contestAbilityMode = userSettings.contestAbilityMode;
        contestAbilityGranularity = userSettings.contestAbilityGranularity;
        contestAbilityMetric = userSettings.contestAbilityMetric;
        contestTrajectoryMode = userSettings.contestTrajectoryMode;
        tagsChartShowAll = userSettings.tagsChartShowAll;
        weaknessChartShowAll = userSettings.weaknessChartShowAll;
        settingsSnapshot = JSON.stringify(userSettings);
    }

    function buildSettingsPatch() {
        const next = Object.assign({}, userSettings);
        next.language = currentLang;
        let prev = {};
        try { prev = JSON.parse(settingsSnapshot || '{}'); } catch (err) { prev = {}; }
        const patch = {};
        Object.keys(next).forEach(function (key) {
            if (JSON.stringify(next[key]) !== JSON.stringify(prev[key])) patch[key] = next[key];
        });
        Object.keys(prev).forEach(function (key) {
            if (!Object.prototype.hasOwnProperty.call(next, key)) patch[key] = undefined;
        });
        settingsSnapshot = JSON.stringify(next);
        return patch;
    }

    function saveUserSettings() {
        userSettings.language = currentLang;
        const patch = buildSettingsPatch();
        if (!settingsApi || typeof settingsApi.update !== 'function') return;
        if (Object.keys(patch).length === 0) return;
        settingsApi.update(patch).catch(function (err) { console.warn('Failed to save settings', err); });
    }

    function subscribeSettings() {
        if (settingsSubscribed || !settingsApi || typeof settingsApi.subscribe !== 'function') return;
        settingsSubscribed = true;
        settingsApi.subscribe(function (raw) {
            const normalized = normalizeSettings(raw);
            if (JSON.stringify(normalized) === JSON.stringify(userSettings)) return;
            applySettings(normalized);
            if (dataExportModalCleanup) closeDataExportModal();
            if (document.getElementById('cf-library-modal')) closeLibraryModal();
            if (settingsModalCleanup) closeSettingsModal();
            if (currentAnalytics && currentSubmissions && !progressActive) {
                redrawCurrent().catch(function (err) { console.error(err); });
            } else {
                renderLayoutToolbar();
                syncCardEditBars();
            }
        });
    }

    async function initializeSettings() {
        let loaded = {};
        if (settingsApi && typeof settingsApi.load === 'function') {
            try { loaded = await settingsApi.load(); } catch (err) { loaded = {}; }
        }
        applySettings(loaded);
        subscribeSettings();
    }

    applySettings({});

    function getThemeSetting() {
        const mode = userSettings.theme || 'auto';
        return mode === 'light' || mode === 'dark' ? mode : 'auto';
    }

    function getTheme() {
        if (typeof globalThis.CFTheme.get === 'function') {
            return globalThis.CFTheme.get(userSettings.theme || 'auto', !!(darkModeQuery && darkModeQuery.matches));
        }
        return globalThis.CFTheme.THEMES.light;
    }

    let exportViewportWidth = null;
    let exportInProgress = false;
    let renderStage = null;

    function getEffectiveViewportWidth() {
        return exportViewportWidth || window.innerWidth;
    }

    function layoutEntryIndex(id) {
        for (let i = 0; i < widgetLayout.length; i += 1) {
            if (widgetLayout[i].id === id) return i;
        }
        return -1;
    }

    function persistWidgetLayout() {
        userSettings.widgetLayout = widgetLayout.map(function (entry) { return { id: entry.id, width: entry.width }; });
        saveUserSettings();
    }

    function getLayoutSpecs() {
        return widgetLayout.map(function (entry) {
            const spec = chartCatalog.byId[entry.id];
            if (!spec) return null;
            return Object.assign({}, spec, { widthKey: entry.width });
        }).filter(Boolean);
    }

    function getWidgetWidth(spec) {
        return chartCatalog.widgetWidthStyle(spec.widthKey, getEffectiveViewportWidth() < 800);
    }

    function getSpecTitle(spec, params) {
        const base = t(spec.labelKey, params || spec.settingsParams || {});
        return spec.viewLabelKey ? base + ' · ' + t(spec.viewLabelKey) : base;
    }

    function getPlaceholderHeight(spec) {
        if (!spec) return '400px';
        if (spec.kind === 'growth') return '520px';
        if (spec.kind === 'contestTrajectory') return '500px';
        if (spec.kind === 'cumulative') return '360px';
        if (spec.kind === 'contestAbility') return '580px';
        if (spec.kind === 'categorical') return '400px';
        if (spec.kind === 'weakness' || spec.kind === 'tagsBar') return '480px';
        if (spec.kind === 'unsolved') return '200px';
        return '400px';
    }

    function getWidgetIntrinsicHeight(card) {
        const stored = card.getAttribute('data-cf-intrinsic-height') || '';
        const parsed = parseFloat(stored);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
        const bar = card.querySelector('.cf-card-edit-bar');
        const previousHeight = card.style.height;
        card.style.height = 'auto';
        const measured = card.getBoundingClientRect().height - (bar ? bar.offsetHeight + 8 : 0);
        card.style.height = previousHeight;
        return measured;
    }

    function equalizeWidgetRowHeights() {
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        const cards = Array.prototype.slice.call(dashboard.querySelectorAll('[data-cf-widget-id]'));
        if (cards.length === 0) return;
        cards.forEach(function (card) {
            const intrinsic = getWidgetIntrinsicHeight(card);
            card.setAttribute('data-cf-base-height', intrinsic + 'px');
            card.style.height = intrinsic + 'px';
        });
        const entries = cards.map(function (card) {
            const top = card.getBoundingClientRect().top;
            return { card: card, top: top, height: getWidgetIntrinsicHeight(card) };
        });
        const groups = [];
        entries.forEach(function (entry) {
            const current = groups.find(function (current) { return Math.abs(entry.top - current.top) <= 2; });
            if (current) current.entries.push(entry);
            else groups.push({ top: entry.top, entries: [entry] });
        });
        groups.forEach(function (group) {
            if (group.entries.length < 2) return;
            const rowHeight = Math.max.apply(null, group.entries.map(function (entry) { return entry.height; }));
            group.entries.forEach(function (entry) {
                entry.card.setAttribute('data-cf-base-height', rowHeight + 'px');
                entry.card.style.height = rowHeight + 'px';
            });
        });
        cards.forEach(function (card) {
            const bar = card.querySelector('.cf-card-edit-bar');
            if (!bar) return;
            const baseHeight = parseFloat(card.getAttribute('data-cf-base-height') || '');
            if (Number.isFinite(baseHeight)) card.style.height = (baseHeight + bar.offsetHeight + 8) + 'px';
        });
        chartInstances.forEach(function (chart) {
            try { chart.resize(); } catch (err) { /* ignore */ }
        });
    }

    function yieldToUI() {
        return new Promise(function (resolve) { setTimeout(resolve, 0); });
    }

    function handleSystemThemeChange() {
        if (getThemeSetting() !== 'auto' || !currentAnalytics || progressActive) return;
        closeDataExportModal();
        redrawCurrent();
    }

    let lastCompactViewport = getEffectiveViewportWidth() < 800;
    let resizeBreakpointTimer = null;

    window.addEventListener('resize', function () {
        chartInstances.forEach(function (chart) {
            try { chart.resize(); } catch (err) { /* ignore */ }
        });
        if (resizeBreakpointTimer) clearTimeout(resizeBreakpointTimer);
        resizeBreakpointTimer = setTimeout(function () {
            resizeBreakpointTimer = null;
            if (exportViewportWidth !== null) return;
            equalizeWidgetRowHeights();
            if (layoutEditing) syncCardEditBars();
            const compactNow = getEffectiveViewportWidth() < 800;
            const compactBefore = lastCompactViewport;
            lastCompactViewport = compactNow;
            if (compactNow === compactBefore) return;
            if (!currentAnalytics || !currentSubmissions || progressActive) return;
            redrawCurrent();
        }, 150);
    });

    // --- 容器与头部 ---
    function buildStyles() {
        return [
            '#cf-analytics-wrapper .cf-widget-grid { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; width: 100%; }',
            '#cf-analytics-wrapper .cf-layout-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 12px; }',
            '#cf-analytics-wrapper .cf-card-edit-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px; margin: 0 0 8px; border: 1px solid var(--cf-border); background: var(--cf-bg); }',
            '#cf-analytics-wrapper .cf-drag-handle { cursor: grab; padding: 2px 6px; border: 1px solid var(--cf-border); border-radius: 0; user-select: none; line-height: 1.2; }',
            '#cf-analytics-wrapper .cf-card-dragging { opacity: 0.55; outline: 1px dashed var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-layout-editing [data-cf-widget-id] { outline: 1px dashed var(--cf-border); outline-offset: -1px; }',
            '#cf-analytics-wrapper.cf-export-mode .cf-layout-toolbar, #cf-analytics-wrapper.cf-export-mode .cf-card-edit-bar, #cf-analytics-wrapper.cf-export-mode .cf-filter-banner, #cf-analytics-wrapper.cf-export-mode .cf-controls-row { display: none !important; }',
            '@keyframes cf-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }',
            '#cf-analytics-wrapper .cf-header-btn:not(:disabled):hover { border-color: var(--cf-accent) !important; background: var(--cf-accent-soft) !important; color: var(--cf-accent) !important; }',
            '#cf-analytics-wrapper .cf-header-btn:focus-visible { outline: 2px solid var(--cf-accent); outline-offset: 1px; }',
            '#cf-analytics-wrapper .cf-kpi-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 16px; }',
            '#cf-analytics-wrapper .cf-kpi-row.cf-kpi-row-compact { grid-template-columns: repeat(2, minmax(0, 1fr)); }',
            '#cf-analytics-wrapper .cf-progress-row { display: none; align-items: center; gap: 12px; margin: -5px 0 15px; padding: 8px 12px; background: var(--cf-card); border: 1px solid var(--cf-border); border-left: 3px solid var(--cf-loading-accent); border-radius: 0; }',
            '#cf-analytics-wrapper .cf-progress-text { flex: 1; color: var(--cf-title); font-size: 0.9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
            '#cf-analytics-wrapper .cf-progress-track { flex: 0 1 220px; height: 6px; background: var(--cf-loading-track); border-radius: 0; overflow: hidden; }',
            '#cf-analytics-wrapper .cf-progress-bar { width: 0%; height: 100%; background: var(--cf-loading-accent); transition: width 0.2s; }',
            '#cf-analytics-wrapper .cf-progress-percent { font-size: 0.85em; color: var(--cf-muted); min-width: 3em; text-align: right; }',
            '#cf-analytics-wrapper .cf-controls-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: 100%; margin: 0 0 4px; }',
            '#cf-analytics-wrapper .cf-card-controls { display: flex; flex-direction: column; gap: 6px; width: 100%; margin: 0 0 8px; }',
            '#cf-analytics-wrapper .cf-card-controls .cf-controls-row { margin: 0; }',
            '#cf-analytics-wrapper .cf-card-chart { flex: 1 1 0; min-height: 0; width: 100%; }',
            '#cf-analytics-wrapper .cf-controls-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }',
            '#cf-analytics-wrapper .cf-controls-label { font-size: 0.85em; color: var(--cf-muted); margin-right: 2px; }',
            '#cf-analytics-wrapper .cf-chip-btn { padding: 4px 10px; border: 1px solid var(--cf-border); border-radius: 0; background: var(--cf-card); color: var(--cf-text); cursor: pointer; font-size: 0.85em; line-height: 1.4; transition: background 0.15s, border-color 0.15s; }',
            '#cf-analytics-wrapper .cf-chip-btn:hover { border-color: var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-chip-btn.cf-chip-active { border-color: var(--cf-accent); background: var(--cf-accent-soft); color: var(--cf-accent); font-weight: bold; }',
            '#cf-analytics-wrapper .cf-spinner { width: 32px; height: 32px; border: 3px solid var(--cf-border); border-top-color: var(--cf-accent); border-radius: 0; animation: cf-spin 1s linear infinite; }',
            '#cf-analytics-wrapper .cf-pie-legend { flex: 0 0 32%; min-width: 0; height: 100%; overflow-y: auto; padding: 36px 2px 10px 2px; box-sizing: border-box; scrollbar-color: var(--cf-muted) transparent; }',
            '#cf-analytics-wrapper .cf-drawer { width: 100%; box-sizing: border-box; padding: 1.2em 1.5em; background: var(--cf-card); border: 1px solid var(--cf-border); border-left: 4px solid var(--cf-accent); border-radius: 0; color: var(--cf-text); font-size: 0.9em; }',
            '#cf-analytics-wrapper .cf-drawer-header { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }',
            '#cf-analytics-wrapper .cf-drawer-title { font-weight: bold; color: var(--cf-title); font-size: 1.05em; }',
            '#cf-analytics-wrapper .cf-close-btn { border: 1px solid var(--cf-border); background: transparent; color: var(--cf-muted); border-radius: 0; cursor: pointer; padding: 2px 8px; font-size: 1em; }',
            '#cf-analytics-wrapper .cf-close-btn:hover { color: var(--cf-accent); border-color: var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-problem-list { display: flex; flex-direction: column; gap: 6px; margin: 6px 0 10px; }',
            '#cf-analytics-wrapper .cf-problem-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; line-height: 1.5; }',
            '#cf-analytics-wrapper .cf-problem-link { color: var(--cf-accent); text-decoration: none; }',
            '#cf-analytics-wrapper .cf-problem-link:hover { text-decoration: underline; }',
            '#cf-analytics-wrapper .cf-badge { display: inline-block; padding: 1px 7px; border-radius: 0; font-size: 0.8em; border: 1px solid var(--cf-border); color: var(--cf-muted); white-space: nowrap; }',
            '#cf-analytics-wrapper .cf-badge-rating { color: #1f2328; border: none; font-weight: bold; }',
            '#cf-analytics-wrapper .cf-badge-ok { color: #ffffff; border: none; background: #2da44e; font-weight: bold; }',
            '#cf-analytics-wrapper .cf-section-label { margin: 10px 0 4px; font-weight: bold; color: var(--cf-title); font-size: 0.95em; }',
            '#cf-analytics-wrapper .cf-muted { color: var(--cf-muted); }',
            '#cf-analytics-wrapper .cf-meta-row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; color: var(--cf-muted); font-size: 0.9em; margin-bottom: 4px; }',
        ].join('\n');
    }

    function applyWrapperTheme(container) {
        const tokens = getTheme();
        container.style.cssText = 'margin-top: 2em; padding: 20px; background: ' + tokens.background + '; border: 1px solid ' + tokens.border + '; border-top: 3px solid ' + tokens.accent + '; border-radius: 0; box-sizing: border-box; color: ' + tokens.text + ';';
        container.style.setProperty('--cf-accent', tokens.accent);
        container.style.setProperty('--cf-accent-soft', tokens.accentSoft);
        container.style.setProperty('--cf-border', tokens.border);
        container.style.setProperty('--cf-text', tokens.text);
        container.style.setProperty('--cf-muted', tokens.muted);
        container.style.setProperty('--cf-card', tokens.card);
        container.style.setProperty('--cf-bg', tokens.background);
        container.style.setProperty('--cf-title', tokens.title);
        container.style.setProperty('--cf-axis', tokens.axis);
        container.style.setProperty('--cf-loading-track', tokens.loadingTrack);
        container.style.setProperty('--cf-loading-accent', tokens.loadingAccent);
        const title = document.getElementById('cf-dashboard-title');
        if (title) {
            title.textContent = t('titleText');
            title.style.color = tokens.headerTitle;
        }
        const actions = document.getElementById('cf-header-actions');
        if (actions) {
            [['cf-edit-btn', layoutEditing ? 'btnDoneEditing' : 'btnEditLayout'], ['cf-settings-btn', 'btnSettings'], ['cf-share-btn', 'btnShare'], ['cf-data-export-btn', 'deBtn']].forEach(function (pair) {
                const btn = document.getElementById(pair[0]);
                if (!btn) return;
                btn.textContent = t(pair[1]);
                if (pair[0] === 'cf-data-export-btn') btn.title = t('deBtnTitle');
                btn.style.background = tokens.card;
                btn.style.border = '1px solid ' + tokens.border;
                btn.style.color = tokens.text;
            });
        }
        const progressRow = document.getElementById('cf-progress-row');
        if (progressRow) {
            progressRow.style.background = tokens.card;
            progressRow.style.border = '1px solid ' + tokens.border;
            progressRow.style.borderLeft = '3px solid ' + tokens.loadingAccent;
        }
        const progressText = document.getElementById('cf-progress-text');
        if (progressText) progressText.style.color = tokens.title;
        const progressBar = document.getElementById('cf-progress-bar');
        if (progressBar) progressBar.style.background = tokens.loadingAccent;
        const progressPercent = document.getElementById('cf-progress-percent');
        if (progressPercent) progressPercent.style.color = tokens.muted;
    }

    function refreshLayoutAfterChange() {
        if (currentAnalytics && currentSubmissions && !progressActive) {
            redrawCurrent().catch(function (err) { console.error(err); });
        } else {
            renderLayoutToolbar();
            syncCardEditBars();
        }
    }

    function setLayoutEditing(enabled) {
        layoutEditing = !!enabled;
        const wrapper = document.getElementById('cf-analytics-wrapper');
        if (wrapper) wrapper.classList.toggle('cf-layout-editing', layoutEditing);
        const btn = document.getElementById('cf-edit-btn');
        if (btn) btn.textContent = t(layoutEditing ? 'btnDoneEditing' : 'btnEditLayout');
        renderLayoutToolbar();
        if (currentAnalytics && currentSubmissions && !progressActive) {
            redrawCurrent().catch(function (err) { console.error(err); });
        } else {
            syncCardEditBars();
        }
    }

    function renderLayoutToolbar() {
        const toolbar = document.getElementById('cf-layout-toolbar');
        if (!toolbar) return;
        toolbar.innerHTML = '';
        if (!layoutEditing) {
            toolbar.style.display = 'none';
            return;
        }
        toolbar.style.display = 'flex';
        const hint = document.createElement('span');
        hint.className = 'cf-muted';
        hint.style.fontSize = '0.85em';
        hint.style.flex = '1 1 auto';
        hint.textContent = t('layoutHint');
        toolbar.appendChild(hint);
        const libraryBtn = document.createElement('button');
        libraryBtn.type = 'button';
        libraryBtn.id = 'cf-library-btn';
        libraryBtn.className = 'cf-chip-btn';
        libraryBtn.textContent = t('layoutLibrary');
        libraryBtn.addEventListener('click', openLibraryModal);
        toolbar.appendChild(libraryBtn);
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.id = 'cf-layout-reset';
        resetBtn.className = 'cf-chip-btn';
        resetBtn.textContent = t('layoutReset');
        resetBtn.addEventListener('click', resetLayout);
        toolbar.appendChild(resetBtn);
    }

    function closeLibraryModal() {
        disposeLibraryPreviews();
        const existing = document.getElementById('cf-library-modal');
        if (existing) existing.remove();
    }

    function disposeLibraryPreviews() {
        libraryPreviewCharts.forEach(function (chart) {
            try { chart.dispose(); } catch (err) { /* ignore */ }
        });
        libraryPreviewCharts = [];
    }

    // --- 控件预览（CFWidgetPreviews） ---
    const previewOptions = globalThis.CFWidgetPreviews.createPreviewOptions({
        translate: t,
        pieColors: pieColors,
        growthSpecHasMetric: growthSpecHasMetric,
        getRatingColor: getRatingColor,
    });
    function buildWidgetPreviewOption(spec, tokens) { return previewOptions.buildWidgetPreviewOption(spec, tokens); }

    function createLibraryPreview(spec, host, tokens) {
        if (spec.kind === 'unsolved') {
            host.style.display = 'flex';
            host.style.flexWrap = 'wrap';
            host.style.alignContent = 'center';
            host.style.justifyContent = 'center';
            host.style.gap = '6px';
            host.style.padding = '10px';
            ['1873D', '1920E', '2004C', '2105F', '1975C', '2048E'].forEach(function (code) {
                const chip = document.createElement('span');
                chip.textContent = code;
                chip.style.cssText = 'padding: 2px 7px; font-size: 0.78em; border: 1px solid ' + tokens.unsolvedBorder + '; background: ' + tokens.unsolvedBg + '; color: ' + tokens.unsolvedLink + ';';
                host.appendChild(chip);
            });
            return;
        }
        const chart = echarts.init(host);
        chart.setOption(buildWidgetPreviewOption(spec, tokens));
        libraryPreviewCharts.push(chart);
    }

    function openLibraryModal() {
        const existing = document.getElementById('cf-library-modal');
        if (existing) {
            disposeLibraryPreviews();
            existing.remove();
        }
        const tokens = getTheme();
        const overlay = document.createElement('div');
        overlay.id = 'cf-library-modal';
        overlay.style.cssText = 'position: fixed; inset: 0; background: ' + tokens.modalOverlay + '; z-index: 100000; display: flex; align-items: center; justify-content: center; padding: 20px;';
        const modal = document.createElement('div');
        modal.style.cssText = 'background: ' + tokens.modalBg + '; border: 1px solid ' + tokens.modalBorder + '; color: ' + tokens.modalText + '; border-radius: 0; padding: 20px; width: min(1120px, 100%); height: min(840px, calc(100vh - 40px)); max-height: calc(100vh - 40px); display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden;';
        const heading = document.createElement('h3');
        heading.textContent = t('layoutLibrary');
        heading.style.cssText = 'margin: 0 0 6px; font-size: 1.15em; flex: 0 0 auto;';
        modal.appendChild(heading);
        const hint = document.createElement('div');
        hint.className = 'cf-muted';
        hint.style.cssText = 'font-size: 0.85em; margin-bottom: 10px; flex: 0 0 auto;';
        hint.textContent = t('libraryHint');
        modal.appendChild(hint);
        const list = document.createElement('div');
        list.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; align-content: start; overflow-y: auto; flex: 1 1 auto; padding: 2px;';
        const previewQueue = [];
        chartCatalog.forEach(function (spec) {
            const onDashboard = layoutEntryIndex(spec.id) !== -1;
            const row = document.createElement('div');
            row.setAttribute('data-cf-library-card', spec.id);
            row.style.cssText = 'display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid ' + tokens.border + '; background: ' + tokens.background + '; min-width: 0; box-sizing: border-box;';
            const preview = document.createElement('div');
            preview.setAttribute('data-cf-library-preview', spec.id);
            preview.setAttribute('data-cf-preview-kind', spec.kind);
            preview.style.cssText = 'height: 140px; width: 100%; min-width: 0; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; overflow: hidden; box-sizing: border-box;';
            row.appendChild(preview);
            const label = document.createElement('div');
            label.textContent = getSpecTitle(spec);
            label.style.cssText = 'font-size: 0.9em; font-weight: bold; line-height: 1.35; flex: 1 1 auto;';
            row.appendChild(label);
            if (layoutEntryIndex(spec.id) === -1) {
                const addBtn = document.createElement('button');
                addBtn.type = 'button';
                addBtn.className = 'cf-chip-btn';
                addBtn.textContent = t('widgetAdd');
                addBtn.setAttribute('data-cf-library-add', spec.id);
                addBtn.style.cssText = 'align-self: flex-start; padding: 5px 10px; border: 1px solid ' + tokens.border + '; background: ' + tokens.card + '; color: ' + tokens.modalText + '; cursor: pointer; border-radius: 0; font-size: 0.85em;';
                addBtn.addEventListener('click', function () { addWidgetToLayout(spec.id); });
                row.appendChild(addBtn);
            } else {
                const active = document.createElement('span');
                active.className = 'cf-chip-btn';
                active.setAttribute('data-cf-library-active', spec.id);
                active.textContent = t('widgetOnDashboard');
                active.style.cssText = 'align-self: flex-start; padding: 5px 10px; border: 1px solid ' + tokens.border + '; background: ' + tokens.background + '; color: ' + tokens.muted + '; border-radius: 0; font-size: 0.85em;';
                row.appendChild(active);
            }
            list.appendChild(row);
            previewQueue.push({ spec: spec, host: preview });
        });
        modal.appendChild(list);
        const footer = document.createElement('div');
        footer.style.cssText = 'display: flex; justify-content: flex-end; margin-top: 12px; flex: 0 0 auto;';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'cf-chip-btn';
        closeBtn.textContent = t('close');
        closeBtn.style.cssText = 'padding: 5px 10px; border: 1px solid ' + tokens.border + '; background: ' + tokens.modalCancelBg + '; color: ' + tokens.modalCancelText + '; cursor: pointer; border-radius: 0; font-size: 0.85em;';
        closeBtn.addEventListener('click', closeLibraryModal);
        footer.appendChild(closeBtn);
        modal.appendChild(footer);
        overlay.appendChild(modal);
        overlay.addEventListener('click', function (event) {
            if (event.target === overlay) closeLibraryModal();
        });
        document.body.appendChild(overlay);
        previewQueue.forEach(function (entry) {
            createLibraryPreview(entry.spec, entry.host, tokens);
        });
    }

    function addWidgetToLayout(id) {
        const spec = chartCatalog.byId[id];
        if (!spec || layoutEntryIndex(id) !== -1) return;
        widgetLayout.push({ id: id, width: spec.defaultWidth });
        persistWidgetLayout();
        if (document.getElementById('cf-library-modal')) openLibraryModal();
        refreshLayoutAfterChange();
    }

    function removeWidget(id) {
        const index = layoutEntryIndex(id);
        if (index === -1) return;
        widgetLayout.splice(index, 1);
        persistWidgetLayout();
        refreshLayoutAfterChange();
    }

    function setWidgetWidth(id, width) {
        if (chartCatalog.widthKeys.indexOf(width) === -1) return;
        const index = layoutEntryIndex(id);
        if (index === -1) return;
        widgetLayout[index].width = width;
        persistWidgetLayout();
        refreshLayoutAfterChange();
    }

    function moveWidget(id, delta) {
        const index = layoutEntryIndex(id);
        if (index === -1) return;
        const target = index + delta;
        if (target < 0 || target >= widgetLayout.length) return;
        const moved = widgetLayout.splice(index, 1)[0];
        widgetLayout.splice(target, 0, moved);
        persistWidgetLayout();
        refreshLayoutAfterChange();
    }

    function resetLayout() {
        widgetLayout = chartCatalog.defaultWidgetLayout.map(function (entry) { return { id: entry.id, width: entry.width }; });
        persistWidgetLayout();
        refreshLayoutAfterChange();
    }

    function appendCardEditBar(card, spec) {
        if (!card || !spec) return;
        const entry = widgetLayout[layoutEntryIndex(spec.id)];
        if (!entry) return;
        const existing = card.querySelector('.cf-card-edit-bar');
        if (existing) existing.remove();
        const bar = document.createElement('div');
        bar.className = 'cf-card-edit-bar';
        bar.setAttribute('data-cf-edit-widget', spec.id);
        const handle = document.createElement('span');
        handle.className = 'cf-drag-handle';
        handle.textContent = '⋮⋮';
        handle.title = t('layoutHint');
        handle.setAttribute('aria-label', t('layoutHint'));
        handle.draggable = true;
        handle.addEventListener('dragstart', function (event) {
            dragWidgetId = card.getAttribute('data-cf-widget-id');
            card.classList.add('cf-card-dragging');
            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', dragWidgetId || '');
            }
        });
        handle.addEventListener('dragend', function () {
            dragWidgetId = null;
            card.classList.remove('cf-card-dragging');
        });
        bar.appendChild(handle);
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'cf-chip-btn';
        upBtn.textContent = '↑';
        upBtn.title = t('widgetMoveUp');
        upBtn.setAttribute('aria-label', t('widgetMoveUp'));
        upBtn.disabled = layoutEntryIndex(spec.id) <= 0;
        upBtn.addEventListener('click', function () { moveWidget(spec.id, -1); });
        bar.appendChild(upBtn);
        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'cf-chip-btn';
        downBtn.textContent = '↓';
        downBtn.title = t('widgetMoveDown');
        downBtn.setAttribute('aria-label', t('widgetMoveDown'));
        downBtn.disabled = layoutEntryIndex(spec.id) >= widgetLayout.length - 1;
        downBtn.addEventListener('click', function () { moveWidget(spec.id, 1); });
        bar.appendChild(downBtn);
        const widthGroup = document.createElement('div');
        widthGroup.className = 'cf-controls-group';
        const widthLabel = document.createElement('span');
        widthLabel.className = 'cf-controls-label';
        widthLabel.textContent = t('widgetWidth');
        widthGroup.appendChild(widthLabel);
        chartCatalog.widthKeys.forEach(function (widthKey) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cf-chip-btn' + (entry.width === widthKey ? ' cf-chip-active' : '');
            btn.textContent = widthKey === 'full' ? '100%' : widthKey === 'third' ? '1/3' : widthKey === 'half' ? '1/2' : '2/3';
            btn.addEventListener('click', function () { setWidgetWidth(spec.id, widthKey); });
            widthGroup.appendChild(btn);
        });
        bar.appendChild(widthGroup);
        const hideBtn = document.createElement('button');
        hideBtn.type = 'button';
        hideBtn.className = 'cf-chip-btn';
        hideBtn.textContent = t('widgetHide');
        hideBtn.addEventListener('click', function () { removeWidget(spec.id); });
        bar.appendChild(hideBtn);
        card.insertBefore(bar, card.firstChild);
        const baseHeight = parseFloat(card.getAttribute('data-cf-base-height') || '');
        if (Number.isFinite(baseHeight)) {
            card.style.height = (baseHeight + bar.offsetHeight + 8) + 'px';
        }
    }

    function syncCardEditBars() {
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        dashboard.querySelectorAll('.cf-card-edit-bar').forEach(function (bar) {
            const card = bar.closest('[data-cf-widget-id]');
            if (card) card.style.height = card.getAttribute('data-cf-base-height') || card.style.height;
            bar.remove();
        });
        if (!layoutEditing) return;
        dashboard.querySelectorAll('[data-cf-widget-id]').forEach(function (card) {
            if (card.getAttribute('data-cf-placeholder') === 'true') return;
            const spec = chartCatalog.byId[card.getAttribute('data-cf-widget-id')];
            if (spec) appendCardEditBar(card, spec);
        });
    }

    function initDashboardDragAndDrop() {
        const dashboard = getDashboardEl();
        if (!dashboard || dashboard.getAttribute('data-cf-dnd') === 'true') return;
        dashboard.setAttribute('data-cf-dnd', 'true');
        dashboard.addEventListener('dragover', function (event) {
            if (!layoutEditing || !dragWidgetId) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        });
        dashboard.addEventListener('drop', function (event) {
            if (!layoutEditing || !dragWidgetId) return;
            event.preventDefault();
            const dragId = dragWidgetId;
            dragWidgetId = null;
            const targetCard = event.target && event.target.closest ? event.target.closest('[data-cf-widget-id]') : null;
            const targetId = targetCard ? targetCard.getAttribute('data-cf-widget-id') : '';
            const stray = dashboard.querySelector('.cf-card-dragging');
            if (stray) stray.classList.remove('cf-card-dragging');
            if (targetId && targetId === dragId) return;
            const fromIndex = layoutEntryIndex(dragId);
            if (fromIndex === -1) return;
            const moved = widgetLayout.splice(fromIndex, 1)[0];
            if (targetId) {
                let targetIndex = layoutEntryIndex(targetId);
                if (targetIndex === -1) {
                    widgetLayout.splice(fromIndex, 0, moved);
                    return;
                }
                const rect = targetCard.getBoundingClientRect();
                const after = event.clientY > rect.top + rect.height / 2 || event.clientX > rect.left + rect.width / 2;
                if (after) targetIndex += 1;
                widgetLayout.splice(targetIndex, 0, moved);
            } else {
                widgetLayout.push(moved);
            }
            persistWidgetLayout();
            refreshLayoutAfterChange();
        });
    }

    function makeHeaderButton(id, label, handler) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = id;
        btn.textContent = label;
        btn.className = 'cf-header-btn';
        btn.style.cssText = 'padding: 6px 12px; border-radius: 0; cursor: pointer; font-size: 0.9em;';
        btn.addEventListener('click', handler);
        return btn;
    }

    function initDashboardContainer() {
        const tokens = getTheme();
        let container = document.getElementById('cf-analytics-wrapper');
        if (!container) {
            container = document.createElement('div');
            container.id = 'cf-analytics-wrapper';
            const style = document.createElement('style');
            style.id = 'cf-analytics-styles';
            style.textContent = buildStyles();
            container.appendChild(style);
            const skeleton = document.createElement('div');
            skeleton.innerHTML = [
                '<div id="cf-header-bar" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">',
                '  <h2 id="cf-dashboard-title" style="margin: 0; font-size: 1.5em;"></h2>',
                '  <div id="cf-header-actions" style="display: flex; gap: 8px; flex-wrap: wrap;"></div>',
                '</div>',
                '<div id="cf-progress-row" class="cf-progress-row">',
                '  <div id="cf-progress-text" class="cf-progress-text"></div>',
                '  <div id="cf-progress-track" class="cf-progress-track"><div id="cf-progress-bar" class="cf-progress-bar"></div></div>',
                '  <div id="cf-progress-percent" class="cf-progress-percent"></div>',
                '</div>',
                '<div id="cf-kpi-row" class="cf-kpi-row"></div>',
                '<div id="cf-layout-toolbar" class="cf-layout-toolbar" style="display: none;"></div>',
                '<div id="cf-filter-banner" class="cf-filter-banner"></div>',
                '<div id="cf-analytics-dashboard" class="cf-widget-grid" style="display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start;"></div>',
            ].join('\n');
            container.appendChild(skeleton);
            document.getElementById('pageContent').appendChild(container);

            const actions = document.getElementById('cf-header-actions');
            actions.appendChild(makeHeaderButton('cf-edit-btn', t(layoutEditing ? 'btnDoneEditing' : 'btnEditLayout'), function () { setLayoutEditing(!layoutEditing); }));
            actions.appendChild(makeHeaderButton('cf-settings-btn', t('btnSettings'), openSettingsModal));
            actions.appendChild(makeHeaderButton('cf-share-btn', t('btnShare'), function () { exportDashboardImage(); }));
            const dataExportBtn = makeHeaderButton('cf-data-export-btn', t('deBtn'), openDataExportModal);
            dataExportBtn.title = t('deBtnTitle');
            actions.appendChild(dataExportBtn);
        }
        applyWrapperTheme(container);
        renderLayoutToolbar();
        initDashboardDragAndDrop();
        return container;
    }

    function closeSettingsModal() {
        if (typeof settingsModalCleanup === 'function') {
            const cleanup = settingsModalCleanup;
            settingsModalCleanup = null;
            cleanup();
        }
    }

    function openSettingsModal() {
        closeSettingsModal();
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
        languageSelect.value = currentLang;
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
            if (settingsModalCleanup === cleanup) settingsModalCleanup = null;
            if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
                try { lastFocused.focus(); } catch (err) { /* ignore */ }
            }
        }
        function onKeyDown(event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeSettingsModal();
            }
        }
        settingsModalCleanup = cleanup;
        function applyAndClose() {
            const nextTheme = themeSelect.value === 'light' || themeSelect.value === 'dark' ? themeSelect.value : 'auto';
            const nextLanguage = normalizeLanguage(languageSelect.value);
            const changed = getThemeSetting() !== nextTheme || currentLang !== nextLanguage;
            userSettings.theme = nextTheme;
            currentLang = nextLanguage;
            userSettings.language = nextLanguage;
            if (changed) saveUserSettings();
            closeSettingsModal();
            if (!changed) return;
            if (currentAnalytics && currentSubmissions && !progressActive) {
                redrawCurrent().catch(function (err) { console.error(err); });
            } else {
                const wrapper = document.getElementById('cf-analytics-wrapper');
                if (wrapper) applyWrapperTheme(wrapper);
                renderLayoutToolbar();
                syncCardEditBars();
            }
        }
        cancelBtn.addEventListener('click', closeSettingsModal);
        saveBtn.addEventListener('click', applyAndClose);
        overlay.addEventListener('click', function (event) {
            if (event.target === overlay) closeSettingsModal();
        });
        document.addEventListener('keydown', onKeyDown);
        themeSelect.focus();
    }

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
            return new Intl.DateTimeFormat(currentLang === 'zh' ? 'zh-CN' : 'en-US', { month: 'long' }).format(new Date(2000, month - 1, 1));
        } catch (err) {
            return String(month);
        }
    }

    function closeDataExportModal() {
        if (typeof dataExportModalCleanup === 'function') {
            const cleanup = dataExportModalCleanup;
            dataExportModalCleanup = null;
            cleanup();
        }
    }

    function openDataExportModal() {
        if (progressActive) return;
        closeDataExportModal();
        if (Array.isArray(currentSubmissions) && currentSubmissions.length > 0) {
            rebuildContestSessions();
        }
        const tokens = getTheme();
        const submissions = Array.isArray(currentSubmissions) ? currentSubmissions : [];
        const ratings = Array.isArray(currentRatings) ? currentRatings : [];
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
        closeBtn.addEventListener('click', closeDataExportModal);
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
                handle: currentHandle || '',
                includeDetails: detailsCheckbox.checked,
                submissions: Array.isArray(currentSubmissions) ? currentSubmissions : [],
                ratings: Array.isArray(currentRatings) ? currentRatings : [],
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
            options.sessions = Array.isArray(contestSessions) ? contestSessions : [];
            return generateReport(options);
        }

        function refreshPreview() {
            clearStatus();
            if (!(Array.isArray(currentSubmissions) && currentSubmissions.length > 0)) {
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
                closeDataExportModal();
            }
        }

        function cleanup() {
            dataExportModalCleanup = null;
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
            if (event.target === overlay) closeDataExportModal();
        });

        populateMonthOptions();
        populateQuarterOptions();
        dataExportModalCleanup = cleanup;
        document.addEventListener('keydown', handleKeydown);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        syncPeriodFields();
        refreshPreview();
        periodSelect.focus();
    }

    // --- 进度、占位与辅助 ---
    function setControlsDisabled(disabled) {
        ['cf-edit-btn', 'cf-settings-btn', 'cf-share-btn', 'cf-data-export-btn'].forEach(function (id) {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.disabled = disabled;
            btn.style.opacity = disabled ? '0.55' : '';
            btn.style.cursor = disabled ? 'not-allowed' : 'pointer';
        });
    }

    function setProgressRowVisible(visible) {
        const row = document.getElementById('cf-progress-row');
        if (row) row.style.display = visible ? 'flex' : 'none';
    }

    function updateProgress(text, stepIncrement) {
        progressStep += (stepIncrement || 0);
        if (progressTotal < 1) progressTotal = 1;
        const percent = Math.min(100, Math.max(0, Math.round((progressStep / progressTotal) * 100)));
        const textEl = document.getElementById('cf-progress-text');
        const barEl = document.getElementById('cf-progress-bar');
        const percentEl = document.getElementById('cf-progress-percent');
        if (textEl) textEl.textContent = text || '';
        if (barEl) barEl.style.width = percent + '%';
        if (percentEl) percentEl.textContent = percent + '%';
    }

    function beginProgress(totalSteps, text) {
        if (progressHideTimer) {
            clearTimeout(progressHideTimer);
            progressHideTimer = null;
        }
        progressStep = 0;
        progressTotal = Math.max(1, totalSteps || 1);
        progressActive = true;
        setProgressRowVisible(true);
        setControlsDisabled(true);
        const tokens = getTheme();
        const textEl = document.getElementById('cf-progress-text');
        const barEl = document.getElementById('cf-progress-bar');
        const trackEl = document.getElementById('cf-progress-track');
        if (textEl) textEl.style.color = tokens.title;
        if (barEl) barEl.style.background = tokens.loadingAccent;
        if (trackEl) trackEl.style.background = tokens.loadingTrack;
        updateProgress(text || '', 0);
    }

    function endProgress() {
        if (progressHideTimer) {
            clearTimeout(progressHideTimer);
            progressHideTimer = null;
        }
        progressActive = false;
        setProgressRowVisible(false);
        setControlsDisabled(false);
    }

    function flashStatus(text, isError) {
        if (progressHideTimer) {
            clearTimeout(progressHideTimer);
            progressHideTimer = null;
        }
        progressActive = false;
        setProgressRowVisible(true);
        setControlsDisabled(false);
        const tokens = getTheme();
        const barEl = document.getElementById('cf-progress-bar');
        const percentEl = document.getElementById('cf-progress-percent');
        const textEl = document.getElementById('cf-progress-text');
        if (barEl) {
            barEl.style.width = '100%';
            barEl.style.background = isError ? '#f85149' : tokens.loadingAccent;
        }
        if (percentEl) percentEl.textContent = isError ? '!' : '100%';
        if (textEl) textEl.textContent = text || '';
        progressHideTimer = setTimeout(endProgress, 3000);
    }

    function getDashboardEl() {
        if (renderStage && renderStage.dashboard) return renderStage.dashboard;
        return document.getElementById('cf-analytics-dashboard') || (document.getElementById('cf-analytics-wrapper') || document).querySelector('.cf-widget-grid');
    }

    function renderElement(id) {
        if (renderStage && renderStage.elements && renderStage.elements[id]) return renderStage.elements[id];
        return document.getElementById(id);
    }

    function clearDashboard() {
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        disposeCharts(dashboard);
        dashboard.innerHTML = '';
    }

    function disposeCharts(scope) {
        for (let i = chartInstances.length - 1; i >= 0; i -= 1) {
            const chart = chartInstances[i];
            let dom = null;
            try { dom = chart.getDom(); } catch (err) { dom = null; }
            if (scope && dom && !scope.contains(dom)) continue;
            try { chart.dispose(); } catch (err) { /* ignore */ }
            chartInstances.splice(i, 1);
        }
    }

    function cleanupPlaceholders(scope) {
        const root = scope || document;
        root.querySelectorAll('[data-cf-placeholder="true"]').forEach(function (el) { el.remove(); });
    }

    function createPlaceholder(spec) {
        const tokens = getTheme();
        const card = document.createElement('div');
        card.id = spec.id;
        card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound';
        card.setAttribute('data-cf-placeholder', 'true');
        card.setAttribute('data-cf-widget-id', spec.id);
        const width = getWidgetWidth(spec);
        const height = getPlaceholderHeight(spec);
        card.setAttribute('data-cf-base-height', height);
        card.setAttribute('data-cf-intrinsic-height', height);
        card.style.cssText = 'width: ' + width + '; height: ' + height + '; padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + '; display: flex; flex-direction: column;';
        const titleText = escapeHtml(getSpecTitle(spec));
        const bodyText = escapeHtml(t('processing'));
        card.innerHTML = '<div style="font-size: 1.05em; font-weight: bold; color: ' + tokens.title + '; margin-bottom: 12px;">' + titleText + '</div>' +
            '<div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: ' + tokens.muted + '; font-size: 0.9em;">' +
            '<div class="cf-spinner"></div><div>' + bodyText + '</div></div>';
        return card;
    }

    function showPlaceholders() {
        initDashboardContainer();
        disposeCharts();
        clearDashboard();
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        getLayoutSpecs().forEach(function (spec) {
            dashboard.appendChild(createPlaceholder(spec));
        });
        equalizeWidgetRowHeights();
    }

    function createChartContainer(id, widthStr, heightStr) {
        const tokens = getTheme();
        const panel = getDashboardEl();
        if (!panel) return null;
        const finalWidth = widthStr || '100%';
        const finalHeight = heightStr || '400px';
        const widgetId = id && chartCatalog.byId[id] ? id : '';
        let existing = panel.querySelector('#' + id);
        if (existing && existing.getAttribute('data-cf-placeholder') === 'true') {
            existing.removeAttribute('data-cf-placeholder');
            existing.innerHTML = '';
            existing.style.width = finalWidth;
            existing.style.height = finalHeight;
            existing.style.padding = '2em 1em';
            existing.style.background = tokens.card;
            existing.style.border = '1px solid ' + tokens.border;
            existing.style.color = tokens.text;
            existing.style.boxSizing = 'border-box';
            existing.style.display = 'flex';
            existing.style.flexDirection = 'column';
            if (widgetId) existing.setAttribute('data-cf-widget-id', widgetId);
            existing.setAttribute('data-cf-base-height', finalHeight);
            existing.setAttribute('data-cf-intrinsic-height', finalHeight);
            return existing;
        }
        const card = document.createElement('div');
        if (id) card.id = id;
        card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound';
        if (widgetId) card.setAttribute('data-cf-widget-id', widgetId);
        card.setAttribute('data-cf-base-height', finalHeight);
        card.setAttribute('data-cf-intrinsic-height', finalHeight);
        card.style.cssText = 'width: ' + finalWidth + '; height: ' + finalHeight + '; padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + '; display: flex; flex-direction: column;';
        panel.appendChild(card);
        return card;
    }

    function restoreScrollPosition(scrollY) {
        if (!Number.isFinite(scrollY)) return;
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo(0, Math.min(scrollY, maxScroll));
    }

    function redrawChartCard(id) {
        const safeId = String(id || '');
        const spec = getLayoutSpecs().find(function (item) { return item.id === safeId; });
        if (!spec) return false;
        const dashboard = getDashboardEl();
        if (!dashboard) return false;
        const oldCard = dashboard.querySelector('[data-cf-widget-id="' + safeId + '"]');
        if (!oldCard || oldCard.getAttribute('data-cf-placeholder') === 'true') return false;
        const scrollY = window.scrollY;
        const nextSibling = oldCard.nextSibling;
        disposeCharts(oldCard);
        oldCard.remove();
        const analytics = getDisplayAnalytics();
        drawSpec(spec, analytics, {});
        const newCard = dashboard.querySelector('[data-cf-widget-id="' + safeId + '"]');
        if (newCard) {
            if (layoutEditing) appendCardEditBar(newCard, spec);
            if (nextSibling && nextSibling.parentNode === dashboard) dashboard.insertBefore(newCard, nextSibling);
            else if (!nextSibling) dashboard.appendChild(newCard);
            equalizeWidgetRowHeights();
            if (layoutEditing) syncCardEditBars();
        }
        restoreScrollPosition(scrollY);
        return !!newCard;
    }

    // --- 导出（离屏独立舞台，不改动可见页面） ---
    function createExportStage(handle, tokens) {
        const stage = document.createElement('div');
        stage.id = 'cf-export-stage';
        stage.className = 'cf-export-mode';
        stage.style.cssText = 'position: fixed; left: -10000px; top: 0; width: 1200px; padding: 20px; box-sizing: border-box; background: ' + tokens.background + '; color: ' + tokens.text + ';';
        const wrapper = document.getElementById('cf-analytics-wrapper');
        if (wrapper) {
            try {
                const computed = window.getComputedStyle(wrapper);
                if (computed && computed.fontFamily) stage.style.fontFamily = computed.fontFamily;
            } catch (err) { /* ignore */ }
        }
        const style = document.createElement('style');
        style.textContent = buildStyles().replace(/#cf-analytics-wrapper/g, '#cf-export-stage');
        stage.appendChild(style);
        const header = document.createElement('div');
        header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;';
        const title = document.createElement('h2');
        title.textContent = t('titleText') + (handle ? ' @' + handle : '');
        title.style.cssText = 'margin: 0; font-size: 1.5em; color: ' + tokens.headerTitle + ';';
        header.appendChild(title);
        stage.appendChild(header);
        const kpi = document.createElement('div');
        kpi.id = 'cf-export-kpi-row';
        kpi.className = 'cf-kpi-row';
        stage.appendChild(kpi);
        const filter = document.createElement('div');
        filter.id = 'cf-export-filter-banner';
        filter.className = 'cf-filter-banner';
        filter.style.display = 'none';
        stage.appendChild(filter);
        const dashboard = document.createElement('div');
        dashboard.id = 'cf-export-dashboard';
        dashboard.className = 'cf-widget-grid';
        dashboard.style.cssText = 'display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start;';
        stage.appendChild(dashboard);
        document.body.appendChild(stage);
        return { stage: stage, dashboard: dashboard, elements: { 'cf-kpi-row': kpi, 'cf-filter-banner': filter } };
    }

    function waitForChartAnimations(scope) {
        return new Promise(function (resolve) {
            const startedAt = Date.now();
            const check = function () {
                let pending = false;
                chartInstances.forEach(function (chart) {
                    let dom = null;
                    try { dom = chart.getDom(); } catch (err) { dom = null; }
                    if (!scope || !dom || !scope.contains(dom)) return;
                    try {
                        const zr = chart.getZr && chart.getZr();
                        const animation = zr && zr.animation;
                        if (animation && typeof animation.isFinished === 'function' && !animation.isFinished()) pending = true;
                    } catch (err) { /* ignore */ }
                });
                if (!pending || Date.now() - startedAt >= 4000) { resolve(); return; }
                setTimeout(check, 50);
            };
            check();
        });
    }

    async function exportDashboardImage() {
        if (progressActive || exportInProgress) return;
        const btn = document.getElementById('cf-share-btn');
        const wrapper = document.getElementById('cf-analytics-wrapper');
        if (!btn || !wrapper || !currentAnalytics || !currentSubmissions) return;
        exportInProgress = true;
        const originalLabel = btn.textContent;
        const originalDisabled = btn.disabled;
        const originalOpacity = btn.style.opacity;
        const previousExportViewportWidth = exportViewportWidth;
        const previousStage = renderStage;
        let stage = null;
        btn.textContent = t('generating');
        btn.disabled = true;
        btn.style.opacity = '0.7';
        btn.setAttribute('aria-busy', 'true');
        wrapper.setAttribute('aria-busy', 'true');
        try {
            if (!catalogState.loaded) {
                try { await ensureCatalogData(); } catch (catErr) { console.warn('Catalog load failed during export:', catErr); }
            }
            const tokens = getTheme();
            exportViewportWidth = 1200;
            stage = createExportStage(currentHandle, tokens);
            renderStage = { dashboard: stage.dashboard, elements: stage.elements };
            rebuildContestSessions();
            await renderDashboard({ progress: false, exporting: true });
            if (document.fonts && document.fonts.ready) {
                try { await document.fonts.ready; } catch (err) { /* ignore */ }
            }
            await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
            await waitForChartAnimations(stage.stage);
            await new Promise(function (resolve) { requestAnimationFrame(function () { resolve(); }); });
            const canvas = await html2canvas(stage.stage, {
                scale: 2,
                useCORS: true,
                backgroundColor: tokens.background,
                width: 1200,
            });
            const blob = await new Promise(function (resolve, reject) {
                canvas.toBlob(function (result) { return result ? resolve(result) : reject(new Error('toBlob failed')); }, 'image/png');
            });
            downloadBlob(blob, 'Codeforces_Analytics_Next_' + (currentHandle || 'profile') + '.png');
        } catch (err) {
            console.error(t('genErrorConsole'), err);
            alert(t('genErrorAlert'));
        } finally {
            if (stage && stage.stage) {
                disposeCharts(stage.stage);
                stage.stage.remove();
            }
            renderStage = previousStage;
            exportViewportWidth = previousExportViewportWidth;
            btn.textContent = originalLabel || t('btnShare');
            btn.disabled = originalDisabled;
            btn.style.opacity = originalOpacity;
            btn.removeAttribute('aria-busy');
            wrapper.removeAttribute('aria-busy');
            exportInProgress = false;
        }
    }

    // --- 图表通用辅助 ---
    const chartGrid = { left: '3%', right: '4%', bottom: '3%', containLabel: true };

    function getTooltipStyle(tokens) {
        return {
            backgroundColor: tokens.tooltipBg,
            borderColor: tokens.tooltipBorder,
            borderWidth: 1,
            padding: [10, 15],
            textStyle: { color: tokens.tooltipText },
            extraCssText: 'border-radius: 0; box-shadow: none;'
        };
    }

    function getTitleStyle(titleText, tokens, subtext) {
        const style = {
            text: titleText,
            left: 10,
            top: 0,
            textStyle: { fontSize: 14, fontWeight: 'bold', color: tokens.title }
        };
        if (subtext) {
            style.subtext = subtext;
            style.subtextStyle = { color: tokens.muted, fontSize: 11 };
            style.itemGap = 4;
        }
        return style;
    }

    function categoryAxis(tokens, extra) {
        return Object.assign({
            type: 'category',
            axisLine: { lineStyle: { color: tokens.axis } },
            axisTick: { show: false },
            axisLabel: { color: tokens.axis }
        }, extra || {});
    }

    function valueAxis(tokens, extra) {
        return Object.assign({
            type: 'value',
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { color: tokens.axis },
            splitLine: { lineStyle: { color: tokens.split } }
        }, extra || {});
    }

    function initChartOn(dom) {
        if (!dom) return null;
        if (dom.hasAttribute('data-cf-widget-id')) {
            dom = createCardChartHost(dom);
        }
        const existing = echarts.getInstanceByDom(dom);
        if (existing) {
            try { existing.dispose(); } catch (err) { /* ignore */ }
        }
        const chart = echarts.init(dom);
        chartInstances.push(chart);
        return chart;
    }

    function localizeData(data) {
        const out = {};
        Object.keys(data || {}).forEach(function (key) { out[t(key)] = data[key]; });
        return out;
    }

    function resetCard(card) {
        if (!card) return;
        card.innerHTML = '';
        card.style.flexDirection = 'column';
        card.style.alignItems = 'stretch';
        card.style.gap = '0';
    }

    function showEmptyChart(id, titleText, width, height, extraControls) {
        const tokens = getTheme();
        const card = createChartContainer(id, width, height || '400px');
        if (!card) return null;
        resetCard(card);
        card.innerHTML = '<div style="font-size: 1.05em; font-weight: bold; color: ' + tokens.title + '; margin-bottom: 12px;">' + escapeHtml(titleText) + '</div>' +
            '<div style="flex: 1; display: flex; align-items: center; justify-content: center; color: ' + tokens.muted + '; font-size: 0.9em;">' + escapeHtml(t('noData')) + '</div>';
        if (extraControls && extraControls.length) {
            card.insertBefore(createCardControlsWrap(extraControls), card.firstChild);
        }
        return card;
    }

    // --- 控件胶囊 ---
    function buildControlsRow() {
        const row = document.createElement('div');
        row.className = 'cf-controls-row';
        return row;
    }

    function appendChipGroup(row, labelText, chips) {
        const group = document.createElement('div');
        group.className = 'cf-controls-group';
        const label = document.createElement('span');
        label.className = 'cf-controls-label';
        label.textContent = labelText;
        group.appendChild(label);
        chips.forEach(function (chip) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cf-chip-btn' + (chip.active ? ' cf-chip-active' : '');
            btn.textContent = chip.label;
            if (chip.dataKey) btn.setAttribute('data-cf-chip-key', chip.dataKey);
            if (typeof chip.pressed === 'boolean') btn.setAttribute('aria-pressed', chip.pressed ? 'true' : 'false');
            btn.addEventListener('click', function () {
                if (chip.onClick) chip.onClick();
            });
            group.appendChild(btn);
        });
        row.appendChild(group);
    }

    function appendControlHint(row, text) {
        const hint = document.createElement('span');
        hint.className = 'cf-muted';
        hint.style.fontSize = '0.82em';
        hint.textContent = text;
        row.appendChild(hint);
    }

    function createCardControlsWrap(rows) {
        const wrap = document.createElement('div');
        wrap.className = 'cf-card-controls';
        (rows || []).forEach(function (row) {
            if (Array.isArray(row)) {
                row.forEach(function (item) { if (item) wrap.appendChild(item); });
            } else if (row) {
                wrap.appendChild(row);
            }
        });
        return wrap;
    }

    function appendCardControls(card, rows) {
        if (!card || !rows || !rows.length) return;
        card.appendChild(createCardControlsWrap(rows));
    }

    function createCardChartHost(card) {
        const host = document.createElement('div');
        host.className = 'cf-card-chart';
        card.appendChild(host);
        return host;
    }

    function growthSpecHasMetric(spec, key) {
        return !!spec && Array.isArray(spec.metrics) && spec.metrics.indexOf(key) !== -1;
    }

    function normalizeGrowthRatingSeries(raw) {
        const source = raw && typeof raw === 'object' ? raw : {};
        return { avg: source.avg !== false, max: source.max !== false };
    }

    function growthRatingMetricVisible(spec, key) {
        if (!spec || spec.id !== 'growthRatingChart') return true;
        return growthRatingSeries[key] !== false;
    }

    function growthLegendSelected(spec) {
        if (!spec || spec.id !== 'growthRatingChart') return {};
        const selected = {};
        selected[t('metricAvg')] = growthRatingMetricVisible(spec, 'avg');
        selected[t('metricMax')] = growthRatingMetricVisible(spec, 'max');
        return selected;
    }

    function setGrowthRatingSeries(next) {
        const normalized = normalizeGrowthRatingSeries(next);
        if (normalized.avg === (growthRatingSeries.avg !== false) && normalized.max === (growthRatingSeries.max !== false)) return false;
        growthRatingSeries = normalized;
        userSettings.growthRatingSeries = normalized;
        saveUserSettings();
        return true;
    }

    function syncGrowthRatingSeriesChips() {
        const card = document.getElementById('growthRatingChart');
        if (!card) return;
        card.querySelectorAll('[data-cf-chip-key]').forEach(function (btn) {
            const dataKey = btn.getAttribute('data-cf-chip-key');
            const key = dataKey === 'ratingSeriesAvg' ? 'avg' : (dataKey === 'ratingSeriesMax' ? 'max' : '');
            if (!key) return;
            const active = growthRatingSeries[key] !== false;
            btn.classList.toggle('cf-chip-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    function toggleGrowthRatingSeries(key) {
        if (key !== 'avg' && key !== 'max') return;
        const next = { avg: growthRatingSeries.avg !== false, max: growthRatingSeries.max !== false };
        next[key] = !next[key];
        if (!setGrowthRatingSeries(next)) return;
        redrawChartCard('growthRatingChart');
    }

    function redrawGrowthWidgets() {
        getLayoutSpecs().forEach(function (spec) {
            if (spec.kind === 'growth' || spec.kind === 'cumulative') redrawChartCard(spec.id);
        });
    }

    function buildGrowthControls(spec) {
        const row = buildControlsRow();
        appendChipGroup(row, t('granularityLabel'), GRANULARITY_OPTIONS.map(function (granularity) {
            return {
                label: granularityLabel(granularity),
                active: growthGranularity === granularity,
                onClick: function () {
                    if (growthGranularity === granularity) return;
                    growthGranularity = granularity;
                    userSettings.growthGranularity = growthGranularity;
                    saveUserSettings();
                    selectedPeriodKey = null;
                    if (timeFilter && timeFilter.source === 'click') timeFilter = null;
                    const drawer = document.getElementById('cf-growth-drawer');
                    if (drawer) drawer.remove();
                    renderFilterBanner();
                    redrawGrowthWidgets();
                }
            };
        }));
        appendControlHint(row, t('clickHint'));
        if (!spec || spec.id !== 'growthRatingChart') return row;
        const seriesRow = buildControlsRow();
        appendChipGroup(seriesRow, t('seriesLabel'), [
            ['avg', 'metricAvg'],
            ['max', 'metricMax']
        ].map(function (pair) {
            const active = growthRatingMetricVisible(spec, pair[0]);
            return {
                label: t(pair[1]),
                active: active,
                dataKey: pair[0] === 'avg' ? 'ratingSeriesAvg' : 'ratingSeriesMax',
                pressed: active,
                onClick: function () { toggleGrowthRatingSeries(pair[0]); }
            };
        }));
        return [row, seriesRow];
    }

    function buildTrajectoryModeControls() {
        const row = buildControlsRow();
        appendChipGroup(row, t('contestModeLabel'), [
            ['contest', 'modeContest'],
            ['vp', 'modeVp'],
            ['all', 'modeAll']
        ].map(function (pair) {
            return {
                label: t(pair[1]),
                active: contestTrajectoryMode === pair[0],
                onClick: function () {
                    if (contestTrajectoryMode === pair[0]) return;
                    contestTrajectoryMode = pair[0];
                    userSettings.contestTrajectoryMode = contestTrajectoryMode;
                    saveUserSettings();
                    selectedSessionId = null;
                    const drawer = document.getElementById('cf-session-drawer');
                    if (drawer) drawer.remove();
                    redrawChartCard('contestTrajectory');
                }
            };
        }));
        return row;
    }

    function buildAbilityControls() {
        const topRow = buildControlsRow();
        appendChipGroup(topRow, t('contestModeLabel'), CONTEST_MODE_OPTIONS.map(function (mode) {
            return {
                label: t(mode === 'contest' ? 'modeContest' : (mode === 'vp' ? 'modeVp' : 'modeAll')),
                active: contestAbilityMode === mode,
                onClick: function () {
                    if (contestAbilityMode === mode) return;
                    contestAbilityMode = mode;
                    userSettings.contestAbilityMode = contestAbilityMode;
                    saveUserSettings();
                    redrawChartCard('contestAbility');
                }
            };
        }));
        appendChipGroup(topRow, t('granularityLabel'), GRANULARITY_OPTIONS.map(function (granularity) {
            return {
                label: granularityLabel(granularity),
                active: contestAbilityGranularity === granularity,
                onClick: function () {
                    if (contestAbilityGranularity === granularity) return;
                    contestAbilityGranularity = granularity;
                    userSettings.contestAbilityGranularity = contestAbilityGranularity;
                    saveUserSettings();
                    redrawChartCard('contestAbility');
                }
            };
        }));
        const metricRow = buildControlsRow();
        appendChipGroup(metricRow, t('metricLabel'), [
            ['ratings', 'abilityRatings'],
            ['speed', 'abilitySpeed'],
            ['oneShot', 'abilityOneShot'],
            ['liveUpsolve', 'abilityLiveUpsolve']
        ].map(function (pair) {
            return {
                label: t(pair[1]),
                active: contestAbilityMetric === pair[0],
                onClick: function () {
                    if (contestAbilityMetric === pair[0]) return;
                    contestAbilityMetric = pair[0];
                    userSettings.contestAbilityMetric = contestAbilityMetric;
                    saveUserSettings();
                    redrawChartCard('contestAbility');
                }
            };
        }));
        return [topRow, metricRow];
    }

    function getLabelColumnWidth(kind, compact) {
        if (kind === 'tagsBar') return compact ? 110 : 180;
        if (kind === 'weakness') return compact ? 96 : 200;
        if (kind === 'categorical') return compact ? 96 : 140;
        return compact ? 96 : 140;
    }

    function expandedCardHeight(rows) {
        return Math.max(480, 96 + rows * 26) + 'px';
    }

    function appendShowAllButton(row, showAll, onToggle) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cf-chip-btn' + (showAll ? ' cf-chip-active' : '');
        btn.textContent = t(showAll ? 'collapse' : 'showAll');
        btn.setAttribute('aria-pressed', showAll ? 'true' : 'false');
        btn.addEventListener('click', function () {
            if (typeof onToggle === 'function') onToggle();
        });
        row.appendChild(btn);
    }

    // --- 基础图表 ---
    function drawBarChart(id, titleText, dataObj, width) {
        const tokens = getTheme();
        const xData = Object.keys(dataObj || {}).map(Number).filter(Number.isFinite).sort(function (a, b) { return a - b; });
        if (xData.length === 0) return showEmptyChart(id, titleText, width, '400px');
        const chartDom = createChartContainer(id, width, '400px');
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        const yData = xData.map(function (key) { return Number(dataObj[String(key)]) || 0; });
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } }),
            grid: Object.assign({}, chartGrid, { top: 48 }),
            xAxis: Object.assign({}, categoryAxis(tokens), { data: xData.map(String) }),
            yAxis: Object.assign({}, valueAxis(tokens)),
            series: [{
                name: t('kpiSolved'),
                type: 'bar',
                barWidth: '60%',
                data: yData.map(function (value, index) {
                    return { value: value, itemStyle: { color: getRatingColor(Number(xData[index])) } };
                })
            }]
        });
    }

    function drawRatingChart(spec, analytics, width) {
        const titleText = getSpecTitle(spec);
        const data = analytics ? analytics.rating : {};
        if (spec.view === 'pie') {
            const ratingPieEntries = Object.keys(data || {}).map(function (key) {
                return { label: String(key), value: Number(data[key]) || 0 };
            }).filter(function (entry) { return entry.value > 0; });
            if (ratingPieEntries.length === 0) return showEmptyChart(spec.id, titleText, width, '400px');
            drawPieCard(spec.id, titleText, ratingPieEntries, width, '400px');
            return;
        }
        drawBarChart(spec.id, titleText, data, width);
    }

    function drawLangStatsChart(id, titleText, langCounts, langDifficulty, width) {
        const tokens = getTheme();
        const counts = {};
        Object.keys(langDifficulty || {}).forEach(function (lang) { counts[lang] = 0; });
        Object.keys(langCounts || {}).forEach(function (lang) { counts[lang] = Number(langCounts[lang]) || 0; });
        const entries = Object.keys(counts).map(function (lang) {
            const difficulty = langDifficulty && Number.isFinite(Number(langDifficulty[lang])) ? Number(langDifficulty[lang]) : null;
            return { lang: lang, count: counts[lang], difficulty: difficulty };
        }).filter(function (entry) {
            return entry.count > 0 || entry.difficulty !== null;
        }).sort(function (a, b) {
            return (b.count - a.count) || ((a.difficulty === null ? 1 : 0) - (b.difficulty === null ? 1 : 0)) || a.lang.localeCompare(b.lang);
        });
        if (entries.length === 0) return showEmptyChart(id, titleText, width, '400px');
        const card = createChartContainer(id, width, '400px');
        if (!card) return;
        const myChart = initChartOn(card);
        if (!myChart) return;
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const list = Array.isArray(params) ? params : [params];
                    if (!list.length) return '';
                    const entry = entries[list[0].dataIndex];
                    if (!entry) return '';
                    const rows = ['<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(entry.lang) + '</div>'];
                    rows.push(t('kpiSolved') + ': <b>' + entry.count + '</b>');
                    rows.push(t('avgDifficulty') + ': ' + (entry.difficulty !== null ? entry.difficulty : '—'));
                    return rows.join('<br/>');
                }
            }),
            legend: { top: 28, right: 10, textStyle: { color: tokens.text, fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
            grid: Object.assign({}, chartGrid, { top: 72, bottom: 36, right: 8 }),
            xAxis: Object.assign({}, categoryAxis(tokens), {
                data: entries.map(function (entry) { return String(entry.lang); }),
                axisLabel: {
                    color: tokens.axis,
                    interval: entries.length <= 6 ? 0 : 'auto',
                    rotate: entries.length > 8 ? 28 : 0,
                    width: 120,
                    overflow: 'truncate',
                    fontSize: 11
                }
            }),
            yAxis: [
                Object.assign({}, valueAxis(tokens), { name: t('kpiSolved'), min: 0, nameTextStyle: { color: tokens.muted } }),
                Object.assign({}, valueAxis(tokens), { name: t('avgDifficulty'), scale: true, position: 'right', splitLine: { show: false }, nameTextStyle: { color: tokens.muted } })
            ],
            series: [
                {
                    name: t('kpiSolved'),
                    type: 'bar',
                    barMaxWidth: 36,
                    data: entries.map(function (entry, index) {
                        return { value: entry.count, itemStyle: { color: FLAT_COLORS[index % FLAT_COLORS.length] } };
                    })
                },
                {
                    name: t('avgDifficulty'),
                    type: 'line',
                    yAxisIndex: 1,
                    connectNulls: false,
                    symbol: 'diamond',
                    symbolSize: 7,
                    lineStyle: { width: 2, type: 'dashed', color: '#ff867c' },
                    itemStyle: { color: '#ff867c' },
                    data: entries.map(function (entry) { return entry.difficulty; })
                }
            ]
        });
    }

    function mergePieEntries(entries) {
        return pieMerge.mergeEntries(entries, { otherLabel: t('otherSlices') });
    }

    function renderPieBody(host, titleText, entries, options) {
        const tokens = getTheme();
        const mergedEntries = mergePieEntries(entries);
        const bodyDom = document.createElement('div');
        bodyDom.style.cssText = 'flex: 1 1 0; min-height: 0; min-width: 0; display: flex; flex-direction: row; align-items: stretch; gap: 8px; width: 100%;';
        const plotDom = document.createElement('div');
        plotDom.style.cssText = 'flex: 1 1 0; min-width: 0; height: 100%;';
        const legendDom = document.createElement('div');
        legendDom.className = 'cf-pie-legend';
        legendDom.style.height = '100%';
        const legendList = document.createElement('div');
        legendList.style.cssText = 'display: flex; flex-direction: column; gap: 7px;';
        const sliceColors = pieColors(mergedEntries.length);
        mergedEntries.forEach(function (entry, index) {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; align-items: flex-start; gap: 7px; font-size: 0.82em; color: ' + tokens.text + '; line-height: 1.35;';
            const swatch = document.createElement('span');
            swatch.style.cssText = 'width: 12px; height: 12px; border-radius: 0; flex: 0 0 auto; margin-top: 2px; background: ' + sliceColors[index] + '; box-sizing: border-box;';
            const text = document.createElement('span');
            text.style.cssText = 'min-width: 0; word-break: break-word;';
            text.textContent = options && typeof options.legendFormatter === 'function' ? options.legendFormatter(entry) : entry.label + ' : ' + entry.value;
            row.appendChild(swatch);
            row.appendChild(text);
            legendList.appendChild(row);
            if (entry.isOther && Array.isArray(entry.mergedEntries) && entry.mergedEntries.length > 0) {
                const childrenDom = document.createElement('div');
                childrenDom.className = 'cf-pie-legend-children';
                childrenDom.setAttribute('data-cf-pie-other-items', String(entry.mergedEntries.length));
                childrenDom.style.cssText = 'display: flex; flex-direction: column; gap: 3px; padding-left: 19px; margin-top: -4px;';
                entry.mergedEntries.forEach(function (mergedEntry) {
                    const childRow = document.createElement('div');
                    childRow.setAttribute('data-cf-pie-other-item', mergedEntry.label);
                    childRow.style.cssText = 'display: flex; align-items: flex-start; gap: 6px; font-size: 0.76em; color: ' + tokens.muted + '; line-height: 1.3;';
                    const marker = document.createElement('span');
                    marker.setAttribute('aria-hidden', 'true');
                    marker.style.cssText = 'flex: 0 0 auto;';
                    marker.textContent = '–';
                    const childText = document.createElement('span');
                    childText.style.cssText = 'min-width: 0; word-break: break-word;';
                    childText.textContent = options && typeof options.legendFormatter === 'function' ? options.legendFormatter(mergedEntry) : mergedEntry.label + ' : ' + mergedEntry.value;
                    childRow.appendChild(marker);
                    childRow.appendChild(childText);
                    childrenDom.appendChild(childRow);
                });
                legendList.appendChild(childrenDom);
            }
        });
        legendDom.appendChild(legendList);
        bodyDom.appendChild(plotDom);
        bodyDom.appendChild(legendDom);
        host.appendChild(bodyDom);
        const myChart = initChartOn(plotDom);
        if (!myChart) return null;
        myChart.setOption({
            animation: false,
            color: sliceColors,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'item',
                formatter: function (params) {
                    const entry = mergedEntries[params && typeof params.dataIndex === 'number' ? params.dataIndex : -1];
                    if (options && typeof options.tooltipFormatter === 'function') return options.tooltipFormatter(params, entry);
                    return escapeHtml(params.name) + ' : ' + params.value + ' (' + params.percent + '%)';
                }
            }),
            legend: { show: false },
            series: [{
                name: titleText,
                type: 'pie',
                radius: ['42%', '70%'],
                center: ['50%', '56%'],
                avoidLabelOverlap: true,
                itemStyle: { borderWidth: 2, borderColor: tokens.card },
                label: { show: false },
                labelLine: { show: false },
                emphasis: { scale: false },
                data: mergedEntries.map(function (entry) { return { name: entry.label, value: entry.value }; })
            }]
        });
        return myChart;
    }

    function drawPieCard(id, titleText, entries, width, height, extraControls, options) {
        const card = createChartContainer(id, width, height);
        if (!card) return;
        resetCard(card);
        if (extraControls && extraControls.length) appendCardControls(card, extraControls);
        renderPieBody(card, titleText, entries, options);
    }

    // --- 图表条目 (CFChartEntries) ---
    const chartEntries = globalThis.CFChartEntries.createEntries({
        translate: t,
        typeLabel: typeLabel,
        localizeData: localizeData,
        getTooltipStyle: getTooltipStyle,
        escapeHtml: escapeHtml,
    });
    const SPEED_BUCKETS = globalThis.CFChartEntries.SPEED_BUCKETS;
    const ATTEMPT_KEYS = globalThis.CFChartEntries.ATTEMPT_KEYS;
    const PARTICIPANT_PRIORITY = globalThis.CFChartEntries.PARTICIPANT_PRIORITY;

    function buildOrderedEntries(data, keys, labelFor) { return globalThis.CFChartEntries.buildOrderedEntries(data, keys, labelFor); }
    function buildSpeedEntries(data) { return globalThis.CFChartEntries.buildSpeedEntries(data); }
    function buildAttemptEntries(data) { return chartEntries.buildAttemptEntries(data); }
    function buildParticipantEntries(data) { return chartEntries.buildParticipantEntries(data); }
    function buildSortedCountEntries(data, labelFor) { return globalThis.CFChartEntries.buildSortedCountEntries(data, labelFor); }
    function buildCategoricalEntries(spec, raw) { return chartEntries.buildCategoricalEntries(spec, raw); }
    function categoricalVBarLabel(tokens, entries, compact) { return globalThis.CFChartEntries.categoricalVBarLabel(tokens, entries, compact); }
    function categoricalBarTooltip(tokens, entries, axisName) { return chartEntries.categoricalBarTooltip(tokens, entries, axisName); }

    function drawCategoricalChart(spec, analytics, width) {
        const tokens = getTheme();
        const titleText = getSpecTitle(spec);
        const view = spec.view;
        const raw = analytics ? analytics[spec.dataKey] : undefined;
        const isSpeed = spec.dataKey === 'speedAnalysis';
        let entries = buildCategoricalEntries(spec, raw);
        if (view === 'pie') {
            const pieEntries = entries.filter(function (entry) { return entry.value > 0; });
            if (pieEntries.length === 0) return showEmptyChart(spec.id, titleText, width, '400px');
            drawPieCard(spec.id, titleText, pieEntries, width, '400px');
            return;
        }
        if (!isSpeed) entries = entries.filter(function (entry) { return entry.value > 0; });
        if (!isSpeed && entries.length === 0) return showEmptyChart(spec.id, titleText, width, '400px');
        const compact = getEffectiveViewportWidth() < 800;
        const axisName = isSpeed ? t('submissions') : t('count');
        const height = view === 'hBar' ? Math.max(400, 96 + entries.length * 26) + 'px' : '400px';
        const chartDom = createChartContainer(spec.id, width, height);
        if (!chartDom) return;
        resetCard(chartDom);
        const host = createCardChartHost(chartDom);
        const myChart = initChartOn(host);
        if (!myChart) return;
        const tooltip = categoricalBarTooltip(tokens, entries, axisName);
        if (view === 'hBar') {
            myChart.setOption({
                animation: false,
                title: getTitleStyle(titleText, tokens),
                tooltip: tooltip,
                grid: { left: getLabelColumnWidth('categorical', compact) + 12, right: 16, top: 54, bottom: 36, containLabel: false },
                xAxis: Object.assign({}, valueAxis(tokens, { minInterval: 1 }), { name: axisName, nameTextStyle: { color: tokens.muted }, min: 0 }),
                yAxis: Object.assign({}, categoryAxis(tokens), {
                    inverse: true,
                    data: entries.map(function (entry) { return entry.label; }),
                    axisLabel: { color: tokens.axis, width: getLabelColumnWidth('categorical', compact), overflow: 'truncate' }
                }),
                series: [{
                    name: axisName,
                    type: 'bar',
                    barMaxWidth: 18,
                    label: { show: true, position: 'right', color: tokens.text, fontWeight: 'bold' },
                    data: entries.map(function (entry, index) {
                        return { value: entry.value, itemStyle: { color: FLAT_COLORS[index % FLAT_COLORS.length] } };
                    })
                }]
            });
            return;
        }
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: tooltip,
            grid: Object.assign({}, chartGrid, { top: 54, bottom: 42 }),
            xAxis: Object.assign({}, categoryAxis(tokens), {
                data: entries.map(function (entry) { return entry.label; }),
                axisLabel: categoricalVBarLabel(tokens, entries, compact)
            }),
            yAxis: Object.assign({}, valueAxis(tokens, { minInterval: 1 }), { name: axisName, nameTextStyle: { color: tokens.muted }, min: 0 }),
            series: [{
                name: axisName,
                type: 'bar',
                barMaxWidth: 36,
                data: entries.map(function (entry, index) {
                    return { value: entry.value, itemStyle: { color: FLAT_COLORS[index % FLAT_COLORS.length] } };
                })
            }]
        });
    }

    // Pixel width a widget card gives its chart canvas; widths 1/3, 1/2, 2/3 and
    // full map to different card sizes, so tick density has to follow it.
    function getChartInnerWidth(width) {
        const panel = getDashboardEl();
        const panelWidth = panel && panel.clientWidth ? panel.clientWidth : 1100;
        const text = String(width || '100%');
        const percent = text.indexOf('%') >= 0 ? parseFloat(text) : 100;
        const ratio = Number.isFinite(percent) ? Math.min(1, Math.max(0.2, percent / 100)) : 1;
        const card = panelWidth > 800 ? panelWidth * ratio : panelWidth;
        return Math.max(160, Math.round(card) - 56);
    }

    // Evenly spaced axis ticks whose labels never overlap: the step is raised until
    // every label fits in its share of a chart this wide, and the whole axis keeps
    // one unit (seconds, or KB/MiB) so labels read consistently.
    function buildScatterTicks(dataArr, unit, chartWidth) {
        const values = dataArr.map(function (point) { return Number(point && point[0]); }).filter(function (value) { return Number.isFinite(value); });
        const upper = values.length ? Math.max.apply(null, values) : 0;
        const niceSteps = [1, 2, 5];
        const pickStep = function (raw, fallback) {
            if (!Number.isFinite(raw) || raw <= 0) return fallback;
            const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
            for (let index = 0; index < niceSteps.length; index++) {
                const candidate = niceSteps[index] * magnitude;
                if (candidate >= raw) return candidate;
            }
            return 10 * magnitude;
        };
        const scale = unit === 'bytes' ? 1024 * 1024 : 1000;
        const atomic = unit === 'bytes' ? 1024 : 1000;
        const plot = Math.max(100, (Number(chartWidth) || 320) - 70);
        const minSlot = 64;
        const maxTicks = Math.max(2, Math.min(7, Math.floor(plot / minSlot)));
        let step = unit === 'bytes' ? Math.max(Math.round(pickStep(upper / maxTicks, atomic) / atomic) * atomic, atomic) : pickStep(upper / maxTicks, 1);
        let max = Math.ceil(upper / step) * step;
        if (max <= 0) max = step;
        const steps = function () { return Math.round(max / step); };
        while (steps() + 1 > maxTicks) { step *= 2; max = Math.ceil(upper / step) * step; }
        while (steps() + 1 < 2) { step = step / 2; max = Math.ceil(upper / step) * step; }
        const tickUnit = unit === 'bytes' ? (max >= scale ? 'mib' : 'kib') : (max >= 1000 ? 'seconds' : 'millis');
        return { min: 0, max: max, interval: step, unit: tickUnit, count: steps() + 1, width: Math.max(40, Math.min(96, Math.floor(plot / Math.max(1, steps() + 1)) - 6)) };
    }

    function xTicksAxisFormatter(unit) {
        if (unit === 'seconds') return formatAxisSeconds;
        if (unit === 'mib') return formatAxisMebibytes;
        if (unit === 'kib') return formatAxisKibibytes;
        if (unit === 'bytes') return formatAxisBytes;
        return formatAxisMillis;
    }

    function drawScatterChart(id, titleText, dataArr, metric, width) {
        const tokens = getTheme();
        const data = Array.isArray(dataArr) ? dataArr : [];
        if (data.length === 0) return showEmptyChart(id, titleText, width, '400px');
        const isMemory = metric === 'memory';
        const axisName = isMemory ? t('memory') : t('time');
        const color = isMemory ? '#64d8cb' : '#8e99f3';
        const formatTip = isMemory ? formatAxisBytes : formatConsumedMillis;
        const chartDom = createChartContainer(id, width, '400px');
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        const chartPixelWidth = chartDom && chartDom.clientWidth ? chartDom.clientWidth : getChartInnerWidth(width);
        const xTicks = buildScatterTicks(data, isMemory ? 'bytes' : 'millis', chartPixelWidth);
        const formatX = xTicksAxisFormatter(xTicks.unit);
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'item',
                formatter: function (params) {
                    const item = params.data || [];
                    return '<b>' + escapeHtml(item[2] || '') + '</b><br/>' + axisName + ': ' + escapeHtml(formatTip(item[0])) + '<br/>' + t('rating') + ': ' + item[1];
                }
            }),
            grid: { left: '3%', right: '8%', bottom: 28, top: 48, containLabel: true },
            xAxis: Object.assign({}, valueAxis(tokens), {
                name: axisName,
                nameLocation: 'middle',
                nameGap: 28,
                nameTextStyle: { color: tokens.muted },
                min: xTicks.min,
                max: xTicks.max,
                interval: xTicks.interval,
                axisLabel: { color: tokens.axis, formatter: formatX, interval: 0, hideOverlap: false, width: xTicks.width },
                splitLine: { show: true, lineStyle: { color: tokens.split, type: 'dashed' } }
            }),
            yAxis: Object.assign({}, valueAxis(tokens), { name: t('rating'), nameTextStyle: { color: tokens.muted } }),
            series: [{
                type: 'scatter',
                symbolSize: 8,
                itemStyle: { color: color, opacity: 0.85 },
                data: data
            }]
        });
    }



    function drawTimeOfDayChart(id, titleText, timeArr, width) {
        const tokens = getTheme();
        const data = Array.isArray(timeArr) ? timeArr : [];
        if (data.every(function (value) { return !Number(value); })) return showEmptyChart(id, titleText, width, '400px');
        const chartDom = createChartContainer(id, width, '400px');
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        const xData = Array.from({ length: 24 }, function (_, i) { return i + ':00'; });
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } }),
            grid: Object.assign({}, chartGrid, { top: 48 }),
            xAxis: Object.assign({}, categoryAxis(tokens), { data: xData }),
            yAxis: Object.assign({}, valueAxis(tokens), { name: t('submissions'), nameTextStyle: { color: tokens.muted } }),
            series: [{ name: t('submissions'), type: 'bar', data: data, itemStyle: { color: '#8e99f3' } }]
        });
    }





    function drawTagBarChart(id, titleText, tagsData, width, view) {
        const tokens = getTheme();
        const allEntries = Object.entries(tagsData || {}).filter(function (entry) { return Number(entry[1]) > 0; }).sort(function (a, b) { return (b[1] - a[1]) || a[0].localeCompare(b[0]); });
        const compact = getEffectiveViewportWidth() < 800;
        const visibleCount = compact ? 8 : 15;
        const showAllRow = buildControlsRow();
        if (view !== 'pie' && allEntries.length > visibleCount) {
            appendShowAllButton(showAllRow, tagsChartShowAll, function () {
                tagsChartShowAll = !tagsChartShowAll;
                userSettings.tagsChartShowAll = tagsChartShowAll;
                saveUserSettings();
                redrawChartCard('tagsChartBar');
            });
        }
        const controls = showAllRow.childNodes.length > 0 ? [showAllRow] : [];
        if (allEntries.length === 0) return showEmptyChart(id, titleText, width, '480px', controls);
        if (view === 'pie') {
            const pieEntries = allEntries.map(function (entry) { return { label: entry[0], value: entry[1] }; });
            drawPieCard(id, titleText, pieEntries, width, '480px', controls);
            return;
        }
        const height = tagsChartShowAll ? expandedCardHeight(allEntries.length) : '480px';
        const chartDom = createChartContainer(id, width, height);
        if (!chartDom) return;
        resetCard(chartDom);
        appendCardControls(chartDom, controls);
        const host = createCardChartHost(chartDom);
        const myChart = initChartOn(host);
        if (!myChart) return;
        const maxSolved = Math.max.apply(null, allEntries.map(function (entry) { return entry[1]; }).concat([1]));
        const zoomEnd = allEntries.length > visibleCount ? (visibleCount / allEntries.length) * 100 : 100;
        const subtext = t('tagsSubtitle', { total: allEntries.length });
        const dataZoom = !tagsChartShowAll && allEntries.length > visibleCount ? [
            {
                type: 'slider',
                yAxisIndex: 0,
                filterMode: 'filter',
                right: compact ? 2 : 6,
                top: 60,
                bottom: 12,
                width: 12,
                start: 0,
                end: zoomEnd,
                zoomLock: true,
                brushSelect: false,
                showDetail: false,
                showDataShadow: false,
                borderColor: tokens.border,
                fillerColor: 'rgba(128,214,255,0.18)',
                handleSize: '100%'
            },
            {
                type: 'inside',
                yAxisIndex: 0,
                filterMode: 'filter',
                start: 0,
                end: zoomEnd,
                zoomLock: false,
                zoomOnMouseWheel: false,
                moveOnMouseWheel: true,
                moveOnMouseMove: true
            }
        ] : [];
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens, subtext),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const first = Array.isArray(params) ? params[0] : params;
                    if (!first) return '';
                    const entry = allEntries.find(function (item) { return item[0] === first.name; }) || allEntries[first.dataIndex];
                    if (!entry) return '';
                    return '<b>' + escapeHtml(entry[0]) + '</b><br/>' + t('tagSolvedCount') + ': ' + entry[1];
                }
            }),
            grid: { left: getLabelColumnWidth('tagsBar', compact) + 12, right: compact ? 44 : 78, top: 54, bottom: 36, containLabel: false },
            dataZoom: dataZoom,
            xAxis: Object.assign({}, valueAxis(tokens, { minInterval: 1 }), { min: 0, max: maxSolved }),
            yAxis: Object.assign({}, categoryAxis(tokens), {
                inverse: true,
                data: allEntries.map(function (entry) { return entry[0]; }),
                axisLabel: { color: tokens.axis, width: getLabelColumnWidth('tagsBar', compact), overflow: 'truncate' }
            }),
            series: [{
                name: t('tagSolvedCount'),
                type: 'bar',
                barMaxWidth: 18,
                label: { show: true, position: 'right', color: tokens.text, fontWeight: 'bold' },
                data: allEntries.map(function (entry, index) {
                    return { value: entry[1], itemStyle: { color: FLAT_COLORS[index % FLAT_COLORS.length] } };
                })
            }]
        });
    }

    function drawTagWeaknessChart(id, titleText, tagData, width, view) {
        const entries = Object.entries(tagData || {}).map(function (pair) {
            const tag = pair[0];
            const raw = pair[1];
            if (raw && typeof raw === 'object') {
                const solved = Number(raw.solved) || 0;
                const tries = Number(raw.tries) || 0;
                const avg = typeof raw.avg === 'number' ? raw.avg : (solved > 0 ? tries / solved : 0);
                return { tag: tag, solved: solved, tries: tries, avg: avg };
            }
            const avg = Number(raw) || 0;
            return { tag: tag, solved: 0, tries: 0, avg: avg };
        }).filter(function (entry) { return entry.avg > 0; });
        const compact = getEffectiveViewportWidth() < 800;
        const visibleCount = compact ? 10 : 15;
        const showAllRow = buildControlsRow();
        const controls = [];
        if (entries.length === 0) return showEmptyChart(id, titleText, width, '480px', controls);
        const countAtLeast = function (min) { return entries.filter(function (entry) { return entry.solved >= min; }).length; };
        const minSolved = countAtLeast(3) >= 5 ? 3 : (countAtLeast(2) >= 5 ? 2 : 1);
        const eligible = entries.filter(function (entry) { return entry.solved >= minSolved; });
        eligible.sort(function (a, b) { return (b.avg - a.avg) || (b.solved - a.solved) || (b.tries - a.tries) || (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0); });
        if (eligible.length === 0) return showEmptyChart(id, titleText, width, '480px', controls);
        const shown = eligible;
        const tokens = getTheme();
        if (view !== 'pie' && shown.length > visibleCount) {
            appendShowAllButton(showAllRow, weaknessChartShowAll, function () {
                weaknessChartShowAll = !weaknessChartShowAll;
                userSettings.weaknessChartShowAll = weaknessChartShowAll;
                saveUserSettings();
                redrawChartCard('weaknessChartBar');
            });
        }
        if (showAllRow.childNodes.length > 0) controls.push(showAllRow);
        const totalTries = eligible.reduce(function (sum, entry) { return sum + entry.tries; }, 0);
        const totalSolved = eligible.reduce(function (sum, entry) { return sum + entry.solved; }, 0);
        const overallAvg = totalSolved > 0 ? totalTries / totalSolved : 0;
        if (view === 'pie') {
            const pieEntries = shown.map(function (entry) {
                return { label: entry.tag, value: Number(entry.avg.toFixed(2)), solved: entry.solved, tries: entry.tries };
            });
            drawPieCard(id, titleText, pieEntries, width, '480px', controls, {
                legendFormatter: function (entry) { return entry.label + ' : ' + Number(entry.value).toFixed(2) + '×'; },
                tooltipFormatter: function (params, entry) {
                    if (!entry) return '';
                    const rows = [
                        '<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(entry.label) + '</div>',
                        t('weaknessAvg') + ': <b>' + Number(entry.value).toFixed(2) + '×</b>',
                        t('weaknessSolved') + ': ' + entry.solved,
                        t('weaknessTries') + ': ' + entry.tries,
                        t('weaknessExtra') + ': ' + Math.max(0, entry.tries - entry.solved)
                    ];
                    if (entry.isOther) rows.push(t('tags') + ': ' + entry.mergedCount);
                    return rows.join('<br/>');
                }
            });
            return;
        }
        const height = weaknessChartShowAll ? expandedCardHeight(shown.length) : '480px';
        const chartDom = createChartContainer(id, width, height);
        if (!chartDom) return;
        resetCard(chartDom);
        appendCardControls(chartDom, controls);
        const host = createCardChartHost(chartDom);
        const myChart = initChartOn(host);
        if (!myChart) return;
        const maxAvg = Math.max.apply(null, shown.map(function (entry) { return entry.avg; }).concat([overallAvg, 1]));
        const axisMax = Math.max(1.2, Math.ceil(maxAvg * 10) / 10);
        const yData = shown.map(function (entry) { return entry.tag; });
        const barData = shown.map(function (entry) { return { value: Number(entry.avg.toFixed(3)), solved: entry.solved, tries: entry.tries }; });
        const xAxisBase = valueAxis(tokens);
        const zoomEnd = shown.length > visibleCount ? (visibleCount / shown.length) * 100 : 100;
        const dataZoom = !weaknessChartShowAll && shown.length > visibleCount ? [
            {
                type: 'slider',
                yAxisIndex: 0,
                filterMode: 'filter',
                right: compact ? 2 : 6,
                top: 60,
                bottom: 12,
                width: 12,
                start: 0,
                end: zoomEnd,
                zoomLock: true,
                brushSelect: false,
                showDetail: false,
                showDataShadow: false,
                borderColor: tokens.border,
                fillerColor: 'rgba(128,214,255,0.18)',
                handleSize: '100%'
            },
            {
                type: 'inside',
                yAxisIndex: 0,
                filterMode: 'filter',
                start: 0,
                end: zoomEnd,
                zoomLock: false,
                zoomOnMouseWheel: false,
                moveOnMouseWheel: true,
                moveOnMouseMove: true
            }
        ] : [];
        myChart.setOption({
            animation: false,
            title: Object.assign({}, getTitleStyle(titleText, tokens), {
                subtext: t('weaknessSubtitle', { shown: shown.length, total: eligible.length, min: minSolved }) + (overallAvg > 0 ? ' · ' + t('weaknessRef', { value: overallAvg.toFixed(2) }) : ''),
                subtextStyle: { color: tokens.muted, fontSize: 11 },
                itemGap: 4
            }),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const first = Array.isArray(params) ? params[0] : params;
                    if (!first) return '';
                    const entry = shown.find(function (item) { return item.tag === first.name; }) || shown[first.dataIndex];
                    if (!entry) return '';
                    return [
                        '<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(entry.tag) + '</div>',
                        t('weaknessAvg') + ': <b>' + entry.avg.toFixed(2) + '×</b>',
                        t('weaknessSolved') + ': ' + entry.solved,
                        t('weaknessTries') + ': ' + entry.tries,
                        t('weaknessExtra') + ': ' + Math.max(0, entry.tries - entry.solved)
                    ].join('<br/>');
                }
            }),
            grid: { left: getLabelColumnWidth('weakness', compact) + 12, right: compact ? 76 : 132, top: 52, bottom: 36, containLabel: false },
            dataZoom: dataZoom,
            xAxis: Object.assign({}, xAxisBase, {
                min: 1,
                max: axisMax,
                axisLabel: Object.assign({}, xAxisBase.axisLabel, { formatter: function (value) { return Number(value).toFixed(1) + '×'; } })
            }),
            yAxis: Object.assign({}, categoryAxis(tokens), {
                inverse: true,
                data: yData,
                axisLabel: { color: tokens.axis, width: getLabelColumnWidth('weakness', compact), overflow: 'truncate' }
            }),
            series: [{
                name: t('weaknessAvg'),
                type: 'bar',
                data: barData,
                barMaxWidth: 18,
                itemStyle: { borderRadius: 0, color: '#ff867c' },
                label: {
                    show: true,
                    position: 'right',
                    fontWeight: 'bold',
                    color: tokens.text,
                    formatter: function (params) {
                        const entry = shown.find(function (item) { return item.tag === params.name; }) || shown[params.dataIndex];
                        if (!entry) return '';
                        const avgText = entry.avg.toFixed(2) + '×';
                        return compact ? avgText : avgText + ' · ' + entry.solved + ' ' + t('weaknessSolvedShort');
                    }
                },
                markLine: overallAvg > 0 ? {
                    silent: true,
                    symbol: 'none',
                    lineStyle: { type: 'dashed', color: tokens.muted },
                    label: { show: false },
                    data: [{ xAxis: overallAvg }]
                } : undefined
            }]
        });
    }

    function drawUnsolvedChart(id, titleText, unsolvedData, width) {
        const tokens = getTheme();
        const entries = Object.entries(unsolvedData || {});
        if (entries.length === 0) return showEmptyChart(id, titleText, width || '100%', '200px');
        const card = createChartContainer(id, width || '100%', 'auto');
        if (!card) return;
        resetCard(card);
        const heading = document.createElement('h4');
        heading.style.cssText = 'font-size: 1.1em; color: ' + tokens.title + '; font-weight: bold; margin: 0 0 0.8em;';
        heading.textContent = titleText;
        const list = document.createElement('div');
        list.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px;';
        entries.forEach(function (entry) {
            const id = entry[0];
            const info = entry[1] || {};
            const url = problemUrl(info.contestId, info.problemIndex);
            const link = document.createElement('a');
            link.href = url || '#';
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = id;
            link.style.cssText = 'text-decoration: none; color: ' + tokens.unsolvedLink + '; background: ' + tokens.unsolvedBg + '; padding: 4px 10px; border-radius: 0; border: 1px solid ' + tokens.unsolvedBorder + '; font-size: 0.85em;';
            link.addEventListener('mouseover', function () { link.style.background = tokens.unsolvedHoverBg; link.style.color = tokens.unsolvedHoverText; });
            link.addEventListener('mouseout', function () { link.style.background = tokens.unsolvedBg; link.style.color = tokens.unsolvedLink; });
            list.appendChild(link);
        });
        card.appendChild(heading);
        card.appendChild(list);
    }

    // --- 周期成长图表 ---
    let growthBuckets = [];

    function getActiveGrowthBuckets() {
        return buildActiveBuckets({
            submissions: currentSubmissions || [],
            sessions: (contestSessions || []).filter(function (session) { return session && !session.isGym; }),
            granularity: growthGranularity,
            nowSeconds: Math.floor(Date.now() / 1000)
        });
    }

    function selectPeriodBucket(bucket) {
        if (!bucket) return;
        if (selectedPeriodKey === bucket.bucketKey) {
            selectedPeriodKey = null;
            timeFilter = null;
        } else {
            selectedPeriodKey = bucket.bucketKey;
            timeFilter = { source: 'click', bucketKey: bucket.bucketKey, label: bucket.label, startSeconds: bucket.startSeconds, endSeconds: bucket.endSeconds };
        }
        selectedSessionId = null;
        renderFilterBanner();
        redrawCurrent().catch(function (err) { console.error(err); });
    }

    function growthTooltipFormatter(buckets, tokens, spec) {
        return function (params) {
            const list = Array.isArray(params) ? params : [params];
            if (!list.length) return '';
            const bucket = buckets[list[0].dataIndex];
            if (!bucket) return '';
            const rows = [];
            rows.push('<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(bucket.label) +
                (bucket.isCurrentPeriod ? ' <span style="color:' + tokens.muted + ';">(' + escapeHtml(t('inProgress')) + ')</span>' : '') + '</div>');
            if (growthSpecHasMetric(spec, 'solved')) {
                rows.push(t('metricSolved') + ': <b>' + bucket.solvedCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.solvedCount, bucket.isCurrentPeriod, true, tokens));
            }
            if (growthSpecHasMetric(spec, 'avg') && growthRatingMetricVisible(spec, 'avg') && bucket.avgProblemRating !== undefined) {
                rows.push(t('metricAvg') + ': <b>' + Number(bucket.avgProblemRating).toFixed(1) + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.avgProblemRating, bucket.isCurrentPeriod, false, tokens));
            }
            if (growthSpecHasMetric(spec, 'max') && growthRatingMetricVisible(spec, 'max') && bucket.maxProblem && Number.isFinite(Number(bucket.maxProblem.rating))) {
                rows.push(t('metricMax') + ': <b>' + bucket.maxProblem.rating + '</b> ' + escapeHtml(bucket.maxProblem.name || '') + deltaHtml(bucket.deltas && bucket.deltas.maxProblemRating, bucket.isCurrentPeriod, false, tokens));
            }
            if (growthSpecHasMetric(spec, 'acRate')) {
                rows.push(t('metricAcRate') + ': <b>' + Number(bucket.acRate).toFixed(1) + '%</b>' + deltaHtml(bucket.deltas && bucket.deltas.acRate, bucket.isCurrentPeriod, false, tokens));
            }
            if (growthSpecHasMetric(spec, 'submissions')) {
                rows.push(t('metricSubmissions') + ': <b>' + bucket.submissionCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.submissionCount, bucket.isCurrentPeriod, true, tokens));
            }
            if (growthSpecHasMetric(spec, 'contests')) {
                rows.push(t('metricContests') + ': <b>' + bucket.contestCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.contestCount, bucket.isCurrentPeriod, true, tokens));
                rows.push(t('modeVp') + ': <b>' + bucket.vpCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.vpCount, bucket.isCurrentPeriod, true, tokens));
            }
            return rows.join('<br/>');
        };
    }

    function drawGrowthChart(spec, titleText, width) {
        const id = spec.id;
        const hasRating = growthSpecHasMetric(spec, 'avg') || growthSpecHasMetric(spec, 'max');
        const hasCount = growthSpecHasMetric(spec, 'solved') || growthSpecHasMetric(spec, 'submissions') || growthSpecHasMetric(spec, 'contests');
        const hasAcRate = growthSpecHasMetric(spec, 'acRate');
        const buckets = getActiveGrowthBuckets();
        growthBuckets = buckets;
        const controls = [buildGrowthControls(spec)];
        if (buckets.length === 0) return showEmptyChart(id, titleText, width, '520px', controls);
        const tokens = getTheme();
        const compact = getEffectiveViewportWidth() < 800;
        const card = createChartContainer(id, width, '520px');
        if (!card) return;
        resetCard(card);
        appendCardControls(card, controls);
        const chartDom = createCardChartHost(card);
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        const labels = buckets.map(function (bucket) { return (bucket.hasGapBefore ? '// ' : '') + bucket.label; });
        const xAxisBase = categoryAxis(tokens);
        const xAxis = Object.assign({}, xAxisBase, {
            data: labels,
            axisLabel: {
                color: tokens.axis,
                interval: buckets.length > 10 ? 'auto' : 0,
                hideOverlap: true,
                fontSize: compact ? 10 : 11
            }
        });
        const yAxes = [];
        const axisIndex = {};
        if (hasRating) {
            axisIndex.rating = yAxes.length;
            yAxes.push(valueAxis(tokens, { name: t('rating'), scale: true, nameTextStyle: { color: tokens.muted } }));
        }
        if (hasCount) {
            axisIndex.count = yAxes.length;
            yAxes.push(valueAxis(tokens, { name: t('count'), min: 0, splitLine: { show: false }, nameTextStyle: { color: tokens.muted } }));
        }
        if (hasAcRate) {
            axisIndex.acRate = yAxes.length;
            yAxes.push(valueAxis(tokens, { name: '%', min: 0, max: 100, position: 'right', offset: 44, splitLine: { show: false }, nameTextStyle: { color: tokens.muted } }));
        }
        const series = [];
        if (growthSpecHasMetric(spec, 'solved')) {
            series.push({
                name: t('metricSolved'),
                type: 'bar',
                yAxisIndex: axisIndex.count,
                stack: 'volume',
                barMaxWidth: 34,
                itemStyle: { color: tokens.accent, opacity: 0.24 },
                data: buckets.map(function (bucket) { return bucket.solvedCount; })
            });
        }
        if (growthSpecHasMetric(spec, 'submissions')) {
            series.push({
                name: t('metricSubmissions'),
                type: 'line',
                yAxisIndex: axisIndex.count,
                lineStyle: { width: 1.5, color: '#90a4ae' },
                itemStyle: { color: '#90a4ae' },
                symbol: 'none',
                data: buckets.map(function (bucket) { return bucket.submissionCount; })
            });
        }
        if (growthSpecHasMetric(spec, 'contests')) {
            series.push({
                name: t('metricContests'),
                type: 'bar',
                yAxisIndex: axisIndex.count,
                stack: 'volume',
                barMaxWidth: 34,
                itemStyle: { color: '#ffb74d', opacity: 0.55 },
                data: buckets.map(function (bucket) { return bucket.contestCount + bucket.vpCount; })
            });
        }
        if (growthSpecHasMetric(spec, 'avg')) {
            series.push({
                name: t('metricAvg'),
                type: 'line',
                yAxisIndex: axisIndex.rating,
                connectNulls: false,
                symbol: 'circle',
                symbolSize: 6,
                lineStyle: { width: 2, color: '#8e99f3' },
                itemStyle: { color: '#8e99f3' },
                data: buckets.map(function (bucket) { return bucket.avgProblemRating !== undefined ? bucket.avgProblemRating : null; })
            });
        }
        if (growthSpecHasMetric(spec, 'max')) {
            series.push({
                name: t('metricMax'),
                type: 'line',
                yAxisIndex: axisIndex.rating,
                connectNulls: false,
                symbol: 'diamond',
                symbolSize: 7,
                lineStyle: { width: 2.4, type: 'dashed', color: '#ff867c' },
                itemStyle: { color: '#ff867c' },
                data: buckets.map(function (bucket) { return bucket.maxProblem && Number.isFinite(Number(bucket.maxProblem.rating)) ? Number(bucket.maxProblem.rating) : null; })
            });
        }
        if (growthSpecHasMetric(spec, 'acRate')) {
            series.push({
                name: t('metricAcRate'),
                type: 'line',
                yAxisIndex: axisIndex.acRate,
                connectNulls: false,
                symbol: 'circle',
                symbolSize: 5,
                lineStyle: { width: 1.8, type: 'dotted', color: '#64d8cb' },
                itemStyle: { color: '#64d8cb' },
                data: buckets.map(function (bucket) { return bucket.acRate; })
            });
        }
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens, t('growthSubtitle', { count: buckets.length })),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: growthTooltipFormatter(buckets, tokens, spec)
            }),
            legend: { top: 28, right: 10, textStyle: { color: tokens.text, fontSize: 11 }, itemWidth: 12, itemHeight: 8, selected: growthLegendSelected(spec) },
            toolbox: {
                right: 10,
                top: 2,
                feature: {
                    brush: {
                        type: ['lineX', 'clear'],
                        title: { lineX: t('brushRect'), clear: t('brushClear') },
                        iconStyle: { borderColor: tokens.muted },
                        emphasis: { iconStyle: { borderColor: tokens.accent } }
                    }
                }
            },
            brush: {
                xAxisIndex: 0,
                brushMode: 'single',
                throttleType: 'debounce',
                throttleDelay: 300,
                brushStyle: { borderColor: tokens.accent, color: tokens.accentSoft }
            },
            grid: { left: '3%', right: hasAcRate ? 58 : 16, top: 72, bottom: '3%', containLabel: true },
            xAxis: xAxis,
            yAxis: yAxes,
            series: series
        });
        myChart.on('legendselectchanged', function (params) {
            if (spec.id !== 'growthRatingChart' || !params || !params.selected) return;
            const next = {
                avg: params.selected[t('metricAvg')] !== false,
                max: params.selected[t('metricMax')] !== false
            };
            if (next.avg === growthRatingMetricVisible(spec, 'avg') && next.max === growthRatingMetricVisible(spec, 'max')) return;
            growthRatingSeries = next;
            userSettings.growthRatingSeries = next;
            saveUserSettings();
            syncGrowthRatingSeriesChips();
        });
        myChart.on('click', function (params) {
            if (!params || params.componentType !== 'series') return;
            selectPeriodBucket(buckets[params.dataIndex]);
        });
        myChart.on('brushSelected', function (params) {
            const batch = params && params.batch && params.batch[0];
            const area = batch && batch.areas && batch.areas[0];
            const range = area && area.coordRange;
            if (!range || range.length < 2) return;
            let startIdx = Math.round(Number(range[0]));
            let endIdx = Math.round(Number(range[1]));
            if (!Number.isFinite(startIdx) || !Number.isFinite(endIdx)) return;
            const lo = Math.max(0, Math.min(buckets.length - 1, Math.min(startIdx, endIdx)));
            const hi = Math.max(0, Math.min(buckets.length - 1, Math.max(startIdx, endIdx)));
            const first = buckets[lo];
            const last = buckets[hi];
            if (!first || !last) return;
            selectedPeriodKey = lo === hi ? first.bucketKey : null;
            timeFilter = {
                source: 'brush',
                bucketKey: selectedPeriodKey,
                label: first.label + ' – ' + last.label,
                startSeconds: first.startSeconds,
                endSeconds: last.endSeconds
            };
            selectedSessionId = null;
            renderFilterBanner();
            redrawCurrent().catch(function (err) { console.error(err); });
        });
    }

    function drawCumulativeChart(id, titleText, width) {
        const buckets = getActiveGrowthBuckets();
        growthBuckets = buckets;
        const seriesData = buildCumulativeSeries(buckets);
        if (seriesData.length === 0) return showEmptyChart(id, titleText, width, '360px');
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width, '360px');
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        const labels = seriesData.map(function (bucket) { return (bucket.hasGapBefore ? '// ' : '') + bucket.label; });
        const xAxisBase = categoryAxis(tokens);
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'line', lineStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const list = Array.isArray(params) ? params : [params];
                    if (!list.length) return '';
                    const bucket = seriesData[list[0].dataIndex];
                    if (!bucket) return '';
                    return '<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(bucket.label) + '</div>' +
                        t('cumulativeTotal') + ': <b>' + bucket.cumulativeSolved + '</b><br/>' + t('periodSolved') + ': ' + bucket.solvedCount;
                }
            }),
            grid: { left: '3%', right: '4%', top: 48, bottom: '3%', containLabel: true },
            xAxis: Object.assign({}, xAxisBase, {
                data: labels,
                axisLabel: { color: tokens.axis, interval: seriesData.length > 10 ? 'auto' : 0, hideOverlap: true, fontSize: 11 }
            }),
            yAxis: valueAxis(tokens, { name: t('cumulativeTotal'), min: 0, nameTextStyle: { color: tokens.muted } }),
            series: [{
                name: t('cumulativeTotal'),
                type: 'line',
                symbol: 'circle',
                symbolSize: 5,
                lineStyle: { width: 2, color: tokens.accent },
                itemStyle: { color: tokens.accent },
                areaStyle: { color: tokens.accent, opacity: 0.12 },
                data: seriesData.map(function (bucket) { return bucket.cumulativeSolved; })
            }]
        });
        myChart.on('click', function (params) {
            if (!params || params.componentType !== 'series') return;
            selectPeriodBucket(buckets[params.dataIndex]);
        });
    }

    function buildSessionReplay(session) {
        const liveKeys = new Set();
        const upsolvedKeys = new Set();
        const live = (session.solvedProblems || []).slice().sort(function (a, b) {
            const ta = validRelativeSeconds(a);
            const tb = validRelativeSeconds(b);
            const va = ta !== null ? ta : Number(a.firstAcTimeSeconds) || 0;
            const vb = tb !== null ? tb : Number(b.firstAcTimeSeconds) || 0;
            return va - vb;
        });
        live.forEach(function (problem) { liveKeys.add(problem.problemKey || ((problem.contestId || session.contestId) + '-' + problem.index)); });
        const upsolved = (session.upsolvedProblems || []).slice().sort(function (a, b) { return (Number(a.firstAcTimeSeconds) || 0) - (Number(b.firstAcTimeSeconds) || 0); });
        upsolved.forEach(function (problem) { upsolvedKeys.add(problem.problemKey || ((problem.contestId || session.contestId) + '-' + problem.index)); });
        const unsolvedMap = new Map();
        (currentSubmissions || []).forEach(function (sub) {
            if (!sub || !sub.problem) return;
            if (Number(sub.problem.contestId) !== Number(session.contestId)) return;
            const subType = sub.author && sub.author.participantType;
            if (subType !== session.participantType) return;
            const subStart = sub.author ? Number(sub.author.startTimeSeconds) : NaN;
            if (Number.isFinite(subStart) && Number.isFinite(Number(session.startTimeSeconds))) {
                if (subStart !== Number(session.startTimeSeconds)) return;
            } else {
                const time = Number(sub.creationTimeSeconds);
                if (!(time >= session.startTimeSeconds && time <= session.startTimeSeconds + session.durationSeconds)) return;
            }
            if (sub.verdict === 'OK' || isPendingVerdict(sub.verdict)) return;
            const key = getProblemKey(sub.problem);
            if (liveKeys.has(key) || upsolvedKeys.has(key)) return;
            let entry = unsolvedMap.get(key);
            if (!entry) {
                entry = { problemKey: key, contestId: sub.problem.contestId, index: sub.problem.index, name: sub.problem.name, rating: sub.problem.rating, wrongCount: 0 };
                unsolvedMap.set(key, entry);
            }
            entry.wrongCount += 1;
        });
        const unsolved = Array.from(unsolvedMap.values()).sort(function (a, b) {
            return (Number(b.rating) || 0) - (Number(a.rating) || 0) || String(a.name || '').localeCompare(String(b.name || ''));
        });
        return { live: live, upsolved: upsolved, unsolved: unsolved };
    }

    function drawContestTrajectoryChart(id, titleText, width) {
        const tokens = getTheme();
        const nonGym = (contestSessions || []).filter(function (session) { return session && !session.isGym && Number(session.startTimeSeconds) > 0; });
        const controls = [buildTrajectoryModeControls()];
        const modeSessions = filterSessionsByMode(nonGym, contestTrajectoryMode);
        if (modeSessions.length === 0) return showEmptyChart(id, titleText, width, '500px', controls);
        const sessionById = new Map();
        nonGym.forEach(function (session) { sessionById.set(session.sessionId, session); });
        const simMap = new Map();
        if (contestTrajectoryMode === 'vp') {
            simulateVpRatings(modeSessions).forEach(function (entry) {
                if (Number.isFinite(Number(entry.simulatedRatingAfter))) simMap.set(entry.sessionId, entry.simulatedRatingAfter);
            });
        } else {
            simulateAllRatings(nonGym).forEach(function (entry) {
                if (Number.isFinite(Number(entry.simulatedRatingAfter))) simMap.set(entry.sessionId, entry.simulatedRatingAfter);
            });
        }
        const showOfficial = contestTrajectoryMode !== 'vp';
        const showSimulated = contestTrajectoryMode !== 'contest';
        const officialPoints = showOfficial ? modeSessions.filter(function (session) { return session.isRatedOfficial && Number.isFinite(Number(session.newRating)); }).map(function (session) {
            return { value: [session.startTimeSeconds * 1000, Number(session.newRating)], sessionId: session.sessionId };
        }) : [];
        const simSessions = contestTrajectoryMode === 'vp' ? modeSessions : nonGym;
        const simulatedPoints = showSimulated ? simSessions.filter(function (session) { return simMap.has(session.sessionId); }).map(function (session) {
            return { value: [session.startTimeSeconds * 1000, Number(simMap.get(session.sessionId))], sessionId: session.sessionId };
        }) : [];
        const perfContest = [];
        const perfVp = [];
        const unrated = [];
        modeSessions.forEach(function (session) {
            const perf = Number(session.estimatedPerf);
            if (!Number.isFinite(perf)) return;
            const point = { value: [session.startTimeSeconds * 1000, perf], sessionId: session.sessionId };
            if (session.participantType === 'VIRTUAL') perfVp.push(point);
            else if (session.isRatedOfficial) perfContest.push(point);
            else unrated.push(point);
        });
        const series = [];
        if (officialPoints.length > 0) {
            series.push({
                name: t('officialRating'),
                type: 'line',
                connectNulls: true,
                symbol: 'circle',
                symbolSize: 6,
                lineStyle: { width: 2, color: '#2da44e' },
                itemStyle: { color: '#2da44e' },
                z: 5,
                data: officialPoints
            });
        }
        if (simulatedPoints.length > 0) {
            series.push({
                name: t('simulatedRating'),
                type: 'line',
                connectNulls: true,
                symbol: 'none',
                lineStyle: { width: 2, type: 'dashed', color: '#ff867c' },
                itemStyle: { color: '#ff867c' },
                z: 4,
                data: simulatedPoints
            });
        }
        if (perfContest.length > 0) {
            series.push({
                name: t('perfContest'),
                type: 'scatter',
                symbol: 'circle',
                symbolSize: 8,
                itemStyle: { color: '#8e99f3', opacity: 0.9 },
                z: 6,
                data: perfContest
            });
        }
        if (perfVp.length > 0) {
            series.push({
                name: t('perfVp'),
                type: 'scatter',
                symbol: 'diamond',
                symbolSize: 9,
                itemStyle: { color: 'transparent', borderColor: '#ff867c', borderWidth: 2 },
                z: 6,
                data: perfVp
            });
        }
        if (unrated.length > 0) {
            series.push({
                name: t('unrated'),
                type: 'scatter',
                symbol: 'emptyCircle',
                symbolSize: 9,
                itemStyle: { color: 'transparent', borderColor: tokens.muted, borderWidth: 2 },
                z: 7,
                data: unrated
            });
        }
        const card = createChartContainer(id, width, '500px');
        if (!card) return;
        resetCard(card);
        appendCardControls(card, controls);
        const chartDom = createCardChartHost(card);
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens, t(contestTrajectoryMode === 'vp' ? 'modeVp' : (contestTrajectoryMode === 'contest' ? 'modeContest' : 'modeAll'))),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'line', lineStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const list = Array.isArray(params) ? params : [params];
                    if (!list.length) return '';
                    const axisValue = Number(list[0].axisValue);
                    let session = null;
                    let bestDistance = Infinity;
                    list.forEach(function (param) {
                        const data = param && param.data;
                        const candidate = data && sessionById.get(data.sessionId);
                        if (!candidate) return;
                        const x = Array.isArray(data.value) ? Number(data.value[0]) : NaN;
                        const distance = Number.isFinite(axisValue) && Number.isFinite(x) ? Math.abs(x - axisValue) : 0;
                        if (distance < bestDistance) {
                            bestDistance = distance;
                            session = candidate;
                        }
                    });
                    if (!session) return '';
                    const rows = [];
                    rows.push('<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(session.contestName || ('Contest ' + session.contestId)) + '</div>');
                    rows.push(escapeHtml(formatDate(session.startTimeSeconds)) + ' · ' + escapeHtml(typeLabel(session.participantType)));
                    if (session.isRatedOfficial && Number.isFinite(Number(session.newRating))) {
                        rows.push(t('officialRating') + ': ' + (Number.isFinite(Number(session.oldRating)) ? session.oldRating + ' → ' : '') + '<b>' + session.newRating + '</b>');
                    } else {
                        rows.push(t('officialRating') + ': ' + escapeHtml(t('unrated')));
                    }
                    if (Number.isFinite(Number(session.estimatedPerf))) {
                        rows.push(t('estimatedPerf') + ': <b>' + session.estimatedPerf + '</b>');
                    }
                    if (simMap.has(session.sessionId)) {
                        rows.push(t('simulatedRating') + ': ' + simMap.get(session.sessionId));
                    }
                    if (Number.isFinite(Number(session.officialRank))) {
                        rows.push('Rank: ' + session.officialRank);
                    }
                    rows.push('<span style="opacity:0.75;">' + escapeHtml(t('sessionReplay')) + '</span>');
                    return rows.join('<br/>');
                }
            }),
            legend: { top: 28, right: 10, textStyle: { color: tokens.text, fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
            grid: { left: '3%', right: '4%', top: 68, bottom: '3%', containLabel: true },
            xAxis: {
                type: 'time',
                axisLine: { lineStyle: { color: tokens.axis } },
                axisLabel: { color: tokens.axis, hideOverlap: true },
                splitLine: { show: false }
            },
            yAxis: valueAxis(tokens, { name: t('rating'), scale: true, nameTextStyle: { color: tokens.muted } }),
            series: series
        });
        myChart.on('click', function (params) {
            const sessionId = params && params.data && params.data.sessionId;
            if (!sessionId) return;
            selectedSessionId = selectedSessionId === sessionId ? null : sessionId;
            selectedPeriodKey = null;
            redrawCurrent().catch(function (err) { console.error(err); });
        });
    }

    function drawContestAbilityChart(id, titleText, width) {
        const controls = buildAbilityControls();
        const buckets = buildContestAbilityBuckets(contestSessions || [], {
            granularity: contestAbilityGranularity,
            mode: contestAbilityMode,
            nowSeconds: Math.floor(Date.now() / 1000)
        });
        if (buckets.length === 0) return showEmptyChart(id, titleText, width, '580px', controls);
        const tokens = getTheme();
        const compact = getEffectiveViewportWidth() < 800;
        const labels = buckets.map(function (bucket) { return (bucket.hasGapBefore ? '// ' : '') + bucket.label; });
        const metric = contestAbilityMetric;
        const tierDefs = [
            { key: '<=1100', label: t('tier1'), color: FLAT_COLORS[0] },
            { key: '1200-1499', label: t('tier2'), color: FLAT_COLORS[1] },
            { key: '1500-1799', label: t('tier3'), color: FLAT_COLORS[2] },
            { key: '>=1800', label: t('tier4'), color: FLAT_COLORS[3] }
        ];
        const yAxes = [];
        const series = [];
        if (metric === 'ratings') {
            yAxes.push(valueAxis(tokens, { name: t('rating'), scale: true, nameTextStyle: { color: tokens.muted } }));
            series.push({
                name: t('maxSolved'),
                type: 'line',
                connectNulls: false,
                symbol: 'circle',
                symbolSize: 6,
                lineStyle: { width: 2, color: '#8e99f3' },
                itemStyle: { color: '#8e99f3' },
                data: buckets.map(function (bucket) { return Number.isFinite(Number(bucket.maxSolvedRating)) ? Number(bucket.maxSolvedRating) : null; })
            });
            series.push({
                name: t('topTwoAvg'),
                type: 'line',
                connectNulls: false,
                symbol: 'diamond',
                symbolSize: 6,
                lineStyle: { width: 2, type: 'dashed', color: '#ff867c' },
                itemStyle: { color: '#ff867c' },
                data: buckets.map(function (bucket) { return Number.isFinite(Number(bucket.top2AvgRating)) ? Number(bucket.top2AvgRating) : null; })
            });
        } else if (metric === 'speed') {
            yAxes.push(valueAxis(tokens, { name: t('minutes'), min: 0, nameTextStyle: { color: tokens.muted } }));
            tierDefs.forEach(function (tier) {
                series.push({
                    name: tier.label,
                    type: 'line',
                    connectNulls: false,
                    symbol: 'circle',
                    symbolSize: 5,
                    lineStyle: { width: 2, color: tier.color },
                    itemStyle: { color: tier.color },
                    data: buckets.map(function (bucket) {
                        const value = bucket.solveTimeByTier ? bucket.solveTimeByTier[tier.key] : undefined;
                        return Number.isFinite(Number(value)) ? Number(value) : null;
                    })
                });
            });
        } else if (metric === 'oneShot') {
            yAxes.push(valueAxis(tokens, { name: '%', min: 0, max: 100, nameTextStyle: { color: tokens.muted } }));
            yAxes.push(valueAxis(tokens, { name: t('avgPenalty'), min: 0, splitLine: { show: false }, nameTextStyle: { color: tokens.muted } }));
            series.push({
                name: t('oneShotRate'),
                type: 'line',
                yAxisIndex: 0,
                connectNulls: false,
                symbol: 'circle',
                symbolSize: 6,
                lineStyle: { width: 2, color: '#64d8cb' },
                itemStyle: { color: '#64d8cb' },
                data: buckets.map(function (bucket) { return Number.isFinite(Number(bucket.oneShotRate)) ? Number(bucket.oneShotRate) : null; })
            });
            series.push({
                name: t('avgPenalty'),
                type: 'bar',
                yAxisIndex: 1,
                barMaxWidth: 28,
                itemStyle: { color: '#ffb74d', opacity: 0.5 },
                data: buckets.map(function (bucket) { return Number.isFinite(Number(bucket.avgPenaltyAttempts)) ? Number(bucket.avgPenaltyAttempts) : null; })
            });
        } else {
            yAxes.push(valueAxis(tokens, { name: t('count'), min: 0, nameTextStyle: { color: tokens.muted } }));
            series.push({
                name: t('liveSolved'),
                type: 'bar',
                stack: 'total',
                barMaxWidth: 38,
                itemStyle: { color: '#64d8cb' },
                data: buckets.map(function (bucket) { return bucket.liveSolvedCount; })
            });
            series.push({
                name: t('upsolvedAfter'),
                type: 'bar',
                stack: 'total',
                barMaxWidth: 38,
                itemStyle: { color: '#ffb74d' },
                data: buckets.map(function (bucket) { return bucket.upsolveCount; })
            });
        }
        const card = createChartContainer(id, width, '580px');
        if (!card) return;
        resetCard(card);
        appendCardControls(card, controls);
        const chartDom = createCardChartHost(card);
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens, t('growthSubtitle', { count: buckets.length })),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: function (params) {
                    const list = Array.isArray(params) ? params : [params];
                    if (!list.length) return '';
                    const bucket = buckets[list[0].dataIndex];
                    if (!bucket) return '';
                    const rows = ['<div style="font-weight:bold;margin-bottom:4px;">' + escapeHtml(bucket.label) + '</div>'];
                    if (metric === 'ratings') {
                        rows.push(t('maxSolved') + ': <b>' + (Number.isFinite(Number(bucket.maxSolvedRating)) ? bucket.maxSolvedRating : '—') + '</b>');
                        rows.push(t('topTwoAvg') + ': <b>' + (Number.isFinite(Number(bucket.top2AvgRating)) ? bucket.top2AvgRating : '—') + '</b>');
                    } else if (metric === 'speed') {
                        tierDefs.forEach(function (tier) {
                            const value = bucket.solveTimeByTier ? bucket.solveTimeByTier[tier.key] : undefined;
                            rows.push(tier.label + ': ' + (Number.isFinite(Number(value)) ? value + ' ' + t('minutes') : '—'));
                        });
                    } else if (metric === 'oneShot') {
                        rows.push(t('oneShotRate') + ': <b>' + (Number.isFinite(Number(bucket.oneShotRate)) ? bucket.oneShotRate + '%' : '—') + '</b>');
                        rows.push(t('avgPenalty') + ': ' + (Number.isFinite(Number(bucket.avgPenaltyAttempts)) ? bucket.avgPenaltyAttempts : '—'));
                    } else {
                        rows.push(t('liveSolved') + ': <b>' + bucket.liveSolvedCount + '</b> · ' + t('upsolvedAfter') + ': ' + bucket.upsolveCount);
                    }
                    rows.push(t('kpiContests') + ': ' + bucket.sessionCount);
                    return rows.join('<br/>');
                }
            }),
            legend: { top: 28, right: 10, textStyle: { color: tokens.text, fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
            grid: { left: '3%', right: metric === 'oneShot' ? 24 : 8, top: 72, bottom: '3%', containLabel: true },
            xAxis: Object.assign({}, categoryAxis(tokens), {
                data: labels,
                axisLabel: { color: tokens.axis, interval: buckets.length > 10 ? 'auto' : 0, hideOverlap: true, fontSize: compact ? 10 : 11 }
            }),
            yAxis: yAxes.length === 1 ? yAxes[0] : yAxes,
            series: series
        });
    }

    function closeGrowthDrawer() {
        selectedPeriodKey = null;
        if (timeFilter && (timeFilter.source === 'click' || timeFilter.source === 'brush')) timeFilter = null;
        renderFilterBanner();
        redrawCurrent().catch(function (err) { console.error(err); });
    }

    function renderGrowthDrawer(panel) {
        if (!panel || !selectedPeriodKey) return;
        const bucket = growthBuckets.find(function (item) { return item.bucketKey === selectedPeriodKey; });
        if (!bucket) return;
        const card = document.createElement('div');
        card.id = 'cf-growth-drawer';
        card.className = 'cf-drawer';
        card.style.width = '100%';
        card.style.marginTop = '0';
        const header = document.createElement('div');
        header.className = 'cf-drawer-header';
        const title = document.createElement('span');
        title.className = 'cf-drawer-title';
        title.textContent = t('periodDetail') + ' · ' + bucket.label + (bucket.isCurrentPeriod ? ' · ' + t('inProgress') : '');
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'cf-close-btn';
        closeBtn.textContent = '×';
        closeBtn.setAttribute('aria-label', t('close'));
        closeBtn.addEventListener('click', closeGrowthDrawer);
        header.appendChild(title);
        header.appendChild(closeBtn);
        card.appendChild(header);
        const meta = document.createElement('div');
        meta.className = 'cf-meta-row';
        const tokens = getTheme();
        const parts = [];
        parts.push(t('metricSolved') + ': <b>' + bucket.solvedCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.solvedCount, bucket.isCurrentPeriod, true, tokens));
        if (bucket.avgProblemRating !== undefined) parts.push(t('metricAvg') + ': <b>' + Number(bucket.avgProblemRating).toFixed(1) + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.avgProblemRating, bucket.isCurrentPeriod, false, tokens));
        if (bucket.maxProblem && Number.isFinite(Number(bucket.maxProblem.rating))) parts.push(t('metricMax') + ': <b>' + bucket.maxProblem.rating + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.maxProblemRating, bucket.isCurrentPeriod, false, tokens));
        parts.push(t('metricAcRate') + ': <b>' + Number(bucket.acRate).toFixed(1) + '%</b>' + deltaHtml(bucket.deltas && bucket.deltas.acRate, bucket.isCurrentPeriod, false, tokens));
        parts.push(t('metricSubmissions') + ': <b>' + bucket.submissionCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.submissionCount, bucket.isCurrentPeriod, true, tokens));
        if (bucket.contestCount) parts.push(t('metricContests') + ': <b>' + bucket.contestCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.contestCount, bucket.isCurrentPeriod, true, tokens));
        if (bucket.vpCount) parts.push(t('modeVp') + ': <b>' + bucket.vpCount + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.vpCount, bucket.isCurrentPeriod, true, tokens));
        meta.innerHTML = parts.map(function (part) { return '<span>' + part + '</span>'; }).join('');
        card.appendChild(meta);
        if (bucket.maxProblem) {
            const hardestLabel = document.createElement('div');
            hardestLabel.className = 'cf-section-label';
            hardestLabel.textContent = t('hardestSolved');
            card.appendChild(hardestLabel);
            const hardestList = document.createElement('div');
            hardestList.className = 'cf-problem-list';
            const weakCount = Number(bucket.maxProblem.wrongAttemptsBeforeAc) || 0;
            hardestList.innerHTML = problemRowHtml(bucket.maxProblem, {
                attemptText: weakCount === 0 ? '1A' : '+' + weakCount,
                attemptOk: weakCount === 0,
                extraText: '<span class="cf-muted">' + escapeHtml(formatDate(bucket.maxProblem.firstAcTimeSeconds)) + '</span>'
            });
            card.appendChild(hardestList);
        }
        const listLabel = document.createElement('div');
        listLabel.className = 'cf-section-label';
        listLabel.textContent = t('solvedProblems') + ' (' + bucket.solvedList.length + ')';
        card.appendChild(listLabel);
        if (bucket.solvedList.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'cf-muted';
            empty.textContent = t('noSolvedInPeriod');
            card.appendChild(empty);
        } else {
            const list = document.createElement('div');
            list.className = 'cf-problem-list';
            list.style.maxHeight = '340px';
            list.style.overflowY = 'auto';
            list.style.paddingRight = '4px';
            list.innerHTML = bucket.solvedList.map(function (problem) {
                const wrong = Number(problem.wrongAttemptsBeforeAc) || 0;
                return problemRowHtml(problem, {
                    attemptText: wrong === 0 ? '1A' : '+' + wrong,
                    attemptOk: wrong === 0,
                    extraText: '<span class="cf-muted">' + escapeHtml(formatDate(problem.firstAcTimeSeconds)) + '</span>'
                });
            }).join('');
            card.appendChild(list);
        }
        panel.appendChild(card);
    }

    function renderSessionDrawer(panel) {
        if (!panel || !selectedSessionId) return;
        const session = (contestSessions || []).find(function (item) { return item.sessionId === selectedSessionId; });
        if (!session) return;
        const card = document.createElement('div');
        card.id = 'cf-session-drawer';
        card.className = 'cf-drawer';
        card.style.width = '100%';
        card.style.marginTop = '0';
        const header = document.createElement('div');
        header.className = 'cf-drawer-header';
        const title = document.createElement('span');
        title.className = 'cf-drawer-title';
        title.textContent = t('sessionReplay') + ' · ' + (session.contestName || ('Contest ' + session.contestId));
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'cf-close-btn';
        closeBtn.textContent = '×';
        closeBtn.setAttribute('aria-label', t('close'));
        closeBtn.addEventListener('click', function () {
            selectedSessionId = null;
            redrawCurrent().catch(function (err) { console.error(err); });
        });
        header.appendChild(title);
        header.appendChild(closeBtn);
        card.appendChild(header);
        const meta = document.createElement('div');
        meta.className = 'cf-meta-row';
        const metaParts = [];
        metaParts.push('<span>' + escapeHtml(formatDate(session.startTimeSeconds)) + '</span>');
        metaParts.push('<span>' + escapeHtml(typeLabel(session.participantType)) + '</span>');
        if (session.isRatedOfficial && Number.isFinite(Number(session.newRating))) {
            metaParts.push('<span>' + escapeHtml(t('officialRating')) + ': ' + (Number.isFinite(Number(session.oldRating)) ? session.oldRating + ' → ' : '') + '<b>' + session.newRating + '</b></span>');
        } else {
            metaParts.push('<span class="cf-badge">' + escapeHtml(t('unrated')) + '</span>');
        }
        if (Number.isFinite(Number(session.estimatedPerf))) {
            metaParts.push('<span>' + escapeHtml(t('estimatedPerf')) + ': <b>' + session.estimatedPerf + '</b></span>');
        }
        if (Number.isFinite(Number(session.officialRank))) {
            metaParts.push('<span>Rank: ' + session.officialRank + '</span>');
        }
        const link = contestUrl(session.contestId);
        if (link) metaParts.push('<a class="cf-problem-link" href="' + link + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(t('contestLink')) + '</a>');
        meta.innerHTML = metaParts.join('');
        card.appendChild(meta);
        const replay = buildSessionReplay(session);
        const buildSection = function (labelKey, problems, rowBuilder) {
            const label = document.createElement('div');
            label.className = 'cf-section-label';
            label.textContent = t(labelKey) + ' (' + problems.length + ')';
            card.appendChild(label);
            if (problems.length === 0) return;
            const list = document.createElement('div');
            list.className = 'cf-problem-list';
            list.innerHTML = problems.map(rowBuilder).join('');
            card.appendChild(list);
        };
        buildSection('liveSolved', replay.live, function (problem) {
            const rel = validRelativeSeconds(problem);
            const timeText = rel !== null ? formatClock(rel) : '—';
            const wrong = Number(problem.wrongAttemptsBeforeAc) || 0;
            return problemRowHtml(problem, {
                extraText: '<span class="cf-muted">' + escapeHtml(timeText) + '</span>',
                attemptText: wrong === 0 ? '1A' : '+' + wrong,
                attemptOk: wrong === 0
            });
        });
        buildSection('upsolvedAfter', replay.upsolved, function (problem) {
            return problemRowHtml(problem, {
                attemptText: t('replayUpsolved'),
                attemptOk: true,
                extraText: '<span class="cf-muted">' + escapeHtml(formatDate(problem.firstAcTimeSeconds)) + '</span>'
            });
        });
        buildSection('unsolvedAttempts', replay.unsolved, function (problem) {
            return problemRowHtml(problem, { attemptText: t('replayLiveWrong', { n: problem.wrongCount }), attemptOk: false });
        });
        if (replay.live.length === 0 && replay.upsolved.length === 0 && replay.unsolved.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'cf-muted';
            empty.style.marginTop = '8px';
            empty.textContent = t('noRecordedSubmissions');
            card.appendChild(empty);
        }
        panel.appendChild(card);
    }

    // --- 时间切片、KPI 与筛选横幅 ---
    let sliceCache = { key: null, analytics: null };

    function resetViewState() {
        timeFilter = null;
        selectedPeriodKey = null;
        selectedSessionId = null;
        sliceCache = { key: null, analytics: null };
    }

    function getFilteredSubmissions() {
        if (!timeFilter || !currentSubmissions) return currentSubmissions || [];
        return filterSubmissionsByRange(currentSubmissions, timeFilter.startSeconds, timeFilter.endSeconds);
    }

    function getDisplayAnalytics() {
        if (!timeFilter) return currentAnalytics;
        const subs = currentSubmissions || [];
        const firstId = subs.length > 0 ? subs[0].id : '';
        const lastId = subs.length > 0 ? subs[subs.length - 1].id : '';
        const key = [timeFilter.startSeconds, timeFilter.endSeconds, subs.length, firstId, lastId].join(':');
        if (sliceCache.key === key && sliceCache.analytics) return sliceCache.analytics;
        const analytics = processSubmissions(getFilteredSubmissions());
        sliceCache = { key: key, analytics: analytics };
        return analytics;
    }

    function getAverageSolvedRating(analytics) {
        const rating = (analytics && analytics.rating) || {};
        let sum = 0;
        let count = 0;
        Object.keys(rating).forEach(function (key) {
            const value = Number(key);
            const n = Number(rating[key]) || 0;
            if (Number.isFinite(value) && n > 0) {
                sum += value * n;
                count += n;
            }
        });
        return count > 0 ? sum / count : 0;
    }

    function renderKpiRow() {
        const row = renderElement('cf-kpi-row');
        if (!row) return;
        row.className = getEffectiveViewportWidth() < 800 ? 'cf-kpi-row cf-kpi-row-compact' : 'cf-kpi-row';
        row.innerHTML = '';
        if (!currentAnalytics || !currentSubmissions) return;
        const stats = currentAnalytics.stats || {};
        const tokens = getTheme();
        const contestCount = (contestSessions || []).filter(function (session) { return session && !session.isGym; }).length;
        const avgRating = getAverageSolvedRating(currentAnalytics);
        const items = [
            { key: 'total', label: t('kpiTotal'), value: stats.totalSubmissions || 0, color: tokens.summaryTotal },
            { key: 'solved', label: t('kpiSolved'), value: stats.solvedProblems || 0, color: tokens.summarySolved },
            { key: 'contests', label: t('kpiContests'), value: contestCount, color: tokens.summaryContests },
            { key: 'highest', label: t('kpiHighest'), value: stats.highestRating || '—', color: tokens.summaryHighest },
            { key: 'average', label: t('kpiAvg'), value: avgRating > 0 ? Math.round(avgRating) : '—', color: tokens.summaryAverage },
            { key: 'acRate', label: t('kpiAcRate'), value: (Number(stats.acRate) || 0).toFixed(1) + '%', color: tokens.summaryAcRate },
            { key: 'streak', label: t('kpiStreak'), value: (stats.maxStreak || 0) + ' ' + t('days'), color: tokens.summaryStreak },
            { key: 'points', label: t('kpiPoints'), value: Math.round(Number(stats.totalPoints) || 0), color: tokens.summaryPoints }
        ];
        items.forEach(function (item) {
            const card = document.createElement('div');
            card.className = 'cf-kpi-card';
            card.setAttribute('data-cf-kpi', item.key);
            card.style.cssText = 'background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; border-left: 4px solid ' + item.color + '; border-radius: 0; padding: 14px 16px; min-width: 0; min-height: 92px; display: flex; flex-direction: column; justify-content: center; gap: 4px; box-sizing: border-box;';
            const label = document.createElement('div');
            label.style.cssText = 'font-size: 0.88em; color: ' + tokens.muted + '; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';
            label.textContent = item.label;
            const value = document.createElement('div');
            value.style.cssText = 'font-size: 1.9em; font-weight: bold; color: ' + item.color + '; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';
            value.textContent = String(item.value);
            card.appendChild(label);
            card.appendChild(value);
            row.appendChild(card);
        });
    }

    function renderFilterBanner() {
        const banner = renderElement('cf-filter-banner');
        if (!banner) return;
        banner.innerHTML = '';
        banner.className = 'cf-filter-banner';
        if (!timeFilter || !currentSubmissions) {
            banner.style.display = 'none';
            return;
        }
        const tokens = getTheme();
        const filtered = getFilteredSubmissions();
        banner.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0 0 12px; padding:6px 10px; border:1px solid ' + tokens.accent + '; border-left:3px solid ' + tokens.accent + '; border-radius:0; background:' + tokens.accentSoft + '; color:' + tokens.text + '; font-size:0.88em; box-sizing:border-box;';
        const text = document.createElement('span');
        text.style.cssText = 'flex:1 1 auto; min-width:0;';
        text.textContent = t('filterBanner', { label: timeFilter.label || '', count: filtered.length });
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'cf-chip-btn';
        reset.textContent = t('filterReset');
        reset.addEventListener('click', function () {
            timeFilter = null;
            selectedPeriodKey = null;
            selectedSessionId = null;
            renderFilterBanner();
            redrawCurrent().catch(function (err) { console.error(err); });
        });
        banner.appendChild(text);
        banner.appendChild(reset);
    }

    // --- Catalog 懒加载与缓存 ---
    function buildProblemsMap(raw) {
        const map = new Map();
        if (!raw || typeof raw !== 'object') return map;
        Object.keys(raw).forEach(function (contestId) {
            const list = Array.isArray(raw[contestId]) ? raw[contestId] : [];
            const out = [];
            list.forEach(function (problem) {
                if (!problem) return;
                const rating = Number(problem.rating);
                if (!Number.isFinite(rating) || rating <= 0) return;
                const cid = Number(problem.contestId);
                out.push({
                    contestId: Number.isFinite(cid) ? cid : Number(contestId),
                    index: problem.index,
                    name: problem.name,
                    rating: rating
                });
            });
            map.set(String(contestId), out);
        });
        return map;
    }

    function buildContestsMap(raw) {
        const map = new Map();
        const add = function (contest) {
            if (!contest) return;
            const id = Number(contest.id);
            if (!Number.isFinite(id)) return;
            const duration = Number(contest.durationSeconds);
            const start = Number(contest.startTimeSeconds);
            map.set(String(id), {
                id: id,
                name: contest.name || ('Contest ' + id),
                durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_DURATION,
                startTimeSeconds: Number.isFinite(start) ? start : 0
            });
        };
        if (Array.isArray(raw)) {
            raw.forEach(add);
        } else if (raw && typeof raw === 'object') {
            Object.keys(raw).forEach(function (key) { add(raw[key]); });
        }
        return map;
    }

    async function fetchProblemset() {
        const response = await fetch('https://codeforces.com/api/problemset.problems');
        if (!response.ok) throw new Error('API Error: ' + response.status);
        const json = await response.json();
        if (!json || json.status !== 'OK' || !json.result || !Array.isArray(json.result.problems)) {
            throw new Error('API Error: ' + (json && json.comment ? json.comment : 'Invalid response'));
        }
        const byContest = {};
        json.result.problems.forEach(function (problem) {
            if (!problem) return;
            const contestId = Number(problem.contestId);
            const rating = Number(problem.rating);
            if (!Number.isFinite(contestId) || !Number.isFinite(rating) || rating <= 0) return;
            const key = String(contestId);
            if (!byContest[key]) byContest[key] = [];
            byContest[key].push({
                contestId: contestId,
                index: problem.index,
                name: problem.name,
                rating: rating
            });
        });
        return byContest;
    }

    async function fetchContestList() {
        const response = await fetch('https://codeforces.com/api/contest.list?gym=false');
        if (!response.ok) throw new Error('API Error: ' + response.status);
        const json = await response.json();
        if (!json || json.status !== 'OK' || !Array.isArray(json.result)) {
            throw new Error('API Error: ' + (json && json.comment ? json.comment : 'Invalid response'));
        }
        const contests = [];
        json.result.forEach(function (contest) {
            if (!contest) return;
            const id = Number(contest.id);
            if (!Number.isFinite(id)) return;
            const duration = Number(contest.durationSeconds);
            const start = Number(contest.startTimeSeconds);
            contests.push({
                id: id,
                name: contest.name || ('Contest ' + id),
                durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_DURATION,
                startTimeSeconds: Number.isFinite(start) ? start : 0
            });
        });
        return contests;
    }

    async function ensureCatalogData(force) {
        if (catalogState.loaded && !force) return catalogState;
        if (catalogPromise) return catalogPromise;
        const promise = (async function () {
            catalogState.loading = true;
            catalogState.error = null;
            try {
                let cachedProblems = null;
                let cachedContests = null;
                try { cachedProblems = await getDataset('problemset'); } catch (err) { console.warn('Failed to read problemset cache', err); }
                try { cachedContests = await getDataset('contestList'); } catch (err) { console.warn('Failed to read contest cache', err); }
                const now = Date.now();
                const isFresh = function (record) {
                    return !!(record && record.value && (now - Number(record.updatedAt || 0) < CATALOG_TTL_MS));
                };
                let problemsValue = (!force && isFresh(cachedProblems)) ? cachedProblems.value : null;
                let contestsValue = (!force && isFresh(cachedContests)) ? cachedContests.value : null;
                let fetchedProblems = false;
                let fetchedContests = false;
                try {
                    const tasks = [];
                    if (!problemsValue) {
                        tasks.push(fetchProblemset().then(function (value) { problemsValue = value; fetchedProblems = true; }));
                    }
                    if (!contestsValue) {
                        tasks.push(fetchContestList().then(function (value) { contestsValue = value; fetchedContests = true; }));
                    }
                    if (tasks.length > 0) await Promise.all(tasks);
                } catch (fetchErr) {
                    if (!problemsValue && cachedProblems && cachedProblems.value) problemsValue = cachedProblems.value;
                    if (!contestsValue && cachedContests && cachedContests.value) contestsValue = cachedContests.value;
                    if (!problemsValue || !contestsValue) throw fetchErr;
                    console.warn('Using stale contest catalog after fetch failure', fetchErr);
                }
                catalogState.problemsByContest = buildProblemsMap(problemsValue);
                catalogState.contestsById = buildContestsMap(contestsValue);
                catalogState.loaded = true;
                if (fetchedProblems) {
                    try { await putDataset('problemset', problemsValue); } catch (err) { console.warn('Failed to cache problemset', err); }
                }
                if (fetchedContests) {
                    try { await putDataset('contestList', contestsValue); } catch (err) { console.warn('Failed to cache contest list', err); }
                }
                return catalogState;
            } catch (err) {
                catalogState.error = err;
                throw err;
            } finally {
                catalogState.loading = false;
            }
        })();
        catalogPromise = promise;
        try {
            return await promise;
        } finally {
            if (catalogPromise === promise) catalogPromise = null;
        }
    }

    function rebuildContestSessions() {
        contestSessions = buildContestSessions({
            submissions: currentSubmissions || [],
            ratings: currentRatings || [],
            contestsById: catalogState.contestsById || new Map(),
            problemsByContest: catalogState.problemsByContest || new Map(),
            defaultDurationSeconds: DEFAULT_DURATION
        });
    }

    // --- Widget 渲染编排 ---
    function drawSpec(spec, analytics, options) {
        if (!spec) return;
        const params = spec.kind === 'unsolved'
            ? { n: Object.keys((analytics && analytics.unsolved) || {}).length }
            : (spec.settingsParams || {});
        const title = getSpecTitle(spec, params);
        const raw = analytics ? analytics[spec.dataKey] : undefined;
        const data = spec.localizeKeys ? localizeData(raw) : raw;
        const width = getWidgetWidth(spec);
        switch (spec.kind) {
            case 'growth':
                drawGrowthChart(spec, title, width);
                break;
            case 'cumulative':
                drawCumulativeChart(spec.id, title, width);
                break;
            case 'contestTrajectory':
                drawContestTrajectoryChart(spec.id, title, width);
                break;
            case 'contestAbility':
                drawContestAbilityChart(spec.id, title, width);
                break;
            case 'rating':
                drawRatingChart(spec, analytics, width);
                break;
            case 'tagsBar':
                drawTagBarChart(spec.id, title, data, width, spec.view);
                break;
            case 'langStats':
                drawLangStatsChart(spec.id, title, analytics ? analytics.lang : {}, analytics ? analytics.langDifficulty : {}, width);
                break;
            case 'categorical':
                drawCategoricalChart(spec, analytics, width);
                break;
            case 'scatter':
                drawScatterChart(spec.id, title, data, spec.metric || 'time', width);
                break;
            case 'timeOfDay':
                drawTimeOfDayChart(spec.id, title, data, width);
                break;
            case 'weakness':
                drawTagWeaknessChart(spec.id, title, data, width, spec.view);
                break;
            case 'unsolved':
                drawUnsolvedChart(spec.id, title, data, width);
                break;
            default:
                console.warn('Unknown chart kind:', spec.kind);
        }
    }

    function appendCatalogError(panel) {
        const tokens = getTheme();
        const box = document.createElement('div');
        box.className = 'cf-catalog-error';
        box.style.cssText = 'width:100%; box-sizing:border-box; display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0 0 10px; padding:8px 12px; border:1px solid ' + tokens.border + '; border-left:3px solid #f85149; border-radius:0; background:' + tokens.card + '; color:' + tokens.text + '; font-size:0.88em;';
        const text = document.createElement('span');
        text.style.cssText = 'flex:1 1 auto; min-width:0;';
        text.textContent = t('catalogError');
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'cf-chip-btn';
        retry.textContent = t('retry');
        retry.addEventListener('click', function () {
            catalogState.error = null;
            ensureCatalogData(true).then(function () {
                rebuildContestSessions();
                return renderDashboard({ progress: false });
            }).catch(function (err) {
                console.error('Failed to reload contest catalog', err);
                catalogState.error = err;
                renderDashboard({ progress: false, skipCatalogEnsure: true }).catch(function (renderErr) { console.error(renderErr); });
            });
        });
        box.appendChild(text);
        box.appendChild(retry);
        panel.appendChild(box);
    }

    function layoutNeedsCatalog() {
        return getLayoutSpecs().some(function (spec) {
            return spec.kind === 'contestAbility' || spec.kind === 'contestTrajectory';
        });
    }

    async function renderDashboard(options) {
        const opts = options || {};
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        const requestedScroll = opts.scrollY === undefined || opts.scrollY === null ? NaN : Number(opts.scrollY);
        const scrollY = !opts.exporting ? (Number.isFinite(requestedScroll) ? requestedScroll : window.scrollY) : null;
        let preserve = !!opts.preservePlaceholders;
        const needsCatalog = layoutNeedsCatalog();
        try {
            if (needsCatalog && !catalogState.loaded && !opts.exporting && !opts.skipCatalogEnsure) {
                dashboard.innerHTML = '';
                const loadingText = document.createElement('div');
                loadingText.className = 'cf-muted';
                loadingText.style.cssText = 'width:100%; padding:18px 0; text-align:center;';
                loadingText.textContent = t('catalogLoading');
                dashboard.appendChild(loadingText);
                if (opts.progress) updateProgress(t('catalogLoading'), 0);
                try {
                    await ensureCatalogData();
                } catch (err) {
                    catalogState.error = err;
                    console.warn('Failed to load contest catalog', err);
                }
                rebuildContestSessions();
                preserve = false;
            }
            if (!preserve) {
                disposeCharts(dashboard);
                dashboard.innerHTML = '';
            }
            if (needsCatalog && catalogState.error && !opts.exporting) appendCatalogError(dashboard);
            renderKpiRow();
            renderFilterBanner();
            growthBuckets = getActiveGrowthBuckets();
            const analytics = getDisplayAnalytics();
            const specs = getLayoutSpecs();
            for (let i = 0; i < specs.length; i += 1) {
                drawSpec(specs[i], analytics, opts);
                if (opts.progress) updateProgress(t('loadingDraw'), 1);
                if (opts.progress || opts.exporting) await yieldToUI();
            }
            if (opts.progress) cleanupPlaceholders(dashboard);
            equalizeWidgetRowHeights();
            if (layoutEditing && !opts.exporting && !opts.progress) syncCardEditBars();
            if (!opts.exporting && selectedPeriodKey) renderGrowthDrawer(dashboard);
            if (!opts.exporting && selectedSessionId) renderSessionDrawer(dashboard);
        } catch (err) {
            console.error('Failed to render dashboard', err);
            if (opts.exporting) throw err;
            dashboard.innerHTML = '';
            const msg = document.createElement('div');
            msg.className = 'cf-muted';
            msg.style.cssText = 'width:100%; padding:18px 0;';
            msg.textContent = t('fetchError');
            dashboard.appendChild(msg);
        } finally {
            if (scrollY !== null) restoreScrollPosition(scrollY);
        }
    }

    async function redrawCurrent(options) {
        const opts = options || {};
        const requestedScroll = opts.scrollY === undefined || opts.scrollY === null ? NaN : Number(opts.scrollY);
        const scrollY = !opts.exporting ? (Number.isFinite(requestedScroll) ? requestedScroll : window.scrollY) : null;
        try {
            initDashboardContainer();
            const wrapper = document.getElementById('cf-analytics-wrapper');
            if (wrapper) applyWrapperTheme(wrapper);
            if (!currentAnalytics || !currentSubmissions) return;
            lastRenderedData = currentAnalytics;
            rebuildContestSessions();
            renderKpiRow();
            renderFilterBanner();
            await renderDashboard(Object.assign({ progress: false }, opts, { scrollY: scrollY }));
        } catch (err) {
            console.error('Failed to redraw dashboard', err);
        } finally {
            if (scrollY !== null) restoreScrollPosition(scrollY);
        }
    }

    // --- 数据获取与本地缓存 ---
    async function fetchAllStatus(handle) {
        const response = await fetch('https://codeforces.com/api/user.status?handle=' + encodeURIComponent(handle));
        if (!response.ok) throw new Error('API Error: ' + response.status);
        const json = await response.json();
        if (!json || json.status !== 'OK' || !Array.isArray(json.result)) {
            throw new Error('API Error: ' + (json && json.comment ? json.comment : 'Invalid response'));
        }
        return json.result;
    }

    async function fetchStatusPage(handle, from, count) {
        const url = 'https://codeforces.com/api/user.status?handle=' + encodeURIComponent(handle) + '&from=' + from + '&count=' + count;
        const response = await fetch(url);
        if (!response.ok) throw new Error('API Error: ' + response.status);
        const json = await response.json();
        if (!json || json.status !== 'OK' || !Array.isArray(json.result)) {
            throw new Error('API Error: ' + (json && json.comment ? json.comment : 'Invalid response'));
        }
        return json.result;
    }

    async function fetchRatings(handle) {
        const response = await fetch('https://codeforces.com/api/user.rating?handle=' + encodeURIComponent(handle));
        if (!response.ok) throw new Error('API Error: ' + response.status);
        const json = await response.json();
        if (!json || json.status !== 'OK' || !Array.isArray(json.result)) {
            throw new Error('API Error: ' + (json && json.comment ? json.comment : 'Invalid response'));
        }
        return normalizeRatings(json.result);
    }

    async function saveCache(handle, submissions, analytics) {
        try {
            await putProfile({
                handle: handle,
                submissions: submissions,
                analytics: analytics,
                latestId: latestSubmissionId(submissions),
                ratings: currentRatings || []
            });
        } catch (err) {
            console.warn('Failed to save profile cache', err);
        }
    }

    function renderErrorState(message, onRetry) {
        const tokens = getTheme();
        initDashboardContainer();
        disposeCharts();
        currentAnalytics = null;
        currentSubmissions = null;
        currentRatings = [];
        contestSessions = [];
        lastRenderedData = null;
        setControlsDisabled(true);
        const kpiRow = document.getElementById('cf-kpi-row');
        if (kpiRow) kpiRow.innerHTML = '';
        renderFilterBanner();
        clearDashboard();
        const panel = getDashboardEl();
        if (!panel) return;
        const card = document.createElement('div');
        card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound';
        card.style.cssText = 'width: 100%; padding: 1.5em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + '; text-align: center;';
        const text = document.createElement('div');
        text.style.cssText = 'margin-bottom: 12px; font-size: 1em;';
        text.textContent = message;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = t('retry');
        button.style.cssText = 'padding: 5px 15px; cursor: pointer; border-radius: 0; border: 1px solid ' + tokens.loadingAccent + '; background: ' + tokens.loadingAccent + '; color: ' + tokens.loadingCard + '; font-weight: bold;';
        button.addEventListener('click', function () {
            if (typeof onRetry === 'function') onRetry();
        });
        card.appendChild(text);
        card.appendChild(button);
        panel.appendChild(card);
    }

    async function fetchAllAndRender(generation) {
        showPlaceholders();
        beginProgress(2 + getLayoutSpecs().length, t('loadingFetch'));
        updateProgress(t('loadingFetch'), 1);
        try {
            const results = await Promise.all([
                fetchAllStatus(currentHandle),
                fetchRatings(currentHandle).catch(function (err) {
                    console.warn('Failed to load ratings', err);
                    return [];
                })
            ]);
            if (generation !== loadGeneration) return;
            const rawSubmissions = results[0];
            const ratings = results[1];
            updateProgress(t('loadingProcess'), 1);
            const submissions = normalizeSubmissions(rawSubmissions);
            const analytics = processSubmissions(submissions);
            currentSubmissions = submissions;
            currentAnalytics = analytics;
            currentRatings = normalizeRatings(ratings);
            lastRenderedData = analytics;
            resetViewState();
            rebuildContestSessions();
            await renderDashboard({ progress: true, preservePlaceholders: true });
            if (generation !== loadGeneration) return;
            await saveCache(currentHandle, submissions, analytics);
            updateProgress(t('loadingComplete'), 0);
            endProgress();
        } catch (err) {
            console.error('Failed to load CF Data:', err);
            if (generation !== loadGeneration) return;
            endProgress();
            renderErrorState(t('fetchError'), function () { loadInitial(); });
        }
    }

    async function checkForUpdates(cached, generation) {
        const handle = currentHandle;
        beginProgress(1, t('cachedLoaded') + ' · ' + t('checking'));
        try {
            const results = await Promise.all([
                fetchStatusPage(handle, 1, INCREMENTAL_PAGE_SIZE),
                fetchRatings(handle).then(function (ratings) {
                    return { ok: true, ratings: ratings };
                }).catch(function (err) {
                    console.warn('Failed to load ratings', err);
                    return { ok: false, ratings: null };
                })
            ]);
            if (generation !== loadGeneration) return;
            const page = results[0];
            const ratingsResult = results[1];
            const normalizedPage = normalizeSubmissions(page);
            const cachedLatest = cached.latestId !== undefined && cached.latestId !== null ? Number(cached.latestId) : null;
            const pageLatest = latestSubmissionId(normalizedPage);
            let changed = pageLatest !== cachedLatest;
            if (!changed && normalizedPage.length === 0 && cached.submissions.length > 0) changed = true;
            if (!changed) {
                const cachedById = new Map();
                const cachedByKey = new Map();
                cached.submissions.forEach(function (sub) {
                    if (sub.id !== undefined && sub.id !== null) cachedById.set(String(sub.id), sub);
                    cachedByKey.set(submissionKey(sub), sub);
                });
                changed = normalizedPage.some(function (sub) {
                    const old = (sub.id !== undefined && sub.id !== null && cachedById.get(String(sub.id))) || cachedByKey.get(submissionKey(sub));
                    return !old || !isSameSubmission(sub, old);
                });
            }
            const cachedRatings = normalizeRatings(cached.ratings || []);
            const ratingsChanged = ratingsResult.ok && JSON.stringify(ratingsResult.ratings) !== JSON.stringify(cachedRatings);
            if (!changed && !ratingsChanged) {
                if (ratingsResult.ok) currentRatings = ratingsResult.ratings;
                updateProgress(t('upToDate'), 1);
                progressActive = false;
                setControlsDisabled(false);
                if (progressHideTimer) clearTimeout(progressHideTimer);
                progressHideTimer = setTimeout(endProgress, 1500);
                return;
            }
            await fetchIncrementalAndRender(cached, handle, generation, page, ratingsResult);
        } catch (err) {
            console.error('Failed to check CF updates:', err);
            if (generation !== loadGeneration) return;
            endProgress();
            flashStatus(t('refreshFailed'), true);
        }
    }

    async function fetchIncrementalAndRender(cached, handle, generation, firstPage, ratingsResult) {
        showPlaceholders();
        beginProgress(2 + getLayoutSpecs().length, t('loadingFetch'));
        updateProgress(t('loadingFetch'), 1);
        try {
            const cachedLatest = cached.latestId !== undefined && cached.latestId !== null ? Number(cached.latestId) : null;
            const incoming = [];
            let anchorFound = false;
            let page = firstPage || null;
            let from = 1;
            for (let pageIndex = 0; pageIndex < MAX_INCREMENTAL_PAGES; pageIndex += 1) {
                if (!page) page = await fetchStatusPage(handle, from, INCREMENTAL_PAGE_SIZE);
                if (generation !== loadGeneration) return;
                incoming.push(...page);
                if (cachedLatest !== null && page.some(function (item) { return Number(item.id) === cachedLatest; })) {
                    anchorFound = true;
                    break;
                }
                if (page.length < INCREMENTAL_PAGE_SIZE) {
                    anchorFound = true;
                    break;
                }
                from += INCREMENTAL_PAGE_SIZE;
                page = null;
            }
            if (incoming.length === 0 && cached.submissions.length > 0) anchorFound = false;
            let merged;
            if (anchorFound) {
                merged = mergeSubmissions(cached.submissions, normalizeSubmissions(incoming));
            } else {
                const fullRaw = await fetchAllStatus(handle);
                if (generation !== loadGeneration) return;
                merged = normalizeSubmissions(fullRaw);
            }
            let nextRatings = normalizeRatings(cached.ratings || currentRatings || []);
            if (ratingsResult && ratingsResult.ok) nextRatings = ratingsResult.ratings;
            updateProgress(t('loadingProcess'), 1);
            const analytics = processSubmissions(merged);
            currentSubmissions = merged;
            currentAnalytics = analytics;
            currentRatings = nextRatings;
            lastRenderedData = analytics;
            sliceCache = { key: null, analytics: null };
            rebuildContestSessions();
            if (selectedSessionId && !contestSessions.some(function (session) { return session.sessionId === selectedSessionId; })) {
                selectedSessionId = null;
            }
            await renderDashboard({ progress: true, preservePlaceholders: true });
            if (generation !== loadGeneration) return;
            await saveCache(handle, merged, analytics);
            updateProgress(t('loadingComplete'), 0);
            endProgress();
        } catch (err) {
            console.error('Failed to refresh CF Data:', err);
            if (generation !== loadGeneration) return;
            endProgress();
            currentSubmissions = cached.submissions;
            currentAnalytics = cached.analytics;
            currentRatings = normalizeRatings(cached.ratings || []);
            lastRenderedData = cached.analytics;
            sliceCache = { key: null, analytics: null };
            rebuildContestSessions();
            redrawCurrent().catch(function (renderErr) { console.error(renderErr); });
            flashStatus(t('refreshFailed'), true);
        }
    }

    async function loadInitial() {
        const handle = currentHandle;
        const generation = ++loadGeneration;
        const cached = await getProfile(handle).catch(function (err) {
            console.warn('Failed to read profile cache', err);
            return null;
        });
        if (generation !== loadGeneration) return;
        if (cached && cached.analytics && Array.isArray(cached.submissions)) {
            initDashboardContainer();
            let cachedAnalytics = cached.analytics;
            const cachedRatings = normalizeRatings(cached.ratings || []);
            currentSubmissions = cached.submissions;
            currentRatings = cachedRatings;
            resetViewState();
            if (!cachedAnalytics.tagStats || cachedAnalytics.analyticsVersion !== ANALYTICS_VERSION) {
                cachedAnalytics = processSubmissions(cached.submissions);
                currentAnalytics = cachedAnalytics;
                await saveCache(handle, cached.submissions, cachedAnalytics);
                if (generation !== loadGeneration) return;
            }
            const cacheEntry = {
                handle: cached.handle,
                submissions: cached.submissions,
                analytics: cachedAnalytics,
                latestId: cached.latestId,
                ratings: cachedRatings
            };
            currentAnalytics = cachedAnalytics;
            lastRenderedData = cachedAnalytics;
            rebuildContestSessions();
            await redrawCurrent();
            if (generation !== loadGeneration) return;
            await checkForUpdates(cacheEntry, generation);
        } else {
            await fetchAllAndRender(generation);
        }
    }

    // --- 主入口 ---
    async function init() {
        await initializeSettings();
        const pathname = window.location.pathname;
        let handle = pathname.substring(pathname.lastIndexOf('/') + 1);
        try {
            handle = decodeURIComponent(handle);
        } catch (e) {
            // Keep the raw path segment when it is not valid URI encoding.
        }
        if (!handle) return;
        currentHandle = handle;
        await loadInitial();
    }

    if (globalThis.__CF_WIDGET_GALLERY__) {
        const buildAllWidgetLayout = function () {
            return chartCatalog.map(function (spec) { return { id: spec.id, width: spec.defaultWidth }; });
        };
        const buildDefaultWidgetLayout = function () {
            return chartCatalog.defaultWidgetLayout.map(function (entry) { return { id: entry.id, width: entry.width }; });
        };
        globalThis.CFWidgetGallery = {
            widgetCount: chartCatalog.length,
            mount: async function (data) {
                await initializeSettings();
                const sample = data && typeof data === 'object' ? data : {};
                currentHandle = sample.handle || 'gallery';
                currentSubmissions = normalizeSubmissions(sample.submissions || []);
                currentAnalytics = processSubmissions(currentSubmissions);
                currentRatings = normalizeRatings(sample.ratings || []);
                catalogState.problemsByContest = buildProblemsMap(sample.problemsByContest || {});
                catalogState.contestsById = buildContestsMap(sample.contests || []);
                catalogState.loaded = true;
                catalogState.loading = false;
                catalogState.error = null;
                lastRenderedData = null;
                resetViewState();
                widgetLayout = buildAllWidgetLayout();
                persistWidgetLayout();
                rebuildContestSessions();
                await redrawCurrent();
                return currentAnalytics;
            },
            showAll: async function () {
                widgetLayout = buildAllWidgetLayout();
                persistWidgetLayout();
                await redrawCurrent();
            },
            resetLayout: async function () {
                widgetLayout = buildDefaultWidgetLayout();
                persistWidgetLayout();
                await redrawCurrent();
            }
        };
        return;
    }

    if (darkModeQuery) {
        if (typeof darkModeQuery.addEventListener === 'function') {
            darkModeQuery.addEventListener('change', handleSystemThemeChange);
        } else if (typeof darkModeQuery.addListener === 'function') {
            darkModeQuery.addListener(handleSystemThemeChange);
        }
    }

    init();
})();
