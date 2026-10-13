---
name: backfill-logs-data-only
description: 补录历史日志默认只更新原始数据层(日志+任务池+dashboard)，不动周报/月报/简报；只有用户明确要求才同步汇报输出
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-11T00:33:04.734Z
---

补录/补充历史日志事项时，**默认只更新原始数据层**，不做汇报输出动作。

**Why:** 2026-08-11 用户补录 6-04/6-12/6-15 三厂小簧日志时，我每次都额外同步了周报 W33/docx/dashboard。用户明确指示：没要求就不动周报月报等其他动作，只把原始工作日志和任务池等补完整即可。周报/月报是按周期生成的汇报，历史补录不等于当周/当月变化，不该反复刷新。

**How to apply:**
- **默认动作**（补录历史事项）：只改 `worklog/logs/YYYY-MM.json` + `task-pool.json`；dashboard 是 worklog 的直接可视化（generate-dashboard.js 从 worklog 生成），**保留同步**
- **不做**：改周报/月报/简报 md、重新生成 docx、更新 BUILDING 会话日志的汇报内容
- **例外**：用户明确说「更新周报」「出月报」「刷新汇报」等，才做汇报输出动作
- 判断标准：**补的是「历史数据完整性」还是「当周/当月汇报」**——历史补录走数据层，当周期汇报才走汇报层

详见 [[worklog-tools-pitfalls]] 和 [[always-settle-knowledge]]。
