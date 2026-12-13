---
name: formal-minutes-override-oral-summary
description: 对方正式纪要与既有口述纪要冲突时以正式纪要为准，口述独有项删除并挂待核实（2026-12-11 用户定）
metadata:
  node_type: memory
  type: feedback
  originSessionId: 113b3445-2578-47cd-ba65-062c4fb99ec4
  modified: 2026-12-11T01:49:45.098Z
---

同一场会议若先有我方**口述整理版**纪要、之后客户/厂商投喂**正式纪要原件**，必须逐条对照校正，并以正式纪要为真值：

- 正式纪要**独有**的议题/细节 → 补入（含责任人、截止日、上线日期等硬口径）。
- 正式纪要**没有**、仅口述版独有的项 → 按用户 2026-12-11 决策**直接删除**，不留「待确认」尾巴在纪要/项目计划里；只在 pending_questions 挂一条编号（注明"仅见于口述版，待核实是否确为会议议题"）。
- 纪要**文件名**含被删主题的一并改名，旧名作废并在 file_index 标注，避免留下误导性文件名。
- 正式原件二进制归档到 `input/<域>/raw/` 并登记新 file_index 编号，原口述版编号条目补注"已按正式纪要校正"。

实例：LIMS 12-09 三方会——口述版有「复杂检测报告接收→完成周期测算」，赛印正式纪要无此项 → 已删（LIMS P-028）；正式纪要另给出「预计 12-21 全面上线」与 11-27「12-30 前交付」口径冲突 → 挂 LIMS P-029。见 [[input-archive-ask-when-unclear]]、[[always-settle-knowledge]]、[[dont-hedge-numbers-ask-first]]。
