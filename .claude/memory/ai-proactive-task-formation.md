---
name: ai-proactive-task-formation
description: "AI主动判定建任务——分析日志/纪要时识别非流水账事项（有意义/需汇报/可汇报，含拿不准的）主动形成任务表数据，不依赖用户标\"是\""
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-10T12:01:37.909Z
---

用户定版（2026-08-10）：AI 在分析日志/纪要/数据时，**主动用专业判断识别「非流水账」事项**——有意义的、需汇报的、可汇报的（含拿不准是否该汇报的），识别出的**都主动形成任务表数据**，不依赖用户显式标记「是否形成任务=是」。

**Why:** 用户信任 AI 的专业判断，不希望有价值的跟进事项因「没标是/没提」而漏进任务池、漏进周报。任务池是管理抓手——宁建不漏（多建可降 P4/暂缓，漏建则错失跟进）。

**How to apply:**
- 追加/分析日志时：凡判定有跟进价值（不是日常流水账），即使日志标「否」或用户没提，也主动建任务
- 建任务时字段按 field-interpretation-priority 解读，拿不准关键字段（优先级/结果类型等）可问用户
- 多建的项不慌乱：可暂缓或降 P4，但漏建=错失
- 已写入 report-bitable-spec.md §4.2、worklog-local.md §4、bitable-fill-guide.md §3.1

相关：[[weekly-monthly-report-scope]]、[[field-interpretation-priority]]、[[module-onboarding-log]]
