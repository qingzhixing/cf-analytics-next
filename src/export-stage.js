(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFExportStage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function createExportStage(handle, tokens, options) {
        const opts = options || {};
        const doc = opts.document || (typeof document !== 'undefined' ? document : null);
        if (!doc) throw new Error('createExportStage requires a document');
        const translate = typeof opts.translate === 'function' ? opts.translate : function (key) { return key; };
        const buildStyles = typeof opts.buildStyles === 'function' ? opts.buildStyles : function () { return ''; };
        const win = opts.window || (typeof window !== 'undefined' ? window : null);
        const stage = doc.createElement('div');
        stage.id = 'cf-export-stage';
        stage.className = 'cf-export-mode';
        stage.style.cssText = 'position: fixed; left: -10000px; top: 0; width: 1200px; padding: 20px; box-sizing: border-box; background: ' + tokens.background + '; color: ' + tokens.text + ';';
        const wrapper = doc.getElementById('cf-analytics-wrapper');
        if (wrapper) {
            try {
                const getComputedStyle = opts.getComputedStyle
                    || (win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null)
                    || (typeof globalThis.getComputedStyle === 'function' ? globalThis.getComputedStyle : null);
                const computed = getComputedStyle ? getComputedStyle(wrapper) : null;
                if (computed && computed.fontFamily) stage.style.fontFamily = computed.fontFamily;
            } catch (err) { /* ignore */ }
        }
        const style = doc.createElement('style');
        style.textContent = buildStyles().replace(/#cf-analytics-wrapper/g, '#cf-export-stage');
        stage.appendChild(style);
        const header = doc.createElement('div');
        header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;';
        const title = doc.createElement('h2');
        title.textContent = translate('titleText') + (handle ? ' @' + handle : '');
        title.style.cssText = 'margin: 0; font-size: 1.5em; color: ' + tokens.headerTitle + ';';
        header.appendChild(title);
        stage.appendChild(header);
        const kpi = doc.createElement('div');
        kpi.id = 'cf-export-kpi-row';
        kpi.className = 'cf-kpi-row';
        stage.appendChild(kpi);
        const filter = doc.createElement('div');
        filter.id = 'cf-export-filter-banner';
        filter.className = 'cf-filter-banner';
        filter.style.display = 'none';
        stage.appendChild(filter);
        const dashboard = doc.createElement('div');
        dashboard.id = 'cf-export-dashboard';
        dashboard.className = 'cf-widget-grid';
        dashboard.style.cssText = 'display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start;';
        stage.appendChild(dashboard);
        doc.body.appendChild(stage);
        return { stage: stage, dashboard: dashboard, elements: { 'cf-kpi-row': kpi, 'cf-filter-banner': filter } };
    }

    function createExportCoordinator(options) {
        const ctx = options || {};

        function nextFrame(callback) {
            const raf = ctx.requestAnimationFrame
                || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
            if (raf) raf(callback);
            else setTimeout(callback, 0);
        }

        async function exportDashboardImage() {
            if (ctx.isProgressActive() || ctx.isExporting()) return;
            const btn = ctx.getShareButton();
            const wrapper = ctx.getWrapper();
            if (!btn || !wrapper || !ctx.hasData()) return;
            ctx.setExporting(true);
            const originalLabel = btn.textContent;
            const originalDisabled = btn.disabled;
            const originalOpacity = btn.style.opacity;
            const previousViewport = ctx.getViewportWidth();
            const previousStage = ctx.getRenderStage();
            let stage = null;
            btn.textContent = ctx.translate('generating');
            btn.disabled = true;
            btn.style.opacity = '0.7';
            btn.setAttribute('aria-busy', 'true');
            wrapper.setAttribute('aria-busy', 'true');
            try {
                if (!ctx.isCatalogLoaded()) {
                    try { await ctx.ensureCatalogData(); } catch (catErr) { console.warn('Catalog load failed during export:', catErr); }
                }
                const tokens = ctx.getTheme();
                ctx.setViewportWidth(1200);
                stage = ctx.createStage(ctx.getHandle(), tokens);
                ctx.setRenderStage({ dashboard: stage.dashboard, elements: stage.elements });
                ctx.rebuildContestSessions();
                await ctx.renderDashboard({ progress: false, exporting: true });
                const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
                if (doc && doc.fonts && doc.fonts.ready) {
                    try { await doc.fonts.ready; } catch (err) { /* ignore */ }
                }
                await new Promise(function (resolve) { nextFrame(function () { nextFrame(resolve); }); });
                await ctx.waitForChartAnimations(stage.stage);
                await new Promise(function (resolve) { nextFrame(function () { resolve(); }); });
                const canvas = await ctx.html2canvas(stage.stage, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: tokens.background,
                    width: 1200,
                });
                const blob = await new Promise(function (resolve, reject) {
                    canvas.toBlob(function (result) { return result ? resolve(result) : reject(new Error('toBlob failed')); }, 'image/png');
                });
                ctx.downloadBlob(blob, 'Codeforces_Analytics_Next_' + (ctx.getHandle() || 'profile') + '.png');
            } catch (err) {
                const reportError = typeof ctx.reportError === 'function'
                    ? ctx.reportError
                    : function (message, error) { console.error(message, error); };
                reportError(ctx.translate('genErrorConsole'), err);
                ctx.alert(ctx.translate('genErrorAlert'));
            } finally {
                if (stage && stage.stage) {
                    ctx.disposeChartsInScope(stage.stage);
                    stage.stage.remove();
                }
                ctx.setRenderStage(previousStage);
                ctx.setViewportWidth(previousViewport);
                btn.textContent = originalLabel || ctx.translate('btnShare');
                btn.disabled = originalDisabled;
                btn.style.opacity = originalOpacity;
                btn.removeAttribute('aria-busy');
                wrapper.removeAttribute('aria-busy');
                ctx.setExporting(false);
            }
        }

        return { exportDashboardImage: exportDashboardImage };
    }

    return {
        createExportStage: createExportStage,
        createExportCoordinator: createExportCoordinator,
    };
});
