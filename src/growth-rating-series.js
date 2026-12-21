(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFGrowthRatingSeries = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // 题目难度趋势（growthRatingChart）的平均/最高难度系列显隐。
    // 纯逻辑模块：不碰 DOM、不碰存储。可见性状态由调用方持有，
    // 本模块只做归一化、图例映射与「下一次状态」计算；DOM 同步与持久化留在 content.js。

    const AVG_KEY = 'avg';
    const MAX_KEY = 'max';
    const CHART_ID = 'growthRatingChart';
    const CHIP_KEYS = { ratingSeriesAvg: AVG_KEY, ratingSeriesMax: MAX_KEY };

    function normalize(raw) {
        const source = raw && typeof raw === 'object' ? raw : {};
        return { avg: source.avg !== false, max: source.max !== false };
    }

    function isChart(spec) {
        return !!spec && spec.id === CHART_ID;
    }

    function isVisible(state, spec, key) {
        if (!isChart(spec)) return true;
        return normalize(state)[key] !== false;
    }

    function legendSelected(state, spec, labels) {
        if (!isChart(spec)) return {};
        const selected = {};
        selected[labels.avg] = isVisible(state, spec, AVG_KEY);
        selected[labels.max] = isVisible(state, spec, MAX_KEY);
        return selected;
    }

    function withKey(state, key) {
        const current = normalize(state);
        if (key !== AVG_KEY && key !== MAX_KEY) return current;
        current[key] = !current[key];
        return current;
    }

    function fromLegend(state, spec, params, labels) {
        if (!isChart(spec) || !params || !params.selected) return null;
        const next = {
            avg: params.selected[labels.avg] !== false,
            max: params.selected[labels.max] !== false
        };
        const current = normalize(state);
        if (next.avg === current.avg && next.max === current.max) return null;
        return next;
    }

    function chipActive(state, key) {
        return normalize(state)[key] !== false;
    }

    function chipKeyForDataKey(dataKey) {
        return CHIP_KEYS[dataKey] || '';
    }

    return {
        AVG_KEY: AVG_KEY,
        MAX_KEY: MAX_KEY,
        CHART_ID: CHART_ID,
        CHIP_KEYS: CHIP_KEYS,
        normalize: normalize,
        isVisible: isVisible,
        legendSelected: legendSelected,
        withKey: withKey,
        fromLegend: fromLegend,
        chipActive: chipActive,
        chipKeyForDataKey: chipKeyForDataKey,
    };
});
