# Privacy Policy for Codeforces Analytics Next

Last updated: 2026-12-20

## 1. Information Collection and Use

Codeforces Analytics Next does not collect, store, or transmit any personal information to the developer or to any third-party servers. All data processing is performed locally in the user's browser.

## 2. Data Source

The extension runs only on Codeforces profile pages (`https://codeforces.com/profile/*`). It retrieves public profile data from the official Codeforces API using the username shown in the current profile URL: public submissions (`https://codeforces.com/api/user.status`), public rating history (`https://codeforces.com/api/user.rating`), the public problem catalog (`https://codeforces.com/api/problemset.problems`), and the public contest list (`https://codeforces.com/api/contest.list?gym=false`). Each request is sent directly from the user's browser to Codeforces and is subject to Codeforces' own privacy policy.

## 3. Permissions and Local Storage

The extension declares the `storage` permission for extension-local preferences and no `host_permissions`; its content script is limited to `*://codeforces.com/profile/*`. UI preferences (language, theme, widget layout including order, widths, visible widgets, view variants, and expand/collapse states) are stored in extension local storage (`chrome.storage.local` / `browser.storage.local`) under the key `cf_analytics_settings`. The toolbar popup and the profile page's Settings dialog edit language and theme under the same key, while widget layout is edited on the profile page, and the extension never uses `storage.sync` or sends settings over the network. On first run, any existing `cf_analytics_settings` value in the Codeforces page's `localStorage` is migrated into extension local storage and the old page key is removed; this access stays within the content script's existing profile-page scope. To keep the dashboard working, it also caches public Codeforces data locally in the page's IndexedDB database `cf-analytics-next-cache` using two object stores: `profiles` keeps up to five Codeforces handles with normalized public submissions, derived dashboard analytics, and normalized public rating history so revisits only need to check for new submissions; `datasets` caches public problem catalog metadata and the contest directory with a time-to-live so the contest views can be built without refetching every visit. The cache contains only normalized public Codeforces data and computed dashboard statistics, stays on the user's device, and is never uploaded, synchronized, or sent to the developer or any third party. It is removed when the user clears site/extension data, and older profiles are evicted automatically. Network requests are made only to the Codeforces API endpoints described above.

## 4. Changes to This Policy

This policy may be updated from time to time. The current version is maintained in the project repository, and material changes are reflected in the extension's release notes.

## 5. Contact

Questions or issues: open an issue at https://github.com/qingzhixing/cf-analytics-next/issues or email qzsqqmail@qq.com.
