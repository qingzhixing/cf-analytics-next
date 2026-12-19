(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFText = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function pending(name) {
        return function () { throw new Error('CFText.' + name + ' is not implemented yet'); };
    }

    // Phase 1 skeleton: factory and returned method names are frozen.
    function createText(deps) {
        void deps;
        return {
            formatDate: pending('formatDate'),
            formatClock: pending('formatClock'),
            validRelativeSeconds: pending('validRelativeSeconds'),
            problemUrl: pending('problemUrl'),
            contestUrl: pending('contestUrl'),
            getRatingColor: pending('getRatingColor'),
            ratingBadgeHtml: pending('ratingBadgeHtml'),
            problemRowHtml: pending('problemRowHtml'),
            deltaHtml: pending('deltaHtml'),
        };
    }

    return { createText: createText };
});
