(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // Shared dictionaries and locale-aware text helpers moved out of content.js.
    // Phase 1 skeleton: signatures are frozen; implementations arrive in Phase 2.
    return {
        dictionaries: { en: {}, zh: {} },
        translate: function () { throw new Error('CFI18n.translate is not implemented yet'); },
        escapeHtml: function () { throw new Error('CFI18n.escapeHtml is not implemented yet'); },
        typeLabel: function () { throw new Error('CFI18n.typeLabel is not implemented yet'); },
        granularityLabel: function () { throw new Error('CFI18n.granularityLabel is not implemented yet'); },
    };
});
