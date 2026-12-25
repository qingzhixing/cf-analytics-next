(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFLayoutEditor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // 编辑条只保留拖拽把手与隐藏；拖拽和八向缩放由 GridStack 原生处理，尺寸预设只在拖动时吸附。
    function createLayoutEditor(ctx) {
        const doc = ctx.document;

        function appendCardEditBar(card, spec) {
            if (!card || !spec) return;
            const layout = ctx.getWidgetLayout() || [];
            const index = ctx.layoutEntryIndex(spec.id);
            const entry = layout[index];
            if (!entry) return;

            const oldBars = card.querySelectorAll('.cf-card-edit-bar');
            oldBars.forEach(function (bar) { bar.remove(); });

            const bar = doc.createElement('div');
            bar.className = 'cf-card-edit-bar';
            bar.setAttribute('data-cf-edit-widget', spec.id);

            const handle = doc.createElement('span');
            handle.className = 'cf-drag-handle';
            handle.textContent = '⋮⋮';
            handle.title = ctx.translate('layoutHint');
            handle.setAttribute('aria-label', ctx.translate('layoutHint'));
            bar.appendChild(handle);

            const hideBtn = doc.createElement('button');
            hideBtn.type = 'button';
            hideBtn.className = 'cf-chip-btn cf-card-hide-btn';
            hideBtn.textContent = '×';
            hideBtn.title = ctx.translate('widgetHide');
            hideBtn.setAttribute('aria-label', ctx.translate('widgetHide'));
            hideBtn.addEventListener('click', function () { ctx.removeWidget(spec.id); });
            bar.appendChild(hideBtn);

            card.insertBefore(bar, card.firstChild);
        }

        function syncCardEditBars() {
            const dashboard = typeof ctx.getDashboard === 'function' ? ctx.getDashboard() : null;
            const root = dashboard || doc;
            root.querySelectorAll('.cf-card-edit-bar').forEach(function (bar) { bar.remove(); });
            if (!ctx.isEditing()) return;
            root.querySelectorAll('[data-cf-widget-id]').forEach(function (card) {
                if (card.getAttribute('data-cf-placeholder') === 'true') return;
                const spec = ctx.getSpec(card.getAttribute('data-cf-widget-id'));
                if (!spec) return;
                appendCardEditBar(card, spec);
            });
        }

        return {
            appendCardEditBar: appendCardEditBar,
            syncCardEditBars: syncCardEditBars
        };
    }

    return { createLayoutEditor: createLayoutEditor };
});