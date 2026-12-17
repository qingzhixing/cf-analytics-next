(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.CFDownload = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function triggerDownload(href, filename, options = {}) {
        const doc = options.document || document;
        const a = doc.createElement('a');
        a.href = href;
        a.download = filename;
        a.style.display = 'none';
        doc.body.appendChild(a);
        a.click();
        a.remove();
    }

    function downloadDataUrl(dataUrl, filename, options = {}) {
        triggerDownload(dataUrl, filename, options);
    }

    function downloadBlob(blob, filename, options = {}) {
        const urlApi = options.urlApi || URL;
        const setTimer = options.setTimer || setTimeout;
        const url = urlApi.createObjectURL(blob);
        triggerDownload(url, filename, options);
        setTimer(() => urlApi.revokeObjectURL(url), 1000);
    }

    return { triggerDownload, downloadDataUrl, downloadBlob };
});
