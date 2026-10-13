---
name: equipment-checkup-control-modes
description: sMES设备点检三种控管模式的区别——检验/仅警告/不检验，以及与"是否启用"的配合关系
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-12T00:42:42.792Z
---

## 字段定义

在 `TBLEQPEQUIPMENTCHECKUPRATE` 表中：

| 字段 | 含义 | 可选值 |
|------|------|--------|
| `IsEnabled` | 设备是否有点检配置 | 是(1)/否(0) |
| `CheckControl` | 点检执行严格程度 | 检验/仅警告/不检验 |
| `IssueState` | 配置是否已签核 | 0=未签核, 2=已签核 |

## 组合效果矩阵

| IsEnabled | CheckControl | 报工效果 | 适用场景 |
|-----------|--------------|----------|----------|
| 是 | **检验** | ❌ 必须完成点检才能报工 | 正常生产，严格控管 |
| 是 | **仅警告** | ⚠️ 未完成点检只提醒，不阻断 | 宽松控管，允许事后补录 |
| 是 | **不检验** | ✅ 跳过点检检查，直接报工 | 临时绕过问题，保障生产 |
| 否 | - | ✅ 没有点检配置，无需点检 | 不需要点检的设备 |

## 关键认知

1. **"是否启用"≠"点检控管"**
   - `IsEnabled=否` = 没有配置点检表，系统不检查
   - `CheckControl=不检验` = 有配置但跳过检查

2. **临时解决方案对比**
   - 改 `IsEnabled=否`：彻底移除点检配置，事后需重新配置
   - 改 `CheckControl=不检验`：保留配置，仅跳过检查，便于追溯

3. **推荐做法**
   - 短期应急：设 `CheckControl=不检验`（保留配置，保障生产）
   - 中期修复：清理 `TBLWIPEQPQCLISTDETAIL` 重复记录后恢复 `检验`
   - 长期治理：联系鼎捷排查重复提交根因

## 典型故障场景

### 场景一：主键冲突（2026-10-12 三厂小簧 XY01）
```
错误：违反了 PRIMARY KEY 约束"PK_TBLWIPEQPQCLISTDETAIL"
冲突键值：(SCXH-YZ-LDJ261010001, 控制按钮_点检)
根因：同一次点检被提交两次，系统尝试插入重复记录
解决：临时设 CheckControl=不检验，保障生产
```

### 场景二：点检表项目缺失（2026-10-11 二厂大簧 DH-RJ）
```
错误："点检表项目缺失"
根因：DH-RJ 点检表缺少「滑块」检验项目
解决：补全点检表项目后恢复正常
```

## 关联文档
- [smes-equipment-checkup-fields.md](smes-equipment-checkup-fields.md) — IsEnabled vs ISSUESTATE 区别
- [device-inspection-pk-conflict-confirmed.md](device-inspection-pk-conflict-confirmed.md) — 主键冲突案例
