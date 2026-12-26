# 商店素材与文案（store/）

> 这里只放**提交给商店的东西**和**生成它们的脚本入口**。操作步骤见 [../EDGE-STORE.md](../EDGE-STORE.md)（Edge）与 [../docs/chrome-edge-release.md](../docs/chrome-edge-release.md)（两家商店的首次上架与后续自动更新），Firefox AMO 见 [../docs/amo-release.md](../docs/amo-release.md)。

## 目录

```text
store/
├── listing-en.md                 # 英文商店文案（名称、简短描述、详细描述、权限、审核备注）
├── listing-zh.md                 # 简体中文商店文案
├── assets/                       # 中文界面截图（中文 listing）与共用品牌/宣传图
│   ├── screenshot-1-dashboard-1280x800.png   # 仪表盘全景：页头按钮 + 8 张 KPI + 默认布局
│   ├── screenshot-2-library-1280x800.png     # 控件库：33 个控件的实时例图网格
│   ├── screenshot-3-data-export-1280x800.png # 学习数据导出：Markdown 报告弹窗
│   ├── screenshot-4-dark-1280x800.png        # 深色主题
│   ├── promo-large-1400x560.png              # 大宣传图（可选）
│   ├── promo-small-440x280.png               # 小宣传图（Edge Small promotional tile）
│   └── logo-edge-300x300.png                 # Edge 方形 logo
├── en/                           # 英文界面截图（英文 listing 用）
└── promo.html / promo.css / promo.js         # 宣传图版式（1400×560 / 440×280 / 300×300）
```

## 重新生成素材

素材是脚本截出来的，不要手工修图。所有脚本零 npm 依赖，只需要本机装了 Chrome/Edge。

```bash
# 终端 1：启动一个开着 DevTools 端口的浏览器，打印 port
node scripts/store-shots/chrome-store.mjs --keep

# 终端 2：用上面打印的 port 截图
PORT=1234 node scripts/store-shots/capture.mjs              # 写 store/assets（中文界面）
PORT=1234 SHOT_LANG=en node scripts/store-shots/capture.mjs  # 写 store/en（英文界面）
PORT=1234 node scripts/store-shots/promo.mjs                # 写三张宣传图（默认 v1.4.0 徽章）
PORT=1234 PROMO_VERSION=v1.4.0 node scripts/store-shots/promo.mjs
```

- 舞台页是 [../dev/store-demo.html](../dev/store-demo.html)：用 `file://` 直接打开，自己伪造 Codeforces 个人页并注入合成数据，但走的是 `content.js` 真实的 `init()` 渲染路径，所以截图与真实安装后的界面一致。
- 合成数据来自 `dev/gallery-data.js`（919 次提交、410 道已解决、10 场比赛），换数据只需改这里。
- 宣传图版式在 `promo.html`：大图把仪表盘截图缩放后贴进右侧卡片，小图右侧的柱状图由 ECharts 现场绘制；改配色改 `promo.css`。

## 规则

- 截图必须是当前版本的真实界面：改了页头、KPI 或默认布局后，发布前要重跑一遍 `capture.mjs`，否则商店里展示的就是旧界面。
- 语言对应：英文 listing 上传 `store/en/screenshot-*.png`，中文 listing 上传 `store/assets/screenshot-*.png`；`logo-edge-300x300.png` 与 `promo-*.png` 两语言共用（在 `store/assets/`）。
- 尺寸固定不可改：截图 1280×800（Chrome/Edge 只接受 1280×800 或 640×480）、大宣传图 1400×560、小宣传图 440×280、Edge logo 300×300。脚本会校验裁剪尺寸，不符直接报错退出。
- 文案改动必须同时更新 `listing-en.md`、`listing-zh.md`、[../amo/metadata.json](../amo/metadata.json)（AMO 用）与 [../README.md](../README.md) 的对应段落；`tests/` 里的发布材料测试会校验名称、简短描述长度与素材文件名。
- 图标与截图里不出现 Codeforces 官方徽标或品牌配色。
- 扩展运行时图标（`icons/`）与 Edge 方形 logo 共用同一蓝色渐变品牌：`icon_96.png`/`icon.png` 用完整版式，`icon_32.png`/`icon_48.png` 简化为 CF + 四柱，`icon_16.png` 只保留四柱；更新 `logo-edge-300x300.png` 后同步重做这些尺寸。
