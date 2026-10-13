---
name: feishu-active-table-copy
description: 飞书工作日志表已整体归档——权威数据源已本地化到 agent/mes-report-agent/data/worklog/，飞书不再更新
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-09T02:05:37.099Z
---

飞书「MES项目-工作记录表」**已整体归档**（2026-08-09 本地化）。

**现状（2026-08-09 起）**：权威数据源 = 本地 `agent/mes-report-agent/data/worklog/`（日志按月 `logs/YYYY-MM.json`，任务池 `task-pool.json`）。追加用 `tools/worklog-append.js`，提取用 `tools/export-range.js`。飞书副本表（`UhPtbS5HHamJxesbrW4c9SBonyh`，291 日志 + 40 任务）保留为历史只读归档，**不再更新**。config `feishu-tables.json` 的 `active` = `local`。

**历史沿革（留痕）**：
- 2026-08-08 前：活动表是 API 创建的生产表（`EWbrbxkfJagHK6srQamcUAisnAe`），用户只读，靠对话框让应用代操作。
- 2026-08-08 晚：切换到用户手工创建的**副本**（应用可读写 + 用户可编辑），解决"API创建的表用户只读"死结。
- 2026-08-09：用户明确不需要手机/共享，日志只在电脑自用 → **完全本地化**，飞书表全部归档。

**Why:** 飞书 API 网络延迟/不稳定/token 摩擦大于其协作价值；本地读写毫秒级、零失败、git 可追溯。

**How to apply:** 写入日志/任务池一律走本地 worklog + `worklog-append.js`，**不要**调飞书 API。spec §10 与 `worklog-local.md` 已修订。
