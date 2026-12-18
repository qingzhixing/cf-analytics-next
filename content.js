(function () {
    'use strict';

    const { processSubmissions, ANALYTICS_VERSION } = globalThis.CFAnalytics;
    const chartCatalog = globalThis.CFChartCatalog;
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

    const INCREMENTAL_PAGE_SIZE = 100;
    const MAX_INCREMENTAL_PAGES = 20;
    const CATALOG_TTL_MS = 7 * 24 * 60 * 60 * 1000;
    const darkModeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    // --- 国际化 (i18n) 配置 ---
    let currentLang = 'en';

    const i18n = {
        en: {
            loadingFetch: 'Fetching submissions...',
            loadingProcess: 'Processing data...',
            loadingDraw: 'Rendering charts...',
            loadingComplete: 'Loaded!',
            checking: 'Checking for new submissions...',
            processing: 'Processing...',
            upToDate: 'Already up to date.',
            cachedLoaded: 'Loaded from local cache',
            refreshFailed: 'Refresh failed. Showing cached data.',
            retry: 'Retry',
            pointsHint: 'Points are counted from first AC per problem.',
            streakHint: 'Longest streak of consecutive days with at least one AC.',
            fetchError: 'Failed to load Codeforces data. Please try again later.',
            titleText: 'Codeforces Analytics Next',
            btnSwitch: '中文',
            btnShare: 'Share',
            generating: 'Generating...',
            ratings: 'Solved by Rating',
            tags: 'Tags Solved',
            lang: 'Language Usage & Avg Difficulty',
            verdict: 'Verdicts',
            attempts: 'Attempts per Solved Problem',
            participant: 'Participant Type',
            attemptsParticipant: 'Attempts & Participant Type',
            chartBar: 'Bar',
            chartPie: 'Pie',
            chartHBar: 'Horizontal',
            chartVBar: 'Vertical',
            avgDifficulty: 'Avg Difficulty',
            performance: 'Solve Time vs Rating',
            memoryPerf: 'Memory vs Rating',
            timeline: 'Activity Timeline (Monthly)',
            heatmap: 'Submission Heatmap',
            unsolved: 'Unsolved Problems ({n})',
            submissions: 'Submissions',
            time: 'Time (min)',
            memory: 'Memory (KB)',
            rating: 'Rating',
            points: 'Points',
            streak: 'Max Streak',
            days: 'days',
            speed: 'Solve Time',
            try1: '1 try',
            try2: '2 tries',
            try3_5: '3-5 tries',
            tryMore: '>5 tries',
            genErrorConsole: 'Failed to generate image:',
            genErrorAlert: 'Failed to generate image. Please try again.',
            maRating: 'Moving Avg Rating (20)',
            weakness: 'Weakness Analysis (Average Tries per Tag)',
            weaknessSubtitle: '{shown} tags · ≥{min} solved · first-try AC excluded · scroll to view',
            weaknessSolvedShort: 'solved',
            weaknessAvg: 'Average tries',
            weaknessSolved: 'Solved problems',
            weaknessTries: 'Total attempts',
            weaknessExtra: 'Extra attempts',
            weaknessRef: 'Overall avg {value}×',
            otherSlices: 'Other',
            showAll: 'Show all',
            collapse: 'Collapse',
            timeOfDay: 'Submission Time of Day',
            errorDiag: 'Error Diagnosis',
            langDiff: 'Language Difficulty',
            test1_2: 'Tests 1-2',
            test3_10: 'Tests 3-10',
            test11_50: 'Tests 11-50',
            test50plus: 'Tests 50+',
            btnSettings: 'Settings',
            btnEditLayout: 'Edit layout',
            btnDoneEditing: 'Done editing',
            layoutLibrary: 'Widget library',
            libraryHint: 'Preview every widget · add the ones you need',
            widgetOnDashboard: 'On dashboard',
            layoutReset: 'Reset layout',
            layoutHint: 'Drag cards to reorder · choose a width on each card',
            widgetWidth: 'Width',
            widgetMoveUp: 'Move up',
            widgetMoveDown: 'Move down',
            widgetHide: 'Hide',
            widgetAdd: 'Add',
            libraryEmpty: 'All widgets are on the dashboard.',
            settingsTitle: 'Display Settings',
            settingsSave: 'Save',
            settingsCancel: 'Cancel',
            themeLabel: 'Theme',
            languageLabel: 'Language',
            themeAuto: 'Auto',
            themeLight: 'Light',
            themeDark: 'Dark',
            statsSummary: 'Statistics Summary',
            growthVolume: 'Solved & Submissions Trend',
            growthRating: 'Problem Rating Trend',
            growthAcRate: 'AC Rate Trend',
            growthContests: 'Contest Activity',
            cumulativeSolved: 'Cumulative Solved Trend',
            contestTrajectory: 'Rating & Performance',
            contestAbility: 'Contest Ability by Period',
            gran14d: 'Biweekly',
            granMonth: 'Monthly',
            granQuarter: 'Quarterly',
            granularityLabel: 'Granularity',
            contestModeLabel: 'Mode',
            metricLabel: 'Metrics',
            metricAvg: 'Avg Rating',
            metricMax: 'Max Rating',
            metricSolved: 'Solved',
            metricAcRate: 'AC Rate',
            metricContests: 'Contests',
            metricSubmissions: 'Submissions',
            kpiTotal: 'Total Submissions',
            kpiSolved: 'Solved',
            kpiContests: 'Contests',
            kpiHighest: 'Highest Rating',
            kpiAvg: 'Avg Rating',
            kpiAcRate: 'AC Rate',
            kpiStreak: 'Max Streak',
            kpiPoints: 'Points',
            count: 'Count',
            periodSolved: 'Solved this period',
            cumulativeTotal: 'Cumulative solved',
            growthSubtitle: 'Active periods only · {count} periods · gaps marked //',
            noActivity: 'No activity yet',
            noData: 'No data yet',
            filterBanner: 'Time slice: {label} · {count} submissions',
            filterReset: 'Reset',
            clickHint: 'Click a point to filter; drag to select a period range',
            periodDetail: 'Period Details',
            hardestSolved: 'Hardest Solved',
            solvedProblems: 'Solved Problems',
            noSolvedInPeriod: 'No solved problems in this period',
            inProgress: 'In progress',
            vsPrev: 'vs previous active period',
            close: 'Close',
            modeContest: 'Contest',
            modeVp: 'VP',
            modeAll: 'Contest + VP',
            officialRating: 'Official Rating',
            simulatedRating: 'Simulated Rating',
            estimatedPerf: 'Estimated Performance',
            unrated: 'Unrated',
            perfContest: 'Performance (Contest)',
            perfVp: 'Performance (VP)',
            sessionReplay: 'Session Replay',
            contestLink: 'Open contest',
            liveSolved: 'Live solved',
            upsolvedAfter: 'Upsolved after contest',
            unsolvedAttempts: 'Attempted, not solved',
            wrongShort: 'WA',
            noRecordedSubmissions: 'No recorded submissions',
            abilityRatings: 'Max Solved & Top-2 Avg',
            abilitySpeed: 'Solve Time by Rating Tier (min)',
            abilityOneShot: 'One-shot AC Rate & Penalty',
            abilityLiveUpsolve: 'Live Solved vs Upsolve',
            topTwoAvg: 'Top-2 Avg',
            maxSolved: 'Max Solved',
            oneShotRate: '1A Rate',
            avgPenalty: 'Avg Wrong Attempts',
            minutes: 'Minutes',
            tier1: '≤1100',
            tier2: '1200–1499',
            tier3: '1500–1799',
            tier4: '≥1800',
            noContestData: 'No contest sessions for this mode yet',
            catalogLoading: 'Loading contest catalog...',
            catalogError: 'Failed to load contest catalog',
            catalogRetry: 'Retry',
            typeContestant: 'Contestant',
            typeOutOfCompetition: 'Out of Competition',
            typeVirtual: 'Virtual',
            typePractice: 'Practice',
            typeOther: 'Other',
            tagsSubtitle: 'All {total} tags · scroll to view',
            tagSolvedCount: 'Solved',
            brushRect: 'Select range',
            brushClear: 'Clear selection',
            replayLiveWrong: '{n} WA live',
            replayNotUpsolved: 'Not upsolved',
            replayUpsolved: 'Upsolved',
        },
        zh: {
            loadingFetch: '正在获取提交数据...',
            loadingProcess: '正在处理数据...',
            loadingDraw: '正在绘制图表...',
            loadingComplete: '加载完成！',
            checking: '正在检查新提交...',
            processing: '处理中...',
            upToDate: '已是最新数据。',
            cachedLoaded: '已从本地缓存加载',
            refreshFailed: '刷新失败，显示缓存数据。',
            retry: '重试',
            pointsHint: '分数按每题首次 AC 计算。',
            streakHint: '连续每天至少一次 AC 的最长天数。',
            fetchError: '加载 Codeforces 数据失败，请稍后重试。',
            titleText: 'Codeforces Analytics Next',
            btnSwitch: 'English',
            btnShare: '分享',
            generating: '生成中...',
            ratings: '按难度统计已解决题目',
            tags: '已解决题目标签',
            lang: '编程语言题量与平均难度',
            verdict: '提交结果分布',
            attempts: '每题尝试次数',
            participant: '参赛类型分布',
            attemptsParticipant: '每题尝试次数与参赛类型分布',
            chartBar: '柱状图',
            chartPie: '饼图',
            chartHBar: '横向',
            chartVBar: '纵向',
            avgDifficulty: '平均难度',
            performance: '解题用时与难度',
            memoryPerf: '内存消耗与难度',
            timeline: '月度活动时间线',
            heatmap: '提交热力图',
            unsolved: '未解决题目 ({n})',
            submissions: '提交次数',
            time: '时间 (分钟)',
            memory: '内存 (KB)',
            rating: '难度',
            points: '获得分数',
            streak: '最长连续',
            days: '天',
            speed: '解题用时',
            try1: '1 次尝试',
            try2: '2 次尝试',
            try3_5: '3-5 次尝试',
            tryMore: '>5 次尝试',
            genErrorConsole: '生成图片失败:',
            genErrorAlert: '生成图片失败，请重试。',
            maRating: '20题移动平均 Rating',
            weakness: '弱点分析 (各标签平均尝试次数)',
            weaknessSubtitle: '共 {shown} 个标签 · 至少 {min} 题 · 不含首次通过 · 滚动查看',
            weaknessSolvedShort: '题',
            weaknessAvg: '平均尝试次数',
            weaknessSolved: '已解决题目',
            weaknessTries: '总尝试次数',
            weaknessExtra: '额外尝试',
            weaknessRef: '整体平均 {value}×',
            otherSlices: '其他',
            showAll: '全部展开',
            collapse: '收起',
            timeOfDay: '提交时段分布',
            errorDiag: '错误类型诊断',
            langDiff: '各语言题目通过测试数分布',
            test1_2: '测试 1-2',
            test3_10: '测试 3-10',
            test11_50: '测试 11-50',
            test50plus: '测试 50+',
            btnSettings: '设置',
            btnEditLayout: '编辑布局',
            btnDoneEditing: '完成编辑',
            layoutLibrary: '控件库',
            libraryHint: '预览全部控件 · 添加你需要的图表',
            widgetOnDashboard: '已在仪表盘',
            layoutReset: '重置布局',
            layoutHint: '拖动卡片排序 · 在卡片上调整宽度',
            widgetWidth: '宽度',
            widgetMoveUp: '上移',
            widgetMoveDown: '下移',
            widgetHide: '隐藏',
            widgetAdd: '添加',
            libraryEmpty: '所有控件都已显示。',
            settingsTitle: '显示设置',
            settingsSave: '保存',
            settingsCancel: '取消',
            themeLabel: '主题',
            languageLabel: '语言',
            themeAuto: '跟随系统',
            themeLight: '浅色',
            themeDark: '深色',
            statsSummary: '数据总览',
            growthVolume: '解题与提交趋势',
            growthRating: '难度趋势',
            growthAcRate: 'AC 率趋势',
            growthContests: '参赛趋势',
            cumulativeSolved: '累计解题趋势',
            contestTrajectory: 'Rating 与单场表现',
            contestAbility: '周期赛时战力',
            gran14d: '双周',
            granMonth: '月度',
            granQuarter: '季度',
            granularityLabel: '粒度',
            contestModeLabel: '模式',
            metricLabel: '指标',
            metricAvg: '平均难度',
            metricMax: '最高难度',
            metricSolved: '题量',
            metricAcRate: 'AC 率',
            metricContests: '参赛数',
            metricSubmissions: '提交数',
            kpiTotal: '总提交',
            kpiSolved: '已解决',
            kpiContests: '参赛场次',
            kpiHighest: '最高难度',
            kpiAvg: '平均难度',
            kpiAcRate: 'AC 率',
            kpiStreak: '最长连续',
            kpiPoints: '获得分数',
            count: '数量',
            periodSolved: '本期新增',
            cumulativeTotal: '累计已解决',
            growthSubtitle: '仅显示活跃周期 · 共 {count} 期 · 断层以 // 标记',
            noActivity: '该时间段暂无做题记录',
            noData: '暂无数据',
            filterBanner: '时间切片：{label} · {count} 条提交',
            filterReset: '重置',
            clickHint: '点击节点可筛选；拖拽可选择连续周期',
            periodDetail: '周期详情',
            hardestSolved: '最高难度题',
            solvedProblems: '已解决题目',
            noSolvedInPeriod: '该周期无已解决题目',
            inProgress: '进行中',
            vsPrev: '较上一活跃周期',
            close: '关闭',
            modeContest: 'Contest',
            modeVp: 'VP',
            modeAll: 'Contest + VP',
            officialRating: '官方 Rating',
            simulatedRating: '模拟 Rating',
            estimatedPerf: '估算表现分',
            unrated: '未计分',
            perfContest: '表现分（正式）',
            perfVp: '表现分（VP）',
            sessionReplay: '单场复盘',
            contestLink: '打开比赛',
            liveSolved: '赛时通过',
            upsolvedAfter: '赛后补题',
            unsolvedAttempts: '尝试未过',
            wrongShort: 'WA',
            noRecordedSubmissions: '无提交记录',
            abilityRatings: '赛时最高难度与 Top-2 均分',
            abilitySpeed: '同难度档位平均耗时（分钟）',
            abilityOneShot: '高压一发准度与平均罚时',
            abilityLiveUpsolve: '当场拿下 vs 赛后补题',
            topTwoAvg: '前二均分',
            maxSolved: '赛时最高难度',
            oneShotRate: '一发通过率',
            avgPenalty: '平均罚时次数',
            minutes: '分钟',
            tier1: '≤1100',
            tier2: '1200–1499',
            tier3: '1500–1799',
            tier4: '≥1800',
            noContestData: '当前模式下暂无比赛记录',
            catalogLoading: '正在加载比赛题目目录...',
            catalogError: '比赛目录加载失败',
            catalogRetry: '重试',
            typeContestant: '正式参赛',
            typeOutOfCompetition: '非正式参赛',
            typeVirtual: '虚拟参赛',
            typePractice: '练习',
            typeOther: '其他',
            tagsSubtitle: '共 {total} 个标签 · 滚动查看全部',
            tagSolvedCount: '已解决',
            brushRect: '框选区间',
            brushClear: '清除选择',
            replayLiveWrong: '赛时 {n} WA',
            replayNotUpsolved: '赛后未补',
            replayUpsolved: '赛后已补',
        },
    };

    function t(key, params) {
        const active = i18n[currentLang] || i18n.en;
        let text = active[key] !== undefined ? active[key] : (i18n.en[key] !== undefined ? i18n.en[key] : key);
        if (params) {
            Object.keys(params).forEach(function (paramKey) {
                text = text.split('{' + paramKey + '}').join(String(params[paramKey]));
            });
        }
        return text;
    }

    function escapeHtml(value) {
        return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
        });
    }

    function typeLabel(participantType) {
        if (participantType === 'CONTESTANT') return t('typeContestant');
        if (participantType === 'OUT_OF_COMPETITION') return t('typeOutOfCompetition');
        if (participantType === 'VIRTUAL') return t('typeVirtual');
        if (participantType === 'PRACTICE') return t('typePractice');
        return t('typeOther');
    }

    function granularityLabel(granularity) {
        if (granularity === '14d') return t('gran14d');
        if (granularity === 'quarter') return t('granQuarter');
        return t('granMonth');
    }

    // --- 设置与全局状态 ---
    function loadSettings() {
        try {
            const raw = localStorage.getItem('cf_analytics_settings');
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (err) {
            return {};
        }
    }

    function saveUserSettings() {
        try { localStorage.setItem('cf_analytics_settings', JSON.stringify(userSettings)); } catch (err) { /* ignore */ }
    }

    function normalizeLanguage(value) {
        return value === 'zh' ? 'zh' : 'en';
    }

    const chartInstances = [];
    let userSettings = loadSettings();
    currentLang = normalizeLanguage(userSettings.language);
    userSettings.language = currentLang;
    if (typeof userSettings.tagsChartShowAll !== 'boolean') userSettings.tagsChartShowAll = false;
    if (typeof userSettings.weaknessChartShowAll !== 'boolean') userSettings.weaknessChartShowAll = false;
    const LEGACY_WIDGET_FLAGS = {
        growthVolumeChart: 'growthChart',
        ratingChartBar: 'ratingChart',
        tagsChartBar: 'tagsChart',
        cumulativeChart: 'cumulativeChart',
        timeOfDayChart: 'timeOfDayChart',
        performanceChart: 'performanceChart',
        memoryChart: 'memoryChart'
    };
    let widgetLayout = chartCatalog.normalizeWidgetLayout(userSettings.widgetLayout);
    if (!widgetLayout) {
        widgetLayout = chartCatalog.defaultWidgetLayout.filter(function (entry) {
            const legacyFlag = LEGACY_WIDGET_FLAGS[entry.id];
            return !legacyFlag || userSettings[legacyFlag] !== false;
        }).map(function (entry) { return { id: entry.id, width: entry.width }; });
    }
    let layoutEditing = false;
    let dragWidgetId = null;
    let libraryPreviewCharts = [];
    let lastRenderedData = null;
    let currentAnalytics = null;
    let currentSubmissions = null;
    let currentHandle = '';
    let currentRatings = [];
    let contestSessions = [];
    const GRANULARITY_OPTIONS = ['14d', 'month', 'quarter'];
    const CONTEST_MODE_OPTIONS = ['contest', 'vp', 'all'];
    const ABILITY_METRIC_OPTIONS = ['ratings', 'speed', 'oneShot', 'liveUpsolve'];
    let growthGranularity = GRANULARITY_OPTIONS.indexOf(userSettings.growthGranularity) !== -1 ? userSettings.growthGranularity : 'month';
    let contestAbilityMode = CONTEST_MODE_OPTIONS.indexOf(userSettings.contestAbilityMode) !== -1 ? userSettings.contestAbilityMode : 'all';
    let contestAbilityGranularity = GRANULARITY_OPTIONS.indexOf(userSettings.contestAbilityGranularity) !== -1 ? userSettings.contestAbilityGranularity : 'month';
    let contestAbilityMetric = ABILITY_METRIC_OPTIONS.indexOf(userSettings.contestAbilityMetric) !== -1 ? userSettings.contestAbilityMetric : 'ratings';
    let contestTrajectoryMode = CONTEST_MODE_OPTIONS.indexOf(userSettings.contestTrajectoryMode) !== -1 ? userSettings.contestTrajectoryMode : 'all';
    let tagsChartShowAll = userSettings.tagsChartShowAll;
    let weaknessChartShowAll = userSettings.weaknessChartShowAll;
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

    function getRatingColor(rating) {
        if (rating >= 3000) return '#FF0000';
        if (rating >= 2600) return '#FF3333';
        if (rating >= 2400) return '#FF7777';
        if (rating >= 2300) return '#FFBB55';
        if (rating >= 2100) return '#FFCC88';
        if (rating >= 1900) return '#FF88FF';
        if (rating >= 1600) return '#CCCCFF';
        if (rating >= 1400) return '#77DDBB';
        if (rating >= 1200) return '#77FF77';
        return '#CCCCCC';
    }

    let exportViewportWidth = null;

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
        if (spec.kind === 'categorical' || spec.kind === 'categoricalPair') return '400px';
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
        const modal = document.getElementById('cf-settings-modal');
        if (modal) modal.remove();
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
            '#cf-analytics-wrapper .cf-drag-handle { cursor: grab; padding: 2px 6px; border: 1px solid var(--cf-border); border-radius: 4px; user-select: none; line-height: 1.2; }',
            '#cf-analytics-wrapper .cf-card-dragging { opacity: 0.55; outline: 1px dashed var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-layout-editing [data-cf-widget-id] { outline: 1px dashed var(--cf-border); outline-offset: -1px; }',
            '#cf-analytics-wrapper.cf-export-mode .cf-layout-toolbar, #cf-analytics-wrapper.cf-export-mode .cf-card-edit-bar, #cf-analytics-wrapper.cf-export-mode .cf-filter-banner, #cf-analytics-wrapper.cf-export-mode .cf-controls-row { display: none !important; }',
            '@keyframes cf-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }',
            '#cf-analytics-wrapper .cf-kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin: 0 0 14px; }',
            '#cf-analytics-wrapper .cf-progress-row { display: none; align-items: center; gap: 12px; margin: -5px 0 15px; padding: 8px 12px; background: var(--cf-card); border: 1px solid var(--cf-border); border-left: 3px solid var(--cf-loading-accent); border-radius: 0 4px 4px 0; }',
            '#cf-analytics-wrapper .cf-progress-text { flex: 1; color: var(--cf-title); font-size: 0.9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
            '#cf-analytics-wrapper .cf-progress-track { flex: 0 1 220px; height: 6px; background: var(--cf-loading-track); border-radius: 3px; overflow: hidden; }',
            '#cf-analytics-wrapper .cf-progress-bar { width: 0%; height: 100%; background: var(--cf-loading-accent); transition: width 0.2s; }',
            '#cf-analytics-wrapper .cf-progress-percent { font-size: 0.85em; color: var(--cf-muted); min-width: 3em; text-align: right; }',
            '#cf-analytics-wrapper .cf-controls-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: 100%; margin: 0 0 4px; }',
            '#cf-analytics-wrapper .cf-card-controls { display: flex; flex-direction: column; gap: 6px; width: 100%; margin: 0 0 8px; }',
            '#cf-analytics-wrapper .cf-card-controls .cf-controls-row { margin: 0; }',
            '#cf-analytics-wrapper .cf-card-chart { flex: 1 1 0; min-height: 0; width: 100%; }',
            '#cf-analytics-wrapper .cf-controls-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }',
            '#cf-analytics-wrapper .cf-controls-label { font-size: 0.85em; color: var(--cf-muted); margin-right: 2px; }',
            '#cf-analytics-wrapper .cf-chip-btn { padding: 4px 10px; border: 1px solid var(--cf-border); border-radius: 999px; background: var(--cf-card); color: var(--cf-text); cursor: pointer; font-size: 0.85em; line-height: 1.4; transition: background 0.15s, border-color 0.15s; }',
            '#cf-analytics-wrapper .cf-chip-btn:hover { border-color: var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-chip-btn.cf-chip-active { border-color: var(--cf-accent); background: var(--cf-accent-soft); color: var(--cf-accent); font-weight: bold; }',
            '#cf-analytics-wrapper .cf-spinner { width: 32px; height: 32px; border: 3px solid var(--cf-border); border-top-color: var(--cf-accent); border-radius: 50%; animation: cf-spin 1s linear infinite; }',
            '#cf-analytics-wrapper .cf-pie-legend { flex: 0 0 32%; min-width: 0; height: 100%; overflow-y: auto; padding: 36px 2px 10px 2px; box-sizing: border-box; scrollbar-color: var(--cf-muted) transparent; }',
            '#cf-analytics-wrapper .cf-drawer { width: 100%; box-sizing: border-box; padding: 1.2em 1.5em; background: var(--cf-card); border: 1px solid var(--cf-border); border-left: 4px solid var(--cf-accent); border-radius: 4px; color: var(--cf-text); font-size: 0.9em; }',
            '#cf-analytics-wrapper .cf-drawer-header { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }',
            '#cf-analytics-wrapper .cf-drawer-title { font-weight: bold; color: var(--cf-title); font-size: 1.05em; }',
            '#cf-analytics-wrapper .cf-close-btn { border: 1px solid var(--cf-border); background: transparent; color: var(--cf-muted); border-radius: 4px; cursor: pointer; padding: 2px 8px; font-size: 1em; }',
            '#cf-analytics-wrapper .cf-close-btn:hover { color: var(--cf-accent); border-color: var(--cf-accent); }',
            '#cf-analytics-wrapper .cf-problem-list { display: flex; flex-direction: column; gap: 6px; margin: 6px 0 10px; }',
            '#cf-analytics-wrapper .cf-problem-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; line-height: 1.5; }',
            '#cf-analytics-wrapper .cf-problem-link { color: var(--cf-accent); text-decoration: none; }',
            '#cf-analytics-wrapper .cf-problem-link:hover { text-decoration: underline; }',
            '#cf-analytics-wrapper .cf-badge { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.8em; border: 1px solid var(--cf-border); color: var(--cf-muted); white-space: nowrap; }',
            '#cf-analytics-wrapper .cf-badge-rating { color: #1f2328; border: none; font-weight: bold; }',
            '#cf-analytics-wrapper .cf-badge-ok { color: #ffffff; border: none; background: #2da44e; font-weight: bold; }',
            '#cf-analytics-wrapper .cf-section-label { margin: 10px 0 4px; font-weight: bold; color: var(--cf-title); font-size: 0.95em; }',
            '#cf-analytics-wrapper .cf-muted { color: var(--cf-muted); }',
            '#cf-analytics-wrapper .cf-meta-row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; color: var(--cf-muted); font-size: 0.9em; margin-bottom: 4px; }',
        ].join('\n');
    }

    function applyWrapperTheme(container) {
        const tokens = getTheme();
        container.style.cssText = 'margin-top: 2em; padding: 20px; background: ' + tokens.background + '; border: 1px solid ' + tokens.border + '; border-radius: 8px; box-sizing: border-box; color: ' + tokens.text + ';';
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
            [['cf-edit-btn', layoutEditing ? 'btnDoneEditing' : 'btnEditLayout'], ['cf-settings-btn', 'btnSettings'], ['cf-share-btn', 'btnShare'], ['cf-lang-toggle', 'btnSwitch']].forEach(function (pair) {
                const btn = document.getElementById(pair[0]);
                if (!btn) return;
                btn.textContent = t(pair[1]);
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

    function buildWidgetPreviewOption(spec, tokens) {
        const axisLabel = { color: tokens.muted, fontSize: 10 };
        function splitLine() {
            return { lineStyle: { color: tokens.split } };
        }
        function xAxis(labels, extra) {
            return Object.assign({
                type: 'category',
                data: labels,
                axisLabel: Object.assign({}, axisLabel, { interval: 0, hideOverlap: true }),
                axisLine: { lineStyle: { color: tokens.border } },
                axisTick: { show: false }
            }, extra || {});
        }
        function yAxis(extra) {
            return Object.assign({
                type: 'value',
                axisLabel: Object.assign({}, axisLabel),
                splitLine: splitLine(),
                axisLine: { show: false },
                axisTick: { show: false }
            }, extra || {});
        }
        function line(name, data, color, extra) {
            return Object.assign({
                name: name,
                type: 'line',
                data: data,
                symbol: 'none',
                lineStyle: { width: 1.5, color: color },
                itemStyle: { color: color }
            }, extra || {});
        }
        function pieOption(entries, title) {
            const colors = pieColors(entries.length);
            const option = {
                animation: false,
                tooltip: { show: false },
                series: [{
                    type: 'pie',
                    radius: ['46%', '72%'],
                    center: ['50%', '54%'],
                    label: { show: false },
                    labelLine: { show: false },
                    data: entries.map(function (entry, index) {
                        return { name: entry[0], value: entry[1], itemStyle: { color: colors[index % colors.length] } };
                    })
                }]
            };
            if (title) {
                option.title = { text: title, left: 'center', top: 2, textStyle: { color: tokens.muted, fontSize: 10, fontWeight: 'normal' } };
            }
            return option;
        }
        function verticalBars(entries, colors, horizontal, title) {
            const labels = entries.map(function (entry) { return entry[0]; });
            const values = entries.map(function (entry, index) {
                return { value: entry[1], itemStyle: { color: colors ? colors[index % colors.length] : tokens.accent } };
            });
            if (horizontal) {
                const option = {
                    animation: false,
                    tooltip: { show: false },
                    grid: { left: 56, right: 14, top: title ? 24 : 12, bottom: 20, containLabel: false },
                    xAxis: yAxis(),
                    yAxis: {
                        type: 'category',
                        inverse: true,
                        data: labels,
                        axisLabel: Object.assign({}, axisLabel),
                        axisLine: { show: false },
                        axisTick: { show: false }
                    },
                    series: [{ type: 'bar', barMaxWidth: 10, data: values }]
                };
                if (title) {
                    option.title = { text: title, left: 'center', top: 2, textStyle: { color: tokens.muted, fontSize: 10, fontWeight: 'normal' } };
                }
                return option;
            }
            const option = {
                animation: false,
                tooltip: { show: false },
                grid: { left: 34, right: 14, top: title ? 24 : 12, bottom: 22, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis(),
                series: [{ type: 'bar', barMaxWidth: 14, data: values }]
            };
            if (title) {
                option.title = { text: title, left: 'center', top: 2, textStyle: { color: tokens.muted, fontSize: 10, fontWeight: 'normal' } };
            }
            return option;
        }
        const labels = ['1', '2', '3', '4', '5', '6'];
        if (spec.kind === 'growth') {
            const option = {
                animation: false,
                tooltip: { show: false },
                grid: { left: 38, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis(),
                series: []
            };
            if (growthSpecHasMetric(spec, 'solved')) {
                option.series.push({ name: 'Solved', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [4, 7, 3, 9, 6, 8] });
            }
            if (growthSpecHasMetric(spec, 'submissions')) {
                option.series.push(line('Submissions', [12, 21, 9, 27, 18, 24], '#90a4ae'));
            }
            if (growthSpecHasMetric(spec, 'avg')) {
                option.series.push(line('Avg', [1100, 1250, 1180, 1400, 1350, 1500], tokens.accent));
            }
            if (growthSpecHasMetric(spec, 'max')) {
                option.series.push(line('Max', [1400, 1600, 1500, 1800, 1750, 1900], '#ff867c'));
            }
            if (growthSpecHasMetric(spec, 'acRate')) {
                option.yAxis.max = 100;
                option.series.push(line('AC Rate', [42, 55, 48, 63, 58, 71], '#2da44e'));
            }
            if (growthSpecHasMetric(spec, 'contests')) {
                option.series.push({ name: 'Contests', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [1, 3, 2, 4, 2, 3] });
            }
            return option;
        }
        if (spec.kind === 'cumulative') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 38, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis(),
                series: [line('Cumulative', [3, 7, 12, 18, 25, 31], tokens.accent, { areaStyle: { color: tokens.accentSoft } })]
            };
        }
        if (spec.kind === 'contestTrajectory') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 42, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(labels),
                yAxis: yAxis({ scale: true }),
                series: [
                    line('Official', [1400, 1430, 1470, 1520, 1550, 1590], '#2da44e', { symbol: 'circle', symbolSize: 4 }),
                    line('Simulated', [1380, 1410, 1460, 1500, 1540, 1570], '#ff867c', { lineStyle: { width: 1.5, type: 'dashed', color: '#ff867c' } })
                ]
            };
        }
        if (spec.kind === 'contestAbility') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 34, right: 34, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(['1', '2', '3', '4', '5']),
                yAxis: [yAxis(), yAxis({ position: 'right', splitLine: { show: false } })],
                series: [
                    { name: 'Solved', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [3, 5, 4, 6, 7] },
                    line('Rating', [1450, 1520, 1480, 1600, 1650], '#ff867c', { yAxisIndex: 1, symbol: 'circle', symbolSize: 3 })
                ]
            };
        }
        if (spec.kind === 'rating') {
            const entries = [['800', 2], ['1100', 6], ['1400', 9], ['1700', 7], ['2000', 4], ['2300', 1]];
            if (spec.view === 'pie') return pieOption(entries);
            return verticalBars(entries, entries.map(function (entry) { return getRatingColor(Number(entry[0])); }), false);
        }
        if (spec.kind === 'tagsBar' || spec.kind === 'weakness') {
            const entries = spec.kind === 'tagsBar'
                ? [['DP', 18], ['Greedy', 14], ['Math', 11], ['Graph', 8], ['String', 6]]
                : [['DP', 2.1], ['Greedy', 1.8], ['Math', 1.6], ['Graph', 1.4], ['String', 1.2]];
            if (spec.view === 'pie') return pieOption(entries);
            return verticalBars(entries, spec.kind === 'weakness' ? ['#ff867c', '#ffa270', '#ffd95b', '#8e99f3', '#64d8cb'] : null, true);
        }
        if (spec.kind === 'langStats') {
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 32, right: 34, top: 14, bottom: 24, containLabel: false },
                xAxis: xAxis(['C++', 'Py', 'Java', 'C#', 'Rust']),
                yAxis: [yAxis(), yAxis({ position: 'right', splitLine: { show: false } })],
                series: [
                    { name: 'Solved', type: 'bar', barMaxWidth: 14, itemStyle: { color: tokens.accent }, data: [42, 28, 12, 8, 5] },
                    line('Avg', [1350, 1200, 1150, 1300, 1600], '#ff867c', { yAxisIndex: 1, symbol: 'diamond', symbolSize: 5, lineStyle: { width: 1.5, type: 'dashed', color: '#ff867c' } })
                ]
            };
        }
        if (spec.kind === 'categorical') {
            let entries = [];
            let title = '';
            if (spec.dataKey === 'verdicts') entries = [['OK', 42], ['WA', 18], ['TLE', 7], ['MLE', 3]];
            else if (spec.dataKey === 'speedAnalysis' || spec.dataKey === 'attempts') {
                entries = [[t('try1'), 12], [t('try2'), 8], [t('try3_5'), 5], [t('tryMore'), 2]];
                title = spec.dataKey === 'attempts' ? t('attempts') : '';
            } else if (spec.dataKey === 'participantType') {
                entries = [[t('typeContestant'), 15], [t('typeVirtual'), 8], [t('typePractice'), 4], [t('typeOther'), 1]];
                title = t('participant');
            } else if (spec.dataKey === 'errorDiagnosis') {
                entries = [['WA 1', 9], ['WA 2', 6], ['RE', 4], ['TLE', 2]];
            } else {
                entries = [['A', 4], ['B', 2], ['C', 1]];
            }
            if (spec.view === 'pie') return pieOption(entries, title);
            return verticalBars(entries, null, spec.view === 'hBar', title);
        }
        if (spec.kind === 'scatter') {
            const memory = spec.metric === 'memory';
            const xs = [900, 1100, 1300, 1500, 1700, 1900, 2100, 2300];
            const ys = memory ? [12000, 18000, 9000, 22000, 15000, 26000, 14000, 20000] : [12, 25, 18, 45, 30, 62, 40, 55];
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 42, right: 14, top: 14, bottom: 24, containLabel: false },
                xAxis: yAxis({ min: 800, max: 2400 }),
                yAxis: yAxis({ scale: true }),
                series: [{
                    type: 'scatter',
                    symbolSize: 5,
                    itemStyle: { color: tokens.accent },
                    data: xs.map(function (x, index) { return [x, ys[index]]; })
                }]
            };
        }
        if (spec.kind === 'timeOfDay') {
            const values = [1, 0, 0, 0, 0, 1, 2, 4, 6, 7, 8, 9, 7, 6, 8, 10, 11, 9, 12, 15, 14, 11, 7, 3];
            return {
                animation: false,
                tooltip: { show: false },
                grid: { left: 30, right: 12, top: 12, bottom: 22, containLabel: false },
                xAxis: xAxis(values.map(function (_, index) { return String(index); }), {
                    axisLabel: { color: tokens.muted, fontSize: 10, interval: 5 }
                }),
                yAxis: yAxis(),
                series: [{ type: 'bar', barMaxWidth: 8, itemStyle: { color: tokens.accent }, data: values }]
            };
        }
        return pieOption([['A', 3], ['B', 2], ['C', 1]]);
    }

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
        if (spec.kind === 'categoricalPair') {
            const pair = document.createElement('div');
            pair.style.cssText = 'display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4px; width: 100%; height: 100%;';
            host.appendChild(pair);
            const parts = [
                Object.assign({}, spec, { kind: 'categorical', dataKey: 'attempts' }),
                Object.assign({}, spec, { kind: 'categorical', dataKey: 'participantType' })
            ];
            parts.forEach(function (part) {
                const cell = document.createElement('div');
                cell.style.cssText = 'min-width: 0; height: 100%;';
                pair.appendChild(cell);
                const chart = echarts.init(cell);
                chart.setOption(buildWidgetPreviewOption(part, tokens));
                libraryPreviewCharts.push(chart);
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
        btn.style.cssText = 'padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 0.9em;';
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
            actions.appendChild(makeHeaderButton('cf-lang-toggle', t('btnSwitch'), function () {
                if (progressActive) return;
                currentLang = normalizeLanguage(currentLang === 'en' ? 'zh' : 'en');
                userSettings.language = currentLang;
                saveUserSettings();
                redrawCurrent();
            }));
        }
        applyWrapperTheme(container);
        renderLayoutToolbar();
        initDashboardDragAndDrop();
        return container;
    }

    function openSettingsModal() {
        const existing = document.getElementById('cf-settings-modal');
        if (existing) existing.remove();
        const tokens = getTheme();
        const overlay = document.createElement('div');
        overlay.id = 'cf-settings-modal';
        overlay.style.cssText = 'position: fixed; inset: 0; background: ' + tokens.modalOverlay + '; z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px;';
        const modal = document.createElement('div');
        modal.style.cssText = 'background: ' + tokens.modalBg + '; border: 1px solid ' + tokens.modalBorder + '; color: ' + tokens.modalText + '; border-radius: 8px; padding: 20px; width: min(560px, 100%); max-height: 80vh; overflow: auto; box-sizing: border-box; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);';
        const heading = document.createElement('h3');
        heading.textContent = t('settingsTitle');
        heading.style.cssText = 'margin: 0 0 12px; font-size: 1.15em;';
        modal.appendChild(heading);

        const themeRow = document.createElement('label');
        themeRow.style.cssText = 'display: flex; align-items: center; gap: 8px; margin: 12px 0; font-size: 0.9em;';
        const themeLabel = document.createElement('span');
        themeLabel.textContent = t('themeLabel');
        const select = document.createElement('select');
        select.id = 'cf-theme-select';
        select.style.cssText = 'padding: 4px 8px; background: ' + tokens.card + '; color: ' + tokens.text + '; border: 1px solid ' + tokens.border + '; border-radius: 4px;';
        [['auto', 'themeAuto'], ['light', 'themeLight'], ['dark', 'themeDark']].forEach(function (item) {
            const option = document.createElement('option');
            option.value = item[0];
            option.textContent = t(item[1]);
            select.appendChild(option);
        });
        select.value = getThemeSetting();
        themeRow.appendChild(themeLabel);
        themeRow.appendChild(select);
        modal.appendChild(themeRow);

        const languageRow = document.createElement('label');
        languageRow.style.cssText = 'display: flex; align-items: center; gap: 8px; margin: 12px 0; font-size: 0.9em;';
        const languageLabel = document.createElement('span');
        languageLabel.textContent = t('languageLabel');
        const languageSelect = document.createElement('select');
        languageSelect.id = 'cf-language-select';
        languageSelect.style.cssText = 'padding: 4px 8px; background: ' + tokens.card + '; color: ' + tokens.text + '; border: 1px solid ' + tokens.border + '; border-radius: 4px;';
        [['en', 'English'], ['zh', '中文']].forEach(function (item) {
            const option = document.createElement('option');
            option.value = item[0];
            option.textContent = item[1];
            languageSelect.appendChild(option);
        });
        languageSelect.value = currentLang;
        languageRow.appendChild(languageLabel);
        languageRow.appendChild(languageSelect);
        modal.appendChild(languageRow);

        const footer = document.createElement('div');
        footer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px;';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.textContent = t('settingsCancel');
        cancelBtn.style.cssText = 'padding: 6px 14px; border-radius: 4px; cursor: pointer; background: ' + tokens.modalCancelBg + '; border: 1px solid ' + tokens.modalCancelBorder + '; color: ' + tokens.modalCancelText + ';';
        cancelBtn.addEventListener('click', function () { overlay.remove(); });
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.id = 'cf-settings-save';
        saveBtn.textContent = t('settingsSave');
        saveBtn.style.cssText = 'padding: 6px 14px; border-radius: 4px; cursor: pointer; background: ' + tokens.modalSaveBg + '; border: none; color: ' + tokens.modalSaveText + ';';
        saveBtn.addEventListener('click', function () {
            userSettings.theme = select.value;
            currentLang = normalizeLanguage(languageSelect.value);
            userSettings.language = currentLang;
            saveUserSettings();
            overlay.remove();
            redrawCurrent();
        });
        footer.appendChild(cancelBtn);
        footer.appendChild(saveBtn);
        modal.appendChild(footer);
        overlay.appendChild(modal);
        overlay.addEventListener('click', function (event) {
            if (event.target === overlay) overlay.remove();
        });
        document.body.appendChild(overlay);
    }

    // --- 进度、占位与辅助 ---
    function setControlsDisabled(disabled) {
        ['cf-edit-btn', 'cf-settings-btn', 'cf-share-btn', 'cf-lang-toggle'].forEach(function (id) {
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
        return document.getElementById('cf-analytics-dashboard') || (document.getElementById('cf-analytics-wrapper') || document).querySelector('.cf-widget-grid');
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

    // --- 导出（临时展开所有面板） ---
    async function exportDashboardImage() {
        if (progressActive) return;
        const btn = document.getElementById('cf-share-btn');
        const wrapper = document.getElementById('cf-analytics-wrapper');
        if (!btn || !wrapper) return;
        const originalLabel = btn.textContent;
        const originalDisabled = btn.disabled;
        const originalOpacity = btn.style.opacity;
        const headerActions = document.getElementById('cf-header-actions');
        const progressRow = document.getElementById('cf-progress-row');
        const titleEl = document.getElementById('cf-dashboard-title');
        const originalTitle = titleEl ? titleEl.textContent : '';
        const originalWidth = wrapper.style.width;
        const originalMaxWidth = wrapper.style.maxWidth;
        const previousExportViewportWidth = exportViewportWidth;
        const originalHeaderDisplay = headerActions ? headerActions.style.display : '';
        const originalProgressDisplay = progressRow ? progressRow.style.display : '';
        const wasLayoutEditing = layoutEditing;
        btn.textContent = t('generating');
        btn.disabled = true;
        btn.style.opacity = '0.7';
        try {
            if (!catalogState.loaded) {
                try { await ensureCatalogData(); } catch (catErr) { console.warn('Catalog load failed during export:', catErr); }
            }
            if (headerActions) headerActions.style.display = 'none';
            if (progressRow) progressRow.style.display = 'none';
            wrapper.classList.add('cf-export-mode');
            if (wasLayoutEditing) wrapper.classList.remove('cf-layout-editing');
            if (titleEl) titleEl.textContent = t('titleText') + (currentHandle ? ' @' + currentHandle : '');
            wrapper.style.width = '1200px';
            wrapper.style.maxWidth = '1200px';
            exportViewportWidth = 1200;
            renderKpiRow();
            renderFilterBanner();
            disposeCharts();
            clearDashboard();
            await renderDashboard({ progress: false, exporting: true });
            await new Promise(function (resolve) { setTimeout(resolve, 800); });
            const canvas = await html2canvas(wrapper, {
                scale: 2,
                useCORS: true,
                backgroundColor: getTheme().background,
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
            wrapper.classList.remove('cf-export-mode');
            wrapper.style.width = originalWidth;
            wrapper.style.maxWidth = originalMaxWidth;
            exportViewportWidth = previousExportViewportWidth;
            lastCompactViewport = getEffectiveViewportWidth() < 800;
            if (titleEl) titleEl.textContent = originalTitle || t('titleText');
            if (headerActions) headerActions.style.display = originalHeaderDisplay || 'flex';
            if (progressRow) progressRow.style.display = originalProgressDisplay || '';
            if (wasLayoutEditing) wrapper.classList.add('cf-layout-editing');
            btn.textContent = originalLabel || t('btnShare');
            btn.disabled = originalDisabled;
            btn.style.opacity = originalOpacity;
            renderLayoutToolbar();
            renderFilterBanner();
            if (currentAnalytics && currentSubmissions && !progressActive) {
                await redrawCurrent();
            } else {
                chartInstances.forEach(function (chart) {
                    try { chart.resize(); } catch (err) { /* ignore */ }
                });
            }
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
            extraCssText: 'border-radius: 6px;'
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

    function formatDate(seconds) {
        const n = Number(seconds);
        if (!Number.isFinite(n)) return '';
        try { return new Date(n * 1000).toLocaleDateString(); } catch (err) { return ''; }
    }

    function formatClock(seconds) {
        const total = Number(seconds);
        if (!Number.isFinite(total) || total < 0 || total >= 2147483647) return '';
        const rounded = Math.max(0, Math.round(total));
        const h = Math.floor(rounded / 3600);
        const m = Math.floor((rounded % 3600) / 60);
        const s = rounded % 60;
        const mm = (m < 10 ? '0' : '') + m;
        const ss = (s < 10 ? '0' : '') + s;
        return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
    }

    function validRelativeSeconds(problem) {
        const rel = Number(problem && problem.relativeTimeSeconds);
        return Number.isFinite(rel) && rel >= 0 && rel < 2147483647 ? rel : null;
    }

    function problemUrl(contestId, index) {
        const id = Number(contestId);
        if (!Number.isFinite(id) || index === undefined || index === null || index === '') return '';
        return 'https://codeforces.com/' + (id < 10000 ? 'problemset/problem/' : 'problemset/gymProblem/') + id + '/' + encodeURIComponent(String(index));
    }

    function contestUrl(contestId) {
        const id = Number(contestId);
        if (!Number.isFinite(id)) return '';
        return 'https://codeforces.com/' + (id < 10000 ? 'contest/' : 'gym/') + id;
    }

    function ratingBadgeHtml(rating) {
        const value = Number(rating);
        if (!Number.isFinite(value) || value <= 0) return '';
        return '<span class="cf-badge cf-badge-rating" style="background: ' + getRatingColor(value) + ';">' + value + '</span>';
    }

    function problemRowHtml(problem, options) {
        const opts = options || {};
        const name = escapeHtml((problem.index ? problem.index + '. ' : '') + (problem.name || problem.problemKey || ''));
        const hasUrl = problem.contestId !== undefined && problem.contestId !== null && problem.index !== undefined && problem.index !== null;
        const url = hasUrl ? problemUrl(problem.contestId, problem.index) : '';
        const rating = ratingBadgeHtml(problem.rating);
        let extra = '';
        if (opts.extraText) extra += ' ' + opts.extraText;
        if (opts.attemptText) extra += ' <span class="cf-badge' + (opts.attemptOk ? ' cf-badge-ok' : '') + '">' + escapeHtml(opts.attemptText) + '</span>';
        return '<div class="cf-problem-row">' + (url ? '<a class="cf-problem-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' + name + '</a>' : '<span>' + name + '</span>') + rating + extra + '</div>';
    }

    function deltaHtml(delta, currentPeriod, isTotal, tokens) {
        if (!delta || !delta.direction) return '';
        if (isTotal && currentPeriod && delta.direction === 'down') {
            return ' <span style="color:' + tokens.muted + ';">· ' + escapeHtml(t('inProgress')) + '</span>';
        }
        let arrow = '–';
        let color = tokens.muted;
        if (delta.direction === 'up') { arrow = '▲'; color = '#2da44e'; }
        else if (delta.direction === 'down') { arrow = '▼'; color = '#f85149'; }
        const diff = Number(delta.diff);
        let diffText = '';
        if (Number.isFinite(diff)) {
            const rounded = Math.abs(diff) >= 10 ? Math.round(diff) : Math.round(diff * 100) / 100;
            diffText = (rounded > 0 ? '+' : '') + rounded;
        }
        return ' <span style="color:' + color + '; font-weight: bold;">' + arrow + ' ' + diffText + '</span>';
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

    function redrawGrowthWidgets() {
        getLayoutSpecs().forEach(function (spec) {
            if (spec.kind === 'growth' || spec.kind === 'cumulative') redrawChartCard(spec.id);
        });
    }

    function buildGrowthControls() {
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
        return row;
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

    const PIE_TOP_N = 8;

    function mergePieEntries(entries) {
        const normalized = (Array.isArray(entries) ? entries : []).map(function (entry) {
            if (Array.isArray(entry)) {
                return { label: String(entry[0] === undefined ? '' : entry[0]), value: Number(entry[1]) || 0 };
            }
            if (!entry || typeof entry !== 'object') return null;
            const copy = Object.assign({}, entry);
            if (copy.label === undefined && copy[0] !== undefined) copy.label = copy[0];
            if (copy.value === undefined && copy[1] !== undefined) copy.value = copy[1];
            copy.label = String(copy.label === undefined ? '' : copy.label);
            copy.value = Number(copy.value) || 0;
            return copy;
        }).filter(function (entry) { return entry && entry.value > 0; });
        normalized.sort(function (a, b) { return b.value - a.value; });
        if (normalized.length <= PIE_TOP_N) return normalized;
        const head = normalized.slice(0, PIE_TOP_N);
        const tail = normalized.slice(PIE_TOP_N);
        const weighted = tail.every(function (entry) { return typeof entry.solved === 'number' && typeof entry.tries === 'number'; });
        if (weighted) {
            const solved = tail.reduce(function (sum, entry) { return sum + entry.solved; }, 0);
            const tries = tail.reduce(function (sum, entry) { return sum + entry.tries; }, 0);
            head.push({
                label: t('otherSlices'),
                value: solved > 0 ? tries / solved : 0,
                isOther: true,
                mergedCount: tail.length,
                solved: solved,
                tries: tries
            });
        } else {
            const value = tail.reduce(function (sum, entry) { return sum + entry.value; }, 0);
            head.push({
                label: t('otherSlices'),
                value: value,
                isOther: true,
                mergedCount: tail.length
            });
        }
        return head;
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
            swatch.style.cssText = 'width: 12px; height: 12px; border-radius: 2px; flex: 0 0 auto; margin-top: 2px; background: ' + sliceColors[index] + '; box-sizing: border-box;';
            const text = document.createElement('span');
            text.style.cssText = 'min-width: 0; word-break: break-word;';
            text.textContent = options && typeof options.legendFormatter === 'function' ? options.legendFormatter(entry) : entry.label + ' : ' + entry.value;
            row.appendChild(swatch);
            row.appendChild(text);
            legendList.appendChild(row);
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

    const SPEED_BUCKETS = ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h'];
    const ATTEMPT_KEYS = ['try1', 'try2', 'try3_5', 'tryMore'];
    const PARTICIPANT_PRIORITY = ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL', 'PRACTICE'];

    function buildOrderedEntries(data, keys, labelFor) {
        const source = data || {};
        const ordered = [];
        (keys || []).forEach(function (key) { ordered.push(key); });
        Object.keys(source).forEach(function (key) {
            if (ordered.indexOf(key) === -1) ordered.push(key);
        });
        return ordered.map(function (key) {
            return { key: key, label: labelFor(key), value: Number(source[key]) || 0 };
        });
    }

    function buildSpeedEntries(data) {
        return SPEED_BUCKETS.map(function (key) {
            return { key: key, label: key, value: Number(data && data[key]) || 0 };
        });
    }

    function buildAttemptEntries(data) {
        return buildOrderedEntries(data, ATTEMPT_KEYS, function (key) { return t(key); })
            .filter(function (entry) { return entry.value > 0; });
    }

    function buildParticipantEntries(data) {
        return buildOrderedEntries(data, PARTICIPANT_PRIORITY, typeLabel)
            .filter(function (entry) { return entry.value > 0; });
    }

    function buildSortedCountEntries(data, labelFor) {
        return Object.keys(data || {}).map(function (key) {
            return { key: key, label: labelFor ? labelFor(key) : key, value: Number(data[key]) || 0 };
        }).filter(function (entry) { return entry.value > 0; }).sort(function (a, b) {
            return (b.value - a.value) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
        });
    }

    function buildCategoricalEntries(spec, raw) {
        if (spec.dataKey === 'speedAnalysis') return buildSpeedEntries(raw || {});
        if (spec.dataKey === 'attempts') return buildAttemptEntries(raw || {});
        if (spec.dataKey === 'verdicts') return buildSortedCountEntries(raw || {}, function (key) { return t(key); });
        if (spec.dataKey === 'errorDiagnosis') {
            const localized = spec.localizeKeys ? localizeData(raw) : raw;
            return buildSortedCountEntries(localized || {});
        }
        return [];
    }

    function categoricalVBarLabel(tokens, entries, compact) {
        const maxLength = entries.reduce(function (max, entry) { return Math.max(max, String(entry.label).length); }, 0);
        const rotate = entries.length > 6 || maxLength > 8 ? 28 : 0;
        return { color: tokens.axis, interval: entries.length <= 6 ? 0 : 'auto', rotate: rotate, width: compact ? 80 : 110, overflow: 'truncate', fontSize: compact ? 10 : 11 };
    }

    function categoricalBarTooltip(tokens, entries, axisName) {
        const total = entries.reduce(function (sum, entry) { return sum + entry.value; }, 0);
        return Object.assign({}, getTooltipStyle(tokens), {
            trigger: 'axis',
            axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
            formatter: function (params) {
                const first = Array.isArray(params) ? params[0] : params;
                if (!first) return '';
                const entry = entries[first.dataIndex];
                if (!entry) return '';
                const pct = total > 0 ? (entry.value / total * 100).toFixed(1) : '0.0';
                return '<b>' + escapeHtml(entry.label) + '</b><br/>' + axisName + ': ' + entry.value + ' (' + pct + '%)';
            }
        });
    }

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

    function drawPairSubchart(host, titleText, entries, view, compact, height, axisName) {
        const tokens = getTheme();
        host.style.height = height + 'px';
        host.style.width = '100%';
        host.style.minWidth = '0';
        if (!entries.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'height: 100%; display: flex; align-items: center; justify-content: center; color: ' + tokens.muted + '; font-size: 0.9em;';
            empty.textContent = t('noData');
            host.appendChild(empty);
            return;
        }
        if (view === 'pie') {
            host.style.display = 'flex';
            host.style.flexDirection = 'column';
            host.style.minHeight = '0';
            renderPieBody(host, titleText, entries);
            return;
        }
        const myChart = initChartOn(host);
        if (!myChart) return;
        const tooltip = categoricalBarTooltip(tokens, entries, axisName);
        if (view === 'hBar') {
            myChart.setOption({
                animation: false,
                title: getTitleStyle(titleText, tokens),
                tooltip: tooltip,
                grid: { left: getLabelColumnWidth('categorical', compact) + 12, right: 24, top: 42, bottom: 36, containLabel: false },
                xAxis: Object.assign({}, valueAxis(tokens, { minInterval: 1 }), { name: axisName, nameTextStyle: { color: tokens.muted }, min: 0 }),
                yAxis: Object.assign({}, categoryAxis(tokens), {
                    inverse: true,
                    data: entries.map(function (entry) { return entry.label; }),
                    axisLabel: { color: tokens.axis, width: getLabelColumnWidth('categorical', compact), overflow: 'truncate' }
                }),
                series: [{
                    name: axisName,
                    type: 'bar',
                    barMaxWidth: 14,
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
            grid: Object.assign({}, chartGrid, { top: 42, bottom: 38 }),
            xAxis: Object.assign({}, categoryAxis(tokens), {
                data: entries.map(function (entry) { return entry.label; }),
                axisLabel: categoricalVBarLabel(tokens, entries, compact)
            }),
            yAxis: Object.assign({}, valueAxis(tokens, { minInterval: 1 }), { name: axisName, nameTextStyle: { color: tokens.muted }, min: 0 }),
            series: [{
                name: axisName,
                type: 'bar',
                barMaxWidth: 28,
                data: entries.map(function (entry, index) {
                    return { value: entry.value, itemStyle: { color: FLAT_COLORS[index % FLAT_COLORS.length] } };
                })
            }]
        });
    }

    function drawCategoricalPairChart(spec, analytics, width) {
        const tokens = getTheme();
        const titleText = getSpecTitle(spec);
        const view = spec.view;
        const attempts = buildAttemptEntries(analytics ? analytics.attempts : {});
        const participants = buildParticipantEntries(analytics ? analytics.participantType : {});
        if (attempts.length === 0 && participants.length === 0) {
            showEmptyChart(spec.id, titleText, width, '400px');
            return;
        }
        const compact = getEffectiveViewportWidth() < 800;
        const attemptsHeight = view === 'hBar' ? Math.max(compact ? 180 : 220, 44 + attempts.length * 26) : (compact ? 240 : 300);
        const participantsHeight = view === 'hBar' ? Math.max(compact ? 180 : 220, 44 + participants.length * 26) : (compact ? 240 : 300);
        const bodyHeight = compact ? attemptsHeight + participantsHeight : (view === 'hBar' ? Math.max(attemptsHeight, participantsHeight) : attemptsHeight);
        const cardHeight = 80 + bodyHeight;
        const card = createChartContainer(spec.id, width, cardHeight + 'px');
        if (!card) return;
        resetCard(card);
        const heading = document.createElement('div');
        heading.style.cssText = 'font-size: 1.05em; font-weight: bold; color: ' + tokens.title + '; margin-bottom: 8px;';
        heading.textContent = titleText;
        card.appendChild(heading);
        const body = document.createElement('div');
        body.style.cssText = 'display: grid; grid-template-columns: ' + (compact ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr)') + '; gap: 16px; align-items: start; width: 100%;';
        const attemptsHost = document.createElement('div');
        const participantsHost = document.createElement('div');
        body.appendChild(attemptsHost);
        body.appendChild(participantsHost);
        card.appendChild(body);
        drawPairSubchart(attemptsHost, t('attempts'), attempts, view, compact, attemptsHeight, t('count'));
        drawPairSubchart(participantsHost, t('participant'), participants, view, compact, participantsHeight, t('count'));
    }

    function drawScatterChart(id, titleText, dataArr, metric, width) {
        const tokens = getTheme();
        const data = Array.isArray(dataArr) ? dataArr : [];
        if (data.length === 0) return showEmptyChart(id, titleText, width, '400px');
        const isMemory = metric === 'memory';
        const axisName = isMemory ? t('memory') : t('time');
        const color = isMemory ? '#64d8cb' : '#8e99f3';
        const chartDom = createChartContainer(id, width, '400px');
        const myChart = initChartOn(chartDom);
        if (!myChart) return;
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: Object.assign({}, getTooltipStyle(tokens), {
                trigger: 'item',
                formatter: function (params) {
                    const item = params.data || [];
                    return '<b>' + escapeHtml(item[2] || '') + '</b><br/>' + axisName + ': ' + item[0] + '<br/>' + t('rating') + ': ' + item[1];
                }
            }),
            grid: { left: '3%', right: '8%', bottom: '3%', top: 48, containLabel: true },
            xAxis: Object.assign({}, valueAxis(tokens), { name: axisName, nameTextStyle: { color: tokens.muted }, splitLine: { show: false } }),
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
            link.style.cssText = 'text-decoration: none; color: ' + tokens.unsolvedLink + '; background: ' + tokens.unsolvedBg + '; padding: 4px 10px; border-radius: 6px; border: 1px solid ' + tokens.unsolvedBorder + '; font-size: 0.85em;';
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
            if (growthSpecHasMetric(spec, 'avg') && bucket.avgProblemRating !== undefined) {
                rows.push(t('metricAvg') + ': <b>' + Number(bucket.avgProblemRating).toFixed(1) + '</b>' + deltaHtml(bucket.deltas && bucket.deltas.avgProblemRating, bucket.isCurrentPeriod, false, tokens));
            }
            if (growthSpecHasMetric(spec, 'max') && bucket.maxProblem && Number.isFinite(Number(bucket.maxProblem.rating))) {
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
        const controls = [buildGrowthControls()];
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
            legend: { top: 28, right: 10, textStyle: { color: tokens.text, fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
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
                trigger: 'item',
                formatter: function (params) {
                    const sessionId = params && params.data && params.data.sessionId;
                    const session = sessionById.get(sessionId);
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
        const row = document.getElementById('cf-kpi-row');
        if (!row) return;
        row.innerHTML = '';
        if (!currentAnalytics || !currentSubmissions) return;
        const stats = currentAnalytics.stats || {};
        const tokens = getTheme();
        const contestCount = (contestSessions || []).filter(function (session) { return session && !session.isGym; }).length;
        const avgRating = getAverageSolvedRating(currentAnalytics);
        const items = [
            { label: t('kpiTotal'), value: stats.totalSubmissions || 0 },
            { label: t('kpiSolved'), value: stats.solvedProblems || 0 },
            { label: t('kpiContests'), value: contestCount },
            { label: t('kpiHighest'), value: stats.highestRating || '—' },
            { label: t('kpiAvg'), value: avgRating > 0 ? Math.round(avgRating) : '—' },
            { label: t('kpiAcRate'), value: (Number(stats.acRate) || 0).toFixed(1) + '%' },
            { label: t('kpiStreak'), value: (stats.maxStreak || 0) + ' ' + t('days') },
            { label: t('kpiPoints'), value: Math.round(Number(stats.totalPoints) || 0) }
        ];
        items.forEach(function (item) {
            const card = document.createElement('div');
            card.style.cssText = 'background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; border-radius: 4px; padding: 8px 10px; min-width: 0; box-sizing: border-box;';
            const label = document.createElement('div');
            label.style.cssText = 'font-size: 0.78em; color: ' + tokens.muted + '; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';
            label.textContent = item.label;
            const value = document.createElement('div');
            value.style.cssText = 'font-size: 1.25em; font-weight: bold; color: ' + tokens.title + '; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';
            value.textContent = String(item.value);
            card.appendChild(label);
            card.appendChild(value);
            row.appendChild(card);
        });
    }

    function renderFilterBanner() {
        const banner = document.getElementById('cf-filter-banner');
        if (!banner) return;
        banner.innerHTML = '';
        banner.className = 'cf-filter-banner';
        if (!timeFilter || !currentSubmissions) {
            banner.style.display = 'none';
            return;
        }
        const tokens = getTheme();
        const filtered = getFilteredSubmissions();
        banner.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0 0 12px; padding:6px 10px; border:1px solid ' + tokens.accent + '; border-left:3px solid ' + tokens.accent + '; border-radius:4px; background:' + tokens.accentSoft + '; color:' + tokens.text + '; font-size:0.88em; box-sizing:border-box;';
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
            case 'categoricalPair':
                drawCategoricalPairChart(spec, analytics, width);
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
        box.style.cssText = 'width:100%; box-sizing:border-box; display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0 0 10px; padding:8px 12px; border:1px solid ' + tokens.border + '; border-left:3px solid #f85149; border-radius:4px; background:' + tokens.card + '; color:' + tokens.text + '; font-size:0.88em;';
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
            if (!opts.exporting) {
                dashboard.innerHTML = '';
                const msg = document.createElement('div');
                msg.className = 'cf-muted';
                msg.style.cssText = 'width:100%; padding:18px 0;';
                msg.textContent = t('fetchError');
                dashboard.appendChild(msg);
            }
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
        button.style.cssText = 'padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid ' + tokens.loadingAccent + '; background: ' + tokens.loadingAccent + '; color: ' + tokens.loadingCard + '; font-weight: bold;';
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

    if (darkModeQuery) {
        if (typeof darkModeQuery.addEventListener === 'function') {
            darkModeQuery.addEventListener('change', handleSystemThemeChange);
        } else if (typeof darkModeQuery.addListener === 'function') {
            darkModeQuery.addListener(handleSystemThemeChange);
        }
    }

    init();
})();
