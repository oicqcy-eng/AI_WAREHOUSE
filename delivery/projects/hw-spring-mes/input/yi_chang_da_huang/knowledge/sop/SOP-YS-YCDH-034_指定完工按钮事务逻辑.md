# SOP-YS-YCDH-034 | 指定完工按钮——事务逻辑

> **版本**：V1.0  
> **生效日期**：2026-08-xx  
> **适用范围**：一厂大簧  
> **关联需求**：TB20260717055 / WIP003

---

## 1. 业务背景

制样批完成后，操作员需点击「指定完工」按钮确认。系统需在同一个事务内更新两张表，确保数据一致性。

## 2. 事务逻辑

```sql
BEGIN TRANSACTION
    -- 1. 更新生产状态
    UPDATE TBLWIPLOTSTATE 
    SET STATUS = 99 
    WHERE BASELOTNO = '<制样批号>' AND OPNO = '<完工作业站>'
    
    -- 2. 标记制样完成
    UPDATE TBLWIPLOTBASIS 
    SET IsSampleComplete = 1 
    WHERE BASELOTNO = '<制样批号>'
    
    -- 3. 提交或回滚
COMMIT TRANSACTION
```

## 3. 操作步骤

### Step 1：触发指定完工

1. 操作员在PDA端完成制样批的出站报工
2. 页面出现「指定完工」泡泡按钮
3. 点击按钮并确认

### Step 2：系统执行

1. 系统在同一个事务内完成：
   - `TBLWIPLOTSTATE.STATUS` → `99`（已完工）
   - `TBLWIPLOTBASIS.IsSampleComplete` → `1`
2. 若任一步骤失败，整个事务回滚

### Step 3：结果验证

```sql
-- 验证是否成功
SELECT BASELOTNO, STATUS, ISAMPLECOMPLETE
FROM TBLWIPLOTSTATE a
JOIN TBLWIPLOTBASIS b ON a.BASELOTNO = b.BASELOTNO
WHERE BASELOTNO = '<制样批号>';
```

期望结果：`STATUS=99` 且 `IsSampleComplete=1`

## 4. 注意事项

| # | 注意项 | 说明 |
|---|--------|------|
| ⚠️ 1 | **不可逆操作** | 指定完工后无法撤回，只能走返工流程 |
| ⚠️ 2 | **选择否的处理** | 点击「否」时关闭弹窗，不执行任何更新 |