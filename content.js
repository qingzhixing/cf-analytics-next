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
// 刚加载过的档案在 2 分钟内重复打开时不再打一次 API，避免翻页/刷新把 CF 的 call limit 打满。
const PROFILE_TTL_MS = 2 * 60 * 1000;
    const darkModeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    // --- 国际化 (i18n) 配置 ---
    const i18n = globalThis.CFI18n;
    const growthRatingSeriesApi = globalThis.CFGrowthRatingSeries;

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

    function copyLayoutEntry(entry) {
        const out = { id: entry.id, width: entry.width };
        ['x', 'y', 'w', 'h'].forEach(function (key) {
            if (typeof entry[key] === 'number' && Number.isFinite(entry[key])) out[key] = Math.round(entry[key]);
        });
        return out;
    }

    function normalizeSettings(raw) {
        const source = raw && typeof raw === 'object' ? Object.assign({}, raw) : {};
        source.language = normalizeLanguage(source.language);
        if (source.theme !== 'light' && source.theme !== 'dark') source.theme = 'auto';
        source.growthGranularity = GRANULARITY_OPTIONS.indexOf(source.growthGranularity) !== -1 ? source.growthGranularity : 'month';
        source.contestAbilityMode = CONTEST_MODE_OPTIONS.indexOf(source.contestAbilityMode) !== -1 ? source.contestAbilityMode : 'all';
        source.contestAbilityGranularity = GRANULARITY_OPTIONS.indexOf(source.contestAbilityGranularity) !== -1 ? source.contestAbilityGranularity : 'month';
        source.contestAbilityMetric = ABILITY_METRIC_OPTIONS.indexOf(source.contestAbilityMetric) !== -1 ? source.contestAbilityMetric : 'ratings';
        source.contestTrajectoryMode = CONTEST_MODE_OPTIONS.indexOf(source.contestTrajectoryMode) !== -1 ? source.contestTrajectoryMode : 'all';
        source.growthRatingSeries = normalizeGrowthRatingSeries(source.growthRatingSeries);
        const normalizedLayout = chartCatalog.normalizeWidgetLayout(source.widgetLayout);
        source.widgetLayout = normalizedLayout
            ? normalizedLayout.map(copyLayoutEntry)
            : chartCatalog.defaultWidgetLayout.filter(function (entry) {
                const legacyFlag = LEGACY_WIDGET_FLAGS[entry.id];
                return !legacyFlag || source[legacyFlag] !== false;
            }).map(copyLayoutEntry);
        return source;
    }

    const chartInstances = [];
    // --- 图表生命周期 (CFChartLifecycle) ---
    const chartLifecycle = globalThis.CFChartLifecycle;
    const layoutGrid = globalThis.CFLayoutGrid;
    const layoutEditorApi = globalThis.CFLayoutEditor;
    const exportStageApi = globalThis.CFExportStage;
    const chartRegistry = chartLifecycle.createChartRegistry({ scopeOf: function () { return renderStage; } });
    let settingsSnapshot = '{}';
    let settingsSubscribed = false;
    let userSettings = {};
    let widgetLayout = [];
    let layoutEditing = false;
    let layoutEditSnapshot = null;
    let lastRenderedData = null;
    let currentAnalytics = null;
    let currentSubmissions = null;
    let currentHandle = '';
    let currentRatings = [];
    let contestSessions = [];
    let growthGranularity = 'month';
    let growthRatingSeries = { avg: true, max: true };
    let contestAbilityMode = 'all';
    let contestAbilityGranularity = 'month';
    let contestAbilityMetric = 'ratings';
    let contestTrajectoryMode = 'all';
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
        // Layout edits stay in memory until the user confirms them.
        if (!layoutEditing) widgetLayout = userSettings.widgetLayout.map(copyLayoutEntry);
        growthGranularity = userSettings.growthGranularity;
        growthRatingSeries = normalizeGrowthRatingSeries(userSettings.growthRatingSeries);
        userSettings.growthRatingSeries = growthRatingSeries;
        contestAbilityMode = userSettings.contestAbilityMode;
        contestAbilityGranularity = userSettings.contestAbilityGranularity;
        contestAbilityMetric = userSettings.contestAbilityMetric;
        contestTrajectoryMode = userSettings.contestTrajectoryMode;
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
            closeDataExportModal();
            if (document.getElementById('cf-library-modal')) closeLibraryModal();
            closeSettingsModal();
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

    // --- 布局编辑 (CFLayoutEditor) ---
    const layoutEditor = layoutEditorApi.createLayoutEditor({
        document: document,
        translate: t,
        getDashboard: getDashboardEl,
        isEditing: function () { return layoutEditing; },
        getWidgetLayout: function () { return widgetLayout; },
        layoutEntryIndex: layoutEntryIndex,
        getSpec: function (id) { return chartCatalog.byId[id]; },
        removeWidget: removeWidget,
    });

    function getEffectiveViewportWidth() {
        return exportViewportWidth || window.innerWidth;
    }

    function layoutEntryIndex(id) {
        for (let i = 0; i < widgetLayout.length; i += 1) {
            if (widgetLayout[i].id === id) return i;
        }
        return -1;
    }

    function persistWidgetLayout(force) {
        if (layoutEditing && !force) return;
        userSettings.widgetLayout = widgetLayout.map(copyLayoutEntry);
        saveUserSettings();
    }

    // 保序重力：把内存里的布局条目向上补齐，但保留原本在上的卡片对下方卡片的阻挡。
    function settleStoredLayout(fixedIds) {
        if (!layoutGrid.settleOrderedNodes) return;
        const settled = layoutGrid.settleOrderedNodes(widgetLayout, { fixedIds: fixedIds || [] });
        if (!settled.length) return;
        const nextYById = new Map();
        settled.forEach(function (item) { nextYById.set(item.id, item.y); });
        widgetLayout = widgetLayout.map(function (entry) {
            if (!nextYById.has(entry.id)) return entry;
            const nextY = nextYById.get(entry.id);
            if (entry.y === nextY) return entry;
            return Object.assign({}, entry, { y: nextY });
        });
    }

    function getLayoutSpecs() {
        const entries = widgetLayout.map(function (entry) {
            const spec = chartCatalog.byId[entry.id];
            if (!spec) return null;
            // 旧版本保存下来的行高可能不在预设档位上；统一吸附到最近预设，
            // 让窗口初始高度与拖动吸附档位一致。
            let height = entry.h;
            if (height !== undefined && height !== null && Number.isFinite(Number(height))) {
                const minimum = layoutGrid.minSizeFor(spec);
                height = Math.max(minimum.h, layoutGrid.snapHeightRows(Number(height), minimum.h));
            }
            return { id: entry.id, width: entry.width, x: entry.x, y: entry.y, w: entry.w, h: height, spec: spec };
        }).filter(Boolean);
        return layoutGrid.materialize(entries, {
            heightFor: function (spec) { return getPlaceholderHeight(spec); }
        }).map(function (item) {
            return Object.assign({}, item.spec, {
                widthKey: item.widthKey,
                width: item.width,
                x: item.x,
                y: item.y,
                w: item.w,
                h: item.h,
                autoPosition: item.autoPosition
            });
        });
    }

    function getLayoutNode(spec) {
        const minimum = layoutGrid.minSizeFor(spec);
        const node = { id: spec.id, w: spec.w, h: spec.h, minW: minimum.w, minH: minimum.h };
        if (Number.isFinite(spec.x) && Number.isFinite(spec.y)) {
            node.x = spec.x;
            node.y = spec.y;
        } else {
            node.autoPosition = true;
        }
        return node;
    }

    // --- GridStack 仪表盘布局 ---
    function getDashboardGrid(dashboard) {
        return dashboard && dashboard.gridstack ? dashboard.gridstack : null;
    }

    function destroyDashboardGrid(dashboard) {
        const grid = getDashboardGrid(dashboard);
        if (!grid) return;
        try { grid.destroy(false); } catch (err) { console.error('Failed to destroy grid', err); }
    }

    function destroyGridInScope(scope) {
        if (!scope || typeof scope.querySelectorAll !== 'function') return;
        scope.querySelectorAll('.grid-stack').forEach(function (el) { destroyDashboardGrid(el); });
    }

    function ensureDashboardGrid(dashboard, editing) {
        if (!dashboard) return null;
        const existing = getDashboardGrid(dashboard);
        if (existing) {
            existing.setStatic(!editing);
            return existing;
        }
        if (!globalThis.GridStack) return null;
        dashboard.classList.add('cf-widget-grid', 'grid-stack');
        dashboard.removeAttribute('style');
        const grid = globalThis.GridStack.init(layoutGrid.buildGridOptions(editing), dashboard);
        if (grid && typeof grid.on === 'function') {
            grid.on('dragstart', handleGridDragStart);
            grid.on('dragstop', handleGridCommit);
            grid.on('resizestart', hideLayoutSplitters);
            grid.on('resize', handleGridResize);
            grid.on('resizestop', handleGridResizeStop);
        }
        return grid;
    }

    function setGridPackingMode(grid, mode) {
        if (!grid || !grid.engine) return;
        grid.engine._mode = mode;
        if (grid.opts) grid.opts.mode = mode;
    }

    let gridDragCollisionSnapshot = null;

    function suspendGridCollisions(grid) {
        if (!grid || !grid.engine || gridDragCollisionSnapshot || typeof grid.engine.collideAll !== 'function') return;
        gridDragCollisionSnapshot = { engine: grid.engine, collideAll: grid.engine.collideAll };
        grid.engine.collideAll = function () { return []; };
    }

    function restoreGridCollisions() {
        const snapshot = gridDragCollisionSnapshot;
        gridDragCollisionSnapshot = null;
        if (!snapshot || !snapshot.engine) return;
        snapshot.engine.collideAll = snapshot.collideAll;
    }

    function copyGhostCanvases(source, clone) {
        const from = source.querySelectorAll('canvas');
        const to = clone.querySelectorAll('canvas');
        for (let i = 0; i < from.length && i < to.length; i += 1) {
            try {
                to[i].width = from[i].width;
                to[i].height = from[i].height;
                const ctx = to[i].getContext('2d');
                if (ctx) ctx.drawImage(from[i], 0, 0);
            } catch (err) {
                // A canvas snapshot is cosmetic; dragging must keep working without it.
            }
        }
    }

    function clearDragOriginGhost() {
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        dashboard.querySelectorAll('.cf-drag-origin').forEach(function (node) { node.remove(); });
    }

    function createDragOriginGhost(grid, item) {
        clearDragOriginGhost();
        if (!grid || !grid.el || !item || !grid.el.contains(item)) return null;
        const rect = item.getBoundingClientRect();
        const gridRect = grid.el.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        let ghost;
        try {
            ghost = item.cloneNode(true);
        } catch (err) {
            return null;
        }
        ghost.classList.remove('ui-draggable', 'ui-draggable-dragging', 'ui-resizable');
        ghost.classList.add('cf-drag-origin');
        ghost.removeAttribute('id');
        ghost.removeAttribute('data-cf-widget-id');
        ghost.querySelectorAll('[id]').forEach(function (node) { node.removeAttribute('id'); });
        ghost.querySelectorAll('[data-cf-widget-id]').forEach(function (node) { node.removeAttribute('data-cf-widget-id'); });
        ghost.style.position = 'absolute';
        ghost.style.margin = '0';
        ghost.style.transform = 'none';
        ghost.style.left = Math.round(rect.left - gridRect.left - (grid.el.clientLeft || 0)) + 'px';
        ghost.style.top = Math.round(rect.top - gridRect.top - (grid.el.clientTop || 0)) + 'px';
        ghost.style.width = Math.round(rect.width) + 'px';
        ghost.style.height = Math.round(rect.height) + 'px';
        ghost.style.pointerEvents = 'none';
        ghost.style.zIndex = '1';
        copyGhostCanvases(item, ghost);
        grid.el.appendChild(ghost);
        return ghost;
    }

    function handleGridDragStart(event, el) {
        hideLayoutSplitters();
        const dashboard = getDashboardEl();
        const grid = getDashboardGrid(dashboard);
        // Keep other cards still while dragging; the layout packs once on drop.
        setGridPackingMode(grid, 'float');
        suspendGridCollisions(grid);
        const eventTarget = event && event.target && event.target.closest ? event.target.closest('.grid-stack-item') : null;
        const item = (el && el.closest ? el.closest('.grid-stack-item') : null) || eventTarget || (dashboard ? dashboard.querySelector('.ui-draggable-dragging') : null);
        if (grid && item) createDragOriginGhost(grid, item);
    }

    let liveResizeFrame = null;
    let liveResizeTargets = [];
    let layoutSplitterDrag = null;
    let layoutSplitterResizeBound = false;

    // 拖动中只重算当前卡片里的图表，避免整页几十张图每帧一起 resize。
    function scheduleLiveChartResize(target) {
        if (target && liveResizeTargets.indexOf(target) === -1) liveResizeTargets.push(target);
        if (liveResizeFrame !== null) return;
        liveResizeFrame = requestAnimationFrame(function () {
            liveResizeFrame = null;
            const targets = liveResizeTargets;
            liveResizeTargets = [];
            if (targets.length && typeof chartRegistry.resizeScope === 'function') {
                targets.forEach(function (scope) { chartRegistry.resizeScope(scope); });
            } else {
                chartRegistry.resizeAll();
            }
        });
    }

    // 拖动任意边缘/四角时实时吸附到预设列宽或行高，不显示任何预设标签。
    // 西/北侧手柄吸附后要保持另一侧边缘在原位，因此用本次拖拽的 _orig 计算 x/y。
    function handleGridResize(event, el) {
        const node = el && el.gridstackNode ? el.gridstackNode : null;
        const dashboard = getDashboardEl();
        const grid = node && node.grid ? node.grid : getDashboardGrid(dashboard);
        if (!node || !grid || typeof grid.update !== 'function') return;
        const spec = chartCatalog.byId[String(node.id)];
        const minimum = layoutGrid.minSizeFor(spec);
        const dir = event && event.resizeDir ? String(event.resizeDir) : '';
        const affectsWidth = dir.indexOf('e') !== -1 || dir.indexOf('w') !== -1;
        const affectsHeight = dir.indexOf('n') !== -1 || dir.indexOf('s') !== -1;
        if (!affectsWidth && !affectsHeight) return;
        scheduleLiveChartResize(el);
        const next = {};
        let changed = false;
        if (affectsWidth) {
            const snappedWidth = layoutGrid.snapWidthColumns(node.w, minimum.w);
            if (snappedWidth !== node.w) {
                next.w = snappedWidth;
                changed = true;
            }
        }
        if (affectsHeight) {
            const snappedHeight = layoutGrid.snapHeightRows(node.h, minimum.h);
            if (snappedHeight !== node.h) {
                next.h = snappedHeight;
                changed = true;
            }
        }
        if (!changed) return;
        const origin = node._orig || node;
        if (dir.indexOf('w') !== -1 && next.w !== undefined && Number.isFinite(origin.x) && Number.isFinite(origin.w)) {
            next.x = Math.max(0, Math.round(origin.x + origin.w - next.w));
        }
        if (dir.indexOf('n') !== -1 && next.h !== undefined && Number.isFinite(origin.y) && Number.isFinite(origin.h)) {
            next.y = Math.max(0, Math.round(origin.y + origin.h - next.h));
        }
        grid.update(node.el || el, next);
    }

    function settleGridLayout(grid, fixedIds) {
        if (!grid || !grid.engine || !Array.isArray(grid.engine.nodes) || !layoutGrid.settleOrderedNodes) return;
        const nodesById = new Map();
        grid.engine.nodes.forEach(function (node) {
            if (node && node.id) nodesById.set(String(node.id), node);
        });
        const settled = layoutGrid.settleOrderedNodes(grid.engine.nodes, { fixedIds: fixedIds || [] });
        settled.forEach(function (item) {
            const node = nodesById.get(item.id);
            if (!node || node.y === item.y || typeof grid.update !== 'function') return;
            grid.update(node.el || node, { y: item.y });
        });
    }

    function commitGridLayout(fixedIds) {
        const dashboard = getDashboardEl();
        const grid = getDashboardGrid(dashboard);
        if (!grid) return;
        settleGridLayout(grid, fixedIds || []);
        persistLayoutFromGrid(grid);
        chartRegistry.resizeAll();
        renderLayoutSplitters();
    }

    function gridWidgetIdFromEvent(event, el) {
        let node = el && el.gridstackNode ? el.gridstackNode : null;
        if (!node && event && event.target && event.target.gridstackNode) node = event.target.gridstackNode;
        return node && node.id !== undefined && node.id !== null ? String(node.id) : '';
    }

    function handleGridCommit(event, el) {
        const grid = getDashboardGrid(getDashboardEl());
        const fixedId = gridWidgetIdFromEvent(event, el);
        if (event && event.type === 'dragstop') {
            clearDragOriginGhost();
            restoreGridCollisions();
            if (grid && typeof grid.mode === 'function') {
                // Pack once on drop so cards do not reflow on every drag step.
                grid.mode('list');
                grid.mode('float');
            }
        }
        setGridPackingMode(grid, 'float');
        commitGridLayout(fixedId ? [fixedId] : []);
    }

    function handleGridResizeStop(event, el) {
        if (liveResizeFrame !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(liveResizeFrame);
            liveResizeFrame = null;
        }
        liveResizeTargets = [];
        handleGridCommit(event, el);
        const node = el && el.gridstackNode ? el.gridstackNode : null;
        if (!node || !node.id) return;
        const widgetId = String(node.id);
        // GridStack 在 resizestop 回调返回后还会清理拖拽样式；重绘会移除旧卡节点，
        // 因此推迟到当前事件循环结束，否则会触发 element.classList 读取空引用。
        setTimeout(function () {
            if (!currentAnalytics || !currentSubmissions || progressActive) return;
            const dashboard = getDashboardEl();
            if (!dashboard) return;
            const cards = dashboard.querySelectorAll('[data-cf-widget-id]');
            let exists = false;
            for (let i = 0; i < cards.length; i += 1) {
                if (cards[i].getAttribute('data-cf-widget-id') === widgetId) { exists = true; break; }
            }
            if (!exists) return;
            // 轴标签列宽与可见行数依赖实际图表尺寸，缩放后需要按新宽高重绘这张卡。
            redrawChartCard(widgetId);
        }, 0);
    }

    function getNoticesEl() {
        return renderStage ? null : document.getElementById('cf-dashboard-notices');
    }

    function getDrawersEl() {
        return renderStage ? null : document.getElementById('cf-dashboard-drawers');
    }

    function persistLayoutFromGrid(grid) {
        if (!grid || !grid.engine || !Array.isArray(grid.engine.nodes)) return;
        const nodesById = new Map();
        grid.engine.nodes.forEach(function (node) {
            if (node && node.id) nodesById.set(String(node.id), node);
        });
        let changed = false;
        widgetLayout = widgetLayout.map(function (entry) {
            const node = nodesById.get(entry.id);
            if (!node) return entry;
            const next = Object.assign({}, entry);
            ['x', 'y', 'w', 'h'].forEach(function (key) {
                const value = Number(node[key]);
                if (Number.isFinite(value)) next[key] = Math.round(value);
            });
            const widthKey = layoutGrid.columnsToWidthKey(node.w);
            if (widthKey) next.width = widthKey;
            if (JSON.stringify(next) !== JSON.stringify(entry)) changed = true;
            return next;
        });
        if (changed) persistWidgetLayout();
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
        if (spec.kind === 'contestTrajectory') return '520px';
        if (spec.kind === 'cumulative') return '360px';
        if (spec.kind === 'contestAbility') return '560px';
        if (spec.kind === 'categorical') return '400px';
        if (spec.kind === 'weakness' || spec.kind === 'tagsBar') return '480px';
        if (spec.kind === 'unsolved') return '200px';
        return '400px';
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
        chartRegistry.resizeAll();
        if (resizeBreakpointTimer) clearTimeout(resizeBreakpointTimer);
        resizeBreakpointTimer = setTimeout(function () {
            resizeBreakpointTimer = null;
            if (exportViewportWidth !== null) return;
            if (layoutEditing) syncCardEditBars();
            chartRegistry.resizeAll();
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
            '#cf-analytics-wrapper .cf-widget-grid:not(.grid-stack) { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; width: 100%; }',
            '#cf-analytics-wrapper .cf-widget-grid.grid-stack { display: block; width: 100%; position: relative; }',
            '#cf-analytics-wrapper .cf-layout-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 12px; }',
            '#cf-analytics-wrapper .cf-card-edit-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; margin: 0 0 8px; }',
            '#cf-analytics-wrapper .cf-drag-handle { cursor: move; padding: 2px 6px; border: 1px solid var(--cf-border); border-radius: 0; user-select: none; line-height: 1.2; }',
            '#cf-analytics-wrapper .cf-card-dragging { opacity: 0.55; outline: 1px dashed var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-drag-origin { position: absolute; opacity: 0.45; outline: 1px dashed var(--cf-accent); outline-offset: -1px; pointer-events: none; z-index: 1; }',
            '#cf-analytics-wrapper .cf-drag-origin .cf-card-edit-bar, #cf-analytics-wrapper .cf-drag-origin .ui-resizable-handle { visibility: hidden; }',
            '#cf-analytics-wrapper .cf-layout-editing [data-cf-widget-id] { outline: 1px dashed var(--cf-border); outline-offset: -1px; }',
            '#cf-analytics-wrapper .cf-dashboard-notices { margin: 0 0 10px; }',
            '#cf-analytics-wrapper .cf-dashboard-notices:empty, #cf-analytics-wrapper .cf-dashboard-drawers:empty { display: none; }',
            '#cf-analytics-wrapper .cf-dashboard-drawers { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }',
            '#cf-analytics-wrapper .grid-stack-item > .grid-stack-item-content.cf-widget-card { border-radius: 0; }',
            '#cf-analytics-wrapper .cf-layout-editing .grid-stack-item-content.cf-widget-card { cursor: move; }',
            '#cf-analytics-wrapper .grid-stack-static .ui-resizable-handle { display: none !important; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-handle { background-image: none; background-color: transparent; border: 0; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-handle::after { content: ""; position: absolute; background: var(--cf-accent); opacity: 0.55; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-handle:hover::after { opacity: 1; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-n, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-s { left: 50%; right: auto; width: 36px; height: 12px; margin-left: -18px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-n::after, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-s::after { left: 6px; top: 5px; width: 24px; height: 2px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-e, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-w { top: 50%; bottom: auto; width: 12px; height: 36px; margin-top: -18px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-e::after, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-w::after { left: 5px; top: 6px; width: 2px; height: 24px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-ne, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-nw, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-se, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-sw { width: 18px; height: 18px; background-image: none; transform: none; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-ne::after, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-nw::after, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-se::after, #cf-analytics-wrapper .grid-stack-item > .ui-resizable-sw::after { width: 7px; height: 7px; background: transparent; border: 0 solid var(--cf-accent); opacity: 0.7; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-nw::after { left: 4px; top: 4px; border-left-width: 2px; border-top-width: 2px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-ne::after { right: 4px; top: 4px; border-right-width: 2px; border-top-width: 2px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-sw::after { left: 4px; bottom: 4px; border-left-width: 2px; border-bottom-width: 2px; }',
            '#cf-analytics-wrapper .grid-stack-item > .ui-resizable-se::after { right: 4px; bottom: 4px; border-right-width: 2px; border-bottom-width: 2px; }',
            '#cf-analytics-wrapper .cf-split-layer { position: absolute; inset: 0; z-index: 4; pointer-events: none; }',
            '#cf-analytics-wrapper .cf-splitter { position: absolute; pointer-events: auto; touch-action: none; background: transparent; }',
            '#cf-analytics-wrapper .cf-splitter::after { content: ""; position: absolute; background: var(--cf-accent); opacity: 0.22; transition: opacity 0.12s; }',
            '#cf-analytics-wrapper .cf-splitter-x { cursor: col-resize; }',
            '#cf-analytics-wrapper .cf-splitter-x::after { left: 50%; top: 6px; bottom: 6px; width: 2px; transform: translateX(-50%); }',
            '#cf-analytics-wrapper .cf-splitter-y { cursor: row-resize; }',
            '#cf-analytics-wrapper .cf-splitter-y::after { top: 50%; left: 6px; right: 6px; height: 2px; transform: translateY(-50%); }',
            '#cf-analytics-wrapper .cf-splitter:hover::after, #cf-analytics-wrapper .cf-splitter.cf-splitter-active::after { opacity: 0.9; }',
            '#cf-analytics-wrapper .cf-split-layer.cf-split-dragging .cf-splitter:not(.cf-splitter-active) { visibility: hidden; }',
            '#cf-analytics-wrapper .grid-stack-placeholder > .placeholder-content { background: var(--cf-accent-soft); border: 1px dashed var(--cf-accent); opacity: 1; }',
            '#cf-analytics-wrapper .grid-stack > .grid-stack-item[data-cf-placeholder="true"] > .grid-stack-item-content { border-style: dashed; }',
            '#cf-analytics-wrapper.cf-export-mode .cf-layout-toolbar, #cf-analytics-wrapper.cf-export-mode .cf-card-edit-bar, #cf-analytics-wrapper.cf-export-mode .cf-filter-banner, #cf-analytics-wrapper.cf-export-mode .cf-controls-row, #cf-analytics-wrapper.cf-export-mode .cf-split-layer { display: none !important; }',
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
            '#cf-analytics-wrapper .cf-card-hide-btn { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; margin-left: auto; padding: 0; border-color: transparent; background: transparent; color: var(--cf-muted); font-size: 1.15em; line-height: 1; }',
            '#cf-analytics-wrapper .cf-card-hide-btn:hover { border-color: var(--cf-border); color: var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-spinner { display: block; width: 32px; height: 32px; animation: cf-spin 1s linear infinite; }',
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

    function setLayoutEditing(enabled, options) {
        const opts = options || {};
        if (enabled && layoutEditing) return;
        if (enabled) layoutEditSnapshot = widgetLayout.map(copyLayoutEntry);
        const wasEditing = layoutEditing;
        if (!enabled && wasEditing) {
            const dashboard = getDashboardEl();
            const grid = getDashboardGrid(dashboard);
            if (grid) persistLayoutFromGrid(grid);
            const snapshot = layoutEditSnapshot;
            layoutEditSnapshot = null;
            layoutEditing = false;
            if (opts.cancel) {
                if (snapshot) widgetLayout = snapshot.map(copyLayoutEntry);
            } else {
                persistWidgetLayout(true);
            }
        } else {
            layoutEditing = !!enabled;
        }
        const wrapper = document.getElementById('cf-analytics-wrapper');
        if (wrapper) wrapper.classList.toggle('cf-layout-editing', layoutEditing);
        const btn = document.getElementById('cf-edit-btn');
        if (btn) btn.textContent = t(layoutEditing ? 'btnDoneEditing' : 'btnEditLayout');
        renderLayoutToolbar();
        const dashboard = getDashboardEl();
        const grid = getDashboardGrid(dashboard);
        const hasDashboard = !!(currentAnalytics && currentSubmissions && !progressActive);
        if (layoutEditing) {
            if (grid && hasDashboard) {
                syncCardEditBars();
                grid.setStatic(false);
                chartRegistry.resizeAll();
                return;
            }
            if (hasDashboard) {
                redrawCurrent().catch(function (err) { console.error(err); });
            } else {
                syncCardEditBars();
            }
            return;
        }
        if (opts.cancel) {
            if (hasDashboard) {
                redrawCurrent().catch(function (err) { console.error(err); });
            } else {
                syncCardEditBars();
            }
            return;
        }
        if (grid && hasDashboard) {
            grid.setStatic(true);
            syncCardEditBars();
            chartRegistry.resizeAll();
            return;
        }
        if (hasDashboard) {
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
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.id = 'cf-layout-cancel';
        cancelBtn.className = 'cf-chip-btn';
        cancelBtn.textContent = t('layoutCancel');
        cancelBtn.addEventListener('click', function () { setLayoutEditing(false, { cancel: true }); });
        toolbar.appendChild(cancelBtn);
    }

    // --- 控件库弹窗（CFLibraryModal） ---
    const previewOptions = globalThis.CFWidgetPreviews.createPreviewOptions({
        translate: t,
        pieColors: pieColors,
        growthSpecHasMetric: growthSpecHasMetric,
        getRatingColor: getRatingColor,
    });
    function buildWidgetPreviewOption(spec, tokens) { return previewOptions.buildWidgetPreviewOption(spec, tokens); }
    const libraryModal = globalThis.CFLibraryModal.createLibraryModal({
        translate: t,
        getTheme: getTheme,
        getChartCatalog: function () { return chartCatalog; },
        isOnDashboard: function (id) { return layoutEntryIndex(id) !== -1; },
        getSpecTitle: getSpecTitle,
        addWidget: addWidgetToLayout,
        createPreviewOptions: function () { return previewOptions; },
    });
    function closeLibraryModal() { libraryModal.close(); }
    function openLibraryModal() { libraryModal.open(); }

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
        settleStoredLayout();
        persistWidgetLayout();
        refreshLayoutAfterChange();
    }

    function resetLayout() {
        widgetLayout = chartCatalog.defaultWidgetLayout.map(copyLayoutEntry);
        persistWidgetLayout();
        refreshLayoutAfterChange();
    }

    function appendCardEditBar(card, spec) {
        layoutEditor.appendCardEditBar(card, spec);
    }

    function syncCardEditBars() {
        layoutEditor.syncCardEditBars();
        renderLayoutSplitters();
    }

    function collectGridCardEntries(dashboard) {
        const entries = [];
        if (!dashboard || typeof dashboard.querySelectorAll !== 'function') return entries;
        const items = dashboard.querySelectorAll('.grid-stack-item');
        for (let i = 0; i < items.length; i += 1) {
            const item = items[i];
            const node = item && item.gridstackNode ? item.gridstackNode : null;
            if (!node || !node.id) continue;
            if (item.classList && item.classList.contains('grid-stack-placeholder')) continue;
            const card = item.querySelector('.grid-stack-item-content[data-cf-widget-id]');
            if (!card) continue;
            if (card.getAttribute('data-cf-placeholder') === 'true') continue;
            const spec = chartCatalog.byId[String(node.id)];
            if (!spec) continue;
            if (!Number.isFinite(node.x) || !Number.isFinite(node.y) || !Number.isFinite(node.w) || !Number.isFinite(node.h)) continue;
            const rect = card.getBoundingClientRect ? card.getBoundingClientRect() : null;
            if (!rect || rect.width <= 0 || rect.height <= 0) continue;
            entries.push({ id: String(node.id), node: node, card: card, item: item, spec: spec, rect: rect, min: layoutGrid.minSizeFor(spec) });
        }
        return entries;
    }

    function findGridCardEntry(dashboard, id) {
        const entries = collectGridCardEntries(dashboard);
        const target = String(id);
        for (let i = 0; i < entries.length; i += 1) {
            if (entries[i].id === target) return entries[i];
        }
        return null;
    }

    function layoutSplitterGroups(dashboard) {
        const entries = collectGridCardEntries(dashboard);
        const buckets = new Map();
        for (let i = 0; i < entries.length; i += 1) {
            for (let j = i + 1; j < entries.length; j += 1) {
                const a = entries[i];
                const b = entries[j];
                let left = null;
                let right = null;
                if (a.node.x + a.node.w === b.node.x) { left = a; right = b; }
                else if (b.node.x + b.node.w === a.node.x) { left = b; right = a; }
                if (left && right) {
                    const top = Math.max(left.rect.top, right.rect.top);
                    const bottom = Math.min(left.rect.bottom, right.rect.bottom);
                    if (bottom - top < 24) continue;
                    const boundary = left.node.x + left.node.w;
                    const key = 'x:' + boundary;
                    if (!buckets.has(key)) buckets.set(key, { axis: 'x', boundary: boundary, edges: [] });
                    buckets.get(key).edges.push({ first: left, second: right });
                    continue;
                }
                let topEntry = null;
                let bottomEntry = null;
                if (a.node.y + a.node.h === b.node.y) { topEntry = a; bottomEntry = b; }
                else if (b.node.y + b.node.h === a.node.y) { topEntry = b; bottomEntry = a; }
                if (topEntry && bottomEntry) {
                    const leftEdge = Math.max(topEntry.rect.left, bottomEntry.rect.left);
                    const rightEdge = Math.min(topEntry.rect.right, bottomEntry.rect.right);
                    if (rightEdge - leftEdge < 24) continue;
                    const boundary = topEntry.node.y + topEntry.node.h;
                    const key = 'y:' + boundary;
                    if (!buckets.has(key)) buckets.set(key, { axis: 'y', boundary: boundary, edges: [] });
                    buckets.get(key).edges.push({ first: topEntry, second: bottomEntry });
                }
            }
        }
        const groups = [];
        buckets.forEach(function (bucket) {
            const adjacency = new Map();
            bucket.edges.forEach(function (edge) {
                [edge.first.id, edge.second.id].forEach(function (id) {
                    if (!adjacency.has(id)) adjacency.set(id, []);
                    adjacency.get(id).push(edge);
                });
            });
            const seen = new Set();
            bucket.edges.forEach(function (startEdge) {
                if (seen.has(startEdge)) return;
                const queue = [startEdge];
                seen.add(startEdge);
                const firstMap = new Map();
                const secondMap = new Map();
                while (queue.length) {
                    const edge = queue.shift();
                    firstMap.set(edge.first.id, edge.first);
                    secondMap.set(edge.second.id, edge.second);
                    [edge.first.id, edge.second.id].forEach(function (id) {
                        (adjacency.get(id) || []).forEach(function (next) {
                            if (seen.has(next)) return;
                            seen.add(next);
                            queue.push(next);
                        });
                    });
                }
                const sortEntries = function (map) {
                    return Array.from(map.values()).sort(function (a, b) {
                        return a.node.y - b.node.y || a.node.x - b.node.x || a.id.localeCompare(b.id);
                    });
                };
                const first = sortEntries(firstMap);
                const second = sortEntries(secondMap);
                let minDelta = 0;
                let maxDelta = 0;
                if (bucket.axis === 'x') {
                    let initialized = false;
                    first.forEach(function (entry) {
                        const low = entry.min.w - entry.node.w;
                        minDelta = initialized ? Math.max(minDelta, low) : low;
                        initialized = true;
                    });
                    second.forEach(function (entry, index) {
                        const high = entry.node.w - entry.min.w;
                        maxDelta = index === 0 ? high : Math.min(maxDelta, high);
                    });
                } else {
                    let initialized = false;
                    first.forEach(function (entry) {
                        const low = entry.min.h - entry.node.h;
                        minDelta = initialized ? Math.max(minDelta, low) : low;
                        initialized = true;
                    });
                    second.forEach(function (entry, index) {
                        const high = entry.node.h - entry.min.h;
                        maxDelta = index === 0 ? high : Math.min(maxDelta, high);
                    });
                }
                if (maxDelta < minDelta) return;
                groups.push({
                    axis: bucket.axis,
                    first: first,
                    second: second,
                    firstIds: first.map(function (entry) { return entry.id; }),
                    secondIds: second.map(function (entry) { return entry.id; }),
                    minDelta: minDelta,
                    maxDelta: maxDelta
                });
            });
        });
        return groups;
    }

    function unionEntryRects(entries) {
        if (!entries || !entries.length) return null;
        let left = Infinity;
        let top = Infinity;
        let right = -Infinity;
        let bottom = -Infinity;
        for (let i = 0; i < entries.length; i += 1) {
            const rect = entries[i] && entries[i].rect;
            if (!rect) return null;
            if (rect.left < left) left = rect.left;
            if (rect.top < top) top = rect.top;
            if (rect.right > right) right = rect.right;
            if (rect.bottom > bottom) bottom = rect.bottom;
        }
        return { left: left, top: top, right: right, bottom: bottom };
    }

    function positionLayoutSplitter(el, axis, firstRect, secondRect, dashboardRect) {
        if (!el || !firstRect || !secondRect || !dashboardRect) return;
        if (axis === 'x') {
            const gap = Math.max(0, secondRect.left - firstRect.right);
            const width = gap > 0 ? Math.max(6, Math.min(10, gap)) : 10;
            const centerX = (firstRect.right + secondRect.left) / 2;
            const top = Math.max(firstRect.top, secondRect.top);
            const bottom = Math.min(firstRect.bottom, secondRect.bottom);
            el.style.left = (centerX - dashboardRect.left - width / 2) + 'px';
            el.style.top = (top - dashboardRect.top) + 'px';
            el.style.width = width + 'px';
            el.style.height = Math.max(24, bottom - top) + 'px';
        } else {
            const gap = Math.max(0, secondRect.top - firstRect.bottom);
            const height = gap > 0 ? Math.max(6, Math.min(10, gap)) : 10;
            const centerY = (firstRect.bottom + secondRect.top) / 2;
            const left = Math.max(firstRect.left, secondRect.left);
            const right = Math.min(firstRect.right, secondRect.right);
            el.style.left = (left - dashboardRect.left) + 'px';
            el.style.top = (centerY - dashboardRect.top - height / 2) + 'px';
            el.style.width = Math.max(24, right - left) + 'px';
            el.style.height = height + 'px';
        }
    }

    function getSplitLayer(dashboard, create) {
        if (!dashboard) return null;
        let layer = null;
        for (let i = 0; i < dashboard.children.length; i += 1) {
            const child = dashboard.children[i];
            if (child && child.classList && child.classList.contains('cf-split-layer')) { layer = child; break; }
        }
        if (!layer && create) {
            layer = document.createElement('div');
            layer.className = 'cf-split-layer';
            layer.setAttribute('aria-hidden', 'true');
            dashboard.appendChild(layer);
        }
        return layer;
    }

    function hideLayoutSplitters() {
        const layer = getSplitLayer(getDashboardEl(), false);
        if (!layer) return;
        layer.classList.remove('cf-split-dragging');
        layer.innerHTML = '';
    }

    function renderLayoutSplitters() {
        if (!layoutSplitterResizeBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            layoutSplitterResizeBound = true;
            window.addEventListener('resize', function () { if (layoutEditing) renderLayoutSplitters(); });
        }
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        const layer = getSplitLayer(dashboard, false);
        const grid = getDashboardGrid(dashboard);
        if (!layoutEditing || renderStage || progressActive || !grid) {
            if (layer) {
                layer.classList.remove('cf-split-dragging');
                layer.innerHTML = '';
            }
            return;
        }
        const outLayer = layer || getSplitLayer(dashboard, true);
        outLayer.innerHTML = '';
        outLayer.classList.remove('cf-split-dragging');
        const groups = layoutSplitterGroups(dashboard);
        const dashboardRect = dashboard.getBoundingClientRect();
        for (let i = 0; i < groups.length; i += 1) {
            const group = groups[i];
            const el = document.createElement('div');
            el.className = 'cf-splitter cf-splitter-' + group.axis;
            el.setAttribute('data-cf-split-axis', group.axis);
            el.setAttribute('data-cf-split-first', group.firstIds.join(' '));
            el.setAttribute('data-cf-split-second', group.secondIds.join(' '));
            el.addEventListener('pointerdown', (function (g) {
                return function (event) { beginLayoutSplitterDrag(event, g.axis, g.firstIds, g.secondIds); };
            })(group));
            positionLayoutSplitter(el, group.axis, unionEntryRects(group.first), unionEntryRects(group.second), dashboardRect);
            outLayer.appendChild(el);
        }
    }

    function beginLayoutSplitterDrag(event, axis, firstIds, secondIds) {
        if (!layoutEditing || renderStage || progressActive) return;
        if (event.button !== undefined && event.button !== 0) return;
        const dashboard = getDashboardEl();
        const grid = getDashboardGrid(dashboard);
        if (!dashboard || !grid) return;
        const firstKeyIds = (Array.isArray(firstIds) ? firstIds : [firstIds]).map(String);
        const secondKeyIds = (Array.isArray(secondIds) ? secondIds : [secondIds]).map(String);
        const firstEntries = firstKeyIds.map(function (id) { return findGridCardEntry(dashboard, id); });
        const secondEntries = secondKeyIds.map(function (id) { return findGridCardEntry(dashboard, id); });
        if (!firstEntries.length || !secondEntries.length) return;
        if (firstEntries.some(function (entry) { return !entry; }) || secondEntries.some(function (entry) { return !entry; })) return;
        const firstRef = firstEntries[0];
        const secondRef = secondEntries[0];
        let pitch = 0;
        if (axis === 'x') {
            const columns = secondRef.node.x - firstRef.node.x;
            if (columns > 0) pitch = (secondRef.rect.left - firstRef.rect.left) / columns;
        } else {
            const rows = secondRef.node.y - firstRef.node.y;
            if (rows > 0) pitch = (secondRef.rect.top - firstRef.rect.top) / rows;
        }
        if (!(pitch > 0)) return;
        let minDelta = -Infinity;
        firstEntries.forEach(function (entry) {
            const low = axis === 'x' ? entry.min.w - entry.node.w : entry.min.h - entry.node.h;
            if (low > minDelta) minDelta = low;
        });
        let maxDelta = Infinity;
        secondEntries.forEach(function (entry) {
            const high = axis === 'x' ? entry.node.w - entry.min.w : entry.node.h - entry.min.h;
            if (high < maxDelta) maxDelta = high;
        });
        if (!Number.isFinite(minDelta)) minDelta = 0;
        if (!Number.isFinite(maxDelta)) maxDelta = 0;
        if (maxDelta < minDelta) return;
        const toOrig = function (entry) {
            return { id: entry.id, x: entry.node.x, y: entry.node.y, w: entry.node.w, h: entry.node.h };
        };
        event.preventDefault();
        event.stopPropagation();
        const splitEl = event.currentTarget || (event.target && event.target.closest ? event.target.closest('.cf-splitter') : null);
        const layer = getSplitLayer(dashboard, false);
        layoutSplitterDrag = {
            axis: axis,
            firstIds: firstKeyIds,
            secondIds: secondKeyIds,
            firstOrig: firstEntries.map(toOrig),
            secondOrig: secondEntries.map(toOrig),
            minDelta: minDelta,
            maxDelta: maxDelta,
            baseSize: axis === 'x' ? firstRef.node.w : firstRef.node.h,
            startX: event.clientX,
            startY: event.clientY,
            pitch: pitch,
            pointerId: event.pointerId,
            splitEl: splitEl,
            changed: false
        };
        if (layer) layer.classList.add('cf-split-dragging');
        if (splitEl) {
            splitEl.classList.add('cf-splitter-active');
            try { if (typeof splitEl.setPointerCapture === 'function') splitEl.setPointerCapture(event.pointerId); } catch (err) {}
        }
        window.addEventListener('pointermove', handleLayoutSplitterMove, true);
        window.addEventListener('pointerup', handleLayoutSplitterEnd, true);
        window.addEventListener('pointercancel', handleLayoutSplitterEnd, true);
    }

    function handleLayoutSplitterMove(event) {
        const drag = layoutSplitterDrag;
        if (!drag) return;
        event.preventDefault();
        const dashboard = getDashboardEl();
        const grid = getDashboardGrid(dashboard);
        if (!dashboard || !grid) return;
        const rawDelta = drag.axis === 'x'
            ? (event.clientX - drag.startX) / drag.pitch
            : (event.clientY - drag.startY) / drag.pitch;
        const delta = drag.axis === 'x'
            ? layoutGrid.snapSplitWidthOffset(rawDelta, drag.baseSize, drag.minDelta, drag.maxDelta)
            : layoutGrid.snapSplitHeightOffset(rawDelta, drag.baseSize, drag.minDelta, drag.maxDelta);
        if (delta === null) return;
        const resolveTargets = function (origList, buildTarget) {
            const list = [];
            for (let i = 0; i < origList.length; i += 1) {
                const entry = findGridCardEntry(dashboard, origList[i].id);
                if (!entry) return null;
                list.push({ entry: entry, target: buildTarget(origList[i]) });
            }
            return list;
        };
        const firstTargets = resolveTargets(drag.firstOrig, function (orig) {
            return drag.axis === 'x' ? { w: orig.w + delta } : { h: orig.h + delta };
        });
        const secondTargets = resolveTargets(drag.secondOrig, function (orig) {
            return drag.axis === 'x' ? { x: orig.x + delta, w: orig.w - delta } : { y: orig.y + delta, h: orig.h - delta };
        });
        if (!firstTargets || !secondTargets) return;
        const targetDiffers = function (item) {
            const keys = Object.keys(item.target);
            for (let i = 0; i < keys.length; i += 1) {
                if (item.entry.node[keys[i]] !== item.target[keys[i]]) return true;
            }
            return false;
        };
        if (!firstTargets.some(targetDiffers) && !secondTargets.some(targetDiffers)) return;
        const applyTargets = function (items) {
            items.forEach(function (item) {
                const entry = item.entry;
                const target = item.target;
                grid.update(entry.item, target);
            });
        };
        if (delta < 0) {
            applyTargets(firstTargets);
            applyTargets(secondTargets);
        } else {
            applyTargets(secondTargets);
            applyTargets(firstTargets);
        }
        drag.changed = true;
        const firstAfter = drag.firstIds.map(function (id) { return findGridCardEntry(dashboard, id); });
        const secondAfter = drag.secondIds.map(function (id) { return findGridCardEntry(dashboard, id); });
        if (firstAfter.every(Boolean) && secondAfter.every(Boolean)) {
            positionLayoutSplitter(drag.splitEl, drag.axis, unionEntryRects(firstAfter), unionEntryRects(secondAfter), dashboard.getBoundingClientRect());
            firstAfter.concat(secondAfter).forEach(function (entry) {
                scheduleLiveChartResize(entry.item);
            });
        }
    }

    function handleLayoutSplitterEnd(event) {
        const drag = layoutSplitterDrag;
        if (!drag) return;
        layoutSplitterDrag = null;
        window.removeEventListener('pointermove', handleLayoutSplitterMove, true);
        window.removeEventListener('pointerup', handleLayoutSplitterEnd, true);
        window.removeEventListener('pointercancel', handleLayoutSplitterEnd, true);
        const splitEl = drag.splitEl;
        if (splitEl) {
            splitEl.classList.remove('cf-splitter-active');
            try {
                if (typeof splitEl.releasePointerCapture === 'function' && typeof splitEl.hasPointerCapture === 'function' && splitEl.hasPointerCapture(drag.pointerId)) {
                    splitEl.releasePointerCapture(drag.pointerId);
                }
            } catch (err) {}
        }
        const dashboard = getDashboardEl();
        const layer = getSplitLayer(dashboard, false);
        if (layer) layer.classList.remove('cf-split-dragging');
        const grid = getDashboardGrid(dashboard);
        if (drag.changed && grid) {
            const ids = drag.firstIds.concat(drag.secondIds);
            commitGridLayout(ids);
            // GridStack 在指针事件回调返回后还会清理拖拽样式，推迟重绘组内卡片。
            setTimeout(function () {
                if (!currentAnalytics || !currentSubmissions || progressActive) return;
                const currentDashboard = getDashboardEl();
                if (!currentDashboard) return;
                ids.forEach(function (id) {
                    if (findGridCardEntry(currentDashboard, id)) redrawChartCard(id);
                });
                renderLayoutSplitters();
            }, 0);
        }
        renderLayoutSplitters();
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
                '<div id="cf-dashboard-notices" class="cf-dashboard-notices"></div>',
                '<div id="cf-analytics-dashboard" class="cf-widget-grid grid-stack"></div>',
                '<div id="cf-dashboard-drawers" class="cf-dashboard-drawers"></div>',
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
        return container;
    }

    // --- 页面内设置弹窗（语言 / 主题），DOM 构建见 src/settings-modal.js ---
    const settingsModal = globalThis.CFSettingsModal.createSettingsModal({
        t: t,
        getTheme: getTheme,
        getThemeSetting: getThemeSetting,
        getCurrentLang: function () { return currentLang; },
        getCurrentAnalytics: function () { return currentAnalytics; },
        getCurrentSubmissions: function () { return currentSubmissions; },
        isProgressActive: function () { return progressActive; },
        redrawCurrent: redrawCurrent,
        applyWrapperTheme: applyWrapperTheme,
        renderLayoutToolbar: renderLayoutToolbar,
        syncCardEditBars: syncCardEditBars,
        normalizeLanguage: normalizeLanguage,
        applySettings: applySettings,
        getUserSettings: function () { return userSettings; },
        saveUserSettings: saveUserSettings,
        setCurrentLang: function (value) { currentLang = value; },
    });

    function closeSettingsModal() {
        settingsModal.close();
    }

    function openSettingsModal() {
        settingsModal.open();
    }

    // --- 学习数据导出（Markdown 报告预览 / 复制 / 下载），DOM 构建见 src/data-export-modal.js ---
    const dataExportModal = globalThis.CFDataExportModal.createDataExportModal({
        t: t,
        getTheme: getTheme,
        getCurrentLang: function () { return currentLang; },
        getCurrentSubmissions: function () { return currentSubmissions; },
        getCurrentHandle: function () { return currentHandle; },
        getCurrentRatings: function () { return currentRatings; },
        getContestSessions: function () { return contestSessions; },
        isProgressActive: function () { return progressActive; },
        rebuildContestSessions: function () { return rebuildContestSessions(); },
        normalizeLanguage: normalizeLanguage,
        applySettings: applySettings,
        downloadBlob: downloadBlob,
        i18n: { translate: function (lang, key, params) { return globalThis.CFI18n.translate(lang, key, params); } },
        dataExport: { getCalendarContext: getCalendarContext, resolveRange: resolveRange, generateReport: generateReport },
    });

    function closeDataExportModal() {
        dataExportModal.close();
    }

    function openDataExportModal() {
        dataExportModal.open();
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
        destroyDashboardGrid(dashboard);
        dashboard.innerHTML = '';
        if (!renderStage) {
            const notices = getNoticesEl();
            if (notices) notices.innerHTML = '';
            const drawers = getDrawersEl();
            if (drawers) drawers.innerHTML = '';
        }
    }

    function disposeCharts(scope) {
        chartRegistry.dispose(scope);
    }

    function cleanupPlaceholders(scope) {
        const root = scope || document;
        const grid = getDashboardGrid(getDashboardEl());
        root.querySelectorAll('[data-cf-placeholder="true"]').forEach(function (el) {
            const item = el.closest ? el.closest('.grid-stack-item') : null;
            if (grid && item && item.parentNode === grid.el && typeof grid.removeWidget === 'function') {
                grid.removeWidget(item);
            } else {
                (item || el).remove();
            }
        });
    }

    function gridCardStyle(placeholder) {
        const tokens = getTheme();
        return 'padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + '; display: flex; flex-direction: column; overflow: hidden;';
    }

    function createGridCard(spec, placeholder) {
        const panel = getDashboardEl();
        if (!panel) return null;
        const grid = getDashboardGrid(panel);
        const wrapper = document.createElement('div');
        wrapper.className = 'grid-stack-item cf-grid-item';
        wrapper.setAttribute('data-cf-grid-id', spec.id);
        const card = document.createElement('div');
        card.id = spec.id;
        card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound cf-widget-card grid-stack-item-content';
        card.setAttribute('data-cf-widget-id', spec.id);
        if (placeholder) card.setAttribute('data-cf-placeholder', 'true');
        card.style.cssText = gridCardStyle(placeholder);
        wrapper.appendChild(card);
        const node = getLayoutNode(spec);
        if (grid) {
            grid.makeWidget(wrapper, node);
        } else {
            panel.appendChild(wrapper);
        }
        return card;
    }

    function createPlaceholder(spec) {
        const card = createGridCard(spec, true);
        if (!card) return null;
        const tokens = getTheme();
        const titleText = escapeHtml(getSpecTitle(spec));
        const bodyText = escapeHtml(t('processing'));
        card.innerHTML = '<div style="font-size: 1.05em; font-weight: bold; color: ' + tokens.title + '; margin-bottom: 12px;">' + titleText + '</div>' +
            '<div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: ' + tokens.muted + '; font-size: 0.9em;">' +
            '<svg class="cf-spinner" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">' +
            '<circle cx="16" cy="16" r="12" fill="none" stroke="' + tokens.border + '" stroke-width="3"></circle>' +
            '<circle cx="16" cy="16" r="12" fill="none" stroke="' + tokens.accent + '" stroke-width="3" pathLength="100" stroke-dasharray="26 74"></circle>' +
            '</svg><div>' + bodyText + '</div></div>';
        return card;
    }

    function showPlaceholders() {
        initDashboardContainer();
        const dashboard = getDashboardEl();
        if (!dashboard) return;
        clearDashboard();
        ensureDashboardGrid(dashboard, false);
        getLayoutSpecs().forEach(function (spec) {
            createPlaceholder(spec);
        });
    }

    function createChartContainer(id, widthStr, heightStr) {
        const tokens = getTheme();
        const panel = getDashboardEl();
        if (!panel) return null;
        const finalHeight = heightStr || '400px';
        const widgetId = id && chartCatalog.byId[id] ? id : '';
        let card = null;
        if (widgetId) {
            card = panel.querySelector('[data-cf-widget-id="' + widgetId + '"]');
        } else if (id) {
            card = panel.querySelector('#' + id);
        }
        if (!card) {
            const spec = widgetId ? getLayoutSpecs().find(function (item) { return item.id === widgetId; }) : null;
            if (spec) {
                card = createGridCard(spec, false);
            } else {
                card = document.createElement('div');
                if (id) card.id = id;
                card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound cf-widget-card grid-stack-item-content';
                if (widgetId) card.setAttribute('data-cf-widget-id', widgetId);
                panel.appendChild(card);
            }
        }
        card.classList.add('grid-stack-item-content', 'cf-widget-card');
        card.removeAttribute('data-cf-placeholder');
        card.innerHTML = '';
        card.style.cssText = 'padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + '; display: flex; flex-direction: column; overflow: hidden;';
        if (widgetId) card.setAttribute('data-cf-widget-id', widgetId);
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
        const grid = getDashboardGrid(dashboard);
        const oldItem = oldCard.closest ? oldCard.closest('.grid-stack-item') : oldCard;
        const oldNode = oldItem && oldItem.gridstackNode ? oldItem.gridstackNode : null;
        const scrollY = window.scrollY;
        const entryIndex = layoutEntryIndex(safeId);
        if (oldNode && entryIndex !== -1) {
            const entry = widgetLayout[entryIndex];
            ['x', 'y', 'w', 'h'].forEach(function (key) {
                if (Number.isFinite(Number(oldNode[key]))) entry[key] = Number(oldNode[key]);
            });
            const widthKey = layoutGrid.columnsToWidthKey(oldNode.w);
            if (widthKey) entry.width = widthKey;
        }
        disposeCharts(oldCard);
        if (grid && oldItem && typeof grid.removeWidget === 'function') grid.removeWidget(oldItem);
        else (oldItem || oldCard).remove();
        const analytics = getDisplayAnalytics();
        const nextSpec = getLayoutSpecs().find(function (item) { return item.id === safeId; }) || spec;
        drawSpec(nextSpec, analytics, {});
        const newCard = dashboard.querySelector('[data-cf-widget-id="' + safeId + '"]');
        if (newCard) {
            if (layoutEditing) syncCardEditBars();
            if (grid) persistLayoutFromGrid(grid);
            chartRegistry.resizeAll();
            renderLayoutSplitters();
        }
        restoreScrollPosition(scrollY);
        return !!newCard;
    }

    // --- 导出（离屏独立舞台，不改动可见页面） ---
    function createExportStage(handle, tokens) {
        return exportStageApi.createExportStage(handle, tokens, {
            document: document,
            translate: t,
            buildStyles: buildStyles,
            window: window,
        });
    }

    function waitForChartAnimations(scope) {
        return chartRegistry.waitForAnimations(scope, 4000);
    }

    const exportCoordinator = exportStageApi.createExportCoordinator({
        document: document,
        translate: t,
        getShareButton: function () { return document.getElementById('cf-share-btn'); },
        getWrapper: function () { return document.getElementById('cf-analytics-wrapper'); },
        isProgressActive: function () { return progressActive; },
        isExporting: function () { return exportInProgress; },
        setExporting: function (value) { exportInProgress = value; },
        getViewportWidth: function () { return exportViewportWidth; },
        setViewportWidth: function (value) { exportViewportWidth = value; },
        getRenderStage: function () { return renderStage; },
        setRenderStage: function (value) { renderStage = value; },
        getHandle: function () { return currentHandle; },
        hasData: function () { return !!(currentAnalytics && currentSubmissions); },
        isCatalogLoaded: function () { return catalogState.loaded; },
        ensureCatalogData: ensureCatalogData,
        getTheme: getTheme,
        createStage: function (handle, tokens) { return createExportStage(handle, tokens); },
        rebuildContestSessions: rebuildContestSessions,
        renderDashboard: renderDashboard,
        waitForChartAnimations: waitForChartAnimations,
        disposeChartsInScope: function (scope) { chartRegistry.disposeChartsInScope(scope); },
        destroyGridInScope: destroyGridInScope,
        html2canvas: function (element, options) { return html2canvas(element, options); },
        downloadBlob: downloadBlob,
        alert: function (message) { alert(message); },
        requestAnimationFrame: function (callback) { requestAnimationFrame(callback); },
        reportError: function (message, error) { console.error(message, error); },
    });

    async function exportDashboardImage() {
        return exportCoordinator.exportDashboardImage();
    }

    // --- 图表通用辅助 ---
    const chartGrid = { left: '3%', right: '4%', bottom: '3%', containLabel: true };

    // --- 坐标轴与提示框 (CFChartAxis) ---
    const chartAxis = globalThis.CFChartAxis;
    function getTooltipStyle(tokens) { return chartAxis.getTooltipStyle(tokens); }
    function getTitleStyle(titleText, tokens, subtext) { return chartAxis.getTitleStyle(titleText, tokens, subtext); }
    function categoryAxis(tokens, extra) { return chartAxis.categoryAxis(tokens, extra); }
    function valueAxis(tokens, extra) { return chartAxis.valueAxis(tokens, extra); }

    function initChartOn(dom) {
        return chartRegistry.initChart(echarts, dom, createCardChartHost);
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
        return chartLifecycle.createChartHost(card);
    }

    function growthSpecHasMetric(spec, key) {
        return !!spec && Array.isArray(spec.metrics) && spec.metrics.indexOf(key) !== -1;
    }

    function normalizeGrowthRatingSeries(raw) {
        return growthRatingSeriesApi.normalize(raw);
    }

    function growthRatingMetricVisible(spec, key) {
        return growthRatingSeriesApi.isVisible(growthRatingSeries, spec, key);
    }

    function metricLabels() {
        return { avg: t('metricAvg'), max: t('metricMax') };
    }

    function growthLegendSelected(spec) {
        return growthRatingSeriesApi.legendSelected(growthRatingSeries, spec, metricLabels());
    }

    function setGrowthRatingSeries(next) {
        const normalized = normalizeGrowthRatingSeries(next);
        const current = normalizeGrowthRatingSeries(growthRatingSeries);
        if (normalized.avg === current.avg && normalized.max === current.max) return false;
        growthRatingSeries = normalized;
        userSettings.growthRatingSeries = normalized;
        saveUserSettings();
        return true;
    }

    function syncGrowthRatingSeriesChips() {
        const card = document.getElementById('growthRatingChart');
        if (!card) return;
        card.querySelectorAll('[data-cf-chip-key]').forEach(function (btn) {
            const key = growthRatingSeriesApi.chipKeyForDataKey(btn.getAttribute('data-cf-chip-key'));
            if (!key) return;
            const active = growthRatingSeriesApi.chipActive(growthRatingSeries, key);
            btn.classList.toggle('cf-chip-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    function toggleGrowthRatingSeries(key) {
        if (key !== growthRatingSeriesApi.AVG_KEY && key !== growthRatingSeriesApi.MAX_KEY) return;
        const next = growthRatingSeriesApi.withKey(growthRatingSeries, key);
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
        if (!spec || spec.id !== growthRatingSeriesApi.CHART_ID) return row;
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

    const LABEL_COLUMN_RULES = {
        tagsBar: { min: 84, max: 180, ratio: 0.24 },
        weakness: { min: 76, max: 200, ratio: 0.26 },
        categorical: { min: 64, max: 140, ratio: 0.2 }
    };

    function getLabelColumnWidth(kind, compact, chartWidth) {
        const rule = LABEL_COLUMN_RULES[kind] || LABEL_COLUMN_RULES.categorical;
        const width = Number(chartWidth);
        if (Number.isFinite(width) && width > 0) {
            return Math.round(Math.min(rule.max, Math.max(rule.min, width * rule.ratio)));
        }
        return compact ? Math.round(rule.max * 0.6) : rule.max;
    }

    function getChartHostWidth(host) {
        if (!host) return 0;
        const width = host.clientWidth || (host.getBoundingClientRect ? host.getBoundingClientRect().width : 0);
        return Number.isFinite(width) && width > 0 ? width : 0;
    }

    function isNarrowChart(chartWidth) {
        return getEffectiveViewportWidth() < 800 || (chartWidth > 0 && chartWidth < 520);
    }

    function visibleBarRows(host, maxRows, topPx) {
        const height = host && host.clientHeight ? host.clientHeight : 0;
        if (!height) return maxRows;
        const usable = height - (topPx || 54) - 36 - 8;
        return Math.max(3, Math.min(maxRows, Math.floor(usable / 24)));
    }

    function bindBarZoomWheel(chart, totalRows) {
        if (!chart || typeof chart.getZr !== 'function') return;
        chart._cfBarZoomTotalRows = totalRows;
        if (chart._cfBarZoomBound) return;
        chart._cfBarZoomBound = true;
        let accumulated = 0;
        let direction = 0;
        chart.getZr().on('mousewheel', function (event) {
            const total = Number(chart._cfBarZoomTotalRows) || 0;
            const raw = event && event.event ? event.event : {};
            if (total <= 0 || raw.ctrlKey) return;
            const delta = CFBarZoom.normalizeWheelDelta(raw.deltaY, raw.deltaMode);
            if (!delta) return;
            if (raw.preventDefault) raw.preventDefault();
            const sign = delta > 0 ? 1 : -1;
            if (direction && sign !== direction) accumulated = 0;
            direction = sign;
            const wheel = CFBarZoom.takeWheelSteps(accumulated, delta);
            accumulated = wheel.rest;
            if (!wheel.steps) return;
            const option = chart.getOption();
            const zoom = option && option.dataZoom && option.dataZoom[0];
            if (!zoom) return;
            const next = CFBarZoom.shiftWindow(zoom.startValue, zoom.endValue, wheel.steps, total);
            if (!next.changed) return;
            chart.setOption({
                dataZoom: option.dataZoom.map(function () {
                    return { startValue: next.start, endValue: next.end };
                })
            }, { lazyUpdate: false });
        });
    }

    function buildBarRowDataZoom(rowLimit, tokens, options) {
        const opts = options || {};
        const narrow = !!opts.narrow;
        return [
            {
                type: 'slider',
                yAxisIndex: 0,
                filterMode: 'filter',
                right: narrow ? 2 : 6,
                top: 60,
                bottom: 12,
                width: 12,
                startValue: 0,
                endValue: rowLimit - 1,
                zoomLock: false,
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
                startValue: 0,
                endValue: rowLimit - 1,
                zoomLock: false,
                zoomOnMouseWheel: false,
                moveOnMouseWheel: false,
                moveOnMouseMove: true
            }
        ];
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
        const axisName = isSpeed ? t('submissions') : t('count');
        const chartDom = createChartContainer(spec.id, width, '400px');
        if (!chartDom) return;
        resetCard(chartDom);
        const host = createCardChartHost(chartDom);
        const myChart = initChartOn(host);
        if (!myChart) return;
        const chartWidth = getChartHostWidth(host);
        const compact = isNarrowChart(chartWidth);
        const labelWidth = getLabelColumnWidth('categorical', compact, chartWidth);
        const tooltip = categoricalBarTooltip(tokens, entries, axisName);
        if (view === 'hBar') {
            const rowLimit = visibleBarRows(host, entries.length, 54);
            const dataZoom = entries.length > rowLimit ? buildBarRowDataZoom(rowLimit, tokens, { narrow: compact }) : [];
            myChart.setOption({
                animation: false,
                title: getTitleStyle(titleText, tokens),
                tooltip: tooltip,
                grid: { left: labelWidth + 12, right: compact ? 44 : 78, top: 54, bottom: 36, containLabel: false },
                dataZoom: dataZoom,
                xAxis: Object.assign({}, valueAxis(tokens, { minInterval: 1 }), { name: axisName, nameTextStyle: { color: tokens.muted }, min: 0 }),
                yAxis: Object.assign({}, categoryAxis(tokens), {
                    inverse: true,
                    data: entries.map(function (entry) { return entry.label; }),
                    axisLabel: { color: tokens.axis, width: labelWidth, overflow: 'truncate' }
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
            if (dataZoom.length > 0) bindBarZoomWheel(myChart, entries.length);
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

    function buildScatterTicks(dataArr, unit, chartWidth) { return chartAxis.buildScatterTicks(dataArr, unit, chartWidth); }

    function xTicksAxisFormatter(unit) {
        return chartAxis.xTicksAxisFormatter(unit, {
            seconds: formatAxisSeconds,
            mib: formatAxisMebibytes,
            kib: formatAxisKibibytes,
            bytes: formatAxisBytes,
            millis: formatAxisMillis
        });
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
        if (allEntries.length === 0) return showEmptyChart(id, titleText, width, '480px');
        if (view === 'pie') {
            const pieEntries = allEntries.map(function (entry) { return { label: entry[0], value: entry[1] }; });
            drawPieCard(id, titleText, pieEntries, width, '480px');
            return;
        }
        const chartDom = createChartContainer(id, width, '480px');
        if (!chartDom) return;
        resetCard(chartDom);
        const host = createCardChartHost(chartDom);
        const myChart = initChartOn(host);
        if (!myChart) return;
        const chartWidth = getChartHostWidth(host);
        const narrow = isNarrowChart(chartWidth);
        const labelWidth = getLabelColumnWidth('tagsBar', narrow, chartWidth);
        const rowLimit = visibleBarRows(host, allEntries.length, 54);
        const maxSolved = Math.max.apply(null, allEntries.map(function (entry) { return entry[1]; }).concat([1]));
        const subtext = t('tagsSubtitle', { total: allEntries.length });
        const dataZoom = allEntries.length > rowLimit ? buildBarRowDataZoom(rowLimit, tokens, { narrow: narrow }) : [];
        const valueXAxis = valueAxis(tokens, { minInterval: 1 });
        valueXAxis.axisLabel = Object.assign({}, valueXAxis.axisLabel, { hideOverlap: true });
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
            grid: { left: labelWidth + 12, right: narrow ? 44 : 78, top: 54, bottom: 36, containLabel: false },
            dataZoom: dataZoom,
            xAxis: Object.assign({}, valueXAxis, { min: 0, max: maxSolved }),
            yAxis: Object.assign({}, categoryAxis(tokens), {
                inverse: true,
                data: allEntries.map(function (entry) { return entry[0]; }),
                axisLabel: { color: tokens.axis, width: labelWidth, overflow: 'truncate' }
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
        if (dataZoom.length > 0) bindBarZoomWheel(myChart, allEntries.length);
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
        if (entries.length === 0) return showEmptyChart(id, titleText, width, '480px');
        const countAtLeast = function (min) { return entries.filter(function (entry) { return entry.solved >= min; }).length; };
        const minSolved = countAtLeast(3) >= 5 ? 3 : (countAtLeast(2) >= 5 ? 2 : 1);
        const eligible = entries.filter(function (entry) { return entry.solved >= minSolved; });
        eligible.sort(function (a, b) { return (b.avg - a.avg) || (b.solved - a.solved) || (b.tries - a.tries) || (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0); });
        if (eligible.length === 0) return showEmptyChart(id, titleText, width, '480px');
        const shown = eligible;
        const tokens = getTheme();
        const totalTries = eligible.reduce(function (sum, entry) { return sum + entry.tries; }, 0);
        const totalSolved = eligible.reduce(function (sum, entry) { return sum + entry.solved; }, 0);
        const overallAvg = totalSolved > 0 ? totalTries / totalSolved : 0;
        if (view === 'pie') {
            const pieEntries = shown.map(function (entry) {
                return { label: entry.tag, value: Number(entry.avg.toFixed(2)), solved: entry.solved, tries: entry.tries };
            });
            drawPieCard(id, titleText, pieEntries, width, '480px', null, {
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
        const chartDom = createChartContainer(id, width, '480px');
        if (!chartDom) return;
        resetCard(chartDom);
        const host = createCardChartHost(chartDom);
        const myChart = initChartOn(host);
        if (!myChart) return;
        const chartWidth = getChartHostWidth(host);
        const narrow = isNarrowChart(chartWidth);
        const labelWidth = getLabelColumnWidth('weakness', narrow, chartWidth);
        const rowLimit = visibleBarRows(host, shown.length, 52);
        const maxAvg = Math.max.apply(null, shown.map(function (entry) { return entry.avg; }).concat([overallAvg, 1]));
        const axisMax = Math.max(1.2, Math.ceil(maxAvg * 10) / 10);
        const yData = shown.map(function (entry) { return entry.tag; });
        const barData = shown.map(function (entry) { return { value: Number(entry.avg.toFixed(3)), solved: entry.solved, tries: entry.tries }; });
        const xAxisBase = valueAxis(tokens);
        xAxisBase.axisLabel = Object.assign({}, xAxisBase.axisLabel, { hideOverlap: true });
        const dataZoom = shown.length > rowLimit ? buildBarRowDataZoom(rowLimit, tokens, { narrow: narrow }) : [];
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
            grid: { left: labelWidth + 12, right: narrow ? 76 : 132, top: 52, bottom: 36, containLabel: false },
            dataZoom: dataZoom,
            xAxis: Object.assign({}, xAxisBase, {
                min: 1,
                max: axisMax,
                axisLabel: Object.assign({}, xAxisBase.axisLabel, { formatter: function (value) { return Number(value).toFixed(1) + '×'; } })
            }),
            yAxis: Object.assign({}, categoryAxis(tokens), {
                inverse: true,
                data: yData,
                axisLabel: { color: tokens.axis, width: labelWidth, overflow: 'truncate' }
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
                        return narrow ? avgText : avgText + ' · ' + entry.solved + ' ' + t('weaknessSolvedShort');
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
        if (dataZoom.length > 0) bindBarZoomWheel(myChart, shown.length);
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
        const scroll = document.createElement('div');
        scroll.style.cssText = 'flex: 1 1 0; min-height: 0; overflow-y: auto; padding-right: 4px; scrollbar-color: ' + tokens.muted + ' transparent;';
        const list = document.createElement('div');
        list.style.cssText = 'display: flex; flex-wrap: wrap; align-content: flex-start; gap: 8px;';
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
        scroll.appendChild(list);
        card.appendChild(heading);
        card.appendChild(scroll);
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
            // 右侧留出半个日期标签的宽度，避免 187 个分类时最后一个日期被画布裁掉。
            grid: { left: '3%', right: hasAcRate ? 64 : 32, top: 72, bottom: '3%', containLabel: true },
            xAxis: xAxis,
            yAxis: yAxes,
            series: series
        });
        myChart.on('legendselectchanged', function (params) {
            if (spec.id !== 'growthRatingChart' || !params || !params.selected) return;
            const next = growthRatingSeriesApi.fromLegend(growthRatingSeries, spec, params, metricLabels());
            if (!next) return;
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

    // Codeforces 在负载高时返回 429/503（偶尔 502），以及 JSON 里的 "Call limit exceeded"。
    // 这些是瞬时错误：按指数退避重试一次即可救回，长期超出 call limit 时让上层回退到缓存。
    const API_RETRY_DELAYS_MS = [1200, 3000];
    const API_BUSY_STATUSES = [429, 502, 503, 504];

    function apiError(message, extra) {
        const error = new Error(message);
        if (extra) Object.assign(error, extra);
        return error;
    }

    function isRetryableApiFailure(error) {
        if (!error) return false;
        if (error.codeLikes === 'rate_limited') return false;
        return error.retryable === true;
    }

    function apiErrorMessage(json) {
        return json && json.comment ? String(json.comment) : 'Invalid response';
    }

    // 短窗口限流（例如 “Call limit exceeded. Try again in 0.5 minutes”）值得退避重试；
    // per hour / per day 这类长窗口配额靠重试救不回来，直接交给缓存兜底。
    function isRetryableApiComment(json) {
        const comment = json && json.comment ? String(json.comment) : '';
        if (/per (?:hour|day)/i.test(comment)) return false;
        return /call limit exceeded|try again in|try again later|too many requests|temporarily unavailable/i.test(comment);
    }

    // 退避重试时把真实原因告诉用户，别让他们以为页面卡住了。
    let apiRetryNoticeTimer = null;
    function reportApiRetry(error, attempt, delayMs) {
        const status = Number(error && error.status) || 0;
        const message = status === 429
            ? t('apiRateLimited', { status: status })
            : t('apiBusy', { status: status || '?' });
        console.warn('Codeforces API retry in ' + delayMs + 'ms (attempt ' + (attempt + 1) + ')', error && error.message);
        if (typeof flashStatus !== 'function') return;
        flashStatus(message, true);
        if (apiRetryNoticeTimer) clearTimeout(apiRetryNoticeTimer);
        apiRetryNoticeTimer = setTimeout(function () { apiRetryNoticeTimer = null; }, delayMs + 1000);
    }

    function isFreshProfile(record, now) {
        const updatedAt = Number(record && record.updatedAt) || 0;
        return updatedAt > 0 && (Number(now) || Date.now()) - updatedAt < PROFILE_TTL_MS;
    }

    function apiFailureMessage(err) {
        const status = Number(err && err.status) || 0;
        if (!status) return t('fetchError');
        // 403 是 CF 对匿名 API 的封锁（通常是 IP 被临时限流），单独提示比笼统失败更有用。
        if (status === 403) return t('apiRateLimited', { status: status });
        if (status === 429) return t('apiRateLimited', { status: status });
        return t('fetchError') + ' (HTTP ' + status + ')';
    }

    async function fetchApiJson(url, options) {
        const opts = options || {};
        const delays = Array.isArray(opts.retryDelays) ? opts.retryDelays : API_RETRY_DELAYS_MS;
        const onRetry = typeof opts.onRetry === 'function' ? opts.onRetry : null;
        const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
        const sleep = typeof opts.sleep === 'function' ? opts.sleep : function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
        let attempt = 0;
        for (;;) {
            let failure = null;
            try {
                const response = await fetchImpl(url);
                if (response && response.ok === false) {
                    const status = Number(response.status) || 0;
                    const busy = API_BUSY_STATUSES.indexOf(status) !== -1;
                    failure = apiError('API Error: ' + status, { status: status, retryable: busy, rateLimited: status === 429 });
                } else if (!response) {
                    failure = apiError('API Error: empty response', { retryable: true, status: 0 });
                } else {
                    const json = await response.json().catch(function () { return null; });
                    if (!json || json.status !== 'OK') {
                        failure = apiError('API Error: ' + apiErrorMessage(json), { retryable: isRetryableApiComment(json), status: Number(response.status) || 200 });
                    } else {
                        return json;
                    }
                }
            } catch (err) {
                // 网络层错误（离线、DNS、连接重置）同样值得重试。
                failure = err instanceof Error ? err : new Error(String(err));
                failure.retryable = true;
            }
            if (!failure.retryable || attempt >= delays.length) throw failure;
            if (onRetry) {
                try { onRetry(failure, attempt, delays[attempt]); } catch (hookErr) { console.warn('API retry hook failed', hookErr); }
            }
            await sleep(delays[attempt]);
            attempt += 1;
        }
    }

    async function fetchProblemset() {
        const json = await fetchApiJson('https://codeforces.com/api/problemset.problems', { onRetry: reportApiRetry });
        if (!json.result || !Array.isArray(json.result.problems)) {
            throw apiError('API Error: Invalid response');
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
        const json = await fetchApiJson('https://codeforces.com/api/contest.list?gym=false', { onRetry: reportApiRetry });
        if (!Array.isArray(json.result)) {
            throw apiError('API Error: Invalid response');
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
        if (!panel) return;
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
                clearDashboard();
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
                clearDashboard();
            } else {
                const notices = getNoticesEl();
                if (notices) notices.innerHTML = '';
                const drawers = getDrawersEl();
                if (drawers) drawers.innerHTML = '';
            }
            const grid = ensureDashboardGrid(dashboard, !!(layoutEditing && !opts.exporting && !opts.progress));
            if (needsCatalog && catalogState.error && !opts.exporting) appendCatalogError(getNoticesEl());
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
            if (grid && !opts.exporting) persistLayoutFromGrid(grid);
            if (layoutEditing && !opts.exporting && !opts.progress) syncCardEditBars();
            if (grid) chartRegistry.resizeAll();
            if (!opts.exporting) renderLayoutSplitters();
            if (!opts.exporting && selectedPeriodKey) renderGrowthDrawer(getDrawersEl());
            if (!opts.exporting && selectedSessionId) renderSessionDrawer(getDrawersEl());
        } catch (err) {
            console.error('Failed to render dashboard', err);
            if (opts.exporting) throw err;
            clearDashboard();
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
        const json = await fetchApiJson('https://codeforces.com/api/user.status?handle=' + encodeURIComponent(handle), { onRetry: reportApiRetry });
        if (!Array.isArray(json.result)) throw apiError('API Error: Invalid response');
        return json.result;
    }

    async function fetchStatusPage(handle, from, count) {
        const url = 'https://codeforces.com/api/user.status?handle=' + encodeURIComponent(handle) + '&from=' + from + '&count=' + count;
        const json = await fetchApiJson(url, { onRetry: reportApiRetry });
        if (!Array.isArray(json.result)) throw apiError('API Error: Invalid response');
        return json.result;
    }

    async function fetchRatings(handle) {
        const json = await fetchApiJson('https://codeforces.com/api/user.rating?handle=' + encodeURIComponent(handle), { onRetry: reportApiRetry });
        if (!Array.isArray(json.result)) throw apiError('API Error: Invalid response');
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
            renderErrorState(apiFailureMessage(err), function () { loadInitial(); });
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
            flashStatus(err && Number(err.status) ? apiFailureMessage(err) : t('refreshFailed'), true);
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
            if (isFreshProfile(cached, Date.now())) {
                // 缓存足够新：直接用它，省掉一次必然带回同一份数据的 API 调用。
                updateProgress(t('upToDate'), 1);
                progressActive = false;
                setControlsDisabled(false);
                if (progressHideTimer) clearTimeout(progressHideTimer);
                progressHideTimer = setTimeout(endProgress, 1500);
                return;
            }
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

    // 给 Node 单测留一个只读探针：脚本在 vm 里加载时 init() 会因缺少页面环境提前返回，
    // 这些纯助手因此没有别的入口可测。
    globalThis.__CF_INTERNALS__ = {
        fetchApiJson: fetchApiJson,
        isFreshProfile: isFreshProfile,
        apiFailureMessage: apiFailureMessage,
        isRetryableApiComment: isRetryableApiComment,
        PROFILE_TTL_MS: PROFILE_TTL_MS,
        API_RETRY_DELAYS_MS: API_RETRY_DELAYS_MS,
    };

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
            },
            applyLayout: async function (entries) {
                widgetLayout = (Array.isArray(entries) ? entries : []).map(function (entry) { return Object.assign({}, entry); });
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
