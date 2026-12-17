(function () {
    'use strict';

    const { processSubmissions } = globalThis.CFAnalytics;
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
    } = globalThis.CFCache;
    const INCREMENTAL_PAGE_SIZE = 100;
    const MAX_INCREMENTAL_PAGES = 20;
    const darkModeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    // --- 国际化 (i18n) 配置 ---
    let currentLang = 'en';
    const i18n = {
        en: {
            loadingFetch: 'Fetching submissions from Codeforces API...',
            loadingProcess: 'Analyzing and processing submissions...',
            loadingDraw: 'Drawing: {chart}',
            loadingComplete: 'Loading Complete!',
            checking: 'Checking for new submissions...',
            processing: 'Processing data...',
            upToDate: 'Already up to date',
            cachedLoaded: 'Loaded from local cache',
            refreshFailed: 'Failed to refresh; showing cached data.',
            retry: 'Retry',
            pointsHint: 'Sum of Codeforces problem points for problems solved for the first time. Only problems that include a points value contribute; this is not derived from rating.',
            streakHint: 'Longest run of consecutive calendar days with at least one submission.',
            fetchError: 'Failed to load data, possibly rate-limited by CF. Please try again later.',
            titleText: 'Codeforces Analytics Next',
            btnSwitch: '中文',
            btnShare: 'Share (Export Image)',
            generating: 'Generating...',
            ratings: 'Problem Ratings',
            tags: 'Tags Solved',
            lang: 'Programming Language',
            verdict: 'Verdict Distribution',
            attempts: 'Average Attempts to AC',
            participant: 'Participant Type',
            performance: 'Execution Performance',
            memoryPerf: 'Memory Usage (KB vs Rating)',
            timeline: 'Activity Timeline (Monthly)',
            heatmap: 'Submission Heatmap',
            unsolved: 'Unsolved Problems (Total: {n})',
            submissions: 'Submissions',
            time: 'Time (ms)',
            memory: 'Memory (KB)',
            rating: 'Rating',
            points: 'Points Earned',
            streak: 'Max Streak',
            days: 'days',
            speed: 'Contest Speed Analysis',
            try1: '1 Try (One Shot)',
            try2: '2 Tries',
            try3_5: '3-5 Tries',
            tryMore: '> 5 Tries (Struggle)',
            genErrorConsole: 'Failed to generate image:',
            genErrorAlert: 'Sorry, failed to generate the image. Please check the console for errors.',
            maRating: 'Moving Average Rating (Recent 20 ACs)',
            weakness: 'Weakness Analysis (Average Tries per Tag)',
            weaknessSubtitle: 'Top {shown} of {total} tags · ≥{min} solved · 1.0 = first-try AC',
            weaknessSolvedShort: 'solved',
            weaknessAvg: 'Average tries',
            weaknessSolved: 'Solved problems',
            weaknessTries: 'Total attempts',
            weaknessExtra: 'Extra attempts',
            weaknessRef: 'Overall avg {value}×',
            timeOfDay: 'Time of Day (Active Hours)',
            errorDiag: 'Error Diagnosis (Failed at Test N)',
            langDiff: 'Language vs Difficulty',
            test1_2: 'Test 1-2 (Logic)',
            test3_10: 'Test 3-10 (Basic Cases)',
            test11_50: 'Test 11-50 (Edge Cases)',
            test50plus: '>50 (Deep Edge)',
            btnSettings: 'Settings',
            settingsTitle: 'Chart Display Settings',
            settingsSave: 'Save',
            settingsCancel: 'Cancel',
            themeLabel: 'Theme',
            themeAuto: 'Auto (Follow System)',
            themeLight: 'Light',
            themeDark: 'Dark',
            statsSummary: 'Statistics Summary'
        },
        zh: {
            loadingFetch: '正在从 Codeforces 获取提交数据...',
            loadingProcess: '正在分析与处理提交数据...',
            loadingDraw: '正在绘制：{chart}',
            loadingComplete: '加载完成！',
            checking: '正在检查最新提交...',
            processing: '正在处理数据...',
            upToDate: '数据已是最新',
            cachedLoaded: '已从本地缓存加载',
            refreshFailed: '刷新失败，当前显示本地缓存数据。',
            retry: '重试',
            pointsHint: '首次通过题目的 Codeforces 得分（problem.points）之和；仅统计提供 points 的题目，不是由题目难度换算。',
            streakHint: '最长连续打卡天数：每个有至少一次提交的自然日算一天。',
            fetchError: '加载数据失败，可能是 CF 接口限流，请稍后再试。',
            titleText: 'Codeforces Analytics Next',
            btnSwitch: 'English',
            btnShare: '分享 (生成长图)',
            generating: '正在生成...',
            ratings: '题目难度分布',
            tags: '题目标签分布',
            lang: '编程语言偏好',
            verdict: '提交结果分布',
            attempts: '平均 AC 尝试次数',
            participant: '参赛类型分布',
            performance: '执行性能分布 (时间 vs 难度)',
            memoryPerf: '内存使用分布 (KB vs 难度)',
            timeline: '刷题活跃度 (月度)',
            heatmap: '提交热力图',
            unsolved: '未解决题目 (总计: {n} 题)',
            submissions: '提交数',
            time: '运行时间 (ms)',
            memory: '内存 (KB)',
            rating: '难度',
            points: '获得分数',
            streak: '最长连续',
            days: '天',
            speed: '比赛速度分析',
            try1: '1 Try (一发入魂)',
            try2: '2 Tries',
            try3_5: '3-5 Tries',
            tryMore: '> 5 Tries (折磨)',
            genErrorConsole: '生成图片失败:',
            genErrorAlert: '抱歉，生成图片失败，请检查控制台报错。',
            maRating: '真实能力曲线 (最近20题均分)',
            weakness: '弱点分析 (各标签平均尝试次数)',
            weaknessSubtitle: '前 {shown} / 共 {total} 个标签 · 至少 {min} 题 · 1.0 = 首次通过',
            weaknessSolvedShort: '题',
            weaknessAvg: '平均尝试次数',
            weaknessSolved: '已解决题目',
            weaknessTries: '总尝试次数',
            weaknessExtra: '额外尝试',
            weaknessRef: '整体平均 {value}×',
            timeOfDay: '刷题作息 (24小时分布)',
            errorDiag: '错误诊断 (挂在第几个测试点)',
            langDiff: '编程语言与解决难度',
            test1_2: '测试点 1-2 (根本逻辑)',
            test3_10: '测试点 3-10 (基础边界)',
            test11_50: '测试点 11-50 (特殊用例)',
            test50plus: '>50 (深层隐蔽 bug)',
            btnSettings: '设置',
            settingsTitle: '图表显示设置',
            settingsSave: '保存',
            settingsCancel: '取消',
            themeLabel: '主题',
            themeAuto: '自动（跟随系统）',
            themeLight: '浅色',
            themeDark: '深色',
            statsSummary: '统计摘要'
        }
    };

    const t = (key, params = {}) => {
        let text = i18n[currentLang][key] || key;
        for (const [k, v] of Object.entries(params)) {
            text = text.replace(`{${k}}`, v);
        }
        return text;
    };

    const chartInstances = [];
    let userSettings = {};
    try {
        const saved = localStorage.getItem('cf_analytics_settings');
        if (saved) {
            userSettings = JSON.parse(saved);
        }
    } catch (e) {
        console.error('Failed to load settings', e);
    }
    const isChartEnabled = (chartId) => {
        return userSettings[chartId] !== false;
    };
    const getThemeSetting = () => globalThis.CFTheme.normalizeSetting(userSettings.theme);
    const getTheme = () => globalThis.CFTheme.get(getThemeSetting(), !!(darkModeQuery && darkModeQuery.matches));
    let lastRenderedData = null;
    let currentAnalytics = null;
    let currentSubmissions = null;
    let currentHandle = '';
    let progressActive = false;
    let progressStep = 0;
    let progressTotal = 1;
    let progressHideTimer = null;
    let loadGeneration = 0;

    const handleSystemThemeChange = () => {
        if (getThemeSetting() !== 'auto' || !currentAnalytics || progressActive) return;
        const modal = document.getElementById('cf-settings-modal');
        if (modal) modal.remove();
        redrawCurrent();
    };

    window.addEventListener('resize', () => {
        chartInstances.forEach(chart => chart && chart.resize());
    });

    const getRatingColor = (rating) => {
        if (rating >= 3000) return '#aa0100';
        if (rating >= 2600) return '#ff3333';
        if (rating >= 2400) return '#ff7777';
        if (rating >= 2300) return '#ffbb55';
        if (rating >= 2100) return '#ffcc87';
        if (rating >= 1900) return '#ff88ff';
        if (rating >= 1600) return '#aaaaff';
        if (rating >= 1400) return '#76ddbb';
        if (rating >= 1200) return '#76ff77';
        return '#cccccc';
    };

    // --- DOM 渲染与容器管理 ---
    const initDashboardContainer = () => {
        const tokens = getTheme();
        let container = document.getElementById('cf-analytics-wrapper');
        if (!container) {
            container = document.createElement('div');
            container.id = 'cf-analytics-wrapper';
            document.getElementById('pageContent').appendChild(container);
        }
        container.style.cssText = 'margin-top: 2em; padding: 20px; background: ' + tokens.background + '; border: 1px solid ' + tokens.border + '; border-radius: 8px; box-sizing: border-box; color: ' + tokens.text + ';';

        container.innerHTML = `
            <div id="cf-header-bar" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid ${tokens.border}; padding-bottom: 10px; margin-bottom: 15px;">
                <h2 style="margin: 0; color: ${tokens.headerTitle}; font-weight: bold;">${t('titleText')}</h2>
                <div id="cf-header-actions" style="display: flex; gap: 10px;">
                    <button id="cf-settings-btn" style="padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid #17a2b8; background: #17a2b8; color: white; font-weight: bold; transition: background 0.2s;">
                        ${t('btnSettings')}
                    </button>
                    <button id="cf-share-btn" style="padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid #28a745; background: #28a745; color: white; font-weight: bold; transition: background 0.2s;">
                        ${t('btnShare')}
                    </button>
                    <button id="cf-lang-toggle" style="padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid #0073e6; background: #0073e6; color: white; font-weight: bold; transition: background 0.2s;">
                        ${t('btnSwitch')}
                    </button>
                </div>
            </div>
            <div id="cf-analytics-dashboard" style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1em 0;"></div>
        `;
        if (!document.getElementById('cf-analytics-keyframes')) {
            const style = document.createElement('style');
            style.id = 'cf-analytics-keyframes';
            style.textContent = '@keyframes cf-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }';
            document.head.appendChild(style);
        }
        const progressRow = document.createElement('div');
        progressRow.id = 'cf-progress-row';
        progressRow.style.cssText = 'display: none; align-items: center; gap: 12px; margin: -5px 0 15px 0; padding: 8px 12px; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; border-left: 3px solid ' + tokens.loadingAccent + '; border-radius: 4px; box-sizing: border-box; font-size: 13px; color: ' + tokens.muted + ';';
        progressRow.innerHTML =
            '<span id="cf-progress-text" style="flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"></span>' +
            '<div id="cf-progress-track" style="flex: 0 1 220px; min-width: 80px; height: 6px; background: ' + tokens.loadingTrack + '; border-radius: 3px; overflow: hidden;">' +
                '<div id="cf-progress-bar" style="width: 0%; height: 100%; background: ' + tokens.loadingAccent + '; transition: width 0.2s ease; border-radius: 3px;"></div>' +
            '</div>' +
            '<span id="cf-progress-percent" style="flex: 0 0 auto; font-variant-numeric: tabular-nums;">0%</span>';
        const dashboardEl = document.getElementById('cf-analytics-dashboard');
        dashboardEl.parentNode.insertBefore(progressRow, dashboardEl);

        document.getElementById('cf-lang-toggle').addEventListener('click', () => {
            if (!currentAnalytics || progressActive) return;
            currentLang = currentLang === 'en' ? 'zh' : 'en';
            redrawCurrent();
        });

        document.getElementById('cf-settings-btn').addEventListener('click', () => {
            if (!currentAnalytics || progressActive) return;
            const existingModal = document.getElementById('cf-settings-modal');
            if (existingModal) existingModal.remove();

            const tokens = getTheme();
            const modal = document.createElement('div');
            modal.id = 'cf-settings-modal';
            modal.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: ' + tokens.modalOverlay + '; z-index: 9999; display: flex; justify-content: center; align-items: center;';

            const content = document.createElement('div');
            content.style.cssText = 'background: ' + tokens.modalBg + '; border: 1px solid ' + tokens.modalBorder + '; padding: 20px; border-radius: 8px; width: 400px; max-width: 90vw; max-height: 80vh; overflow-y: auto; color: ' + tokens.modalText + ';';

            content.innerHTML = `
                <h3 style="margin-top:0; border-bottom: 1px solid ${tokens.modalBorder}; padding-bottom: 10px; color: ${tokens.modalText};">${t('settingsTitle')}</h3>
                <div id="cf-settings-list" style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px; color: ${tokens.modalText};">
                </div>
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 20px;">
                    <label for="cf-theme-select" style="font-size: 14px; font-weight: bold; color: ${tokens.modalText};">${t('themeLabel')}</label>
                    <select id="cf-theme-select" style="flex: 1; max-width: 220px; padding: 5px 8px; border-radius: 4px; border: 1px solid ${tokens.modalBorder}; background: ${tokens.modalBg}; color: ${tokens.modalText}; font-size: 14px;">
                        <option value="auto">${t('themeAuto')}</option>
                        <option value="light">${t('themeLight')}</option>
                        <option value="dark">${t('themeDark')}</option>
                    </select>
                </div>
                <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button id="cf-settings-cancel" style="padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid ${tokens.modalCancelBorder}; background: ${tokens.modalCancelBg}; color: ${tokens.modalCancelText}; font-weight: bold;">${t('settingsCancel')}</button>
                    <button id="cf-settings-save" style="padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid ${tokens.modalSaveBg}; background: ${tokens.modalSaveBg}; color: ${tokens.modalSaveText}; font-weight: bold;">${t('settingsSave')}</button>
                </div>
            `;
            modal.appendChild(content);
            document.body.appendChild(modal);

            const list = document.getElementById('cf-settings-list');
            chartCatalog.filter(item => !item.always).forEach(item => {
                const label = document.createElement('label');
                label.style.cssText = 'display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 14px; color: ' + tokens.modalText + ';';
                const checked = userSettings[item.id] !== false ? 'checked' : '';
                const labelText = t(item.labelKey, item.settingsParams || {});
                label.innerHTML = `<input type="checkbox" data-id="${item.id}" ${checked}> <span>${labelText}</span>`;
                list.appendChild(label);
            });

            const themeSelect = document.getElementById('cf-theme-select');
            themeSelect.value = getThemeSetting();

            document.getElementById('cf-settings-cancel').addEventListener('click', () => {
                modal.remove();
            });

            document.getElementById('cf-settings-save').addEventListener('click', () => {
                const checkboxes = list.querySelectorAll('input[type="checkbox"]');
                checkboxes.forEach(cb => {
                    userSettings[cb.dataset.id] = cb.checked;
                });
                userSettings.theme = themeSelect.value;
                localStorage.setItem('cf_analytics_settings', JSON.stringify(userSettings));
                modal.remove();
                redrawCurrent();
            });
        });

        // 分享截图逻辑 (带用户名注入，导出背景跟随当前主题)
        document.getElementById('cf-share-btn').addEventListener('click', async () => {
            if (!currentAnalytics || progressActive) return;
            if (progressHideTimer) endProgress();
            const btn = document.getElementById('cf-share-btn');
            const originalText = btn.innerText;
            btn.innerText = t('generating');
            btn.disabled = true;
            btn.style.opacity = '0.7';

            const wrapper = document.getElementById('cf-analytics-wrapper');
            const handle = currentHandle || window.location.pathname.split('/').pop();
            const headerBtns = wrapper ? wrapper.querySelector('#cf-header-actions') : null;
            const titleEl = wrapper ? wrapper.querySelector('h2') : null;
            const progressRow = wrapper ? wrapper.querySelector('#cf-progress-row') : null;
            const originalProgressDisplay = progressRow ? progressRow.style.display : '';
            const originalTitle = titleEl ? titleEl.innerText : '';
            const originalWidth = wrapper ? wrapper.style.width : '';
            const originalMaxWidth = wrapper ? wrapper.style.maxWidth : '';

            try {
                if (!wrapper || !titleEl) throw new Error('Dashboard container not found');

                if (headerBtns) headerBtns.style.display = 'none';
                if (progressRow) progressRow.style.display = 'none';

                titleEl.innerText = originalTitle + ' @' + handle;

                wrapper.style.width = '1200px';
                wrapper.style.maxWidth = '1200px';
                chartInstances.forEach(chart => chart && chart.resize());

                await new Promise(r => setTimeout(r, 800));

                const canvas = await html2canvas(wrapper, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: getTheme().background,
                    width: 1200
                });

                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                if (!blob) throw new Error('Failed to generate PNG blob');
                downloadBlob(blob, 'Codeforces_Analytics_Next_' + handle + '.png');
            } catch (err) {
                console.error(t('genErrorConsole'), err);
                alert(t('genErrorAlert'));
            } finally {
                if (wrapper) {
                    wrapper.style.width = originalWidth;
                    wrapper.style.maxWidth = originalMaxWidth;
                }
                if (titleEl) titleEl.innerText = originalTitle;
                if (headerBtns) headerBtns.style.display = 'flex';
                if (progressRow) progressRow.style.display = originalProgressDisplay;
                chartInstances.forEach(chart => chart && chart.resize());
                btn.innerText = originalText;
                btn.disabled = false;
                btn.style.opacity = '1';
            }
        });
    };

    const getEnabledSpecs = () => chartCatalog.filter(spec => spec.always || isChartEnabled(spec.id));

    const disposeCharts = () => {
        chartInstances.forEach(chart => chart && chart.dispose());
        chartInstances.length = 0;
    };

    const setControlsDisabled = (disabled) => {
        ['cf-settings-btn', 'cf-share-btn', 'cf-lang-toggle'].forEach(id => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.disabled = disabled;
            btn.style.opacity = disabled ? '0.55' : '1';
            btn.style.cursor = disabled ? 'not-allowed' : 'pointer';
        });
    };

    const setProgressRowVisible = (visible) => {
        const row = document.getElementById('cf-progress-row');
        if (row) row.style.display = visible ? 'flex' : 'none';
    };

    const updateProgress = (text, stepIncrement = 0) => {
        progressStep = Math.min(progressTotal, Math.max(0, progressStep + stepIncrement));
        const percent = progressTotal > 0 ? Math.round((progressStep / progressTotal) * 100) : 0;
        const barEl = document.getElementById('cf-progress-bar');
        const percentEl = document.getElementById('cf-progress-percent');
        const textEl = document.getElementById('cf-progress-text');
        if (barEl) barEl.style.width = percent + '%';
        if (percentEl) percentEl.textContent = percent + '%';
        if (textEl && text !== undefined && text !== null) textEl.textContent = text;
    };

    const beginProgress = (totalSteps, text) => {
        if (progressHideTimer) {
            clearTimeout(progressHideTimer);
            progressHideTimer = null;
        }
        progressStep = 0;
        progressTotal = Math.max(1, totalSteps);
        progressActive = true;
        setProgressRowVisible(true);
        setControlsDisabled(true);
        const tokens = getTheme();
        const barEl = document.getElementById('cf-progress-bar');
        const textEl = document.getElementById('cf-progress-text');
        if (barEl) {
            barEl.style.width = '0%';
            barEl.style.background = tokens.loadingAccent;
        }
        if (textEl) textEl.style.color = '';
        updateProgress(text, 0);
    };

    const endProgress = () => {
        if (progressHideTimer) {
            clearTimeout(progressHideTimer);
            progressHideTimer = null;
        }
        progressActive = false;
        setProgressRowVisible(false);
        setControlsDisabled(false);
    };

    const flashStatus = (text, isError = false, autoHideMs = 4000) => {
        if (progressHideTimer) clearTimeout(progressHideTimer);
        progressActive = false;
        setProgressRowVisible(true);
        setControlsDisabled(false);
        const tokens = getTheme();
        const barEl = document.getElementById('cf-progress-bar');
        const percentEl = document.getElementById('cf-progress-percent');
        const textEl = document.getElementById('cf-progress-text');
        if (barEl) {
            barEl.style.width = '100%';
            barEl.style.background = isError ? '#d9534f' : tokens.loadingAccent;
        }
        if (percentEl) percentEl.textContent = isError ? '!' : '100%';
        if (textEl) {
            textEl.textContent = text;
            textEl.style.color = isError ? '#d9534f' : '';
        }
        progressHideTimer = setTimeout(endProgress, autoHideMs);
    };

    const createPlaceholder = (spec) => {
        const tokens = getTheme();
        const title = t(spec.labelKey, spec.kind === 'unsolved' ? { n: '…' } : {});
        const finalWidth = window.innerWidth < 800 ? '100%' : (spec.width || '100%');
        const height = spec.kind === 'summary' || spec.kind === 'unsolved' ? '200px' : spec.kind === 'weakness' ? '480px' : '400px';
        const card = document.createElement('div');
        card.id = spec.id;
        card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound';
        card.setAttribute('data-cf-placeholder', 'true');
        card.style.cssText = 'width: ' + finalWidth + '; height: ' + height + '; padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + '; display: flex; flex-direction: column;';
        const heading = document.createElement('div');
        heading.style.cssText = 'font-size: 1.05em; font-weight: bold; color: ' + tokens.title + '; margin-bottom: 12px;';
        heading.textContent = title;
        const body = document.createElement('div');
        body.style.cssText = 'flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: ' + tokens.muted + '; font-size: 13px;';
        const spinner = document.createElement('span');
        spinner.style.cssText = 'width: 22px; height: 22px; border: 2px solid ' + tokens.loadingTrack + '; border-top-color: ' + tokens.loadingAccent + '; border-radius: 50%; animation: cf-spin 0.9s linear infinite; display: inline-block;';
        const label = document.createElement('span');
        label.textContent = t('processing');
        body.appendChild(spinner);
        body.appendChild(label);
        card.appendChild(heading);
        card.appendChild(body);
        return card;
    };

    const showPlaceholders = () => {
        initDashboardContainer();
        disposeCharts();
        const dashboard = document.getElementById('cf-analytics-dashboard');
        dashboard.innerHTML = '';
        getEnabledSpecs().forEach(spec => dashboard.appendChild(createPlaceholder(spec)));
    };

    const cleanupPlaceholders = () => {
        document.querySelectorAll('#cf-analytics-dashboard [data-cf-placeholder]').forEach(el => el.remove());
    };

    const redrawCurrent = () => {
        if (!currentAnalytics || progressActive) return Promise.resolve();
        return drawCharts(currentAnalytics).catch(err => console.error('Failed to redraw charts', err));
    };

    const createChartContainer = (id, widthStr = '48%', heightStr = '400px') => {
        const tokens = getTheme();
        const isMobile = window.innerWidth < 800;
        const finalWidth = isMobile ? '100%' : widthStr;
        const placeholder = document.getElementById(id);
        if (placeholder && placeholder.getAttribute('data-cf-placeholder') === 'true') {
            placeholder.removeAttribute('data-cf-placeholder');
            placeholder.innerHTML = '';
            placeholder.style.cssText = 'width: ' + finalWidth + '; height:' + heightStr + '; padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + ';';
            return placeholder;
        }
        const div = '<div class="roundbox userActivityRoundBox borderTopRound borderBottomRound" id="' + id + '" style="width: ' + finalWidth + '; height:' + heightStr + '; padding: 2em 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + ';"></div>';
        document.getElementById('cf-analytics-dashboard').insertAdjacentHTML('beforeend', div);
        return document.getElementById(id);
    };

    // --- 图表渲染主逻辑 ---
    async function drawCharts(res, options = {}) {
        const progress = !!options.progress;
        const preservePlaceholders = !!options.preservePlaceholders;
        lastRenderedData = res;
        currentAnalytics = res;
        if (!preservePlaceholders) {
            initDashboardContainer();
            disposeCharts();
            document.getElementById('cf-analytics-dashboard').innerHTML = '';
        }

        const yieldToMain = () => new Promise(r => setTimeout(r, 0));
        const localizeData = (dataObj) => {
            const localized = {};
            for (const [key, value] of Object.entries(dataObj || {})) {
                localized[t(key)] = value;
            }
            return localized;
        };

        for (const spec of getEnabledSpecs()) {
            const params = spec.kind === 'unsolved' ? { n: Object.keys(res.unsolved || {}).length } : {};
            const title = t(spec.labelKey, params);
            if (progress) updateProgress(t('loadingDraw', { chart: title }), 1);
            await yieldToMain();

            const data = spec.localizeKeys ? localizeData(res[spec.dataKey]) : res[spec.dataKey];

            switch (spec.kind) {
                case 'timeline':
                    drawTimelineChart(spec.id, title, data, spec.width);
                    break;
                case 'bar':
                    drawBarChart(spec.id, title, data, spec.width);
                    break;
                case 'langDiff':
                    drawLangDifficultyChart(spec.id, title, data, spec.width);
                    break;
                case 'pie':
                    drawPieChart(spec.id, title, data, spec.width);
                    break;
                case 'scatter':
                    drawScatterChart(spec.id, title, data, spec.metric, spec.width);
                    break;
                case 'speed':
                    drawSpeedChart(spec.id, title, data, spec.width);
                    break;
                case 'ma':
                    drawMACurveChart(spec.id, title, data, spec.width);
                    break;
                case 'timeOfDay':
                    drawTimeOfDayChart(spec.id, title, data, spec.width);
                    break;
                case 'weakness':
                    drawTagWeaknessChart(spec.id, title, data, spec.width);
                    break;
                case 'summary':
                    drawStatsSummary(res.stats, spec.id);
                    break;
                case 'unsolved':
                    drawUnsolvedChart(data, spec.id);
                    break;
                default:
                    console.warn('Unknown chart kind:', spec.kind);
            }
        }
        cleanupPlaceholders();
    }

    // --- 平面主题图表配置 (Flat Theme) ---
    const chartGrid = { left: '3%', right: '4%', bottom: '3%', containLabel: true };

    const getTooltipStyle = (tokens) => ({
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        borderWidth: 1,
        padding: [10, 15],
        textStyle: { color: tokens.tooltipText },
        extraCssText: 'border-radius: 6px;'
    });

    const getTitleStyle = (titleText, tokens) => ({
        text: titleText,
        left: 10,
        top: 0,
        textStyle: { fontSize: 14, fontWeight: 'bold', color: tokens.title }
    });

    const categoryAxis = (tokens) => ({
        type: 'category',
        axisLine: { lineStyle: { color: tokens.axis } },
        axisTick: { alignWithLabel: true, lineStyle: { color: tokens.axis } },
        axisLabel: { color: tokens.axis },
        nameTextStyle: { color: tokens.axis },
        splitLine: { show: false }
    });

    const valueAxis = (tokens) => ({
        type: 'value',
        axisLine: { lineStyle: { color: tokens.axis } },
        axisLabel: { color: tokens.axis },
        nameTextStyle: { color: tokens.axis },
        splitLine: { lineStyle: { color: tokens.split } }
    });

    const sliderDataZoom = (tokens) => ({
        type: 'slider',
        backgroundColor: tokens.sliderBg,
        fillerColor: tokens.sliderFiller,
        borderColor: tokens.split,
        handleStyle: { color: tokens.accent, borderColor: tokens.accent },
        textStyle: { color: tokens.axis },
        dataBackground: {
            lineStyle: { color: tokens.accent },
            areaStyle: { color: tokens.accentSoft }
        }
    });

    // --- 具体图表绘制函数 ---
    function drawBarChart(id, titleText, dataObj, width) {
        if (Object.keys(dataObj).length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const xData = Object.keys(dataObj).sort((a, b) => a - b);
        const yData = xData.map(key => dataObj[key]);

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } },
            grid: chartGrid,
            xAxis: [{ ...categoryAxis(tokens), data: xData }],
            yAxis: [{ ...valueAxis(tokens) }],
            series: [{
                name: 'Solved', type: 'bar', barWidth: '60%',
                itemStyle: {
                    borderRadius: 0,
                    color: function(params) {
                        return getRatingColor(Number(xData[params.dataIndex]));
                    }
                },
                data: yData
            }]
        });
    }

    function drawLangDifficultyChart(id, titleText, dataObj, width) {
        const entries = Object.entries(dataObj);
        if (entries.length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        entries.sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
        const xData = entries.map(([name]) => name);
        const yData = entries.map(([, value]) => value);

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } },
            grid: chartGrid,
            xAxis: [{
                ...categoryAxis(tokens),
                data: xData,
                axisLabel: {
                    color: tokens.axis,
                    interval: xData.length <= 6 ? 0 : 'auto',
                    rotate: 0,
                    fontSize: 11,
                    lineHeight: 14,
                    width: 120,
                    overflow: 'truncate',
                    formatter: function(value) {
                        const text = String(value);
                        if (text.length <= 14) return text;
                        const parts = [];
                        let current = '';
                        text.split(' ').forEach(word => {
                            if (!current) current = word;
                            else if ((current + ' ' + word).length <= 14) current += ' ' + word;
                            else {
                                parts.push(current);
                                current = word;
                            }
                        });
                        if (current) parts.push(current);
                        return parts.length <= 2 ? parts.join('\n') : parts.slice(0, 2).join('\n') + '…';
                    }
                }
            }],
            yAxis: [{ ...valueAxis(tokens), name: t('rating') }],
            series: [{
                name: t('rating'), type: 'bar', barWidth: '50%',
                itemStyle: {
                    borderRadius: 0,
                    color: function(params) {
                        return FLAT_COLORS[params.dataIndex % FLAT_COLORS.length];
                    }
                },
                data: yData
            }]
        });
    }

    function drawPieChart(id, titleText, dataObj, width = '49%') {
        if (Object.keys(dataObj).length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        chartDom.style.display = 'flex';
        chartDom.style.alignItems = 'stretch';
        chartDom.style.gap = '8px';

        const plotDom = document.createElement('div');
        plotDom.style.cssText = 'flex: 1 1 0; min-width: 0; height: 100%;';
        const legendDom = document.createElement('div');
        legendDom.className = 'cf-pie-legend';
        legendDom.style.cssText = 'flex: 0 0 32%; min-width: 0; height: 100%; overflow-y: auto; overflow-x: hidden; box-sizing: border-box; padding: 36px 2px 10px 2px; scrollbar-color: ' + tokens.muted + ' transparent;';
        chartDom.appendChild(plotDom);
        chartDom.appendChild(legendDom);

        const myChart = echarts.init(plotDom);
        chartInstances.push(myChart);

        const dataArr = Object.entries(dataObj)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);
        const sliceColors = pieColors(dataArr.length);

        const legendList = document.createElement('div');
        legendList.style.cssText = 'display: flex; flex-direction: column; gap: 7px;';
        dataArr.forEach((item, index) => {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; align-items: flex-start; gap: 8px; font-size: 13px; line-height: 18px; color: ' + tokens.text + ';';
            const swatch = document.createElement('span');
            swatch.style.cssText = 'flex: 0 0 auto; width: 12px; height: 12px; margin-top: 3px; background: ' + sliceColors[index] + '; border: 1px solid rgba(0, 0, 0, 0.25); box-sizing: border-box;';
            const label = document.createElement('span');
            label.style.cssText = 'min-width: 0; overflow-wrap: anywhere;';
            label.textContent = item.name + ' : ' + item.value;
            row.appendChild(swatch);
            row.appendChild(label);
            legendList.appendChild(row);
        });
        legendDom.appendChild(legendList);

        myChart.setOption({
            animation: false,
            color: sliceColors,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'item', formatter: '{b} : {c} ({d}%)' },
            legend: { show: false },
            series: [{
                type: 'pie',
                radius: ['42%', '70%'],
                center: ['50%', '56%'],
                avoidLabelOverlap: true,
                itemStyle: { borderWidth: 0 },
                label: { show: false },
                labelLine: { show: false },
                emphasis: {
                    label: { show: false },
                    labelLine: { show: false },
                    itemStyle: { borderWidth: 0 }
                },
                data: dataArr
            }]
        });
    }

    function drawTimelineChart(id, titleText, dataObj, width) {
        if (Object.keys(dataObj).length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const xData = Object.keys(dataObj).sort();
        const yData = xData.map(key => dataObj[key]);

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis' },
            grid: chartGrid,
            xAxis: { ...categoryAxis(tokens), boundaryGap: false, data: xData },
            yAxis: { ...valueAxis(tokens), name: t('submissions') },
            dataZoom: [
                { type: 'inside', start: 0, end: 100 },
                { ...sliderDataZoom(tokens), start: 0, end: 100 }
            ],
            series: [{
                name: t('submissions'), type: 'line', smooth: 0.4,
                areaStyle: { color: tokens.accentSoft },
                lineStyle: { color: tokens.accent, width: 3 },
                itemStyle: { color: tokens.accent },
                data: yData
            }]
        });
    }

    function drawScatterChart(id, titleText, dataArr, metric, width = '49%') {
        if (dataArr.length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const isMemory = metric === 'memory';
        const axisName = isMemory ? t('memory') : t('time');
        const scatterColor = isMemory ? '#64d8cb' : '#8e99f3';

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            grid: { left: '3%', right: '8%', bottom: '3%', containLabel: true },
            tooltip: {
                ...getTooltipStyle(tokens),
                formatter: function (param) {
                    const data = param.data;
                    return '<div style="font-weight:bold;">' + data[2] + '</div>' + axisName + ': ' + data[0] + '<br/>' + t('rating') + ': ' + data[1];
                }
            },
            xAxis: { ...valueAxis(tokens), name: axisName, splitLine: { show: false } },
            yAxis: { ...valueAxis(tokens), name: t('rating') },
            series: [{
                symbolSize: 8,
                data: dataArr,
                type: 'scatter',
                itemStyle: { color: scatterColor, opacity: 0.85 }
            }]
        });
    }

    function drawSpeedChart(id, titleText, speedData, width) {
        if (!speedData || speedData.length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const categories = ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h'];
        const values = categories.map(cat => speedData[cat] || 0);

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } },
            grid: chartGrid,
            xAxis: { ...categoryAxis(tokens), data: categories },
            yAxis: { ...valueAxis(tokens), name: t('submissions') },
            series: [{
                name: t('submissions'),
                type: 'bar',
                data: values,
                itemStyle: { borderRadius: 0, color: '#64d8cb' },
                emphasis: { itemStyle: { color: '#64d8cb' } }
            }]
        });
    }

    function drawMACurveChart(id, titleText, dataArr, width) {
        if (dataArr.length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis' },
            grid: chartGrid,
            xAxis: { ...categoryAxis(tokens), boundaryGap: false, data: dataArr.map(d => d[0]) },
            yAxis: { ...valueAxis(tokens), min: 'dataMin' },
            dataZoom: [
                { type: 'inside', start: 0, end: 100 },
                { ...sliderDataZoom(tokens), start: 0, end: 100 }
            ],
            series: [{
                name: 'Avg Rating',
                type: 'line',
                smooth: 0.4,
                symbol: 'none',
                areaStyle: { color: 'rgba(255, 119, 169, 0.18)' },
                lineStyle: { color: '#ff77a9', width: 3 },
                data: dataArr.map(d => d[1])
            }]
        });
    }

    function drawTimeOfDayChart(id, titleText, timeArr, width) {
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const xData = Array.from({length: 24}, (_, i) => i + ':00');
        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } },
            grid: chartGrid,
            xAxis: { ...categoryAxis(tokens), data: xData },
            yAxis: { ...valueAxis(tokens) },
            series: [{
                name: 'Submissions',
                type: 'bar',
                data: timeArr,
                itemStyle: { borderRadius: 0, color: '#8e99f3' }
            }]
        });
    }

    function drawTagWeaknessChart(id, titleText, tagData, width) {
        if (!tagData) return;
        const entries = Object.entries(tagData).map(([tag, raw]) => {
            if (raw && typeof raw === 'object') {
                const solved = Number(raw.solved) || 0;
                const tries = Number(raw.tries) || 0;
                const avg = typeof raw.avg === 'number' ? raw.avg : (solved > 0 ? tries / solved : 0);
                return { tag, solved, tries, avg };
            }
            const avg = Number(raw) || 0;
            return { tag, solved: 0, tries: 0, avg };
        }).filter(entry => entry.avg > 0);
        if (entries.length === 0) return;

        const countAtLeast = (min) => entries.filter(entry => entry.solved >= min).length;
        const minSolved = countAtLeast(3) >= 5 ? 3 : countAtLeast(2) >= 5 ? 2 : 1;
        const eligible = entries.filter(entry => entry.solved >= minSolved);
        eligible.sort((a, b) => (b.avg - a.avg) || (b.solved - a.solved) || (b.tries - a.tries) || (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
        const compact = window.innerWidth < 800;
        const shown = eligible.slice(0, compact ? 10 : 15);
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width, '480px');
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const totalTries = entries.reduce((sum, entry) => sum + entry.tries, 0);
        const totalSolved = entries.reduce((sum, entry) => sum + entry.solved, 0);
        const overallAvg = totalSolved > 0 ? totalTries / totalSolved : 0;
        const maxAvg = Math.max(...shown.map(entry => entry.avg), overallAvg, 1);
        const axisMax = Math.max(1.2, Math.ceil(maxAvg * 10) / 10);
        const yData = shown.map(entry => entry.tag);
        const barData = shown.map(entry => ({ value: Number(entry.avg.toFixed(3)), solved: entry.solved, tries: entry.tries }));
        const xAxisBase = valueAxis(tokens);
        const tooltipFormatter = (params) => {
            const first = Array.isArray(params) ? params[0] : params;
            if (!first) return '';
            const entry = shown[first.dataIndex];
            if (!entry) return '';
            return [
                '<div style="font-weight:bold;margin-bottom:4px;">' + entry.tag + '</div>',
                t('weaknessAvg') + ': <b>' + entry.avg.toFixed(2) + '×</b>',
                t('weaknessSolved') + ': ' + entry.solved,
                t('weaknessTries') + ': ' + entry.tries,
                t('weaknessExtra') + ': ' + Math.max(0, entry.tries - entry.solved)
            ].join('<br/>');
        };

        myChart.setOption({
            animation: false,
            title: {
                ...getTitleStyle(titleText, tokens),
                subtext: t('weaknessSubtitle', { shown: shown.length, total: eligible.length, min: minSolved }) + (overallAvg > 0 ? ' · ' + t('weaknessRef', { value: overallAvg.toFixed(2) }) : ''),
                subtextStyle: { color: tokens.muted, fontSize: 11 },
                itemGap: 4
            },
            tooltip: {
                ...getTooltipStyle(tokens),
                trigger: 'axis',
                axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } },
                formatter: tooltipFormatter
            },
            grid: { left: '3%', right: compact ? 76 : 132, top: 52, bottom: '3%', containLabel: true },
            xAxis: {
                ...xAxisBase,
                min: 1,
                max: axisMax,
                axisLabel: { ...xAxisBase.axisLabel, formatter: value => Number(value).toFixed(1) + '×' }
            },
            yAxis: {
                ...categoryAxis(tokens),
                inverse: true,
                data: yData,
                axisLabel: { color: tokens.axis, width: compact ? 96 : 200, overflow: 'truncate' }
            },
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
                    formatter: (params) => {
                        const entry = shown[params.dataIndex];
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

    function drawStatsSummary(stats, id) {
        if (!stats) return;
        const tokens = getTheme();
        const cards = [
            { label: currentLang === 'zh' ? '总提交数' : 'Total Submissions', value: stats.totalSubmissions || 0, color: tokens.summaryTotal },
            { label: currentLang === 'zh' ? '已解决题目' : 'Solved Problems', value: stats.solvedProblems || 0, color: tokens.summarySolved },
            { label: t('streak'), value: (stats.maxStreak || 0) + ' <span style="font-size:0.6em">' + t('days') + '</span>', color: tokens.summaryStreak, hint: t('streakHint') },
            { label: t('points'), value: stats.totalPoints || 0, color: tokens.summaryPoints, hint: t('pointsHint') },
            { label: currentLang === 'zh' ? 'AC率' : 'AC Rate', value: stats.acRate ? stats.acRate.toFixed(1) + '%' : '0%', color: tokens.summaryAcRate },
            { label: currentLang === 'zh' ? '最高难度' : 'Highest Rating', value: stats.highestRating || '-', color: tokens.summaryHighest }
        ];
        const cardsHtml = cards.map(card =>
            '<div' + (card.hint ? ' title="' + card.hint + '"' : '') + ' style="background: ' + tokens.card + '; color: ' + tokens.text + '; padding: 15px; border-radius: 4px; border: 1px solid ' + tokens.border + '; border-left: 4px solid ' + card.color + '; cursor: default;">' +
                '<div style="font-size: 0.9em; color: ' + tokens.muted + '; margin-bottom: 5px;">' + card.label + '</div>' +
                '<div style="font-size: 1.8em; font-weight: bold; color: ' + card.color + ';">' + card.value + '</div>' +
            '</div>'
        ).join('');
        const existing = id ? document.getElementById(id) : null;
        if (existing && existing.getAttribute('data-cf-placeholder') === 'true') existing.remove();
        const div =
            '<div' + (id ? ' id="' + id + '"' : '') + ' class="roundbox userActivityRoundBox borderTopRound borderBottomRound" style="width: 100%; padding: 1.5em; margin-top: 1em; box-sizing: border-box; background: ' + tokens.background + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + ';">' +
                '<h4 style="font-size: 1.2em; color: ' + tokens.title + '; font-weight: bold; margin-bottom: 1em;">📊 ' + t('statsSummary') + '</h4>' +
                '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">' + cardsHtml + '</div>' +
            '</div>';
        document.getElementById('cf-analytics-dashboard').insertAdjacentHTML('beforeend', div);
    }

    function drawUnsolvedChart(unsolvedData, id) {
        const unsolvedKeys = Object.keys(unsolvedData);
        if (unsolvedKeys.length === 0) return;
        const tokens = getTheme();
        const existing = id ? document.getElementById(id) : null;
        if (existing && existing.getAttribute('data-cf-placeholder') === 'true') existing.remove();
        const card = document.createElement('div');
        if (id) card.id = id;
        card.className = 'roundbox userActivityRoundBox borderTopRound borderBottomRound';
        card.style.cssText = 'width: 100%; padding: 1.5em; margin-top: 1em; box-sizing: border-box; background: ' + tokens.background + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + ';';
        const heading = document.createElement('h4');
        heading.style.cssText = 'font-size: 1.2em; color: ' + tokens.title + '; font-weight: bold; margin-bottom: 0.8em;';
        heading.textContent = '🔥 ' + t('unsolved', { n: unsolvedKeys.length });
        const list = document.createElement('div');
        list.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px;';
        Object.entries(unsolvedData).forEach(([id, info]) => {
            const baseUrl = info.contestId < 10000
                ? 'https://codeforces.com/problemset/problem/' + info.contestId + '/' + info.problemIndex
                : 'https://codeforces.com/problemset/gymProblem/' + info.contestId + '/' + info.problemIndex;
            const link = document.createElement('a');
            link.href = baseUrl;
            link.target = '_blank';
            link.textContent = id;
            link.style.cssText = 'text-decoration: none; color: ' + tokens.unsolvedLink + '; background: ' + tokens.unsolvedBg + '; padding: 4px 10px; border-radius: 6px; border: 1px solid ' + tokens.unsolvedBorder + '; font-size: 0.85em; transition: all 0.2s;';
            link.addEventListener('mouseover', () => {
                link.style.background = tokens.unsolvedHoverBg;
                link.style.color = tokens.unsolvedHoverText;
            });
            link.addEventListener('mouseout', () => {
                link.style.background = tokens.unsolvedBg;
                link.style.color = tokens.unsolvedLink;
            });
            list.appendChild(link);
        });
        card.appendChild(heading);
        card.appendChild(list);
        document.getElementById('cf-analytics-dashboard').appendChild(card);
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

    async function saveCache(handle, submissions, analytics) {
        try {
            await putProfile({ handle, submissions, analytics, latestId: latestSubmissionId(submissions) });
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
        setControlsDisabled(true);
        const dashboard = document.getElementById('cf-analytics-dashboard');
        dashboard.innerHTML = '';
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
        button.addEventListener('click', () => {
            if (typeof onRetry === 'function') onRetry();
        });
        card.appendChild(text);
        card.appendChild(button);
        dashboard.appendChild(card);
    }

    async function fetchAllAndRender(generation) {
        showPlaceholders();
        beginProgress(2 + getEnabledSpecs().length, t('loadingFetch'));
        updateProgress(t('loadingFetch'), 1);
        try {
            const rawSubmissions = await fetchAllStatus(currentHandle);
            if (generation !== loadGeneration) return;
            updateProgress(t('loadingProcess'), 1);
            const submissions = normalizeSubmissions(rawSubmissions);
            const analytics = processSubmissions(submissions);
            currentSubmissions = submissions;
            currentAnalytics = analytics;
            await drawCharts(analytics, { progress: true, preservePlaceholders: true });
            if (generation !== loadGeneration) return;
            await saveCache(currentHandle, submissions, analytics);
            updateProgress(t('loadingComplete'), 0);
            endProgress();
        } catch (err) {
            console.error('Failed to load CF Data:', err);
            if (generation !== loadGeneration) return;
            endProgress();
            renderErrorState(t('fetchError'), () => loadInitial());
        }
    }

    async function checkForUpdates(cached, generation) {
        const handle = currentHandle;
        beginProgress(1, t('cachedLoaded') + ' · ' + t('checking'));
        try {
            const page = await fetchStatusPage(handle, 1, INCREMENTAL_PAGE_SIZE);
            if (generation !== loadGeneration) return;
            const normalizedPage = normalizeSubmissions(page);
            const cachedLatest = cached.latestId !== undefined && cached.latestId !== null ? Number(cached.latestId) : null;
            const pageLatest = latestSubmissionId(normalizedPage);
            let changed = pageLatest !== cachedLatest;
            if (!changed && normalizedPage.length === 0 && cached.submissions.length > 0) changed = true;
            if (!changed) {
                const cachedById = new Map();
                const cachedByKey = new Map();
                cached.submissions.forEach(sub => {
                    if (sub.id !== undefined && sub.id !== null) cachedById.set(String(sub.id), sub);
                    cachedByKey.set(submissionKey(sub), sub);
                });
                changed = normalizedPage.some(sub => {
                    const old = (sub.id !== undefined && sub.id !== null && cachedById.get(String(sub.id))) || cachedByKey.get(submissionKey(sub));
                    return !old || !isSameSubmission(sub, old);
                });
            }
            if (!changed) {
                updateProgress(t('upToDate'), 1);
                progressActive = false;
                setControlsDisabled(false);
                if (progressHideTimer) clearTimeout(progressHideTimer);
                progressHideTimer = setTimeout(endProgress, 1500);
                return;
            }
            await fetchIncrementalAndRender(cached, handle, generation, page);
        } catch (err) {
            console.error('Failed to check CF updates:', err);
            if (generation !== loadGeneration) return;
            endProgress();
            flashStatus(t('refreshFailed'), true);
        }
    }

    async function fetchIncrementalAndRender(cached, handle, generation, firstPage) {
        showPlaceholders();
        beginProgress(2 + getEnabledSpecs().length, t('loadingFetch'));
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
                if (cachedLatest !== null && page.some(item => Number(item.id) === cachedLatest)) {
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
            updateProgress(t('loadingProcess'), 1);
            const analytics = processSubmissions(merged);
            currentSubmissions = merged;
            currentAnalytics = analytics;
            await drawCharts(analytics, { progress: true, preservePlaceholders: true });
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
            await drawCharts(cached.analytics);
            flashStatus(t('refreshFailed'), true);
        }
    }

    async function loadInitial() {
        const handle = currentHandle;
        const generation = ++loadGeneration;
        const cached = await getProfile(handle).catch(err => {
            console.warn('Failed to read profile cache', err);
            return null;
        });
        if (generation !== loadGeneration) return;
        if (cached && cached.analytics && Array.isArray(cached.submissions)) {
            let cachedAnalytics = cached.analytics;
            if (!cachedAnalytics.tagStats) {
                cachedAnalytics = processSubmissions(cached.submissions);
                await saveCache(handle, cached.submissions, cachedAnalytics);
                if (generation !== loadGeneration) return;
            }
            const cacheEntry = {
                handle: cached.handle,
                submissions: cached.submissions,
                analytics: cachedAnalytics,
                latestId: cached.latestId
            };
            currentSubmissions = cached.submissions;
            currentAnalytics = cachedAnalytics;
            await drawCharts(cachedAnalytics);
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