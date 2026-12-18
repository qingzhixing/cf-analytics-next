# 周成长控件拆分实施计划

日期：2026-12-18

1. **目录与测试**：将 `growthChart` 拆为 `growthVolumeChart`、`growthRatingChart`、`growthAcRateChart`、`growthContestsChart` 四项，声明 `metrics` 与默认布局，补充旧 id 迁移；先写失败测试并确认 RED。
2. **内容脚本**：
   - 增加 `growthSpecHasMetric` 与 `redrawGrowthWidgets`，移除 `growthMetrics` 状态和卡片指标开关。
   - 重写 `growthTooltipFormatter(buckets, tokens, spec)`，按 `metrics` 输出行。
   - 重写 `drawGrowthChart(spec, titleText, width)`，按指标动态生成 Y 轴、系列和 `drawSpec` 分派。
   - 补齐英中 i18n：`growthVolume` / `growthRating` / `growthAcRate` / `growthContests`。
3. **验证**：`node --check`、全量 `node --test tests/*.test.mjs`、`web-ext lint`、`git diff --check`；更新并运行 Chrome strict smoke（四个控件渲染、默认 7 项、图库计数、旧布局迁移、导出）。
4. **文档**：更新 README、TODO、`docs/firefox-adaptation.md` 11.15 与本设计/计划链接。

## 实施记录

- 已按上述步骤完成；全量测试 74/74，Chrome strict smoke 54/54。
- 未修改版本号、未创建 tag、未发布、未推送。
