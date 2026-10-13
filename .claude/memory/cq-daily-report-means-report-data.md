---
name: cq-daily-report-means-report-data
description: "重庆/报工场景下\"X日工作日报\"=连库查当日报工数据报表，不是工作内容记录"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-23T01:41:38.580Z
---

用户说「输出重庆MES项目，X月X日工作日报」时，要的是**当日报工数据报表**（连库跑重庆报工查询-SQL.sql，产出`output/c_q_mes/YYYY-MM-DD_重庆报工数据报表.md+docx`），**不是**工作内容/工作记录的日报。

**Why:** 8-19 我误解为"工作内容日报"，去翻 worklog 发现 8-18 无重庆日志就补录了 8-17 报表工作并产出"工作日报"，被用户纠正「我要你生成8月18日报工数据，你提供的是8月17日的数据」。重庆项目的"日报"在既有语境里一直是报工数据报表（8-14~8-18 天天跑），不指工作日志汇总。

**How to apply:** 收到"日报"类请求先判对象：重庆/厂区报工报表语境 → 默认连库跑当日报工数据；若用户确实要工作内容汇总会明确说"工作日志/工作记录"。拿不准时先问一句"要报工数据报表还是工作内容日报"，不要默认。

关联 [[report-sections-user-select]]（报表板块勾选）、[[report-board-html-style]]（汇报版式）；重庆报工报表板块模式见 `input/c_q_mes/knowledge/重庆查询报表规范.md`。
