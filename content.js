(function () {
    'use strict';

    const { processSubmissions } = globalThis.CFAnalytics;
    const chartCatalog = globalThis.CFChartCatalog;
    const { downloadBlob } = globalThis.CFDownload;
    const { FLAT_COLORS, pieColors } = globalThis.CFTheme;
    const darkModeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    // --- 国际化 (i18n) 配置 ---
    let currentLang = 'en';
    const i18n = {
        en: {
            loading: 'Loading Codeforces Analytics Next...',
            loadingFetch: 'Fetching submissions from Codeforces API...',
            loadingProcess: 'Analyzing and processing submissions...',
            loadingDraw: 'Drawing: {chart}',
            loadingComplete: 'Loading Complete!',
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
            loading: '正在加载 Codeforces Analytics Next...',
            loadingFetch: '正在从 Codeforces 获取提交数据...',
            loadingProcess: '正在分析与处理提交数据...',
            loadingDraw: '正在绘制：{chart}',
            loadingComplete: '加载完成！',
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

    const handleSystemThemeChange = () => {
        if (getThemeSetting() !== 'auto' || !lastRenderedData) return;
        const modal = document.getElementById('cf-settings-modal');
        if (modal) modal.remove();
        chartInstances.forEach(chart => chart && chart.dispose());
        chartInstances.length = 0;
        drawCharts(lastRenderedData).catch(err => console.error('Failed to redraw for theme change', err));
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
    const initDashboardContainer = (res) => {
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

        document.getElementById('cf-lang-toggle').addEventListener('click', () => {
            currentLang = currentLang === 'en' ? 'zh' : 'en';
            chartInstances.forEach(chart => chart && chart.dispose());
            chartInstances.length = 0;
            drawCharts(res);
        });

        document.getElementById('cf-settings-btn').addEventListener('click', () => {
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
                chartInstances.forEach(chart => chart && chart.dispose());
                chartInstances.length = 0;
                drawCharts(res);
            });
        });

        // 分享截图逻辑 (带用户名注入，导出背景跟随当前主题)
        document.getElementById('cf-share-btn').addEventListener('click', async () => {
            const btn = document.getElementById('cf-share-btn');
            const originalText = btn.innerText;
            btn.innerText = t('generating');
            btn.disabled = true;
            btn.style.opacity = '0.7';

            const wrapper = document.getElementById('cf-analytics-wrapper');
            const handle = window.location.pathname.split('/').pop();
            const headerBtns = wrapper ? wrapper.querySelector('#cf-header-actions') : null;
            const titleEl = wrapper ? wrapper.querySelector('h2') : null;
            const originalTitle = titleEl ? titleEl.innerText : '';
            const originalWidth = wrapper ? wrapper.style.width : '';
            const originalMaxWidth = wrapper ? wrapper.style.maxWidth : '';

            try {
                if (!wrapper || !titleEl) throw new Error('Dashboard container not found');

                if (headerBtns) headerBtns.style.display = 'none';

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
                chartInstances.forEach(chart => chart && chart.resize());
                btn.innerText = originalText;
                btn.disabled = false;
                btn.style.opacity = '1';
            }
        });
    };

    const createChartContainer = (id, widthStr = '48%') => {
        const tokens = getTheme();
        const isMobile = window.innerWidth < 800;
        const finalWidth = isMobile ? '100%' : widthStr;
        const div = '<div class="roundbox userActivityRoundBox borderTopRound borderBottomRound" id="' + id + '" style="width: ' + finalWidth + '; height:400px; padding:2em 1em 0 1em; box-sizing: border-box; background: ' + tokens.card + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + ';"></div>';
        document.getElementById('cf-analytics-dashboard').insertAdjacentHTML('beforeend', div);
        return document.getElementById(id);
    };

    // --- 图表渲染主逻辑 ---
    async function drawCharts(res) {
        lastRenderedData = res;
        initDashboardContainer(res);

        const yieldToMain = () => new Promise(r => setTimeout(r, 0));
        const localizeData = (dataObj) => {
            const localized = {};
            for (const [key, value] of Object.entries(dataObj || {})) {
                localized[t(key)] = value;
            }
            return localized;
        };

        for (const spec of chartCatalog) {
            if (!spec.always && !isChartEnabled(spec.id)) continue;

            const params = spec.kind === 'unsolved' ? { n: Object.keys(res.unsolved || {}).length } : {};
            const title = t(spec.labelKey, params);
            updateProgress(t('loadingDraw', { chart: title }), 1);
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
                    drawStatsSummary(res.stats);
                    break;
                case 'unsolved':
                    drawUnsolvedChart(data);
                    break;
                default:
                    console.warn('Unknown chart kind:', spec.kind);
            }
        }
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
                    interval: xData.length <= 8 ? 0 : 'auto',
                    rotate: xData.length > 1 ? 20 : 0,
                    fontSize: 11,
                    width: 150,
                    overflow: 'truncate'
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
        if (Object.keys(tagData).length === 0) return;
        const tokens = getTheme();
        const chartDom = createChartContainer(id, width);
        const myChart = echarts.init(chartDom);
        chartInstances.push(myChart);

        const dataArr = Object.entries(tagData)
            .sort((a, b) => a[1] - b[1]);

        const yData = dataArr.map(d => d[0]);
        const xData = dataArr.map(d => d[1].toFixed(1));

        myChart.setOption({
            animation: false,
            title: getTitleStyle(titleText, tokens),
            tooltip: { ...getTooltipStyle(tokens), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: tokens.axisPointer } } },
            grid: { left: '3%', right: '8%', bottom: '3%', containLabel: true },
            xAxis: { ...valueAxis(tokens), name: 'Avg Tries' },
            yAxis: { ...categoryAxis(tokens), data: yData, axisLabel: { color: tokens.axis, width: 100, overflow: 'truncate' } },
            dataZoom: [{ ...sliderDataZoom(tokens), yAxisIndex: 0, start: Math.max(0, 100 - (15 / yData.length * 100)), end: 100 }],
            series: [{
                name: 'Avg Tries',
                type: 'bar',
                data: xData,
                itemStyle: { borderRadius: 0, color: '#ff867c' },
                label: { show: true, position: 'right', fontWeight: 'bold', color: tokens.text }
            }]
        });
    }

    function drawStatsSummary(stats) {
        if (!stats) return;
        const tokens = getTheme();
        const cards = [
            { label: currentLang === 'zh' ? '总提交数' : 'Total Submissions', value: stats.totalSubmissions || 0, color: tokens.summaryTotal },
            { label: currentLang === 'zh' ? '已解决题目' : 'Solved Problems', value: stats.solvedProblems || 0, color: tokens.summarySolved },
            { label: t('streak'), value: (stats.maxStreak || 0) + ' <span style="font-size:0.6em">' + t('days') + '</span>', color: tokens.summaryStreak },
            { label: t('points'), value: stats.totalPoints || 0, color: tokens.summaryPoints },
            { label: currentLang === 'zh' ? 'AC率' : 'AC Rate', value: stats.acRate ? stats.acRate.toFixed(1) + '%' : '0%', color: tokens.summaryAcRate },
            { label: currentLang === 'zh' ? '最高难度' : 'Highest Rating', value: stats.highestRating || '-', color: tokens.summaryHighest }
        ];
        const cardsHtml = cards.map(card =>
            '<div style="background: ' + tokens.card + '; color: ' + tokens.text + '; padding: 15px; border-radius: 12px; border: 1px solid ' + tokens.border + '; border-left: 4px solid ' + card.color + '; cursor: default;">' +
                '<div style="font-size: 0.9em; color: ' + tokens.muted + '; margin-bottom: 5px;">' + card.label + '</div>' +
                '<div style="font-size: 1.8em; font-weight: bold; color: ' + card.color + ';">' + card.value + '</div>' +
            '</div>'
        ).join('');
        const div =
            '<div class="roundbox userActivityRoundBox borderTopRound borderBottomRound" style="width: 100%; padding: 1.5em; margin-top: 1em; box-sizing: border-box; background: ' + tokens.background + '; border: 1px solid ' + tokens.border + '; color: ' + tokens.text + ';">' +
                '<h4 style="font-size: 1.2em; color: ' + tokens.title + '; font-weight: bold; margin-bottom: 1em;">📊 ' + t('statsSummary') + '</h4>' +
                '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">' + cardsHtml + '</div>' +
            '</div>';
        document.getElementById('cf-analytics-dashboard').insertAdjacentHTML('beforeend', div);
    }

    function drawUnsolvedChart(unsolvedData) {
        const unsolvedKeys = Object.keys(unsolvedData);
        if (unsolvedKeys.length === 0) return;
        const tokens = getTheme();
        const card = document.createElement('div');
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

    // --- 加载状态管理 ---
    let currentStep = 0;
    let totalSteps = 3;

    const showLoading = () => {
        const tokens = getTheme();
        hideLoading();
        const maskStyle = 'position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: ' + tokens.loadingMask + '; z-index: 99999; display: flex; justify-content: center; align-items: center; font-family: -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;';
        const barTransition = 'width 0.2s ease';
        const html =
            '<div id="cf-loading-mask" style="' + maskStyle + '">' +
                '<div style="background: ' + tokens.loadingCard + '; padding: 30px; border-radius: 16px; width: 360px; text-align: center; position: relative; border: 1px solid ' + tokens.loadingBorder + '; display: flex; flex-direction: column; align-items: center;">' +
                    '<div id="cf-loading-close" style="position: absolute; top: 15px; right: 20px; font-size: 24px; cursor: pointer; color: ' + tokens.loadingText + '; font-weight: normal; line-height: 1; transition: color 0.2s;" title="Close">&times;</div>' +
                    '<div style="margin-bottom: 20px; position: relative; width: 60px; height: 60px;">' +
                        '<div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 4px solid ' + tokens.loadingTrack + '; border-top: 4px solid ' + tokens.loadingAccent + '; border-radius: 50%; animation: cf-spin 1s linear infinite;"></div>' +
                        '<div style="position: absolute; top: 12px; left: 12px; width: 36px; height: 36px; background: ' + tokens.loadingAccent + '; border-radius: 50%; display: flex; justify-content: center; align-items: center;">' +
                            '<svg viewBox="0 0 24 24" style="width: 20px; height: 20px; fill: ' + tokens.loadingCard + ';">' +
                                '<path d="M19,3H5C3.9,3,3,3.9,3,5v14c0,1.1,0.9,2,2,2h14c1.1,0,2-0.9,2-2V5C21,3.9,20.1,3,19,3z M9,17H7v-7h2V17z M13,17h-2V7h2V17z M17,17h-2v-4h2V17z"/>' +
                            '</svg>' +
                        '</div>' +
                    '</div>' +
                    '<h3 id="cf-loading-title" style="margin: 0 0 10px 0; color: ' + tokens.loadingTitle + '; font-size: 18px; font-weight: 600;">Codeforces Analytics Next</h3>' +
                    '<div style="width: 100%; background: ' + tokens.loadingTrack + '; height: 8px; border-radius: 4px; overflow: hidden; margin: 15px 0; position: relative;">' +
                        '<div id="cf-progress-bar" style="width: 0%; height: 100%; background: ' + tokens.loadingAccent + '; transition: ' + barTransition + '; border-radius: 4px;"></div>' +
                    '</div>' +
                    '<div style="display: flex; justify-content: space-between; width: 100%; font-size: 12px; color: ' + tokens.loadingText + '; font-weight: 500;">' +
                        '<span id="cf-loading-text" style="max-width: 80%; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">' + t('loading') + '</span>' +
                        '<span id="cf-progress-percent">0%</span>' +
                    '</div>' +
                '</div>' +
                '<style>@keyframes cf-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>' +
            '</div>';
        document.body.insertAdjacentHTML('beforeend', html);

        const closeBtn = document.getElementById('cf-loading-close');
        closeBtn.addEventListener('mouseenter', () => { closeBtn.style.color = tokens.loadingTitle; });
        closeBtn.addEventListener('mouseleave', () => { closeBtn.style.color = tokens.loadingText; });
        closeBtn.addEventListener('click', hideLoading);
        document.getElementById('cf-loading-mask').addEventListener('click', (e) => {
            if (e.target.id === 'cf-loading-mask') hideLoading();
        });
    };

    const updateProgress = (text, stepIncrement = 1) => {
        if (!document.getElementById('cf-loading-mask')) return;

        currentStep += stepIncrement;
        if (currentStep > totalSteps) currentStep = totalSteps;
        
        const percent = Math.round((currentStep / totalSteps) * 100);
        
        const barEl = document.getElementById('cf-progress-bar');
        const percentEl = document.getElementById('cf-progress-percent');
        const textEl = document.getElementById('cf-loading-text');
        
        if (barEl) barEl.style.width = `${percent}%`;
        if (percentEl) percentEl.textContent = `${percent}%`;
        if (textEl) textEl.textContent = text;
    };

    const hideLoading = () => {
        const el = document.getElementById('cf-loading-mask');
        if (el) el.remove();
    };

    // --- 主入口 ---
    async function init() {
        const pathname = window.location.pathname;
        const handle = pathname.substring(pathname.lastIndexOf('/') + 1);
        if (!handle) return;

        // Calculate total steps dynamically from the chart catalog
        const renderCount = chartCatalog.filter(spec => spec.always || isChartEnabled(spec.id)).length;
        // totalSteps = 1 (fetch) + 1 (process) + renderCount (all rendered charts)
        totalSteps = 2 + renderCount;
        currentStep = 0;

        showLoading();
        updateProgress(t('loadingFetch'), 1);

        try {
            const response = await fetch(`https://codeforces.com/api/user.status?handle=${handle}`);
            if (!response.ok) throw new Error('API Error');
            const json = await response.json();

            if (json.status === "OK") {
                updateProgress(t('loadingProcess'), 1);
                const processedData = processSubmissions(json.result);
                await drawCharts(processedData);
                updateProgress(t('loadingComplete'), 0);
            }
        } catch (err) {
            console.error("Failed to load CF Data:", err);
            alert(t('fetchError'));
        } finally {
            hideLoading();
        }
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