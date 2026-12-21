(function (root, factory) {
    const api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.CFSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';
    const STORAGE_KEY = 'cf_analytics_settings';

    function isPlainObject(value) {
        return !!value && typeof value === 'object' && !Array.isArray(value);
    }

    function getExtension() {
        return root.browser || root.chrome || null;
    }

    function getStorageArea() {
        try {
            const ext = getExtension();
            return ext && ext.storage && ext.storage.local ? ext.storage.local : null;
        } catch (err) {
            return null;
        }
    }

    function callStorage(method, arg) {
        return new Promise(function (resolve, reject) {
            const area = getStorageArea();
            if (!area || typeof area[method] !== 'function') {
                reject(new Error('extension storage unavailable'));
                return;
            }
            let settled = false;
            function finish(err, value) {
                if (settled) return;
                settled = true;
                if (err) reject(err);
                else resolve(value);
            }
            try {
                const returned = area[method](arg, function (result) {
                    const ext = getExtension();
                    const lastError = ext && ext.runtime && ext.runtime.lastError;
                    if (lastError) finish(new Error(lastError.message || 'storage error'));
                    else finish(null, result);
                });
                if (returned && typeof returned.then === 'function') {
                    returned.then(function (result) {
                        const ext = getExtension();
                        const lastError = ext && ext.runtime && ext.runtime.lastError;
                        if (lastError) finish(new Error(lastError.message || 'storage error'));
                        else finish(null, result);
                    }, function (err) {
                        finish(err);
                    });
                }
            } catch (err) {
                finish(err);
            }
        });
    }

    function readLegacyLocal() {
        try {
            const storage = root.localStorage;
            if (!storage) return null;
            const raw = storage.getItem(STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return isPlainObject(parsed) ? parsed : null;
        } catch (err) {
            return null;
        }
    }

    function writeLegacyLocal(value) {
        try {
            const storage = root.localStorage;
            if (!storage) return;
            storage.setItem(STORAGE_KEY, JSON.stringify(value));
        } catch (err) { /* ignore */ }
    }

    function removeLegacyLocal() {
        try {
            const storage = root.localStorage;
            if (!storage) return;
            storage.removeItem(STORAGE_KEY);
        } catch (err) { /* ignore */ }
    }

    function mergePatch(current, patch) {
        const next = Object.assign({}, current);
        Object.keys(patch).forEach(function (key) {
            if (patch[key] === undefined) delete next[key];
            else next[key] = patch[key];
        });
        return next;
    }

    async function load(options) {
        const opts = options || {};
        if (!getStorageArea()) return readLegacyLocal() || {};
        let stored;
        try {
            stored = await callStorage('get', STORAGE_KEY);
        } catch (err) {
            stored = undefined;
        }
        if (stored && isPlainObject(stored[STORAGE_KEY])) return stored[STORAGE_KEY];
        if (opts.migrateLegacy === false) return {};
        const legacy = readLegacyLocal();
        if (legacy && Object.keys(legacy).length > 0) {
            try {
                await callStorage('set', { [STORAGE_KEY]: legacy });
                removeLegacyLocal();
            } catch (err) {
                return legacy;
            }
            return legacy;
        }
        return {};
    }

    async function write(value) {
        const next = isPlainObject(value) ? Object.assign({}, value) : {};
        if (!getStorageArea()) {
            writeLegacyLocal(next);
            return next;
        }
        await callStorage('set', { [STORAGE_KEY]: next });
        return next;
    }

    // Serialize read-merge-write so rapid concurrent updates cannot interleave
    // and lose patches. The queue swallows rejections for chaining only; the
    // promise returned to each caller still rejects on its own failure.
    let updateQueue = Promise.resolve();
    function update(patch) {
        const run = updateQueue.then(function () { return applyUpdate(patch); });
        updateQueue = run.then(function () {}, function () {});
        return run;
    }

    async function applyUpdate(patch) {
        if (!patch || typeof patch !== 'object') return load();
        if (!getStorageArea()) {
            const current = readLegacyLocal() || {};
            const next = mergePatch(current, patch);
            if (JSON.stringify(next) !== JSON.stringify(current)) writeLegacyLocal(next);
            return next;
        }
        const current = await load();
        const next = mergePatch(current, patch);
        if (JSON.stringify(next) !== JSON.stringify(current)) await write(next);
        return next;
    }

    function subscribe(callback) {
        const ext = getExtension();
        if (ext && ext.storage && ext.storage.onChanged && typeof ext.storage.onChanged.addListener === 'function') {
            const listener = function (changes, areaName) {
                if (areaName && areaName !== 'local') return;
                if (!changes || !Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) return;
                const change = changes[STORAGE_KEY];
                callback(isPlainObject(change && change.newValue) ? change.newValue : {});
            };
            ext.storage.onChanged.addListener(listener);
            return function () {
                try { ext.storage.onChanged.removeListener(listener); } catch (err) { /* ignore */ }
            };
        }
        if (typeof root.addEventListener === 'function') {
            const handler = function (event) {
                if (!event || event.key !== STORAGE_KEY) return;
                let parsed = {};
                try { parsed = event.newValue ? JSON.parse(event.newValue) : {}; } catch (err) { parsed = {}; }
                callback(isPlainObject(parsed) ? parsed : {});
            };
            root.addEventListener('storage', handler);
            return function () {
                try { root.removeEventListener('storage', handler); } catch (err) { /* ignore */ }
            };
        }
        return function () {};
    }

    return {
        STORAGE_KEY: STORAGE_KEY,
        hasExtensionStorage: function () { return !!getStorageArea(); },
        load: load,
        save: write,
        update: update,
        subscribe: subscribe,
    };
});
