(function (root, factory) {
    const api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFLibraryModal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';

    const MODAL_ID = 'cf-library-modal';

    function createLibraryModal(ctx) {
        let previewCharts = [];
        let previewOptions = null;

        function translate(key) { return ctx.translate(key); }
        function tokens() { return ctx.getTheme(); }

        function options() {
            if (!previewOptions) previewOptions = ctx.createPreviewOptions();
            return previewOptions;
        }

        function buildWidgetPreviewOption(spec, themeTokens) {
            return options().buildWidgetPreviewOption(spec, themeTokens);
        }

        function disposePreviews() {
            previewCharts.forEach(function (chart) {
                try { chart.dispose(); } catch (err) { /* ignore */ }
            });
            previewCharts = [];
        }

        function close() {
            disposePreviews();
            if (typeof document === 'undefined') return;
            const existing = document.getElementById(MODAL_ID);
            if (existing) existing.remove();
        }

        function createPreview(spec, host, themeTokens) {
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
                    chip.style.cssText = 'padding: 2px 7px; font-size: 0.78em; border: 1px solid ' + themeTokens.unsolvedBorder + '; background: ' + themeTokens.unsolvedBg + '; color: ' + themeTokens.unsolvedLink + ';';
                    host.appendChild(chip);
                });
                return;
            }
            const chart = root.echarts.init(host);
            chart.setOption(buildWidgetPreviewOption(spec, themeTokens));
            previewCharts.push(chart);
        }

        function open() {
            const existing = document.getElementById(MODAL_ID);
            if (existing) {
                disposePreviews();
                existing.remove();
            }
            const themeTokens = tokens();
            const overlay = document.createElement('div');
            overlay.id = MODAL_ID;
            overlay.style.cssText = 'position: fixed; inset: 0; background: ' + themeTokens.modalOverlay + '; z-index: 100000; display: flex; align-items: center; justify-content: center; padding: 20px;';
            const modal = document.createElement('div');
            modal.style.cssText = 'background: ' + themeTokens.modalBg + '; border: 1px solid ' + themeTokens.modalBorder + '; color: ' + themeTokens.modalText + '; border-radius: 0; padding: 20px; width: min(1120px, 100%); height: min(840px, calc(100vh - 40px)); max-height: calc(100vh - 40px); display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden;';
            const heading = document.createElement('h3');
            heading.textContent = translate('layoutLibrary');
            heading.style.cssText = 'margin: 0 0 6px; font-size: 1.15em; flex: 0 0 auto;';
            modal.appendChild(heading);
            const hint = document.createElement('div');
            hint.className = 'cf-muted';
            hint.style.cssText = 'font-size: 0.85em; margin-bottom: 10px; flex: 0 0 auto;';
            hint.textContent = translate('libraryHint');
            modal.appendChild(hint);
            const list = document.createElement('div');
            list.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; align-content: start; overflow-y: auto; flex: 1 1 auto; padding: 2px;';
            const previewQueue = [];
            ctx.getChartCatalog().forEach(function (spec) {
                const onDashboard = ctx.isOnDashboard(spec.id);
                const row = document.createElement('div');
                row.setAttribute('data-cf-library-card', spec.id);
                row.style.cssText = 'display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid ' + themeTokens.border + '; background: ' + themeTokens.background + '; min-width: 0; box-sizing: border-box;';
                const preview = document.createElement('div');
                preview.setAttribute('data-cf-library-preview', spec.id);
                preview.setAttribute('data-cf-preview-kind', spec.kind);
                preview.style.cssText = 'height: 140px; width: 100%; min-width: 0; background: ' + themeTokens.card + '; border: 1px solid ' + themeTokens.border + '; overflow: hidden; box-sizing: border-box;';
                row.appendChild(preview);
                const label = document.createElement('div');
                label.textContent = ctx.getSpecTitle(spec);
                label.style.cssText = 'font-size: 0.9em; font-weight: bold; line-height: 1.35; flex: 1 1 auto;';
                row.appendChild(label);
                if (!onDashboard) {
                    const addBtn = document.createElement('button');
                    addBtn.type = 'button';
                    addBtn.className = 'cf-chip-btn';
                    addBtn.textContent = translate('widgetAdd');
                    addBtn.setAttribute('data-cf-library-add', spec.id);
                    addBtn.style.cssText = 'align-self: flex-start; padding: 5px 10px; border: 1px solid ' + themeTokens.border + '; background: ' + themeTokens.card + '; color: ' + themeTokens.modalText + '; cursor: pointer; border-radius: 0; font-size: 0.85em;';
                    addBtn.addEventListener('click', function () { ctx.addWidget(spec.id); });
                    row.appendChild(addBtn);
                } else {
                    const active = document.createElement('span');
                    active.className = 'cf-chip-btn';
                    active.setAttribute('data-cf-library-active', spec.id);
                    active.textContent = translate('widgetOnDashboard');
                    active.style.cssText = 'align-self: flex-start; padding: 5px 10px; border: 1px solid ' + themeTokens.border + '; background: ' + themeTokens.background + '; color: ' + themeTokens.muted + '; border-radius: 0; font-size: 0.85em;';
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
            closeBtn.textContent = translate('close');
            closeBtn.style.cssText = 'padding: 5px 10px; border: 1px solid ' + themeTokens.border + '; background: ' + themeTokens.modalCancelBg + '; color: ' + themeTokens.modalCancelText + '; cursor: pointer; border-radius: 0; font-size: 0.85em;';
            closeBtn.addEventListener('click', close);
            footer.appendChild(closeBtn);
            modal.appendChild(footer);
            overlay.appendChild(modal);
            overlay.addEventListener('click', function (event) {
                if (event.target === overlay) close();
            });
            document.body.appendChild(overlay);
            previewQueue.forEach(function (entry) {
                createPreview(entry.spec, entry.host, themeTokens);
            });
        }

        return { open: open, close: close };
    }

    return { MODAL_ID: MODAL_ID, createLibraryModal: createLibraryModal };
});
