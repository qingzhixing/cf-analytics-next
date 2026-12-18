(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFCache = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DB_NAME = 'cf-analytics-next-cache';
    const STORE_NAME = 'profiles';
    const DATASET_STORE_NAME = 'datasets';
    const CACHE_SCHEMA_VERSION = 2;
    const MAX_PROFILES = 5;
    const SUBMISSION_FIELDS = [
        'creationTimeSeconds',
        'verdict',
        'relativeTimeSeconds',
        'passedTestCount',
        'timeConsumedMillis',
        'memoryConsumedBytes',
        'programmingLanguage',
    ];
    const PROBLEM_FIELDS = ['contestId', 'index', 'name', 'rating', 'points'];

    function normalizeHandle(handle) {
        return typeof handle === 'string' ? handle.trim().toLowerCase() : '';
    }

    function normalizeSubmission(sub) {
        if (!sub || !sub.problem) return null;

        const normalized = {};
        if (sub.id !== undefined && sub.id !== null) normalized.id = sub.id;
        for (const field of SUBMISSION_FIELDS) {
            if (sub[field] !== undefined) normalized[field] = sub[field];
        }
        if (sub.author) {
            const author = {};
            if (sub.author.participantType !== undefined) author.participantType = sub.author.participantType;
            if (sub.author.startTimeSeconds !== undefined) author.startTimeSeconds = sub.author.startTimeSeconds;
            if (Object.keys(author).length > 0) normalized.author = author;
        }

        const problem = {};
        for (const field of PROBLEM_FIELDS) {
            if (sub.problem[field] !== undefined) problem[field] = sub.problem[field];
        }
        if (sub.problem.tags !== undefined) {
            problem.tags = Array.isArray(sub.problem.tags) ? sub.problem.tags.slice() : sub.problem.tags;
        }
        normalized.problem = problem;
        return normalized;
    }

    function normalizeSubmissions(list) {
        if (!Array.isArray(list)) return [];
        const normalized = [];
        for (const sub of list) {
            const item = normalizeSubmission(sub);
            if (item) normalized.push(item);
        }
        return normalized;
    }

    function normalizeRating(record) {
        if (!record || typeof record !== 'object') return null;
        const contestId = Number(record.contestId);
        if (!Number.isFinite(contestId)) return null;
        const normalized = { contestId };
        if (record.contestName !== undefined) normalized.contestName = record.contestName;
        if (record.rank !== undefined) normalized.rank = record.rank;
        if (record.oldRating !== undefined) normalized.oldRating = record.oldRating;
        if (record.newRating !== undefined) normalized.newRating = record.newRating;
        if (record.ratingUpdateTimeSeconds !== undefined) normalized.ratingUpdateTimeSeconds = record.ratingUpdateTimeSeconds;
        return normalized;
    }

    function normalizeRatings(list) {
        if (!Array.isArray(list)) return [];
        const normalized = [];
        for (const record of list) {
            const item = normalizeRating(record);
            if (item) normalized.push(item);
        }
        normalized.sort((a, b) => (Number(a.ratingUpdateTimeSeconds) || 0) - (Number(b.ratingUpdateTimeSeconds) || 0));
        return normalized;
    }

    function submissionKey(sub) {
        if (sub.id !== undefined && sub.id !== null) return 'id:' + sub.id;
        const problem = sub.problem || {};
        return [
            'fallback',
            sub.creationTimeSeconds,
            problem.contestId,
            problem.index,
            sub.programmingLanguage,
        ].map(value => value === undefined || value === null ? '' : String(value)).join(':');
    }

    function compareSubmissions(a, b) {
        const timeDiff = (Number(a.creationTimeSeconds) || 0) - (Number(b.creationTimeSeconds) || 0);
        if (timeDiff !== 0) return timeDiff;
        const aId = Number(a.id);
        const bId = Number(b.id);
        if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) return aId - bId;
        return submissionKey(a).localeCompare(submissionKey(b));
    }

    function mergeSubmissions(base, updates) {
        const byKey = new Map();
        for (const sub of normalizeSubmissions(base)) {
            byKey.set(submissionKey(sub), sub);
        }
        for (const sub of normalizeSubmissions(updates)) {
            byKey.set(submissionKey(sub), sub);
        }
        return Array.from(byKey.values()).sort(compareSubmissions);
    }

    function latestSubmissionId(submissions) {
        if (!Array.isArray(submissions)) return null;
        let latest = null;
        for (const sub of submissions) {
            const rawId = sub && sub.id;
            if (rawId === null || rawId === undefined || rawId === '') continue;
            const id = Number(rawId);
            if (!Number.isFinite(id)) continue;
            if (latest === null || id > latest) latest = id;
        }
        return latest;
    }

    function isSameSubmission(a, b) {
        const first = normalizeSubmission(a);
        const second = normalizeSubmission(b);
        if (!first || !second) return false;
        return JSON.stringify(first) === JSON.stringify(second);
    }

    function openDatabase(factory) {
        return new Promise((resolve, reject) => {
            if (!factory) {
                reject(new Error('IndexedDB is not available'));
                return;
            }
            let request;
            try {
                request = factory.open(DB_NAME, CACHE_SCHEMA_VERSION);
            } catch (err) {
                reject(err);
                return;
            }
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'handle' });
                }
                if (!db.objectStoreNames.contains(DATASET_STORE_NAME)) {
                    db.createObjectStore(DATASET_STORE_NAME, { keyPath: 'key' });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('Failed to open cache database'));
            request.onblocked = () => reject(new Error('Cache database is blocked'));
        });
    }

    async function getProfile(handle, options = {}) {
        const key = normalizeHandle(handle);
        if (!key) return null;
        const factory = options.factory === undefined ? globalThis.indexedDB : options.factory;
        const db = await openDatabase(factory);
        try {
            return await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readonly');
                let record = null;
                const request = tx.objectStore(STORE_NAME).get(key);
                request.onsuccess = () => { record = request.result; };
                tx.oncomplete = () => {
                    const valid = record && record.handle === key && record.schemaVersion === CACHE_SCHEMA_VERSION;
                    resolve(valid ? record : null);
                };
                tx.onerror = () => reject(tx.error || new Error('Failed to read cache'));
                tx.onabort = () => reject(tx.error || new Error('Cache read aborted'));
            });
        } finally {
            db.close();
        }
    }

    async function putProfile(record, options = {}) {
        const key = normalizeHandle(record && record.handle);
        if (!key) throw new Error('A profile handle is required to save the cache');
        const factory = options.factory === undefined ? globalThis.indexedDB : options.factory;
        const maxProfiles = Math.max(1, Number(options.maxProfiles) || MAX_PROFILES);
        const now = Number.isFinite(options.now) ? options.now : Date.now();
        const db = await openDatabase(factory);
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.put({
                    ...record,
                    ratings: normalizeRatings(record && record.ratings),
                    handle: key,
                    schemaVersion: CACHE_SCHEMA_VERSION,
                    updatedAt: now,
                });
                const allRequest = store.getAll();
                allRequest.onsuccess = () => {
                    const profiles = allRequest.result || [];
                    if (profiles.length <= maxProfiles) return;
                    profiles.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
                    for (const stale of profiles.slice(maxProfiles)) {
                        if (stale.handle !== key) store.delete(stale.handle);
                    }
                };
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('Failed to save cache'));
                tx.onabort = () => reject(tx.error || new Error('Cache save aborted'));
            });
        } finally {
            db.close();
        }
        return key;
    }

    async function getDataset(key, options = {}) {
        if (!key) return null;
        const factory = options.factory === undefined ? globalThis.indexedDB : options.factory;
        const db = await openDatabase(factory);
        try {
            return await new Promise((resolve, reject) => {
                const tx = db.transaction(DATASET_STORE_NAME, 'readonly');
                let record = null;
                const request = tx.objectStore(DATASET_STORE_NAME).get(key);
                request.onsuccess = () => { record = request.result; };
                tx.oncomplete = () => {
                    const valid = record && record.key === key && record.schemaVersion === CACHE_SCHEMA_VERSION;
                    resolve(valid ? record : null);
                };
                tx.onerror = () => reject(tx.error || new Error('Failed to read dataset cache'));
                tx.onabort = () => reject(tx.error || new Error('Dataset cache read aborted'));
            });
        } finally {
            db.close();
        }
    }

    async function putDataset(key, value, options = {}) {
        if (!key) throw new Error('A dataset key is required to save the cache');
        const factory = options.factory === undefined ? globalThis.indexedDB : options.factory;
        const now = Number.isFinite(options.now) ? options.now : Date.now();
        const db = await openDatabase(factory);
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(DATASET_STORE_NAME, 'readwrite');
                tx.objectStore(DATASET_STORE_NAME).put({
                    key,
                    value,
                    schemaVersion: CACHE_SCHEMA_VERSION,
                    updatedAt: now,
                });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('Failed to save dataset cache'));
                tx.onabort = () => reject(tx.error || new Error('Dataset cache save aborted'));
            });
        } finally {
            db.close();
        }
        return key;
    }

    return {
        DB_NAME,
        STORE_NAME,
        DATASET_STORE_NAME,
        CACHE_SCHEMA_VERSION,
        MAX_PROFILES,
        normalizeHandle,
        normalizeSubmission,
        normalizeSubmissions,
        normalizeRating,
        normalizeRatings,
        submissionKey,
        mergeSubmissions,
        latestSubmissionId,
        isSameSubmission,
        getProfile,
        putProfile,
        getDataset,
        putDataset,
    };
});
