---
name: smes-dict-flattens-tables
description: "smes-621 字段字典把多张表摊平在同一 ### 标题下，字段\"所属表\"不可信；引用前必须用 sys.columns 实测归属"
metadata:
  node_type: memory
  type: project
  originSessionId: 615d4833-1ac4-4596-80a1-79ca97f675ec
  modified: 2026-11-30T09:40:34.681Z
---

# sMES 字典的「摊平」缺陷：字段所属表要连库实测

**2026-11-30 标签打印盘点时发现。**

`agent/mes-implement-expert/data/smes-621/01-wip-workorder.md` 等字典文件里，一个 `### tblXXX — 表名（N 字段）` 标题下实际塞了**多张表的字段块**（序号从 1 重新开始就是信号）。

实证：`PRINTTYPE` / `PRINTNO` 的说明挂在 `### tblWIPPositionCollectMTLSet — 物料名称设定（177 字段）` 区块内，但连库查 `sys.columns` 证明该列**只存在于 `TBLWIPPRINTLOG`**，`tblWIPPositionCollectMTLSet` 没有这个字段。当时顺手按字典标题写进知识卡，错了。

**Why:** 字典是从 HTML 设计文档抽取的，抽取时表边界丢失，字段说明与表名错位。据此写 SQL 会直接 `Invalid object name`。

**How to apply:**
1. 写字段口径/SQL 模板前，先用
   `SELECT t.name, c.name FROM sys.tables t JOIN sys.columns c ON c.object_id=t.object_id WHERE c.name='<字段>'`
   确认字段真正的宿主表。
2. 字典里同一标题下 `| 1 |` 序号重复出现 → 判定为多表摊平，不要当作一张表读。
3. 字典与实测冲突时以 `sys.columns` 为准，并在卡片里显式记「字典此处标注有误」。
4. 同理适用于 `smes-621` 的 `0x-*.md` 全系列，不只 01。

**同一批的另两条教训：**
- 菜单权限编号可用 `TBLSYSFUNCTION.FUNCTIONNO/FUNCTIONNAME` 连库核对（列名是 `FUNCTIONNO`，不是 `FUNCTIONID`）。
- 生产库计数会漂移：同一轮里 `tblWIPBarCode` 从 223,491 涨到 223,502、type-4 从 41,951 涨到 41,962。**引用快照数字要注明日期，别拿两次查询互相"证伪"**。

相关：[[verify-field-from-sql-not-guess]]、[[smes-dictionary-coverage-gap]]、[[db-asset-layering-policy]]
