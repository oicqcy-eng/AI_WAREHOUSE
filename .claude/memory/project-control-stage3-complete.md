---
name: project-control-stage3-complete
description: PCA Stage 3（风险-决策-行动闭环）已完成，C4-B01~B08 8项行为测试通过
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-21T14:02:29.594Z
---

Project Control Agent (PCA) 新增 Stage 3：逾期任务自动生成 RiskIssue 草稿。

**核心变更**：
- `pca-metrics.js` 新增 `generateRiskFromTasks()` 函数，按幂等键（`sourceKey = 'OVERDUE_TASK:' + _id`）生成草稿，避免重复
- 分类规则：无责任人 → 阻塞；有外部阻塞关键词（且长度>0）→ 阻塞；否则逾期 → 风险
- `computeMetrics()` 返回 `riskDrafts` 和 `riskDraftStats`，MD 管控卡新增 ⑩ 节展示草稿，HTML 仪表盘新增 ⑧ 面板
- 脚本已参数化，支持三厂小簧/一厂大簧/重庆三项目

**测试结果**：
- C3（依赖型预测）8/8 通过
- C4（风险草稿生成）8/8 通过
- 已有测试套件 20/21 通过（TC-C9-05 是预先存在的失败，与本次无关）

**版本**：v1.2.0-rc