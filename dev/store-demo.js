(function () {
    'use strict';

    // 商店截图舞台的驱动脚本（file:// 打开 dev/store-demo.html 即可，不需要装扩展）。
    //
    // 这个页面故意【不】设置 __CF_WIDGET_GALLERY__，让 content.js 走真实的 init()：
    // 读个人页 handle → 读 IndexedDB 缓存 → 需要时请求 Codeforces API。截图不能联网，
    // 所以提前把 window.fetch 换成本地合成数据，再把示例档案写进 CFCache，
    // 页面就会像正常打开个人页那样渲染出真实仪表盘。
    //
    // 本脚本在 content.js 之前加载：location 伪装必须在解析页面路径前完成。
    // 语言/主题通过 ?lang=zh-CN&theme=dark 传入（CFSettings.load 读不到存储时用查询参数兜底）。

    const HANDLE = 'tourist';
    const params = new URLSearchParams(location.search);
    const state = { ready: false, lang: params.get('lang') || 'zh', theme: params.get('theme') || 'light' };

    function delay(ms) {
        return new Promise(function (done) { setTimeout(done, ms); });
    }

    function galleryData() {
        const data = globalThis.CFGalleryData.buildGalleryData();
        data.handle = HANDLE;
        return data;
    }

    // --- Codeforces API 模拟 ---
    let mockData = null;
    function installApiMock() {
        const realFetch = globalThis.fetch.bind(globalThis);
        globalThis.fetch = function (input, init) {
            const url = String(input && input.url ? input.url : input);
            if (url.indexOf('https://codeforces.com/api/') !== 0) return realFetch(input, init);
            const data = mockData || (mockData = galleryData());
            let payload;
            if (url.indexOf('user.status') >= 0) {
                payload = { status: 'OK', result: data.submissions };
            } else if (url.indexOf('user.rating') >= 0) {
                payload = { status: 'OK', result: data.ratings };
            } else if (url.indexOf('problemset.problems') >= 0) {
                const problems = Object.keys(data.problemsByContest || {}).reduce(function (list, id) {
                    return list.concat(data.problemsByContest[id] || []);
                }, []);
                payload = { status: 'OK', result: { problems: problems, problemStatistics: [] } };
            } else if (url.indexOf('contest.list') >= 0) {
                payload = { status: 'OK', result: data.contests || [] };
            } else {
                payload = { status: 'OK', result: [] };
            }
            return Promise.resolve(new Response(JSON.stringify(payload), {
                status: 200,
                headers: { 'content-type': 'application/json' }
            }));
        };
    }

    // 把本地文件伪装成 codeforces 个人页（content.js 取 pathname 最后一段当 handle）。
    function spoofLocation() {
        try {
            history.replaceState(null, '', '/profile/' + HANDLE);
        } catch (err) {
            /* file:// 下 replaceState 允许，失败也不影响下面的覆盖 */
        }
        try {
            Object.defineProperty(window, 'location', {
                configurable: true,
                get: function () { return new URL('https://codeforces.com/profile/' + HANDLE); }
            });
        } catch (err) {
            /* 覆盖失败则 content.js 拿到的 handle 不是 tourist，截图会空 */
        }
    }

    // CFSettings.load() 在 file:// 下读不到 chrome.storage，用查询参数覆盖一次，
    // 保证截图里的语言与主题是确定值。
    async function applyRequestedSettings() {
        const api = globalThis.CFSettings;
        if (!api || typeof api.load !== 'function') return;
        const realLoad = api.load.bind(api);
        api.load = async function () {
            let loaded = {};
            try { loaded = await realLoad(); } catch (err) { loaded = {}; }
            // content.js 的 normalizeLanguage 只认 'zh' / 'en'，'zh-CN' 会被当成英文。
            const language = String(state.lang).toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
            return Object.assign({}, loaded, { language: language, theme: state.theme });
        };
    }

    async function seedCache() {
        if (!globalThis.CFCache || typeof globalThis.CFCache.putProfile !== 'function') return false;
        const data = galleryData();
        const analytics = globalThis.processSubmissions ? globalThis.processSubmissions(data.submissions) : null;
        const latestId = data.submissions.reduce(function (max, sub) { return Math.max(max, Number(sub.id) || 0); }, 0);
        await globalThis.CFCache.putProfile({
            handle: HANDLE,
            submissions: data.submissions,
            analytics: analytics,
            ratings: data.ratings,
            latestId: latestId,
            updatedAt: Date.now()
        }).catch(function () { return null; });
        return true;
    }

    async function waitRendered(timeoutMs) {
        const deadline = Date.now() + (timeoutMs || 60000);
        while (Date.now() < deadline) {
            const wrapper = document.getElementById('cf-analytics-wrapper');
            const cards = document.querySelectorAll('[data-cf-widget-id]');
            if (wrapper && cards.length > 0) return true;
            await delay(200);
        }
        throw new Error('dashboard did not render');
    }

    // 等所有可见控件把 canvas 画完（ECharts 首帧约 300ms）。
    async function settle() {
        await delay(2200);
        return true;
    }

    function markReady() {
        state.ready = true;
        document.body.setAttribute('data-store-demo-ready', 'true');
    }

    function click(selector) {
        const node = document.querySelector(selector);
        if (node) node.click();
        return !!node;
    }

    function openEditLayout() {
        click('#cf-edit-btn');
        return !!document.getElementById('cf-library-btn');
    }

    function openLibrary() {
        if (!openEditLayout()) return false;
        return click('#cf-library-btn');
    }

    window.CFStoreDemo = {
        params: { lang: state.lang, theme: state.theme, handle: HANDLE },
        ready: function () { return state.ready; },
        delay: delay,
        settle: settle,
        galleryData: galleryData,
        open: click,
        openSettings: function () { return click('#cf-settings-btn'); },
        openExport: function () { return click('#cf-data-export-btn'); },
        openEditLayout: openEditLayout,
        openLibrary: openLibrary,
        closeLibrary: function () { return click('[data-cf-library-close]'); },
        doneEditing: function () { return click('#cf-edit-btn'); },
        libraryCount: function () { return document.querySelectorAll('[data-cf-library-card]').length; }
    };

    installApiMock();
    spoofLocation();
    applyRequestedSettings();
    seedCache();
    waitRendered().then(function () { return settle(); }).then(markReady).catch(function (err) {
        console.error('store demo failed: ' + err.message);
    });
})();
