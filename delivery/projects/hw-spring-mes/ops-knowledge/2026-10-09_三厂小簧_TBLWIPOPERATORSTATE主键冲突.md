# 排障卡 #15：TBLWIPOPERATORSTATE 主键冲突（PRIMARY KEY 约束违反）

> **系统**：sMES ｜ **厂区**：三厂小簧 ｜ **首次记录**：2026-10-09 20:11
> **来源日志**：`delivery/inbox/Logs/ERROR_2026-10-09-20.log`

---

## 症状

操作员打卡时抛出 OleDbException：
```
System.Data.OleDb.OleDbException (0x80040E2F): 违反了 PRIMARY KEY 约束"PK_TBLWIPOPERATORSTATE"。
不能在对象 dbo.TBLWIPOPERATORSTATE 中插入重复键。
重复键值为 (USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)
```

**触发场景**：
- 员工下班后再次打卡
- 或同一班次内重复打卡
- 或多终端同时打卡

---

## 根因

`TBLWIPOPERATORSTATE` 表的主键是 `(USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)`，当插入已存在的记录时触发约束冲突。

**代码逻辑缺陷**：`employee_wrok_set_process_utility.ExecuteCategoryClockIn()` 直接执行 INSERT，未先检查是否存在。

---

## 排查步骤

### 1. 确认冲突记录

```sql
-- 查看指定用户/班次的现有记录
SELECT USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO, LOGINPLACENO, POSITIONNO, CreateDate
FROM TBLWIPOPERATORSTATE
WHERE USERNO IN ('1', 'DS', 'HW0359')
  AND SHIFTNO = 'BB-02'
  AND WORKDATE = '2026-10-09'
ORDER BY CreateDate DESC;
```

### 2. 确认打卡逻辑

```sql
-- 查看该时段的所有打卡操作
SELECT *
FROM TBLWIPOPERATORLOG
WHERE WORKDATE = '2026-10-09'
  AND USERNO IN ('1', 'DS', 'HW0359')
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
WHERE USERNO = '<工号>' AND WORKDATE = '<日期>';
```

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

**关联日志**：`ERROR_2026-10-09-20.log` 第2-4行  
**影响范围**：三厂小簧所有操作员  
**优先级**：P2（不影响生产，但影响用户体验）
