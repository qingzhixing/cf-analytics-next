(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFLayoutEditor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function createLayoutEditor(options) {
        const ctx = options || {};
        let dragWidgetId = null;

        function getDoc() {
            return ctx.document || (typeof document !== 'undefined' ? document : null);
        }

        function appendCardEditBar(card, spec) {
            const doc = getDoc();
            if (!doc || !card || !spec) return;
            const layout = ctx.getWidgetLayout() || [];
            const index = ctx.layoutEntryIndex(spec.id);
            const entry = layout[index];
            if (!entry) return;
            const existing = card.querySelector('.cf-card-edit-bar');
            if (existing) existing.remove();
            const translate = ctx.translate;
            const bar = doc.createElement('div');
            bar.className = 'cf-card-edit-bar';
            bar.setAttribute('data-cf-edit-widget', spec.id);
            const handle = doc.createElement('span');
            handle.className = 'cf-drag-handle';
            handle.textContent = '⋮⋮';
            handle.title = translate('layoutHint');
            handle.setAttribute('aria-label', translate('layoutHint'));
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
            const upBtn = doc.createElement('button');
            upBtn.type = 'button';
            upBtn.className = 'cf-chip-btn';
            upBtn.textContent = '↑';
            upBtn.title = translate('widgetMoveUp');
            upBtn.setAttribute('aria-label', translate('widgetMoveUp'));
            upBtn.disabled = ctx.layoutEntryIndex(spec.id) <= 0;
            upBtn.addEventListener('click', function () { ctx.moveWidget(spec.id, -1); });
            bar.appendChild(upBtn);
            const downBtn = doc.createElement('button');
            downBtn.type = 'button';
            downBtn.className = 'cf-chip-btn';
            downBtn.textContent = '↓';
            downBtn.title = translate('widgetMoveDown');
            downBtn.setAttribute('aria-label', translate('widgetMoveDown'));
            downBtn.disabled = ctx.layoutEntryIndex(spec.id) >= layout.length - 1;
            downBtn.addEventListener('click', function () { ctx.moveWidget(spec.id, 1); });
            bar.appendChild(downBtn);
            const widthGroup = doc.createElement('div');
            widthGroup.className = 'cf-controls-group';
            const widthLabel = doc.createElement('span');
            widthLabel.className = 'cf-controls-label';
            widthLabel.textContent = translate('widgetWidth');
            widthGroup.appendChild(widthLabel);
            (ctx.getWidthKeys() || []).forEach(function (widthKey) {
                const btn = doc.createElement('button');
                btn.type = 'button';
                btn.className = 'cf-chip-btn' + (entry.width === widthKey ? ' cf-chip-active' : '');
                btn.textContent = widthKey === 'full' ? '100%' : widthKey === 'third' ? '1/3' : widthKey === 'half' ? '1/2' : '2/3';
                btn.addEventListener('click', function () { ctx.setWidgetWidth(spec.id, widthKey); });
                widthGroup.appendChild(btn);
            });
            bar.appendChild(widthGroup);
            const hideBtn = doc.createElement('button');
            hideBtn.type = 'button';
            hideBtn.className = 'cf-chip-btn';
            hideBtn.textContent = translate('widgetHide');
            hideBtn.addEventListener('click', function () { ctx.removeWidget(spec.id); });
            bar.appendChild(hideBtn);
            card.insertBefore(bar, card.firstChild);
            const baseHeight = parseFloat(card.getAttribute('data-cf-base-height') || '');
            if (Number.isFinite(baseHeight)) {
                card.style.height = (baseHeight + bar.offsetHeight + 8) + 'px';
            }
        }

        function syncCardEditBars() {
            const dashboard = ctx.getDashboard();
            if (!dashboard) return;
            dashboard.querySelectorAll('.cf-card-edit-bar').forEach(function (bar) {
                const card = bar.closest('[data-cf-widget-id]');
                if (card) card.style.height = card.getAttribute('data-cf-base-height') || card.style.height;
                bar.remove();
            });
            if (!ctx.isEditing()) return;
            dashboard.querySelectorAll('[data-cf-widget-id]').forEach(function (card) {
                if (card.getAttribute('data-cf-placeholder') === 'true') return;
                const spec = ctx.getSpec(card.getAttribute('data-cf-widget-id'));
                if (spec) appendCardEditBar(card, spec);
            });
        }

        function initDashboardDragAndDrop() {
            const dashboard = ctx.getDashboard();
            if (!dashboard || dashboard.getAttribute('data-cf-dnd') === 'true') return;
            dashboard.setAttribute('data-cf-dnd', 'true');
            dashboard.addEventListener('dragover', function (event) {
                if (!ctx.isEditing() || !dragWidgetId) return;
                event.preventDefault();
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            });
            dashboard.addEventListener('drop', function (event) {
                if (!ctx.isEditing() || !dragWidgetId) return;
                event.preventDefault();
                const dragId = dragWidgetId;
                dragWidgetId = null;
                const targetCard = event.target && event.target.closest ? event.target.closest('[data-cf-widget-id]') : null;
                const targetId = targetCard ? targetCard.getAttribute('data-cf-widget-id') : '';
                const stray = dashboard.querySelector('.cf-card-dragging');
                if (stray) stray.classList.remove('cf-card-dragging');
                if (targetId && targetId === dragId) return;
                if (ctx.layoutEntryIndex(dragId) === -1) return;
                ctx.reorderByDrop(dragId, targetId, targetCard, event.clientX, event.clientY);
            });
        }

        return {
            appendCardEditBar: appendCardEditBar,
            syncCardEditBars: syncCardEditBars,
            initDashboardDragAndDrop: initDashboardDragAndDrop,
        };
    }

    return { createLayoutEditor: createLayoutEditor };
});
