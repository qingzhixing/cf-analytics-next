# 待做事项

> 记录已确认但暂缓的功能与改进，以及已讨论、待拍板的设计。完成一项后更新对应文档与测试，并从本文件移入版本说明或删除。
> 最近更新：2026-12-18（基线 v1.1.0；m04739 三 Tab/KPI/周期成长/赛时竞技/MLE 升级已提升 manifest 至 1.2.0 并作为 v1.2.0-rc.1 预发布，稳定版与商店提交待 RC 验证）。

## 暂缓：截图 / 导出逻辑改善

状态：暂不做（用户 2026-12-18 明确要求先记录到项目待做文档）。
需求来源：用户反馈“截图逻辑需要改善”。

当前实现（`content.js` 的分享按钮处理逻辑）：
- 2026-12-18 三 Tab 最小兼容：导出时 `exportDashboardImage` 临时展开三个 Tab 面板（`cf-export-mode` 下隐藏标签栏、时间筛选条与图表控制条），依次渲染 Growth / Contest / Profile 后再截图，因此 PNG 包含全部三个标签页的已启用图表；导出结束恢复当前 Tab 与布局。当前实现仍通过临时切换 `currentTab` 挂载各面板的图表。
- 导出前临时隐藏头部按钮与进度条，并把 `#cf-analytics-wrapper` 强制设为 1200px；等待 800ms 后调用 html2canvas（scale 2），最后恢复样式。
- 导出期间没有进度提示或范围选择；只生成单张长图，历史实测尺寸为 2400×10736 / 2400×10914。
- 相关验证在 `tests/firefox-port.test.mjs`、`tests/theme.test.mjs`，说明见 `docs/firefox-adaptation.md` 11.8–11.10。

暂缓/待确认方向（实施前先和用户确认具体诉求与优先级）：
- [ ] 明确“改善”的具体诉求：尺寸/清晰度、导出范围、长图长度、布局样式或失败恢复。
- [ ] 避免为截图临时切换 Tab/产生可见跳动，并确保所有已勾选图表只渲染一次；当前三 Tab 兼容已覆盖“不只当前标签”，但实现仍属最小兼容。
- [ ] 用可靠的渲染等待替代固定 800ms；导出过程给出进度/禁用状态，异常时完整恢复 DOM 与滚动位置。
- [ ] 评估导出参数（宽度、缩放、当前/全部图表、分段导出）并在界面中提供必要说明。

约束：不引入新依赖；保持亮/暗主题与 Firefox/Chrome 兼容；修改后更新相关测试与发布/适配文档。

## 暂缓：插件设置迁移到 popup

状态：暂不做（用户 2026-12-18 明确要求先记录到项目待做文档）。
需求来源：用户 m04701 希望点击扩展图标，在 popup 窗口设置语言、显示的栏目等并持久化。

当前实现：
- `popup.html` / `popup.js` 只有 i18n 文案和“Go to Codeforces”链接。
- 设置入口在页面内：齿轮弹窗（图表开关、主题）与页头语言按钮；配置存在 Codeforces 页面源的 `localStorage`（`cf_analytics_settings`）。
- popup 与页面不同源，不能直接共享 `localStorage`。

迁移方案草案（待确认后实施）：
- [ ] popup 作为设置中心：语言（中文/English）、主题（自动/浅色/深色）、显示的图表（按展示分组列出、全选/恢复默认）；修改后自动保存并即时通知已打开的 Codeforces profile 页重绘。
- [ ] 改用扩展存储 `storage.local`（新增 `storage` 权限），不使用 `storage.sync`，不新增网络请求/上传；首次运行从现有 `cf_analytics_settings` 自动迁移。
- [ ] 决定页内齿轮/语言按钮是否移除（建议页头只保留导出入口，避免两套设置入口状态不一致；如需语言快捷按钮可保留，但设置源仍只有一份）。
- [ ] 同步更新 `privacy-policy.md`、`amo/metadata.json`（含 `approval_notes` 长度与审核说明）、`README.md`、`docs/amo-release.md`、`docs/chrome-edge-release.md`、`docs/firefox-adaptation.md`、相关测试与发布说明。
