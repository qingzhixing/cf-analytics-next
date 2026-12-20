(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFTheme = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const FLAT_COLORS = [
        '#ff867c', '#ff77a9', '#df78ef', '#b085f5',
        '#8e99f3', '#80d6ff', '#73e8ff', '#6ff9ff',
        '#64d8cb', '#98ee99', '#cfff95', '#ffff89',
        '#ffff8b', '#fffd61', '#ffd95b', '#ffa270'
    ];

    // Follow the palette's hue progression: small pie charts sample evenly
    // spaced stops (well separated colors), while 16+ slices walk the palette
    // in order and repeat the cycle so neighboring slices stay close.
    function pieColors(count) {
        const size = Math.max(0, Math.floor(Number(count) || 0));
        return Array.from({ length: size }, (_, index) => {
            const position = size >= FLAT_COLORS.length
                ? index
                : Math.round(index * FLAT_COLORS.length / size);
            return FLAT_COLORS[position % FLAT_COLORS.length];
        });
    }

    const THEMES = {
        light: {
            background: '#ffffff',
            card: '#ffffff',
            border: '#e2e2e2',
            headerTitle: '#3b5998',
            title: '#222222',
            text: '#444444',
            muted: '#777777',
            axis: '#555555',
            split: '#e6e6e6',
            axisPointer: 'rgba(0, 0, 0, 0.05)',
            tooltipBg: '#ffffff',
            tooltipBorder: '#dddddd',
            tooltipText: '#333333',
            accent: '#0073e6',
            accentSoft: 'rgba(0, 115, 230, 0.12)',
            sliderBg: '#f7f7f7',
            sliderFiller: 'rgba(0, 115, 230, 0.2)',
            summaryTotal: '#0073e6',
            summarySolved: '#28a745',
            summaryContests: '#17a2b8',
            summaryStreak: '#ffc107',
            summaryPoints: '#dc3545',
            summaryAcRate: '#6f42c1',
            summaryHighest: '#fd7e14',
            summaryAverage: '#e83e8c',
            unsolvedLink: '#d9534f',
            unsolvedBg: '#fff0f0',
            unsolvedBorder: 'rgba(217, 83, 79, 0.3)',
            unsolvedHoverBg: '#d9534f',
            unsolvedHoverText: '#ffffff',
            modalBg: '#ffffff',
            modalBorder: '#dddddd',
            modalText: '#333333',
            modalOverlay: 'rgba(0, 0, 0, 0.5)',
            modalCancelBg: '#ffffff',
            modalCancelBorder: '#cccccc',
            modalCancelText: '#333333',
            modalSaveBg: '#007bff',
            modalSaveText: '#ffffff',
            loadingCard: '#ffffff',
            loadingBorder: '#e5e7eb',
            loadingTitle: '#1f2937',
            loadingText: '#6b7280',
            loadingTrack: '#e5e7eb',
            loadingAccent: '#3b82f6',
            loadingMask: 'rgba(0, 0, 0, 0.4)'
        },
        dark: {
            background: '#1e1e1e',
            card: '#252525',
            border: '#3d3d3d',
            headerTitle: '#e6e6e6',
            title: '#d8d8d8',
            text: '#c9c9c9',
            muted: '#9a9a9a',
            axis: '#b0b0b0',
            split: '#3a3a3a',
            axisPointer: 'rgba(255, 255, 255, 0.08)',
            tooltipBg: '#2b2b2b',
            tooltipBorder: '#4a4a4a',
            tooltipText: '#e8e8e8',
            accent: '#80d6ff',
            accentSoft: 'rgba(128, 214, 255, 0.12)',
            sliderBg: '#2a2a2a',
            sliderFiller: 'rgba(128, 214, 255, 0.25)',
            summaryTotal: '#80d6ff',
            summarySolved: '#98ee99',
            summaryContests: '#73e8ff',
            summaryStreak: '#ffd95b',
            summaryPoints: '#ff867c',
            summaryAcRate: '#b085f5',
            summaryHighest: '#ffa270',
            summaryAverage: '#ff8fc7',
            unsolvedLink: '#ff8a80',
            unsolvedBg: 'rgba(255, 134, 124, 0.12)',
            unsolvedBorder: 'rgba(255, 134, 124, 0.35)',
            unsolvedHoverBg: '#ff867c',
            unsolvedHoverText: '#1e1e1e',
            modalBg: '#2a2a2a',
            modalBorder: '#444444',
            modalText: '#e5e5e5',
            modalOverlay: 'rgba(0, 0, 0, 0.65)',
            modalCancelBg: '#333333',
            modalCancelBorder: '#555555',
            modalCancelText: '#e5e5e5',
            modalSaveBg: '#007bff',
            modalSaveText: '#ffffff',
            loadingCard: '#2a2a2a',
            loadingBorder: '#444444',
            loadingTitle: '#f0f0f0',
            loadingText: '#b5b5b5',
            loadingTrack: '#3a3a3a',
            loadingAccent: '#80d6ff',
            loadingMask: 'rgba(0, 0, 0, 0.6)'
        }
    };

    function normalizeSetting(value) {
        return value === 'light' || value === 'dark' ? value : 'auto';
    }

    function resolveName(setting, prefersDark) {
        const normalized = normalizeSetting(setting);
        if (normalized !== 'auto') return normalized;
        return prefersDark ? 'dark' : 'light';
    }

    function get(setting, prefersDark) {
        return THEMES[resolveName(setting, prefersDark)];
    }

    return { FLAT_COLORS, THEMES, pieColors, normalizeSetting, resolveName, get };
});
