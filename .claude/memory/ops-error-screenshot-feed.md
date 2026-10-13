---
name: ops-error-screenshot-feed
description: 运维报错投喂流程——报错截图扔 delivery/inbox/日常运维报错截图/，排查后沉淀排障卡进 ops-knowledge/
metadata: 
  node_type: memory
  type: feedback
  modified: 2026-08-15T14:28:40.256Z
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
---

用户建立运维报错排查学习闭环（2026-08-15）：

1. **投喂入口** `delivery/inbox/日常运维报错截图/`（本地，`.gitignore` 忽略截图本体不入 git，README 放行入库）
2. **沉淀出口** `delivery/projects/hw-spring-mes/ops-knowledge/`（排障卡模板：症状/根因/排查步骤/已排除项/后续跟进）
3. **流程**：截图完整（含错误码/报错窗口/触发功能/时间）→ 对话框说「处理运维报错截图」→ Claude 读图+连库排查 → 沉淀排障卡 + worklog 建任务
4. **关键配合点**：截全图 + 补一句当时操作上下文（最定位线索）；报错弹窗能复制文字就贴文字最快

**Why:** 报错截图若只截半条或没有上下文，只能猜不能定位；视觉读取也偶有失败（2026-08-15 首张 digiwin.kmi.smes 截图即读取失败），文字兜底。

**How to apply:** 处理运维报错时先查 `ops-knowledge/` 匹配历史同类卡再连库深查，避免重复排查；同类报错复发在原有卡上追加「复发记录」不另建卡。关联 [[always-settle-knowledge]]（新报错认知即沉淀）、[[input-archive-ask-when-unclear]]（归属判定铁律）。
