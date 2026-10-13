---
name: zero-row-reversal-rule
description: "遇到连续查询返回0行时，不要立即下结论\"数据缺失\"，先反向怀疑：是不是表用错了？字段名不对？查询条件写错了？先验证查询本身，再质疑数据。"
metadata:
  node_type: memory
  type: reference
  date: 2026-09-25
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-25T04:30:53.339Z
---

## 触发条件

连续 2 张以上表查出来都是 0 行时触发此规则。

## 不要做的事

- ❌ 直接下结论"数据缺失"或"同步失败"
- ❌ 不验证查询本身是否正确就开始排查
- ❌ 把"查不到"等同于"不存在"

## 要先问的三个问题

```
① 我用的表名对不对？
   → 查 INFORMATION_SCHEMA.TABLES 确认表存在
   → 翻用户给的 SQL 文件，看他们用的是哪个表

② 查询字段对不对？
   → 表里有没有这个字段？字段名是什么？
   → 工单号是 MONO 还是 ORDERNO？
   → 批量查时是用 MONO 查还是 BASELOTNO 查？

③ 查询条件对不对？
   → LIKE 的格式对不对？% 的位置对不对？
   → 中文引号和英文引号有没有混用？
   → 字段类型和值类型是否匹配（numeric vs nvarchar）
```

## sMES 已知错误模式（2026-09-25 复盘）

| 错误模式 | 错误做法 | 正确做法 |
|---------|---------|---------|
| 工单主表 | `TBLORDERBASIS WHERE ORDERNO LIKE ...` | `TBLOEMOBASIS WHERE MONO LIKE ...` |
| 产品流程 | `TBLPRSPROCESSBASIS WHERE PROCESSNO LIKE '%产品编码%'` | `TBLPRDPRODUCTPROCESS` 拿到 PROCESSNO → 再查 `TBLPRSPROCESSBASIS WHERE PROCESSNO = 'CS05'` |
| 生产批 | `TBLWIPLOTBASIS WHERE BASELOTNO LIKE '%批号%'` | 先查 `TBLOEMOBASIS` 拿到 MONO → 用 `TBLWIPLOTBASIS WHERE MONO LIKE '%工单号%'` |

## 执行顺序

```
收到报错/查询请求
    ↓
先翻用户给的 SQL 文件（发料查询SQL-28.sql、工单现况查询-SQL.sql 等）
    ↓ 找到正确的表名和字段
    ↓
再动手写查询
    ↓
如果连续 2 张表都是 0 行 → 停，问自己"表对不对"
```
