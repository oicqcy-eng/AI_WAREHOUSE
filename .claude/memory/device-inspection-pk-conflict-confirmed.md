---
name: device-inspection-pk-conflict-confirmed
description: 设备点检主键冲突根因已确认：点检表导入时检查项名称重复；含XY01案例及修复方案
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-12T00:48:23.006Z
---

**问题**：操作员提交设备点检时触发 `PRIMARY KEY 约束"PK_TBLWIPEPQOCLISTDETAIL"` 错误。

---

## 案例一：二厂大簧（2026-10-10）

**根因确认**（来自现场群聊截图）：
- 点检表 `SCXH-YZ-LDJ`（气动立定机）导入时，检查项"控制按钮_点检"被重复录入
- 工序7 和 工序21 都定义为同一名称 → 提交时插入两条相同明细 → PRIMARY KEY 冲突
- 重复键值：`(SCXH+YZ-LDJ261010001, 控制按钮_点检)`

**已处置**：
- 正式：修改重复项名称或加后缀区分

**已生成文档**：
- 排障卡：`ops-knowledge/2026-10-10_二厂大簧_sMES_设备点检主键冲突_TBLWIPEPQOCLISTDETAIL.md`（VERIFIED）
- 知识卡：K-021 `input/er_chang_da_huang/knowledge/knowledge_cards.md`
- 文件索引：F-031 `input/er_chang_da_huang/knowledge/file_index.md`

---

## 案例二：三厂小簧 XY01（2026-10-12）

**问题现象**：
- 设备：XY01（气动立定机）
- 点检表：SCXH-YZ-LDJ
- 批次号：SCXH-YZ-LDJ261010001
- 错误：`违反了 PRIMARY KEY 约束"PK_TBLWIPEQPQCLISTDETAIL"`，重复键值 `(SCXH-YZ-LDJ261010001, 控制按钮_点检)`

**根因分析**：
- 用户先进行了部分点检操作（可能只点了几个项目）
- 系统在 TBLWIPEQPQCLISTDETAIL 表中创建了部分记录
- 再次提交时，系统尝试插入已存在的记录 → 主键冲突
- 可能触发场景：网络延迟导致前端重复提交、用户多次点击提交按钮

**已处置**：
- 临时：XY01 设点检控管为"不检验"，跳过点检检查，直接报工（包国锋）

**待处置**：
- 中期：清理 TBLWIPEQPQCLISTDETAIL 重复记录后恢复"检验"
- 长期：联系鼎捷排查重复提交根因

**已生成文档**：
- 排障卡：`ops-knowledge/2026-10-12_三厂小簧_TBLWIPEQPQCLISTDETAIL主键冲突_新案例.md`

---

## 关联 memory

- [smes-equipment-checkup-fields.md](smes-equipment-checkup-fields.md) — IsEnabled vs ISSUESTATE 区别
- [equipment-checkup-control-modes.md](equipment-checkup-control-modes.md) — 点检控管三种模式的区别
