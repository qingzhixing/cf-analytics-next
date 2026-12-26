# Codeforces Analytics Next — 商店文案（简体中文）

> 复制粘贴用：本文件是 Chrome Web Store / Microsoft Edge Add-ons **简体中文 listing** 的文案源。
> 提交步骤见 [../EDGE-STORE.md](../EDGE-STORE.md) 与 [../docs/chrome-edge-release.md](../docs/chrome-edge-release.md)。
> 改动这里时，同步 [listing-en.md](listing-en.md)、[../amo/metadata.json](../amo/metadata.json) 与 [../README.md](../README.md)。

| 字段 | 值 |
|---|---|
| 名称 | Codeforces Analytics Next |
| 分类 | 开发者工具（备选 效率） |
| 主要语言 | 简体中文（英文 listing 另建一份） |
| 隐私政策 | https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md |
| 支持邮箱 | qzsqqmail@qq.com |
| 支持链接 | https://github.com/qingzhixing/cf-analytics-next/issues |
| 主页 | https://github.com/qingzhixing/cf-analytics-next |
| 单一用途 | 在 Codeforces 个人主页上，用该用户的公开主页数据展示可自定义的数据分析面板。 |
| 远程代码 | 否（ECharts 5.4.2 与 html2canvas 1.4.1 已随包内置） |

## 简短描述

Chrome（≤132 字符，当前约 50）：

```text
把 Codeforces 个人主页变成平面彩色数据分析面板：33 个控件、KPI 顶栏、暗色模式与一键高清导出。
```

Edge（≤约 300 字符，可直接用 AMO 的 summary）：

```text
平面彩色风格 Codeforces 数据分析：KPI 顶栏、可自定义单页控件仪表盘（33 个控件，默认 9 个）、本地缓存、暗色模式、高清长图导出与 Markdown 学习数据导出。
```

## 详细描述

```text
把任意 Codeforces 个人主页变成一块数据分析面板：33 个可配置控件、8 张 KPI 卡片、平面彩色风格、暗色模式，一键导出高清 PNG 或 Markdown 学习报告。全部基于官方公开 API 在本地完成。

■ KPI 顶栏
总提交、已解决、参赛场次、最高 Rating、已解决题目平均难度、AC 率、最长连续天数与所得分数，每张卡片按指标分色，一眼看出强项与短板。

■ 33 个控件，默认显示 9 个
难度分布、标签、弱点分析、未解决题目、累计解题、编程语言与平均难度双轴图、判定分布、解题速度、每题尝试次数、参赛类型、错误诊断、解题用时与内存散点图、活跃时段、Rating 轨迹与表现分、赛时能力，以及四个周期趋势控件（解题与提交、题目难度、AC 率、参赛场次）。适用之处都提供条形、饼图与横向条形视图，同一种分布可以并存比较。标签与弱点的横向条形图支持滚轮按整行滚动，并可拖动滚动条手柄调整可见条数。

■ 布局由你决定
点击页头“编辑布局”：拖动卡片换位时其他卡片保持静止、原位置显示半透明占位快照；松手后布局一次性打包，保序重力只上移可上移的卡片，不越过原本位于上方的大卡片。拖动任意边缘或四角调整宽高（宽度吸附 1/3·1/2·2/3·整宽，高度吸附 160–640px（40px 一档）；初始高度与档位对齐，缩放时图表实时重排，未解决题目在卡片内滚动）。共享边界上的分隔条会按组联动同一侧的所有接触卡片——例如上方两张半宽卡片与下方一张整宽卡片一起缩放——而不是单张小卡对一张大卡。也可以隐藏不关心的控件，从控件库弹窗添加任意控件（33 个控件都有实时例图预览），或一键恢复默认的 9 个控件。图表标签列宽随卡片宽度收缩，布局、语言、主题与图表选项都会记住；编辑条只保留左上拖拽把手与右上角隐藏按钮。

■ 读懂数据
点击任意周期查看当期题目抽屉；框选多个周期即可对全部分布做时间切片。在 Rating 时间轴上任意位置悬停，可看到最近一场比赛的排名、解题时间与表现分估计。

■ 暗色模式与中英双语
默认跟随系统主题，也可以固定为浅色或深色。界面支持简体中文与英文，可在工具栏弹窗或个人主页的“设置”中随时切换。

■ 导出
“分享”把当前仪表盘整页导出为一张高清 PNG。“导出数据”按所选时期生成 Markdown 学习报告——概览、分期统计、难度、判定、标签、语言、比赛，以及可选的题目 CSV——可直接粘贴到你自己的 AI 对话中。扩展绝不会上传这份报告，也不会调用任何 AI 服务。

■ 隐私
只请求官方公开接口 user.status、user.rating、problemset.problems 与 contest.list?gym=false。数据缓存在页面本地 IndexedDB（最多 5 个 handle），从不离开浏览器：没有统计、没有追踪、没有云同步、没有后台服务、没有远程代码。唯一权限是用于界面偏好的 storage。

■ 离线试玩
源码仓库中的 dev/widget-gallery.html 用内置合成数据一次展示全部 33 个控件，无需服务器、安装或联网。

■ 关于本 fork
Codeforces Analytics Next 是 Wentao Tong 的开源项目 Codeforces Analytics (Pro Max)（MIT）的独立 fork，由 qingzhixing 独立维护，与原作者无隶属或背书关系。上游仓库：https://github.com/tongwentao/codeforces-analytics-extension

源码：https://github.com/qingzhixing/cf-analytics-next
隐私政策：https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md
```

## 权限说明

| 权限 | 说明 |
|---|---|
| `storage` | 在扩展本地存储的 `cf_analytics_settings` 下保存界面偏好（语言、主题、控件布局、难度趋势系列显隐）。设置不离开设备，不使用 `storage.sync`。 |
| 内容脚本 `*://codeforces.com/profile/*`（无 host_permissions） | 面板只注入 Codeforces 个人主页，用于读取 URL 中的 handle 并请求该 handle 的公开数据。 |

## 数据使用

不收集任何用户数据，也不向设备外传输数据；个人身份信息、健康、财务、认证、个人通信、位置、浏览历史、用户活动与网站内容全部选“否”，三个 Limited Use 合规项全部勾选。

## 截图

中文 listing 使用 `store/assets/` 的中文界面截图（英文 listing 用 `store/en/` 的英文界面截图）：

| 文件 | 内容 |
|---|---|
| `assets/screenshot-1-dashboard-1280x800.png` | 仪表盘全景 |
| `assets/screenshot-2-library-1280x800.png` | 控件库（33 个实时例图） |
| `assets/screenshot-3-data-export-1280x800.png` | 学习数据导出弹窗 |
| `assets/screenshot-4-dark-1280x800.png` | 深色主题 |

重拍：`PORT=<port> node scripts/store-shots/capture.mjs` 写 `store/assets`（中文界面），加 `SHOT_LANG=en` 写 `store/en`（英文界面）。logo 与宣传图两语言共用 `store/assets/`。
