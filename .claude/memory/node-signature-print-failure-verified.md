---
name: node-signature-print-failure-verified
description: "节点签核与打印失败因果关系验证完成：数据库确认个案但无法证明通用规则，保持\"个案验证\"状态"
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-10T13:12:27.969Z
---

**验证时间**：2026-10-10
**数据库**：sMES_Home_Prod (192.168.200.18, home profile)

## 数据库验证结果

| 项目 | 数值 | 状态 |
|------|------|------|
| 未签核节点总数 | 2,136 | ✅ 确认 |
| 涉及工序数 | 161 | ✅ 确认 |
| 个案验证（21102-001168） | CS11 工序 9 个节点全部 ISSUESTATE=0 | ✅ 确认 |
| Q2 抽样 10 个产品 | 全部 signed_nodes=0 | ✅ 确认 |
| Q3 对照 10 个产品 | 全部有签核记录（8-48 个节点） | ✅ 确认 |

## 关联失败原因

- `TBLWIPPRINTLOG`：只有 `PRINTNO`（如 B2026101000487），**无 PRODUCTNO 字段**
- `tblWIPCont_PCSNo`：有 `PRINTLABELNUM` 但近期无数据

**结论**：数据库层面无法证明"未签核 → 打印失败"的因果关系。

## 决策：方案 B

- 保持"个案验证"状态
- **不升级**为通用规则
- 如需升级，需现场抽样验证（请操作员实际打印测试）

## 已更新文档

- `ops-knowledge/2026-10-10_节点签核与打印失败关联性验证报告.md`（完整验证报告）
- `ops-knowledge/2026-10-10_节点签核抽样验证结果.md`（查询结果）
- `input/er_chang_da_huang/knowledge/knowledge_cards.md`（K-016 添加验证状态）
- `input/er_chang_da_huang/knowledge/pending_questions.md`（Q-005 状态更新）