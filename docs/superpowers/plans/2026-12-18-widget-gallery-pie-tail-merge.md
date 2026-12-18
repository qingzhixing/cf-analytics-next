# 离线控件测试页与饼图尾部合并实施计划

> 用户需求（m02356）：“能不能出个测试页面测试所有控件。我之前开了饼状图的时候发现合并的余项有点多了，我希望合并的余项占一点点，只要把最密的部分合并就行了。”

## 步骤

1. 先写失败测试：`tests/pie-merge.test.mjs` 约束 UMD 模块、前 8 保留、最小尾部 5% 上限、至少 2 片、加权与自定义标签；`tests/gallery.test.mjs` 约束离线页面脚本顺序、gallery 钩子与合成数据覆盖全部 33 个控件；更新 `tests/theme.test.mjs` 旧饼图内部字面量断言；运行聚焦测试确认 RED。
2. 实现 `src/pie-merge.js`，在 `manifest.json` 插入脚本顺序，并让 `content.js` 的 `mergePieEntries` 调用 `CFPieMerge`；同步更新脚本顺序测试。
3. 新增 `dev/gallery-flag.js`、`dev/gallery-data.js`、`dev/gallery.js`、`dev/widget-gallery.html`；在 `content.js` 尾部加入 `__CF_WIDGET_GALLERY__` 钩子并暴露 `CFWidgetGallery`，跳过真实初始化。
4. 运行 `node --check`、聚焦测试与全量测试，确认 GREEN。
5. 编写 Chrome strict smoke（CDP 直接打开测试页）：33 张卡片、32 个 canvas、14 个未解决题标签、默认/全部布局切换、控件库 1120×840 与 33 项预览、饼图输出与 `CFPieMerge` 交叉校验、无控制台错误；人工检查测试页顶部、饼图区域与控件库截图。
6. 清理临时 smoke 文件，运行全量 `node --test`、`node --check`、`web-ext lint`、`git diff --check`；更新 README、TODO、`docs/firefox-adaptation.md` 并创建本设计/计划文档，本地提交（不发布、不推送）。

## 验收

- 直接打开 `dev/widget-gallery.html` 可离线查看全部 33 个控件及控件库，且不发起 API/缓存访问。
- 饼图保留最大 8 个切片，Other 不超过 5%，无法合并至少 2 个尾部切片时不生成 Other；弱点饼图仍按加权 tries/solved 聚合。
- 现有默认布局、持久化、导出与控件库行为不回归；自动化测试、lint 与 Chrome smoke 全部通过。
