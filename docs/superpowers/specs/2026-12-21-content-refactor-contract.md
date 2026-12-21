# content.js 渐进拆分：ctx 契约（Phase 1）

> 日期：2026-12-21。状态：仅完成 Phase 1 基础设施；尚未从 content.js 抽出新模块。

## 目标与边界

- content.js 最终只保留仪表盘编排、唯一状态源、数据抓取/缓存编排与离线 gallery 钩子。
- 继续使用现有 UMD 全局模块和 manifest.json 的经典脚本加载顺序，不引入构建工具、框架或新的存储格式。
- 本阶段只串行化 src/settings.js 的 update(patch)，并约定后续抽取边界；不改变控件行为、存储键、CFWidgetGallery 或发布流程。

## 状态所有权

- content.js 是唯一状态所有者。后续建立的 ctx 聚合现有状态及访问器，例如 userSettings、widgetLayout、currentAnalytics、chartInstances、t、getTheme、saveUserSettings、redrawCurrent 和 setControlsDisabled。
- 抽出的模块不得另建这些状态的副本，也不得直接读写 content.js 的闭包变量；所有读写都经 ctx 方法或明确的 ctx 状态字段完成。
- 模块返回的 dispose/cleanup 必须释放 DOM 监听器、ECharts 监听器和订阅，防止单卡重绘后残留。

## 两类模块契约

1. 纯助手模块：使用 UMD 导出纯函数，不接收 ctx，不访问 DOM、存储或全局可变状态；格式化器等依赖作为参数注入。优先用于坐标轴、散点刻度和格式化逻辑。
2. DOM/交互模块：使用 createX(ctx) 工厂，由 content.js 创建并接线。返回值只暴露必要的 mount/update/dispose 方法，不泄漏内部 DOM 状态。

新模块必须在 manifest.json 中排在 content.js 之前，并沿用“CommonJS module.exports / 浏览器 globalThis.CFX”的现有 UMD 形态。

## 测试与兼容约束

- 新纯函数优先用 require 后的行为断言，不再对 content.js 源码字面量做断言；必须保留的结构性断言改为读取实际所属模块。
- 每个抽取簇独立提交并保持全量测试通过；任何阶段可用 git revert 单独回退。
- 暂不强行迁移 ECharts 生命周期、离屏 PNG 导出、同行等高等最敏感逻辑，待模式经过小簇验证后另行评估。
- CFWidgetGallery 的 mount/showAll/resetLayout 钩子保留在 content.js。

## Phase 1 验证基线

- settings.update 通过模块级 Promise 队列串行执行读-合并-写；legacy localStorage 分支与返回值语义不变。
- 单次更新失败仍拒绝该调用方 Promise，但不会阻塞队列后续更新。
- tests/settings.test.mjs 使用延迟存储并发提交三个 patch，断言最终状态包含全部 patch。
