---
name: feishu-option-name-not-id
description: 飞书写记录单选字段必须用选项名而非选项ID，否则生成垃圾选项
metadata: 
  node_type: memory
  type: reference
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-23T01:41:37.526Z
---

用飞书多维表格 API 写记录时，**单选/多选字段的值必须传选项「名称」字符串**（如 `陈宇`、`一厂大簧sMES`），**不是**选项 ID（如 `optxJo1jn1`）。建字段时 createField 返回的 options 数组里有 `id`，但那是给 filter/update 用的，写记录值要用 name。

**Why:** 2026-08-08 汇入 15 条新记录时传了选项 ID，飞书把每个 ID 当成新选项名自动建出来，产生 26 个垃圾选项（名为 `optxxxx`），记录值也指向垃圾项，用户下拉全乱。已修复。

**How to apply:**
- 写记录：单选字段 `fields[字段名] = 选项名`
- 清理垃圾：记录 `batch_update` 值 ID→名称 + 字段 `PUT`（**不是 PATCH**，字段 PATCH 返回 404）只保留正常选项 id/name
- 判断垃圾选项：名字匹配 `/^opt[A-Za-z0-9]{7,9}$/`
- 验证新增记录按内容搜索，不按返回位置（记录列表 API 顺序 ≠ 插入顺序）

**历史卡（2026-08-09 起飞书表已完全本地化，API 写停用）**：本卡为飞书 API 写记录的坑，当前工作日志写入走本地 worklog（见 [[feishu-active-table-copy]]），仅在恢复飞书 API 写时才需本卡。

关联：[[inbox-meeting-input-window]]、[[feishu-active-table-copy]]
