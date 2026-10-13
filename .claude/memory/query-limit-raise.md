---
name: query-limit-raise
description: 跑报表数据源查询时遇到 limit 截断提示要主动调大，不要留着不管
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-16T12:26:36.909Z
---

用户（2026-08-16）反馈：每次生产报表时总提示"命中 N 行，仅显示前 100 行（--limit N 可调大）"，授权"按最优调大即可"。

**Why:** limit 太小会把数据截断，导致报表/沉淀数据不全。工具里 `--limit` 只截**显示/导出**（`rows.slice(0, limit)`），查询结果集全量已在内存，调大不增加内存风险、纯收益。

**How to apply:** 跑 query-mes.js 时按查询类型带足 `--limit`：今日明细/人员 ~500；按天/工单 ~200；跨厂区全量/历史导出 ≥6000。遇到"命中 N 行仅显示前 N"的警告就调大重跑，不带着截断继续。query-mes.js 默认已从 100 提升到 1000（2026-08-16）。已固化进 [[report-sections-user-select]] 所在的两份报工报表规范（厂区通用 + 重庆）"取数 limit 约定"条。
