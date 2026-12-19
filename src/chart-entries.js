(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFChartEntries = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const SPEED_BUCKETS = ['0-10min', '10-30min', '30-60min', '1-2h', '2-4h', '>4h'];
    const ATTEMPT_KEYS = ['try1', 'try2', 'try3_5', 'tryMore'];
    const PARTICIPANT_PRIORITY = ['CONTESTANT', 'OUT_OF_COMPETITION', 'VIRTUAL', 'PRACTICE'];

    function pending(name) {
        return function () { throw new Error('CFChartEntries.' + name + ' is not implemented yet'); };
    }

    // Phase 1 skeleton: constants and returned method names are frozen.
    function createEntries(deps) {
        void deps;
        return {
            buildAttemptEntries: pending('buildAttemptEntries'),
            buildParticipantEntries: pending('buildParticipantEntries'),
            buildCategoricalEntries: pending('buildCategoricalEntries'),
            categoricalBarTooltip: pending('categoricalBarTooltip'),
        };
    }

    return {
        SPEED_BUCKETS: SPEED_BUCKETS,
        ATTEMPT_KEYS: ATTEMPT_KEYS,
        PARTICIPANT_PRIORITY: PARTICIPANT_PRIORITY,
        buildOrderedEntries: pending('buildOrderedEntries'),
        buildSpeedEntries: pending('buildSpeedEntries'),
        buildSortedCountEntries: pending('buildSortedCountEntries'),
        categoricalVBarLabel: pending('categoricalVBarLabel'),
        createEntries: createEntries,
    };
});
