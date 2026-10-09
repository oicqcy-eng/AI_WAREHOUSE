# 排障卡 008 — 一厂大簧 · 扫码上料条码不存在ESB（MATERIALLOTNO异常）

> **系统**：sMES / U9C 集成 ｜ **厂区**：一厂大簧 ｜ **功能**：手机APP物料管理 → 扫码上料
> **首次记录**：2026-10-04

## 症状

- 报错文字：「当前条码不存在ESB！」
- 场景：手机 APP 物料管理模块，扫码上料（条码 Y1012609300285）校验失败
- 界面显示：已发 0 / 缺料

## 根因（已连库验证）

**U9C 侧发料时，MATERIALLOTNO 字段填入了供应商名称"宝钢南通"而非实际批次号。** 条码 ESB 同步成功（sync_status=1），TBLSYSERPDOCUMENTLOG 存在，但 sMES 扫码上料校验时，用批次号匹配条码绑定关系，"宝钢南通"不被识别为有效批次号，导致校验失败。

### 连库验证

```sql
-- Step 1：确认条码在ESB队列中（U9C，profile=u9c）
SELECT barcode, wo_no, item_no, sync_status, lot_no, qty
FROM ESB_IssueWoItem_Queue
WHERE barcode = 'Y1012609300285';
-- ✅ 结果：1行，sync_status=1，lot_no='宝钢南通'（异常！）

-- Step 2：确认TBLSYSERPDOCUMENTLOG存在（sMES，profile=home）
SELECT ERPNo, MESNo, RETURNSTATUS
FROM TBLSYSERPDOCUMENTLOG
WHERE ERPNo = 'Y1012609300285';
-- ✅ 结果：1行，RETURNSTATUS=0（同步已回写）

-- Step 3：确认MATERIALLOTNO值（sMES，profile=home）
SELECT MATERIALLOTNO FROM TBLOEMOMATERIALINBASIS_ERP WHERE MONO = 'MO1012609300066';
-- ✅ 结果：16条，全部 MATERIALLOTNO='宝钢南通'（供应商名称，非批次号）

-- Step 4：对比正常工单（MO1012609300072）
SELECT MATERIALLOTNO FROM TBLOEMOMATERIALINBASIS_ERP WHERE MONO = 'MO1012609300072';
-- ✅ 结果：5条，MATERIALLOTNO='U2609240'（正规ERP批次号）
```

### 异常工单（MO1012609300066）vs 正常工单（MO1012609300072）对比

| 检查项 | MO1012609300066（报错） | MO1012609300072（正常） |
|--------|------------------------|------------------------|
| 工艺 | CS36 → C01 | CS04 → C01 |
| FACTORYNO | 101 | 101 |
| ORGMATERIALQTY | 33142 | 11673 |
| **MATERIALLOTNO** | **宝钢南通**（供应商名） | **U2609240**（批次号） |
| ESB lot_no | 宝钢南通 | U2609240 |
| TBLWIPEQPMATERIALSTATE | 0条 | 1条（FJ03） |
| TBLWIPSUBOPCONT_PARTIALOUT | 0条 | 2条（已报工） |
| ESB sync_status | 1（同步成功） | 1（同步成功） |

### 关键发现

- **TBLESBTRANSACTIONLOG 全表 0 条**：sMES 的 ESB 事务日志表从建库至今为空
- **TBLESBTRANSACTIONLOGCONTENT 全表 0 条**：同上
- **TBLESBTRANSACTIONLOGDETAIL 全表 0 条**：同上
- **TBLOEMOMATERIALTOERPLOG 全表 0 条**：同上
- **tblWIPBarCode 有 194892 条**：条码主表有数据，说明条码校验不走 ESB 事务日志表
- 同步成功消息：「ERP轮询MES.TBLSYSERPDOCUMENTLOG命中后回写成功」——只回写文档日志，未写 ESB 事务表

## 排查步骤

1. **确认条码在ESB队列**：`SELECT * FROM ESB_IssueWoItem_Queue WHERE barcode = '<条码号>'`
   - sync_status=1 → 同步成功，继续
   - sync_status=0 → 同步未成功，联系 U9C 管理员
2. **检查 MATERIALLOTNO 值**：`SELECT MATERIALLOTNO FROM TBLOEMOMATERIALINBASIS_ERP WHERE MONO = '<工单号>'`
   - 值为批次号（如 U2609240）→ 正常链路
   - 值为供应商名/特殊字符 → **MATERIALLOTNO 异常，U9 侧填错**
3. **确认 TBLWIPEQPMATERIALSTATE**：有记录说明车间已执行上料
4. **如果 MATERIALLOTNO 异常**：联系 U9C 管理员，更正批次号字段后重新发料

## 已排除项

- ❌ 不是 ESB 同步失败（sync_status=1，TBLSYSERPDOCUMENTLOG 存在）
- ❌ 不是车间未上料（ORGMATERIALQTY > 0 说明发料已到 MES）
- ❌ 不是条码本身问题（条码在 ESB 队列中，同步成功）

## 后续跟进

- U9C 侧需修复外加工材料的批次号字段映射逻辑
- 涉及工单：MO1012609300066（批次号=宝钢南通）
- 关联资产：`agent/mes-implement-expert/data/u9-sql/`（U9C发料SQL模板）

## 相关资产

- ESB 同步表：`ESB_IssueWoItem_Queue`（U9C，profile=u9c）
- 发料明细表：`TBLOEMOMATERIALINBASIS_ERP`（sMES，profile=home）
- 发料需求表：`Tbloemomateriallist`（sMES，profile=home）
- 上料执行表：`TBLWIPEQPMATERIALSTATE`（sMES，profile=home）
- 文档日志表：`TBLSYSERPDOCUMENTLOG`（sMES，profile=home）
