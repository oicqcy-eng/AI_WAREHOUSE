# SOP-YS-YCDH-032 | 出站报工——制样批完成标记

> **版本**：V1.0  
> **生效日期**：2026-08-xx  
> **适用范围**：一厂大簧  
> **关联需求**：TB20260716008 / WIP005

---

## 1. 业务背景

制样批在完成指定作业站的出站报工时，系统需自动标记该制样批已完成，以便后续流程（QMS审批→量产批生成）触发。

## 2. 自动标记逻辑

```
制样批出站成功
    ↓
检查 CompleteStationNo 是否已配置
    ↓ 是
更新 TBLWIPLOTBASIS.IsSampleComplete = 1
    ↓
触发QMS制样审批流程
```

## 3. 异常处理

| 场景 | 系统行为 |
|------|---------|
| 重复出站 | 拦截并提示「该制样批已出站」 |
| 出站失败 | 不更新 IsSampleComplete，保持原状态 |
| 未指定作业站出站 | 报错「请先指定制样作业站」 |

## 4. 验证方法

```sql
-- 查询制样批的 IsSampleComplete 状态
SELECT BASELOTNO, ISAMPLECOMPLETE 
FROM TBLWIPLOTBASIS 
WHERE BASELOTNO LIKE '%SM%' 
ORDER BY CREATEDATE DESC;
```

## 5. 注意事项

| # | 注意项 | 说明 |
|---|--------|------|
| ⚠️ 1 | **幂等性保证** | 同一制样批多次出站只更新一次 IsSampleComplete |
| ⚠️ 2 | **不影响量产批** | 仅制样批有此自动标记功能 |