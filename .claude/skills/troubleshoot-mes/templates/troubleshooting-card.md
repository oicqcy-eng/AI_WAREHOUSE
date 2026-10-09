# 排障卡 Draft — 模板

> **用途**：`troubleshoot-mes` 生成排障诊断时的输出模板。
> **边界**：本模板生成的是 **Draft**，不自动写入 `ops-knowledge/`。用户确认后，走 `archive-learning` 正式归档。

---

# 排障卡 00X — <厂区> · <系统> · <报错简述>

**日期**：YYYY-MM-DD  
**厂区**：<厂区>  
**系统**：<系统>  
**来源**：`delivery/inbox/日常运维报错截图/<截图文件名>`  
**关联人**：<人员>（可选）

---

## 一、证据

| 字段 | 值 | Evidence |
|------|----|----------|
| 系统 | <系统名> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 厂区 | <厂区> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 工单号 | <工单号> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 产品编码 | <编码> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 错误信息 | <原文> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 错误码 | <码> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 时间 | <时间> | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |

> 每个字段必须标注 Evidence 级别。INFERRED 字段必须注明推断依据。

---

## 二、症状

<从截图/报错中提取的现象描述>

---

## 三、排查过程

### Step 1：确认关键对象

<执行的 SQL + 结果>

### Step 2：定位根因

<执行的 SQL + 结果>

### Step 3：交叉验证

<执行的 SQL + 结果>

---

## 四、结论

### 【事实】
- <可验证的事实，来自数据库查询结果>

### 【判断】
- <基于事实的推断，明确标注为判断>

### 【结论】
- <综合判断后的诊断结论>

---

## 五、已排除项

- ❌ <排除项1>
- ❌ <排除项2>

---

## 六、处理建议

1. <建议1>
2. <建议2>
3. <建议3>

---

## 七、相关资产

- 排查工具：`agent/mes-implement-expert/tools/query-mes.js`
- 参考规则：`ops-knowledge/快速判定规则.md`
- 表映射：`ops-knowledge/U9C表映射速查.md`

---

## 八、知识沉淀建议

- [ ] 建议形成排障卡 00X
- [ ] 建议更新 `ops-knowledge/快速判定规则.md`
- [ ] 建议更新 `ops-knowledge/U9C表映射速查.md`

> ⚠️ 以上为**建议**，需用户确认后走 `archive-learning` 正式归档。

---
*Draft 生成时间：YYYY-MM-DD HH:MM | 由 troubleshoot-mes 生成 | 待用户确认后归档*