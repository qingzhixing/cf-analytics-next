# 商店素材必须由脚本截取

> 日期：2026-12-21
> 涉及：`store/`、`scripts/store-shots/`、`dev/store-demo.html`
> 结论：素材只能由 `scripts/store-shots/` 在当前版本界面上生成，尺寸是硬约束。

## 现象

`assets/screenshot.png`（2026-12-17）页头只有 Settings / Share，没有 KPI 顶栏与 Edit layout / Export data；`promo-small-440x280.png` 上还印着「15 flat charts… v1.0.0」。提交商店时这类过时素材会被审核问「界面与描述不符」。

## 原因

手工截图无法在每次界面改动后重来，也没有尺寸校验：Chrome Web Store 要求 1280×800 或 640×400，Edge 要求 1280×800；宣传图 1400×560、440×280、300×300 各自是硬尺寸。

## 做法

```bash
node scripts/store-shots/chrome-store.mjs --keep     # 起带 CDP 的 Chrome，打印 port
PORT=1856 node scripts/store-shots/capture.mjs        # 中文界面 → store/assets/
PORT=1856 SHOT_LANG=en node scripts/store-shots/capture.mjs  # 英文界面 → store/en/
node scripts/store-shots/promo.mjs                    # 三张宣传图（PROMO_VERSION 可覆盖）
```

- 四张截图：仪表盘、控件库、学习数据导出弹窗、深色主题，均由 `dev/store-demo.html` 的真实 `content.js` 渲染。
- `promo.mjs` 尺寸不符会直接退出并报错。
- 出图后**亲眼看一遍**再提交，并回填 `store/README.md` 里的版本说明。

## 不要再试

- 不要手工用系统截图工具裁图：尺寸与 DPR 都会漂。
- 不要把素材分散在 `assets/` 与 `store/` 两处：现在只有 `store/assets`（中文）与 `store/en`（英文）两个位置。
