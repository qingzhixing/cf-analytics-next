(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFWidgetPreviews = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function pending(name) {
        return function () { throw new Error('CFWidgetPreviews.' + name + ' is not implemented yet'); };
    }

    // Phase 1 skeleton: factory and returned method name are frozen.
    function createPreviewOptions(deps) {
        void deps;
        return {
            buildWidgetPreviewOption: pending('buildWidgetPreviewOption'),
        };
    }

    return { createPreviewOptions: createPreviewOptions };
});
