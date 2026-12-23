(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFRowHeights = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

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

    function equalizeWidgetRowHeights(dashboard, onResize) {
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
        if (typeof onResize === 'function') onResize();
    }

    return {
        getWidgetIntrinsicHeight: getWidgetIntrinsicHeight,
        equalizeWidgetRowHeights: equalizeWidgetRowHeights,
    };
});
