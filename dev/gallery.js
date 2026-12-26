(function () {
    'use strict';

    let running = false;

    function setStatus(message, isError) {
        const status = document.getElementById('gallery-status');
        if (!status) return;
        status.textContent = message;
        status.setAttribute('data-state', isError ? 'error' : 'ready');
    }

    function setBusy(busy) {
        ['gallery-show-all', 'gallery-default-layout'].forEach(function (id) {
            const button = document.getElementById(id);
            if (button) button.disabled = busy;
        });
    }

    function cardCount() {
        return document.querySelectorAll('[data-cf-widget-id]').length;
    }

    function renderSummary(data, analytics, prefix) {
        const cards = cardCount();
        const total = globalThis.CFWidgetGallery.widgetCount;
        document.body.setAttribute('data-gallery-widgets', String(cards));
        setStatus(prefix + ' · 已渲染 ' + cards + ' / ' + total + ' 个控件 · ' +
            analytics.stats.solvedProblems + ' 道已解题目 · ' + data.submissions.length + ' 条提交', false);
    }

    async function mountAll() {
        if (running) return;
        running = true;
        setBusy(true);
        document.body.removeAttribute('data-gallery-ready');
        setStatus('正在生成模拟数据并渲染全部控件…', false);
        try {
            const data = globalThis.CFGalleryData.buildGalleryData();
            const analytics = await globalThis.CFWidgetGallery.mount(data);
            window.__GALLERY_DATA__ = data;
            window.__GALLERY_ANALYTICS__ = analytics;
            document.body.setAttribute('data-gallery-ready', 'true');
            renderSummary(data, analytics, '全部控件');
        } catch (err) {
            console.error(err);
            setStatus('渲染失败：' + (err && err.message ? err.message : String(err)), true);
        } finally {
            running = false;
            setBusy(false);
        }
    }

    async function runLayoutAction(action, prefix) {
        if (running) return;
        running = true;
        setBusy(true);
        try {
            const data = window.__GALLERY_DATA__ || globalThis.CFGalleryData.buildGalleryData();
            const analytics = window.__GALLERY_ANALYTICS__ || globalThis.CFAnalytics.processSubmissions(data.submissions);
            await action();
            renderSummary(data, analytics, prefix);
        } catch (err) {
            console.error(err);
            setStatus('布局操作失败：' + (err && err.message ? err.message : String(err)), true);
        } finally {
            running = false;
            setBusy(false);
        }
    }

    function bind() {
        const showAll = document.getElementById('gallery-show-all');
        const defaultLayout = document.getElementById('gallery-default-layout');
        if (showAll) {
            showAll.addEventListener('click', function () {
                runLayoutAction(function () { return globalThis.CFWidgetGallery.showAll(); }, '全部控件');
            });
        }
        if (defaultLayout) {
            defaultLayout.addEventListener('click', function () {
                runLayoutAction(function () { return globalThis.CFWidgetGallery.resetLayout(); }, '默认布局');
            });
        }
        if (!globalThis.CFGalleryData || !globalThis.CFWidgetGallery) {
            setStatus('缺少页面脚本，无法启动控件测试页。', true);
            return;
        }
        mountAll();
    }

    window.CFGalleryTest = {
        mount: mountAll,
        showAll: function () { return globalThis.CFWidgetGallery.showAll(); },
        resetLayout: function () { return globalThis.CFWidgetGallery.resetLayout(); },
        applyLayout: function (layout) { return globalThis.CFWidgetGallery.applyLayout(layout); }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }
})();
