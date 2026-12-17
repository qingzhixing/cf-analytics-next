import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { triggerDownload, downloadDataUrl, downloadBlob } = require('../src/download.js');

function createFakeDocument() {
    const calls = [];
    const body = {
        appendChild(element) {
            calls.push(['append', element]);
        },
    };
    const doc = {
        body,
        createElement(tagName) {
            const element = {
                tagName,
                style: {},
                href: '',
                download: '',
                click() {
                    calls.push(['click', element.href, element.download]);
                },
                remove() {
                    calls.push(['remove', element]);
                },
            };
            return element;
        },
    };
    return { doc, calls };
}

test('triggerDownload appends, clicks and removes a hidden link', () => {
    const { doc, calls } = createFakeDocument();

    triggerDownload('data:image/png;base64,abc', 'Codeforces_Analytics_Next_user.png', { document: doc });

    assert.equal(calls.length, 3);
    const appended = calls[0][1];
    assert.equal(calls[0][0], 'append');
    assert.equal(appended.tagName, 'a');
    assert.equal(appended.style.display, 'none');
    assert.equal(appended.href, 'data:image/png;base64,abc');
    assert.equal(appended.download, 'Codeforces_Analytics_Next_user.png');
    assert.deepEqual(calls[1], ['click', 'data:image/png;base64,abc', 'Codeforces_Analytics_Next_user.png']);
    assert.deepEqual(calls[2], ['remove', appended]);
});

test('downloadDataUrl delegates to the same link download flow', () => {
    const { doc, calls } = createFakeDocument();

    downloadDataUrl('data:image/png;base64,xyz', 'shot.png', { document: doc });

    assert.equal(calls.length, 3);
    assert.deepEqual(calls[1], ['click', 'data:image/png;base64,xyz', 'shot.png']);
});

test('downloadBlob creates and revokes an object URL after the delay', () => {
    const { doc, calls } = createFakeDocument();
    const blob = { size: 3 };
    let createdBlob;
    let revokedUrl;
    let scheduledDelay;
    let scheduledCallback;
    const urlApi = {
        createObjectURL(value) {
            createdBlob = value;
            return 'blob:test-url';
        },
        revokeObjectURL(url) {
            revokedUrl = url;
        },
    };
    const setTimer = (callback, delay) => {
        scheduledCallback = callback;
        scheduledDelay = delay;
        return 1;
    };

    downloadBlob(blob, 'shot.png', { document: doc, urlApi, setTimer });

    assert.equal(createdBlob, blob);
    assert.equal(scheduledDelay, 1000);
    assert.equal(revokedUrl, undefined);
    assert.equal(calls.length, 3);
    assert.deepEqual(calls[1], ['click', 'blob:test-url', 'shot.png']);

    scheduledCallback();
    assert.equal(revokedUrl, 'blob:test-url');
});
