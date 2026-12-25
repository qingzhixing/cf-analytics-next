(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFBarZoom = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // Integer row windows for horizontal bar charts. ECharts percentage dataZoom
    // rounds category endpoints differently while panning, which makes a fixed
    // window alternate between N and N+1 visible rows. Wheel handling therefore
    // keeps an inclusive [start, end] row window and shifts it by whole rows.

    const WHEEL_STEP_PX = 120;

    function normalizeWheelDelta(deltaY, deltaMode) {
        const value = Number(deltaY) || 0;
        if (!value) return 0;
        if (deltaMode === 1) return value * 40;
        if (deltaMode === 2) return value * 400;
        return value;
    }

    function takeWheelSteps(accumulated, deltaPx) {
        const next = (Number(accumulated) || 0) + (Number(deltaPx) || 0);
        const steps = Math.trunc(next / WHEEL_STEP_PX);
        return { steps: steps, rest: next - steps * WHEEL_STEP_PX };
    }

    function shiftWindow(start, end, steps, totalRows) {
        const total = Math.max(1, Math.floor(Number(totalRows) || 1));
        const rawStart = Number(start);
        const rawEnd = Number(end);
        let from = Number.isFinite(rawStart) ? Math.round(rawStart) : 0;
        let to = Number.isFinite(rawEnd) ? Math.round(rawEnd) : total - 1;
        from = Math.max(0, Math.min(total - 1, from));
        to = Math.max(from, Math.min(total - 1, to));
        const count = to - from + 1;
        const maxStart = Math.max(0, total - count);
        const shift = Math.trunc(Number(steps) || 0);
        const nextStart = Math.max(0, Math.min(maxStart, from + shift));
        const nextEnd = nextStart + count - 1;
        return {
            start: nextStart,
            end: nextEnd,
            count: count,
            changed: nextStart !== from || nextEnd !== to,
        };
    }

    return {
        WHEEL_STEP_PX: WHEEL_STEP_PX,
        normalizeWheelDelta: normalizeWheelDelta,
        takeWheelSteps: takeWheelSteps,
        shiftWindow: shiftWindow,
    };
});
