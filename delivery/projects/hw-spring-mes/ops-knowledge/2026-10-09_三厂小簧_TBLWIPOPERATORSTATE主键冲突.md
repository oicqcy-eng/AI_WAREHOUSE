# 排障卡 #15：TBLWIPOPERATORSTATE 主键冲突（PRIMARY KEY 约束违反）

> **系统**：sMES ｜ **厂区**：三厂小簧 ｜ **首次记录**：2026-10-09 20:11
> **来源日志**：`delivery/inbox/Logs/ERROR_2026-10-09-20.log`
>
> **⚠️ 2026-10-10 审计修正**：原主键定义有误，已更正（见底部修订记录）。

---

## 症状

操作员打卡时抛出 OleDbException：
```
System.Data.OleDb.OleDbException (0x80040E2F): 违反了 PRIMARY KEY 约束"PK_TBLWIPOPERATORSTATE"。
不能在对象 dbo.TBLWIPOPERATORSTATE 中插入重复键。
重复键值为 (USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)
```

> **⚠️ 注意**：上述错误消息中的字段列表 `(USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)` 是 SQL Server 错误消息的固定格式，**不代表实际主键定义**。
> 经数据库查询确认，实际主键为 `(USERNO, MULTIOPERATORMODE, LOGINPLACENO, POSITIONNO, SUBOPNO)`。
> 详见下方「根因」章节及修订记录。

**触发场景**：
- 员工下班后再次打卡
- 或同一班次内重复打卡
- 或多终端同时打卡

---

## 根因

`TBLWIPOPERATORSTATE` 表的主键是 `(USERNO, MULTIOPERATORMODE, LOGINPLACENO, POSITIONNO, SUBOPNO)`，当插入已存在的记录时触发约束冲突。

> **⚠️ 2026-10-10 审计修正**：原文档错误地写为 `(USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)`。
> 经数据库查询 `INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE CONSTRAINT_NAME = 'PK_TBLWIPOPERATORSTATE'` 确认正确主键为上述 5 列。
> 详见审计报告 P0-01。

**代码逻辑缺陷**：`employee_wrok_set_process_utility.ExecuteCategoryClockIn()` 直接执行 INSERT，未先检查是否存在。

---

## 排查步骤

### 1. 确认冲突记录

```sql
-- 查看指定用户的主键冲突记录
SELECT USERNO, MULTIOPERATORMODE, LOGINPLACENO, POSITIONNO, SUBOPNO, LOGINDATE, WORKDATE, OPNO, CreateDate
FROM TBLWIPOPERATORSTATE
WHERE USERNO IN ('1', 'DS', 'HW0359')
  AND MULTIOPERATORMODE = 2
  AND LOGINPLACENO = 'CZ06'
  AND POSITIONNO = 'N/A'
  AND SUBOPNO = 'N/A';
```

> **⚠️ 2026-10-10 审计修正**：原 SQL 使用了错误的 `SHIFTNO='BB-02'` 和 `WORKDATE='2026-10-09'` 作为过滤条件，这两列不在主键中，无法直接定位冲突记录。
> 正确做法是按主键 5 列精确查询，或结合 `LOGINDATE`/`WORKDATE` 辅助过滤。

### 2. 确认打卡日志

```sql
-- 查看该时段的打卡操作日志
SELECT *
FROM TBLWIPOPERATORLOG
WHERE USERNO IN ('1', 'DS', 'HW0359')
ORDER BY LOGINDATE DESC;
```

### 3. 确认是否有未关闭的班次

```sql
-- 检查是否有未结束的上次打卡
SELECT *
FROM TBLWIPOPERATORSTATE
WHERE USERNO IN ('1', 'DS', 'HW0359')
  AND ENDTIME IS NULL
ORDER BY LOGINDATE DESC;
```

---

## 解决方案

### 方案A：修改业务逻辑（推荐）

将 INSERT 改为 UPSERT 逻辑：
```sql
-- 如果存在则 UPDATE，不存在则 INSERT
IF EXISTS (SELECT 1 FROM TBLWIPOPERATORSTATE 
           WHERE USERNO = @USERNO AND SHIFTNO = @SHIFTNO AND WORKDATE = @WORKDATE)
    UPDATE TBLWIPOPERATORSTATE SET ...
ELSE
    INSERT INTO TBLWIPOPERATORSTATE (...) VALUES (...)
```

### 方案B：前端限制

- 打卡前检查是否已存在记录
- 已打卡则显示"今日已打卡"提示

### 方案C：DBA 处理（临时）

如需强制重置某员工的打卡状态：
```sql
-- ⚠️ 仅用于调试，需确认无误后执行
DELETE FROM TBLWIPOPERATORSTATE
WHERE USERNO = '<工号>' 
  AND MULTIOPERATORMODE = <模式>
  AND LOGINPLACENO = '<工位/MO号>'
  AND POSITIONNO = '<位置>'
  AND SUBOPNO = '<子作业>';
```

> **⚠️ 2026-10-10 审计修正**：原 SQL 使用了 `WORKDATE` 和 `SHIFTNO` 作为删除条件，这两列不在主键中。
> 正确做法是按主键 5 列精确删除，或使用事务包装并先 SELECT 确认。

---

## 已排除项

- ❌ 不是数据库连接问题
- ❌ 不是权限问题
- ❌ 不是数据格式问题

---

## 后续跟进

1. **反馈鼎捷**：要求修复打卡逻辑，避免主键冲突
2. **前端优化**：打卡按钮增加重复提交防护
3. **监控加强**：发现 PRIMARY KEY 错误立即告警

---

## LOGINPLACENO 字段业务语义说明

> **⚠️ 待业务代码确认**：以下为日志观测到的实际值，非系统正式定义。

| 观测样例 | 值 | 可能业务含义 | 证据强度 |
|---------|-----|-------------|---------|
| `dup(1, 2, CZ06, N/A, N/A)` | `CZ06` | 工位号（操作站位） | 弱（单一样本） |
| `dup(HW0732, 4, MO1012609240080-001, N/A, C041)` | `MO10126...` | 工单号（批次归属） | 弱（单一样本） |

**结论**：
- 数据库事实：`LOGINPLACENO` 是主键第 3 列 ✓
- 日志观察：该位置出现工位号（如 CZ06）和工单号（如 MO 开头）**两种不同格式的值**
- 业务解释：**待验证** — 不能确定这是系统正式支持的两种语义，还是数据录入不一致导致的混用

**建议**：查阅 `employee_wrok_set_process_utility.ExecuteCategoryClockIn()` 源码或联系鼎捷确认 `LOGINPLACENO` 字段的标准用途。

---

## 修订记录

| 日期 | 修订内容 | 证据来源 |
|------|---------|---------|
| 2026-10-10 | 主键定义从 `(USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)` 更正为 `(USERNO, MULTIOPERATORMODE, LOGINPLACENO, POSITIONNO, SUBOPNO)` | `INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE CONSTRAINT_NAME = 'PK_TBLWIPOPERATORSTATE'` |
| 2026-10-10 | 补充 LOGINPLACENO 业务语义待验证说明 | 日志观测到两种不同格式的值 |

---

**排障卡生成时间**：2026-10-09  
**连库查询时间**：2026-10-09 20:11  
**数据库**：192.168.200.18/sMES_Home_Prod (profile: home)
**来源日志**：`delivery/inbox/Logs/ERROR_2026-10-09-20.log`
**审计修正时间**：2026-10-10
