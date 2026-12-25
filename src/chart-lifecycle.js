(function (root, factory) {
    const api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFChartLifecycle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';

    // ECharts 实例登记表：content.js 的单实例注册表，模块只提供操作，不持有副本。
    // scopeOf：给出当前渲染作用域（离屏导出时为导出舞台），由 content.js 注入。
    function createChartRegistry(options) {
        const opts = options || {};
        const scopeOf = typeof opts.scopeOf === 'function' ? opts.scopeOf : function () { return null; };
        const instances = [];

        function indexOf(chart) { return instances.indexOf(chart); }
        function count() { return instances.length; }
        function all() { return instances.slice(); }

        function add(chart) {
            if (!chart) return null;
            instances.push(chart);
            return chart;
        }

        function disposeOne(chart) {
            const index = indexOf(chart);
            if (index !== -1) instances.splice(index, 1);
            try { chart.dispose(); } catch (err) { /* ignore */ }
        }

        return {
            add: add,
            count: count,
            all: all,
            disposeOne: disposeOne,
            initChart: function (echarts, dom, createHost) {
                if (!dom) return null;
                if (typeof createHost === 'function' && dom.hasAttribute && dom.hasAttribute('data-cf-widget-id')) {
                    dom = createHost(dom);
                }
                const existing = echarts.getInstanceByDom(dom);
                if (existing) disposeOne(existing);
                return add(echarts.init(dom));
            },
            resizeAll: function () {
                instances.forEach(function (chart) {
                    try { chart.resize(); } catch (err) { /* ignore */ }
                });
            },
            resizeScope: function (scope) {
                if (!scope || typeof scope.contains !== 'function') return;
                instances.forEach(function (chart) {
                    let dom = null;
                    try { dom = chart.getDom(); } catch (err) { dom = null; }
                    if (!dom || !scope.contains(dom)) return;
                    try { chart.resize(); } catch (err) { /* ignore */ }
                });
            },
            dispose: function (scope) {
                for (let i = instances.length - 1; i >= 0; i -= 1) {
                    const chart = instances[i];
                    let dom = null;
                    try { dom = chart.getDom(); } catch (err) { dom = null; }
                    if (scope && dom && !scope.contains(dom)) continue;
                    try { chart.dispose(); } catch (err) { /* ignore */ }
                    instances.splice(i, 1);
                }
            },
            // 退出离屏导出时把舞台上的实例一起收掉：content.js 退出 renderStage 前先按舞台作用域清理。
            disposeChartsInScope: function (scope) {
                this.dispose(scope);
            },
            waitForAnimations: function (scope, timeoutMs) {
                const limit = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 4000;
                return new Promise(function (resolve) {
                    const startedAt = Date.now();
                    const check = function () {
                        let pending = false;
                        instances.forEach(function (chart) {
                            let dom = null;
                            try { dom = chart.getDom(); } catch (err) { dom = null; }
                            if (!scope || !dom || !scope.contains(dom)) return;
                            try {
                                const zr = chart.getZr && chart.getZr();
                                const animation = zr && zr.animation;
                                if (animation && typeof animation.isFinished === 'function' && !animation.isFinished()) pending = true;
                            } catch (err) { /* ignore */ }
                        });
                        if (!pending || Date.now() - startedAt >= limit) { resolve(); return; }
                        setTimeout(check, 50);
                    };
                    check();
                });
            },
            currentScope: scopeOf,
        };
    }

    // 创建图表承载 div 并挂到卡片里，返回承载节点。
    function createChartHost(card, className) {
        if (!card) return null;
        const host = card.ownerDocument.createElement('div');
        host.className = className || 'cf-card-chart';
        card.appendChild(host);
        return host;
    }

    return {
        createChartRegistry: createChartRegistry,
        createChartHost: createChartHost,
    };
});
