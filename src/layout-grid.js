(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.CFLayoutGrid = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // 6 列自由网格：历史宽度键映射到列数。
    const COLUMNS = 6;
    const CELL_HEIGHT = 20;
    const MARGIN = 6;
    const MIN_WIDTH = 2;
    const MIN_HEIGHT = 4;
    const WIDTH_COLUMNS = { third: 2, half: 3, twoThirds: 4, full: 6 };
    const WIDTH_KEYS = ['third', 'half', 'twoThirds', 'full'];

    function widthToColumns(widthKey) {
        return WIDTH_COLUMNS[widthKey] || 0;
    }

    function columnsToWidthKey(columns) {
        const value = Number(columns);
        for (let i = 0; i < WIDTH_KEYS.length; i += 1) {
            const key = WIDTH_KEYS[i];
            if (WIDTH_COLUMNS[key] === value) return key;
        }
        return '';
    }

    function rowsForHeight(height) {
        const pixels = parseFloat(height);
        if (!Number.isFinite(pixels) || pixels <= 0) return MIN_HEIGHT;
        return Math.max(MIN_HEIGHT, Math.ceil((pixels + MARGIN * 2) / CELL_HEIGHT));
    }

    // 拖动缩放时吸附的预设：宽度沿用旧宽度档位（1/3·1/2·2/3·整宽），
    // 高度按 40px 一档覆盖各控件的默认高度，确保初始高度就是预设值。
    const WIDTH_PRESETS = [2, 3, 4, 6];
    const HEIGHT_PRESET_PIXELS = [160, 200, 240, 280, 320, 360, 400, 440, 480, 520, 560, 600, 640];
    const HEIGHT_PRESETS = HEIGHT_PRESET_PIXELS.map(function (pixels) {
        return { rows: rowsForHeight(pixels + 'px'), height: pixels + 'px' };
    });
    const HEIGHT_PRESET_ROWS = HEIGHT_PRESETS.map(function (preset) { return preset.rows; });

    function snapToNearest(value, presets, minimum) {
        const min = Number.isFinite(Number(minimum)) ? Math.max(1, Math.round(Number(minimum))) : 1;
        const raw = Number.isFinite(Number(value)) ? Math.max(1, Math.round(Number(value))) : min;
        let best = null;
        for (let i = 0; i < presets.length; i += 1) {
            const candidate = presets[i];
            if (candidate < min) continue;
            if (best === null || Math.abs(raw - candidate) < Math.abs(raw - best)) best = candidate;
        }
        if (best === null) return Math.max(min, raw);
        return Math.max(min, best);
    }

    // 拖动边缘/四角时吸附到最近的预设；距离相同取较小档，且不低于控件最小尺寸。
    function snapWidthColumns(columns, minimum) {
        return snapToNearest(columns, WIDTH_PRESETS, minimum === undefined ? MIN_WIDTH : minimum);
    }

    function snapHeightRows(rows, minimum) {
        return snapToNearest(rows, HEIGHT_PRESET_ROWS, minimum === undefined ? MIN_HEIGHT : minimum);
    }

    // 两个相邻控件共享边界时，需要在“两边都不低于最小尺寸”的区间里选吸附值。
    function snapSplitValue(rawValue, presets, total, minimumFirst, minimumSecond) {
        const totalSize = Math.round(Number(total));
        const low = Math.round(Number(minimumFirst));
        const high = totalSize - Math.round(Number(minimumSecond));
        if (!Number.isFinite(totalSize) || !Number.isFinite(low) || !Number.isFinite(high) || low < 1 || high < low) return null;
        const raw = Number.isFinite(Number(rawValue)) ? Number(rawValue) : low;
        let best = null;
        for (let i = 0; i < presets.length; i += 1) {
            const candidate = presets[i];
            if (candidate < low || candidate > high) continue;
            if (best === null || Math.abs(raw - candidate) < Math.abs(raw - best)) best = candidate;
        }
        if (best !== null) return best;
        return clamp(Math.round(raw), low, high);
    }

    function snapSplitWidth(rawLeftWidth, totalWidth, minimumLeft, minimumRight) {
        return snapSplitValue(
            rawLeftWidth,
            WIDTH_PRESETS,
            totalWidth,
            minimumLeft === undefined ? MIN_WIDTH : minimumLeft,
            minimumRight === undefined ? MIN_WIDTH : minimumRight
        );
    }

    function snapSplitHeight(rawTopHeight, totalHeight, minimumTop, minimumBottom) {
        return snapSplitValue(
            rawTopHeight,
            HEIGHT_PRESET_ROWS,
            totalHeight,
            minimumTop === undefined ? MIN_HEIGHT : minimumTop,
            minimumBottom === undefined ? MIN_HEIGHT : minimumBottom
        );
    }

    // 分组共享边界按“相对原边界的偏移”调整：所有同侧卡片同步加/减同一偏移。
    function snapSplitOffset(rawOffset, baseSize, minimumOffset, maximumOffset, presets) {
        const base = Number(baseSize);
        const lowOffset = Math.ceil(Number(minimumOffset));
        const highOffset = Math.floor(Number(maximumOffset));
        if (!Number.isFinite(base) || !Number.isFinite(lowOffset) || !Number.isFinite(highOffset)) return null;
        const low = base + lowOffset;
        const high = base + highOffset;
        if (low < 1 || high < low) return null;
        const raw = Number.isFinite(Number(rawOffset)) ? base + Number(rawOffset) : low;
        let best = null;
        for (let i = 0; i < presets.length; i += 1) {
            const candidate = presets[i];
            if (candidate < low || candidate > high) continue;
            if (best === null || Math.abs(raw - candidate) < Math.abs(raw - best)) best = candidate;
        }
        if (best === null) best = clamp(Math.round(raw), low, high);
        return best - base;
    }

    function snapSplitWidthOffset(rawOffset, baseWidth, minimumOffset, maximumOffset) {
        return snapSplitOffset(rawOffset, baseWidth, minimumOffset, maximumOffset, WIDTH_PRESETS);
    }

    function snapSplitHeightOffset(rawOffset, baseHeight, minimumOffset, maximumOffset) {
        return snapSplitOffset(rawOffset, baseHeight, minimumOffset, maximumOffset, HEIGHT_PRESET_ROWS);
    }

    function clamp(value, min, max) {
        return Math.min(Math.max(value, min), max);
    }

    // 每种控件的最小宽高（列/行），避免拖得过小后轴标签与图例互相遮挡。
    function minSizeFor(spec) {
        const item = spec || {};
        const kind = item.kind;
        if (kind === 'growth') return { w: 3, h: 14 };
        if (kind === 'contestAbility') return { w: 3, h: 16 };
        if (kind === 'contestTrajectory') return { w: 3, h: 14 };
        if (kind === 'cumulative') return { w: 3, h: 10 };
        if (kind === 'unsolved') return { w: MIN_WIDTH, h: 8 };
        if (kind === 'tagsBar' || kind === 'weakness') {
            return { w: MIN_WIDTH, h: 12 };
        }
        if (kind === 'categorical') {
            return { w: item.view === 'vBar' ? 3 : MIN_WIDTH, h: 12 };
        }
        if (kind === 'scatter' || kind === 'timeOfDay' || kind === 'langStats') {
            return { w: 3, h: 12 };
        }
        if (kind === 'rating') return { w: MIN_WIDTH, h: 12 };
        return { w: MIN_WIDTH, h: MIN_HEIGHT };
    }

    function readInt(value) {
        if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
        return null;
    }

    // 把 [{id,width,x?,y?,w?,h?}] 变成带明确坐标/列宽/行高的网格节点。
    // 旧布局（没有任何 x/y）按原顺序逐行排布，并把同行卡片拉到同一行高；
    // 已有显式坐标的布局只补缺省 w/h，缺少坐标的卡片交给 GridStack 自动放置。
    function materialize(entries, options) {
        const opts = options || {};
        const heightFor = typeof opts.heightFor === 'function' ? opts.heightFor : function () { return 400; };
        const items = (Array.isArray(entries) ? entries : []).map(function (entry) {
            if (!entry || !entry.id) return null;
            const spec = entry.spec || {};
            const minimum = minSizeFor(spec);
            const legacyWidth = WIDTH_KEYS.indexOf(entry.width) !== -1 ? entry.width : (WIDTH_KEYS.indexOf(spec.defaultWidth) !== -1 ? spec.defaultWidth : 'half');
            let w = readInt(entry.w);
            if (w === null) w = widthToColumns(legacyWidth);
            if (!w) w = widthToColumns(spec.defaultWidth) || 3;
            w = clamp(w, minimum.w, COLUMNS);
            let h = readInt(entry.h);
            if (h === null) h = rowsForHeight(heightFor(spec));
            h = Math.max(minimum.h, h);
            const x = readInt(entry.x);
            const y = readInt(entry.y);
            const hasPosition = x !== null && y !== null;
            const widthKey = columnsToWidthKey(w) || legacyWidth;
            return {
                source: entry,
                id: String(entry.id),
                spec: spec,
                width: widthKey,
                widthKey: widthKey,
                x: hasPosition ? Math.max(0, x) : null,
                y: hasPosition ? Math.max(0, y) : null,
                w: w,
                h: h,
                autoPosition: !hasPosition
            };
        }).filter(Boolean);

        const anyPositioned = items.some(function (item) { return !item.autoPosition; });
        if (!anyPositioned) {
            // 旧版顺序布局：按宽度的货架算法分行，同行取最大行高保持等高观感。
            let row = { y: 0, x: 0, h: 0, items: [] };
            const rows = [];
            items.forEach(function (item) {
                if (row.x > 0 && row.x + item.w > COLUMNS) {
                    rows.push(row);
                    row = { y: row.y + row.h, x: 0, h: 0, items: [] };
                }
                item.x = row.x;
                item.y = row.y;
                row.x += item.w;
                row.h = Math.max(row.h, item.h);
                row.items.push(item);
                item.autoPosition = false;
            });
            rows.push(row);
            rows.forEach(function (line) {
                line.items.forEach(function (item) { item.h = line.h; });
            });
        } else {
            items.forEach(function (item) {
                if (item.autoPosition) {
                    item.x = null;
                    item.y = null;
                } else {
                    item.x = clamp(item.x, 0, COLUMNS - item.w);
                }
            });
        }
        return items;
    }

    // 保序重力：卡片可向上补空格，但不能越过原本完全位于它上方的卡片。
    // 仅当 A 原本在 B 上方（A.y + A.h <= B.y）时，B 的新位置不得高于 A 的新底边。
    // 返回按新 y 从小到大排好的 { id, y }，方便调用方依次应用。
    function settleOrderedNodes(nodes, options) {
        const opts = options || {};
        const fixedIds = new Set(Array.isArray(opts.fixedIds) ? opts.fixedIds.map(String) : []);
        const items = [];
        (Array.isArray(nodes) ? nodes : []).forEach(function (node, index) {
            if (!node || node.id === undefined || node.id === null) return;
            const x = readInt(node.x);
            const y = readInt(node.y);
            const w = readInt(node.w);
            const h = readInt(node.h);
            if (x === null || y === null || w === null || h === null || w < 1 || h < 1) return;
            items.push({ id: String(node.id), x: x, y: y, w: w, h: h, index: index });
        });
        const order = items.slice().sort(function (a, b) {
            return a.y - b.y || a.x - b.x || a.index - b.index;
        });
        const placed = [];
        const settled = new Map();
        order.forEach(function (item) {
            let nextY = item.y;
            if (!fixedIds.has(item.id)) {
                let floor = 0;
                for (let i = 0; i < placed.length; i += 1) {
                    if (placed[i].origBottom <= item.y && placed[i].newBottom > floor) {
                        floor = placed[i].newBottom;
                    }
                }
                nextY = Math.max(0, Math.min(item.y, floor));
            }
            settled.set(item.id, nextY);
            placed.push({ origBottom: item.y + item.h, newBottom: nextY + item.h });
        });
        return items.map(function (item) {
            return { id: item.id, y: settled.get(item.id), x: item.x, index: item.index };
        }).sort(function (a, b) {
            return a.y - b.y || a.x - b.x || a.index - b.index;
        }).map(function (item) {
            return { id: item.id, y: item.y };
        });
    }

    // 网格读回的节点转成持久化布局条目；只保存明确存在的字段。
    function layoutFromNodes(nodes) {
        return (Array.isArray(nodes) ? nodes : []).map(function (node) {
            if (!node || !node.id) return null;
            const entry = { id: String(node.id) };
            const widthKey = columnsToWidthKey(node.w);
            if (widthKey) entry.width = widthKey;
            ['x', 'y', 'w', 'h'].forEach(function (key) {
                const value = readInt(node[key]);
                if (value !== null) entry[key] = value;
            });
            return entry;
        }).filter(Boolean);
    }

    function buildGridOptions(editing) {
        return {
            column: COLUMNS,
            cellHeight: CELL_HEIGHT,
            margin: MARGIN,
            minRow: 1,
            mode: 'float',
            auto: false,
            staticGrid: !editing,
            alwaysShowResizeHandle: true,
            animate: false,
            handle: '.grid-stack-item-content',
            removable: false,
            acceptWidgets: false,
            resizable: { handles: 'all' },
            draggable: { handle: '.grid-stack-item-content', appendTo: 'body', scroll: true }
        };
    }

    return {
        COLUMNS: COLUMNS,
        CELL_HEIGHT: CELL_HEIGHT,
        MARGIN: MARGIN,
        MIN_WIDTH: MIN_WIDTH,
        MIN_HEIGHT: MIN_HEIGHT,
        HEIGHT_PRESETS: HEIGHT_PRESETS,
        WIDTH_PRESETS: WIDTH_PRESETS,
        WIDTH_COLUMNS: WIDTH_COLUMNS,
        WIDTH_KEYS: WIDTH_KEYS,
        widthToColumns: widthToColumns,
        columnsToWidthKey: columnsToWidthKey,
        rowsForHeight: rowsForHeight,
        snapWidthColumns: snapWidthColumns,
        snapHeightRows: snapHeightRows,
        snapSplitWidth: snapSplitWidth,
        snapSplitHeight: snapSplitHeight,
        snapSplitWidthOffset: snapSplitWidthOffset,
        snapSplitHeightOffset: snapSplitHeightOffset,
        minSizeFor: minSizeFor,
        materialize: materialize,
        settleOrderedNodes: settleOrderedNodes,
        layoutFromNodes: layoutFromNodes,
        buildGridOptions: buildGridOptions
    };
});