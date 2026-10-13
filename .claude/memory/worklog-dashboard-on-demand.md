---
name: worklog-dashboard-on-demand
description: 写日志/任务后默认不生成 dashboard.html，需要时再跑本地脚本全量渲染（不费模型 token）
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-25T10:15:27.931Z
---

用户偏好（2026-08-25）：写入工作日志/任务后，**默认只同步 logs JSON + task-pool JSON**（这两处是权威数据源，入库留痕），**不主动生成 dashboard.html**；用户说"看仪表盘/生成 dashboard/同步"时再跑 `node agent/mes-report-agent/tools/generate-dashboard.js` 全量重新生成。

**Why:** dashboard.html 由本地脚本从 JSON 全量渲染，模型不参与，生成成本固定且极小（每次工具调用约几十 token）；它只是 JSON 数据的派生视图，延迟生成不依赖模型记忆、不重读数据，**任何时候重跑成本相同**——不存在"从头开始更贵"的问题。

**How to apply:** 每次日志/任务写入后，用 `worklog-append.js` 更新 logs/2026-XX.json 与 task-pool.json 即算完成三处输出的数据层；dashboard 改为按需。相关：[[worklog-tools-pitfalls]]（工具坑：update 部分字段合并/日期本地时间/停服务再写）、[[backfill-logs-data-only]]。
