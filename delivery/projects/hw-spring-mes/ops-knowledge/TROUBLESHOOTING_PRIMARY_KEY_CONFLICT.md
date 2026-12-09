# 排障卡草稿：打卡主键冲突

> **系统**：sMES ｜ **类别**：PRIMARY_KEY_CONFLICT ｜ **生成时间**：2026-10-09T15:48:14
>
> **⚠️ 2026-10-10 审计修正**：主键定义已更正（见底部修订记录）

---

## 症状

日志出现 PRIMARY KEY 约束冲突，重复键值格式为 `dup(...)`。

**实际主键定义**（经数据库查询确认）：
```
(USERNO, MULTIOPERATORMODE, LOGINPLACENO, POSITIONNO, SUBOPNO)
```

**示例冲突记录**：
- `dup(1, 2, CZ06, N/A, N/A)` — 员工 1 在班次模式 2、工位 CZ06
- `dup(HW0732, 4, MO1012609240080-001, N/A, C041)` — 员工 HW0732 在 MO 号上重复提交

---

## 分析判断（基于日志）

- 错误模式：PRIMARY_KEY_CONFLICT
- 可疑程度：中（需人工/连库验证）
- 影响范围：可能导致打卡失败、员工无法正常上下班打卡。

---

## 排查 SQL（已修正）

```sql
-- 确认主键约束
SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE 
WHERE CONSTRAINT_NAME = 'PK_TBLWIPOPERATORSTATE' 
ORDER BY ORDINAL_POSITION;

-- 查询特定冲突记录
SELECT * FROM TBLWIPOPERATORSTATE 
WHERE USERNO = 'HW0732' 
  AND MULTIOPERATORMODE = 4 
  AND LOGINPLACENO = 'MO1012609240080-001'
  AND POSITIONNO = 'N/A' 
  AND SUBOPNO = 'C041';
```

---

## 建议动作

1. 连库查询冲突记录的完整主键值
2. 分析是否为重复提交（同一操作触发多次）
3. 确认业务是否允许同一员工同工位重复报工
4. 如需修复：修改打卡逻辑增加 UPSERT 判断或前端防重

---

## 根因状态

- 当前状态：UNVERIFIED（仅基于日志观测，未确认根因）
- 需要验证：是

---

## LOGINPLACENO 业务语义说明（待验证）

| 观测样例 | 值 | 可能含义 |
|---------|-----|---------|
| `dup(1, 2, CZ06, ...)` | CZ06 | 工位号 |
| `dup(HW0732, 4, MO..., ...)` | MO10126... | 工单号 |

**结论**：该字段实际存储了两种不同格式的值，具体业务含义**待联系鼎捷或查阅源码确认**。

---

## 修订记录

| 日期 | 修订内容 |
|------|---------|
| 2026-10-10 | 主键定义从错误的 `(USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)` 更正为 `(USERNO, MULTIOPERATORMODE, LOGINPLACENO, POSITIONNO, SUBOPNO)` |

---

> 注意：此卡片由日志分析 V1 自动生成，仅作为排障起点。实际根因需结合数据库查询、业务确认或现场测试方可得出。
