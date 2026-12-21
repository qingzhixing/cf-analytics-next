(function () {
    'use strict';

    // 小宣传图里的迷你柱状图用 ECharts 现场画，保证与扩展里同一套观感。
    const params = new URLSearchParams(location.search);
    const version = params.get('version') || 'v1.3.3';
    const el = document.getElementById('small-version');
    if (el) el.textContent = version;

    const chart = echarts.init(document.getElementById('small-chart'), null, { renderer: 'canvas' });
    chart.setOption({
        animation: false,
        grid: { left: 0, right: 0, top: 6, bottom: 0, containLabel: false },
        xAxis: { type: 'category', show: false, data: ['800', '1100', '1400', '1700', '2000', '2300'] },
        yAxis: { type: 'value', show: false, max: 60 },
        series: [{
            type: 'bar',
            barWidth: '56%',
            itemStyle: { color: function (p) { return ['#cfcfcf', '#8ee08e', '#63cbb0', '#a9a7f2', '#ff8fe0', '#f5b26a'][p.dataIndex]; } },
            data: [8, 28, 44, 34, 21, 12]
        }]
    });

    // 截图前由 capture 脚本把真实仪表盘截图 data URL 塞进来。
    window.CFPromo = {
        setScreenshot: function (dataUrl) { document.getElementById('shot-dashboard').src = dataUrl; },
        tile: function (id) { return document.getElementById(id); }
    };
})();
