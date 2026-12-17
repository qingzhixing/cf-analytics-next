# Privacy Policy for Codeforces Analytics Next

Last updated: 2026-12-17

## 1. Information Collection and Use

Codeforces Analytics Next does not collect, store, or transmit any personal information to the developer or to any third-party servers. All data processing is performed locally in the user's browser.

## 2. Data Source

The extension runs only on Codeforces profile pages (`https://codeforces.com/profile/*`). It retrieves public submission data from the official Codeforces API (`https://codeforces.com/api/user.status`) using the username shown in the current profile URL. The request is sent directly from the user's browser to Codeforces and is subject to Codeforces' own privacy policy.

## 3. Permissions and Local Storage

The extension declares no browser `permissions` or `host_permissions`; its content script is limited to `*://codeforces.com/profile/*`. To keep the dashboard working, it stores UI preferences (enabled charts, language, and theme) in the page's `localStorage` under the key `cf_analytics_settings`. It also caches public submission data and derived analytics locally in the page's IndexedDB database `cf-analytics-next-cache` (object store `profiles`), keeping up to five Codeforces handles so revisits only need to check for new submissions. The cache contains only the normalized public submissions and computed dashboard statistics, stays on the user's device, and is never uploaded, synchronized, or sent to the developer or any third party. It is removed when the user clears site/extension data, and older profiles are evicted automatically. Network requests are still made only to the Codeforces API, as described above.

## 4. Changes to This Policy

This policy may be updated from time to time. The current version is maintained in the project repository, and material changes are reflected in the extension's release notes.

## 5. Contact

Questions or issues: open an issue at https://github.com/qingzhixing/cf-analytics-next/issues or email qzsqqmail@qq.com.
