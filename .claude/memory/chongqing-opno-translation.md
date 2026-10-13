---
name: chongqing-opno-translation
description: 重庆工序/工站/作业站 OPNO 译名铁律——LW=冷弯（非拉弯）；翻译 OPNO 前必查工序作业站字典，不凭记忆
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-15T01:36:40.392Z
---

重庆 sMES 工序 OPNO 译名必须查 `agent/mes-implement-expert/data/smes-621-sql/工序作业站字典.md`，**不凭记忆**。

**关键纠正：LW=冷弯（不是拉弯）**——用户 2026-08-14 已确认并固化进知识卡，2026-08-15 我在看板数据源报表里仍凭记忆写成"拉弯"被再次纠正。

**Why:** OPNO 是字母缩写（LW=R 弯/冷弯、DD=电镀、RCL=热处理、PWPT=喷丸、LHZP=冷弯分组、MM=磨面、FZBZ=分组包装），缩写含意易凭字面猜错；猜错会污染发给用户的报表，属于可避免的返工。

**How to apply:** 生成任何重庆报表/文档翻译 OPNO 时，先查工序作业站字典（含 OP-CQSTB-KX-LW=空心杆冷弯、OP-CQSTB-SX-LW=实心杆冷弯报工点），或设备口径卡（LW=冷弯 2026-08-14 用户确认）；拿不准就问用户，不硬猜。关联 [[field-interpretation-priority]]（字段取值不猜）、[[always-settle-knowledge]]（认知变更即沉淀）。
