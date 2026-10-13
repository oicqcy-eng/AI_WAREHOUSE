---
name: weekly-report-data-pack
description: 周报/月报取数先跑 export-range.js 数据包工具；字段契约在 data/worklog/SCHEMA.md
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-06T13:41:28.284Z
---

写周报/月报（W36 及以后）取数**固定先跑**：

`node agent/mes-report-agent/tools/export-range.js <起 YYYY-MM-DD> <止>`（默认蒸馏包 ≈4-5K token）→ ①区间日志 ②窗口任务变化（新发现/闭环/卡点更新含尾注+⚠窗后更新）③项目状态快照 ④P1/P2 未闭环风险含原因。`--todos` 追加未闭环全清单（写"待办事项"节用）；`--all` 回显全量含已闭环。工具文件 `agent/mes-report-agent/tools/export-range.js`。

字段契约/卡点更新纪律在 `agent/mes-report-agent/data/worklog/SCHEMA.md`：日志用 `所属项目`、任务用 `对应项目`；日期 `YYYY-MM-DD` 字符串；任务状态四态 进行中/待启动/暂缓/已闭环；卡点最新更新 = 串首 `【M-D更新】` 标记（复合如 `【8-31/9-1更新】`）。

**Why:** 2026-09-05~06 生成 W36 周报时手工 Python 探测 schema + 整段打印卡点历史，重复看同一 800 字段卡点、跑 5 轮探索式查询，纯浪费 token。已有 weekly-extract.js 是 CSV 旧径，export-range.js 缺"窗口增量/进度%/卡点尾注"所以之前兜不住，被绕过。

**How to apply:** 凡涉 worklog 数据出报告（周报/月报/简报/dashboard 取数），第一步跑 export-range.js 拿数据包，不要 `json.load`+print 原始 JSON 进上下文；SCHEMA.md 已有答案时不要 `Object.keys` 现探。相关 [[worklog-tools-pitfalls]] [[knowledge-sedimentation-not-logged]] [[backfill-logs-data-only]]
