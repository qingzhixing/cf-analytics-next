(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFPieMerge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const PIE_TOP_N = 8;
    const OTHER_SHARE_LIMIT = 0.05;

    function normalizeEntries(entries) {
        return (Array.isArray(entries) ? entries : []).map(function (entry) {
            if (Array.isArray(entry)) {
                return { label: String(entry[0] === undefined ? '' : entry[0]), value: Number(entry[1]) || 0 };
            }
            if (!entry || typeof entry !== 'object') return null;
            const copy = Object.assign({}, entry);
            if (copy.label === undefined && copy[0] !== undefined) copy.label = copy[0];
            if (copy.value === undefined && copy[1] !== undefined) copy.value = copy[1];
            copy.label = String(copy.label === undefined ? '' : copy.label);
            copy.value = Number(copy.value) || 0;
            return copy;
        }).filter(function (entry) {
            return entry && entry.value > 0;
        }).sort(function (a, b) {
            return b.value - a.value;
        });
    }

    function sumValues(entries) {
        return entries.reduce(function (sum, entry) {
            return sum + entry.value;
        }, 0);
    }

    function mergeEntries(entries, options) {
        const normalized = normalizeEntries(entries);
        if (normalized.length <= PIE_TOP_N) return normalized;

        const head = normalized.slice(0, PIE_TOP_N);
        const tail = normalized.slice(PIE_TOP_N);
        const weighted = tail.every(function (entry) {
            return typeof entry.solved === 'number' && typeof entry.tries === 'number';
        });
        const fixedHead = sumValues(head);

        function buildOther(merged) {
            const mergedEntries = merged.slice();
            if (weighted) {
                const solved = merged.reduce(function (sum, entry) { return sum + entry.solved; }, 0);
                const tries = merged.reduce(function (sum, entry) { return sum + entry.tries; }, 0);
                return {
                    label: options && options.otherLabel !== undefined ? String(options.otherLabel) : 'Other',
                    value: solved > 0 ? tries / solved : 0,
                    isOther: true,
                    mergedCount: merged.length,
                    mergedEntries: mergedEntries,
                    solved: solved,
                    tries: tries
                };
            }
            return {
                label: options && options.otherLabel !== undefined ? String(options.otherLabel) : 'Other',
                value: sumValues(merged),
                isOther: true,
                mergedCount: merged.length,
                mergedEntries: mergedEntries
            };
        }

        let feasible = 0;
        let feasibleOther = null;
        for (let count = 1; count <= tail.length; count += 1) {
            const merged = tail.slice(tail.length - count);
            const remaining = tail.slice(0, tail.length - count);
            const other = buildOther(merged);
            const fixed = fixedHead + sumValues(remaining);
            if (other.value <= 0) continue;
            if (other.value / (fixed + other.value) <= OTHER_SHARE_LIMIT) {
                feasible = count;
                feasibleOther = other;
            } else {
                break;
            }
        }
        if (feasible < 2 || !feasibleOther) return normalized;

        const remaining = tail.slice(0, tail.length - feasible);
        return head.concat(remaining, [feasibleOther]);
    }

    return {
        PIE_TOP_N: PIE_TOP_N,
        OTHER_SHARE_LIMIT: OTHER_SHARE_LIMIT,
        mergeEntries: mergeEntries
    };
});
