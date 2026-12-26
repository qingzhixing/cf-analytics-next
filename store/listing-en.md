# Codeforces Analytics Next — store listing (English)

> 复制粘贴用：本文件是 Chrome Web Store / Microsoft Edge Add-ons **英文 listing** 的文案源。
> 提交步骤见 [../EDGE-STORE.md](../EDGE-STORE.md) 与 [../docs/chrome-edge-release.md](../docs/chrome-edge-release.md)。
> 改动这里时，同步 [listing-zh.md](listing-zh.md)、[../amo/metadata.json](../amo/metadata.json) 与 [../README.md](../README.md)。

| 字段 | 值 |
|---|---|
| Name | Codeforces Analytics Next |
| Category | Developer Tools（备选 Productivity） |
| Primary language | English |
| Privacy policy URL | https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md |
| Support email | qzsqqmail@qq.com |
| Support URL | https://github.com/qingzhixing/cf-analytics-next/issues |
| Homepage | https://github.com/qingzhixing/cf-analytics-next |
| Single purpose | Shows a customizable analytics dashboard built from a Codeforces user's public profile data on their Codeforces profile page. |
| Remote code | No, I am not using remote code（ECharts 5.4.2 与 html2canvas 1.4.1 已随包内置） |

## Short description

Chrome（≤132 字符，当前 122）：

```text
Turn your Codeforces profile into a flat colorful analytics dashboard: 33 widgets, KPI header, dark mode, and one-click PNG export.
```

Edge（≤约 300 字符，可直接用 AMO 的 summary）：

```text
Flat, colorful Codeforces analytics with a customizable single-page widget dashboard (33 widgets, 9 by default), KPI header, local cache, dark mode, high-resolution image export, and Markdown study data export.
```

## Detailed description

```text
Turn any Codeforces profile into a single analytics dashboard — 33 configurable widgets, an eight-card KPI header, a flat colorful style, dark mode, and one-click PNG or Markdown export. Everything runs locally from the public Codeforces API.

■ KPI HEADER
Total submissions, solved, contests, highest rating, average solved difficulty, AC rate, longest daily streak, and points (from Codeforces problem points), each card color-coded by stat.

■ 33 WIDGETS, 9 SHOWN BY DEFAULT
Rating distribution, tags, weakness analysis, unsolved problems, cumulative solved, language usage with average difficulty, verdicts, solve speed, attempts per solved problem, participant types, error diagnosis, solve-time and memory scatters, time of day, rating trajectory with performance estimates, contest ability, and four trend widgets (solved & submissions, problem rating, AC rate, contest activity). Bar, pie, and horizontal variants where they make sense; several can coexist. Tags and weakness horizontal bars scroll by whole rows, and dragging their slider handles changes the visible row count.

■ LAYOUT YOU CONTROL
Edit layout from the header: drag cards to swap positions while other cards stay still and a translucent snapshot marks the original slot; on drop the layout packs once and ordered gravity moves eligible cards upward without crossing a card that was originally above them. Drag any edge or corner to resize (width snaps to 1/3, 1/2, 2/3 or full and height to 160–640px in 40px steps; initial heights line up with the snap presets, charts reflow live while resizing, and unsolved problems scroll inside the card). A shared boundary resizes every touching card on that side as a group — for example two half-width cards above one full-width card move together — instead of pairing one small card with one large card. Hide cards, add any widget from a library dialog that previews all 33 with live charts, or reset to the default nine. Chart label columns shrink with the card width, the edit bar keeps only the top-left drag handle and a top-right hide button, and the layout, language, theme, and per-chart options are remembered.

■ READING THE DATA
Click a period for a drill-down drawer, or brush several periods to slice every distribution. Hover anywhere along the rating timeline for that contest's rank, solved time, and estimated performance.

■ DARK MODE AND TWO LANGUAGES
Follows the system theme automatically, with a permanent Auto / Light / Dark override. The interface is available in English and Simplified Chinese from the toolbar popup or the page header's Settings dialog.

■ EXPORT
Share turns the current dashboard into one high-resolution PNG. Export data builds a Markdown study report for the period you pick — overview, period statistics, difficulty, verdicts, tags, languages, contests, and optional problem CSVs — that you can paste into your own AI chat. The extension never uploads it and never calls an AI service.

■ PRIVACY
Only the public Codeforces APIs user.status, user.rating, problemset.problems, and contest.list?gym=false are called. Data is cached locally in the page's IndexedDB (up to five handles) and never leaves the browser: no analytics, no tracking, no sync, no background service, no remote code. The only permission is storage, for your UI preferences.

■ TRY IT OFFLINE
dev/widget-gallery.html in the source repository renders all 33 widgets from bundled synthetic data with no server, install, or network.

■ FORK NOTICE
Codeforces Analytics Next is an independent fork of Codeforces Analytics (Pro Max) by Wentao Tong (MIT), maintained by qingzhixing and not affiliated with or endorsed by the original author. Upstream: https://github.com/tongwentao/codeforces-analytics-extension

Source code: https://github.com/qingzhixing/cf-analytics-next
Privacy policy: https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md
```

## Permissions

| 权限 | 说明 |
|---|---|
| `storage` | Stores the user's interface preferences (language, theme, widget layout, rating-series visibility) under `cf_analytics_settings` in extension local storage. Settings never leave the device; `storage.sync` is not used. |
| content script `*://codeforces.com/profile/*`（无 host_permissions） | The dashboard is injected only on Codeforces profile pages so it can read the handle in the URL and request that handle's public data from the official Codeforces API. |

## Data usage

不收集任何用户数据，也不向设备外传输任何数据（个人身份信息、健康、财务、认证、个人通信、位置、浏览历史、用户活动、网站内容全部为“否”）。三个 Limited Use 合规项全部勾选。

## Screenshots

| 文件 | 内容 |
|---|---|
| `en/screenshot-1-dashboard-1280x800.png` | 仪表盘全景：页头按钮、8 张 KPI、默认布局前两张控件 |
| `en/screenshot-2-library-1280x800.png` | 控件库：33 个控件的实时例图 |
| `en/screenshot-3-data-export-1280x800.png` | 学习数据导出：Markdown 报告弹窗 |
| `en/screenshot-4-dark-1280x800.png` | 深色主题 |

上传顺序按上表：第一张是 Chrome 与 Edge 列表页的主图。英文 listing 的截图在 `store/en/`（上表路径相对 `store/`）；中文 listing 用 `store/assets/` 的中文界面截图。宣传图 `assets/promo-large-1400x560.png`（大）、`assets/promo-small-440x280.png`（小）、`assets/logo-edge-300x300.png`（Edge 方形 logo），两语言共用。
