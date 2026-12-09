# U9C ERP 表映射速查

> **用途**：收到报错后直接查表，跳过定位阶段。
> **维护**：遇到新模块/新表时更新本文件。

---

## 一、模块 → 表映射

### 1. 申购模块（PR）

| 表名 | 用途 | 关键字段 | 常用 SQL |
|------|------|---------|---------|
| `PR_PR` | 采购申请单主表 | ID, DocNo, CreatedOn, CreatedBy, ModifiedOn, ModifiedBy, Status | `SELECT * FROM PR_PR WHERE ModifiedBy = '<用户>' AND ModifiedOn > '<日期>'` |
| `PR_ReqPlan` | 申购计划主表 | ID, ItemCode, ItemName, CreatedOn, CreatedBy, ModifiedOn, ModifiedBy | `SELECT * FROM PR_ReqPlan WHERE ModifiedBy = '<用户>'` |
| `PR_ReqPlanLine` | 申购计划明细 | ID, ReqPlanID, ItemCode, Qty, ReqDateBeg, ReqDateEnd | 按主表 ID 关联 |
| `PR_ReqPlanDetail` | 申购计划详细 | ID, ReqPlanLineID, ... | 按明细 ID 关联 |

**验证步骤**：
```sql
-- Step 1: 查主表是否有该用户的修改记录
SELECT ID, DocNo, ModifiedOn, ModifiedBy FROM PR_PR 
WHERE ModifiedBy IN ('管理员', '郑少青', '黄顺吉') AND ModifiedOn > '2026-09-22';

-- Step 2: 如无记录，查申购计划
SELECT ID, ItemCode, ItemName, ModifiedOn, ModifiedBy FROM PR_ReqPlan 
WHERE ModifiedBy IN ('管理员', '郑少青', '黄顺吉') AND ModifiedOn > '2026-09-22';
```

---

### 2. 付款申请模块（AP）

| 表名 | 用途 | 关键字段 | 常用 SQL |
|------|------|---------|---------|
| `AP_APApplyHead` | 付款申请单主表 | ID, DocNo, Supp_Code, Supp_ShortName, BusinessDate, CreatedOn, CreatedBy, ApplyDate | `SELECT * FROM AP_APApplyHead WHERE CreatedBy = '<用户>' AND CreatedOn > '<日期>'` |
| `AP_APApplyLine` | 付款申请单明细 | ID, ApplyHeadID, ItemNo, Qty, Money | 按主表 ID 关联 |

**验证步骤**：
```sql
-- 查付款申请创建记录
SELECT ID, DocNo, Supp_ShortName, BusinessDate, CreatedOn, CreatedBy 
FROM AP_APApplyHead 
WHERE CreatedBy IN ('管理员', '郑少青', '黄顺吉') AND CreatedOn > '2026-09-22';
```

---

### 3. 采购订单模块（PM）

| 表名 | 用途 | 关键字段 | 常用 SQL |
|------|------|---------|---------|
| `PM_PurchaseOrder` | 采购订单主表 | ID, DocNo, CreatedOn, CreatedBy, ModifiedOn, ModifiedBy | `SELECT * FROM PM_PurchaseOrder WHERE ModifiedBy = '<用户>'` |
| `PM_PurchaseOrder_Trl` | 采购订单翻译表 | ID, PurchaseOrderID, Name, Spec | 按主表 ID 关联 |

**验证步骤**：
```sql
-- 查采购订单修改记录
SELECT ID, DocNo, CreatedOn, CreatedBy, ModifiedOn, ModifiedBy 
FROM PM_PurchaseOrder 
WHERE ModifiedBy IN ('管理员', '郑少青', '黄顺吉') AND ModifiedOn > '2026-09-22';
```

---

### 4. ESB 同步模块

| 表名 | 用途 | 关键字段 | 常用 SQL |
|------|------|---------|---------|
| `esb_iqc_receipt_outbox` | ESB 同步日志 | id, receipt_no, item_code, sync_status, last_error, created_time | `SELECT * FROM esb_iqc_receipt_outbox WHERE item_code = '<产品编码>' ORDER BY created_time DESC` |

**验证步骤**：
```sql
-- 查同步状态
SELECT sync_status, last_error, created_time 
FROM esb_iqc_receipt_outbox 
WHERE item_code = '<产品编码>' 
ORDER BY created_time DESC;
-- sync_status=0 → 未同步
-- last_error 有值 → 同步失败原因
```

---

### 5. sMES 工单/生产批

| 表名 | 用途 | 关键字段 | 常用 SQL |
|------|------|---------|---------|
| `TBLOEMOBASIS` | sMES 工单主表 | MONO, MOSTATE, PRODUCTNO, MOQTY | `SELECT * FROM TBLOEMOBASIS WHERE MONO LIKE '%<工单号>%'` |
| `TBLWIPLOTBASIS` | sMES 生产批表 | BASELOTNO, MONO, LOTSTATE, ISSUESTATE, CREATEDATE | `SELECT * FROM TBLWIPLOTBASIS WHERE MONO LIKE '%<工单号>%'` |
| `TBLPRDPRODUCTPROCESS` | sMES 产品→流程关联表 | PRODUCTNO, PROCESSNO, ISSUESTATE | `SELECT * FROM TBLPRDPRODUCTPROCESS WHERE PRODUCTNO LIKE '%<产品编码>%'` |
| `TBLPRSPROCESSBASIS` | sMES 产品流程定义表 | PROCESSNO, ISSUESTATE | `SELECT * FROM TBLPRSPROCESSBASIS WHERE PROCESSNO = '<流程编号>'` |
| `Tbloemomateriallist` | sMES 发料明细表 | MONO, REQUIREQTY, ORGMATERIALQTY | `SELECT * FROM Tbloemomateriallist WHERE MONO = '<工单号>''` |

---

### 6. 生产工单/发料同步模块（U9C 侧，2026-12-08 连库实测）

> 完整链条（U9C 定义 → 入队 → ESB 轮询 → MES 快照）见排障卡 `2026-12-08_三厂小簧_sMES_工单用料状态_数量不足.md` §4。

| 表名 | 用途 | 关键字段 | 常用 SQL |
|------|------|---------|---------|
| `MO_MO` | U9C 生产工单主表 | ID, DocNo, ProductQty, DocState(2=已审核) | `SELECT DocNo, ProductQty FROM MO_MO WHERE DocNo='<工单号>'` |
| `MO_MOPickList` | 工单用料清单（**替代料关系物理落点**） | MO, ItemMaster, IsSubstitute(0=主料/1=替代料), SubstitutedItem, BOMReqQty, ActualReqQty, IssuedQty | 见下方验证步骤 |
| `ESB_IssueWoItem_Queue` | **发扣料同步队列**（仓库发料后入队，ESB 每 7s 轮询） | wo_no, item_no, qty, lot_no, sync_status(0=待推/1=成功), sync_msg, create_time, sync_time | 见下方验证步骤 |
| `esb_mes_wo_create` | 工单创建同步队列 | wo_no, wo_state, esbmodifytime | `SELECT * FROM esb_mes_wo_create WHERE wo_no='<工单号>'`（esbmodifytime=NULL=同步从未执行，见卡 017） |

**验证步骤**：
```sql
-- Step 1: 该工单实发料号 + 同步状态（发料料号与 MES 清单料号是否一致）
SELECT wo_no, item_no, qty, lot_no, sync_status, sync_time, sync_msg
FROM ESB_IssueWoItem_Queue WHERE wo_no='<工单号>' ORDER BY create_time;
-- 0 行 → 仓库未发料；sync_status=0 → 卡在队列未推成功；有记录但 item_no ≠ MES 清单料号 → 发料料号不一致（排障卡 023/024/26 模式）

-- Step 2: 替代料关系是否维护（鼎捷"维护替代料"方案的落地点）
SELECT i.Code AS item_code, p.IsSubstitute, s.Code AS substituted_item_code,
       p.BOMReqQty, p.ActualReqQty, p.IssuedQty
FROM MO_MOPickList p
JOIN MO_MO m ON m.ID=p.MO
JOIN CBO_ItemMaster i ON i.ID=p.ItemMaster
LEFT JOIN CBO_ItemMaster s ON s.ID=p.SubstitutedItem
WHERE m.DocNo='<工单号>';
-- 全 IsSubstitute=0 + SubstitutedItem=NULL → 替代料未维护
-- 维护后 ESB 下次轮询会自动推进 MES TBLOEMOMATERIALLIST.SUBSTITUTEMATERIALNO

-- Step 3: MES 侧对照（--profile home）
SELECT MATERIALNO, REQUIREQTY, ORGMATERIALQTY, SUBSTITUTEMATERIALNO
FROM TBLOEMOMATERIALLIST WHERE MONO='<工单号>';
```

**同步机制（2026-12-08 钉死）**：ESB 定时任务页实测 工单新增 `Production_u9c_wo_create1` 每 10s、发扣料 `Production_U9C_issue.wo.item.process` 每 7s 轮询 → **入队+定时轮询，非即时事件**。工单停推 = U9C 侧无新事件，不是链路断。已领数量(ORGMATERIALQTY)不进清单接口（镜像表恒 0），走 MES 侧领料/上料动作。

---

## 二、快速排查流程

```
收到报错截图
      ↓
OCR 提取关键词（工单号/产品编码/错误码）
      ↓
判断模块：
├─ 扫码上料/上不了料 → 查 TBLOEMOBASIS + TBLWIPLOTBASIS
│   ↓ 0 行 → U9→sMES 同步失败 → 查 esb_iqc_receipt_outbox
│
├─ 二维码打印失败 → 查 TBLPRDPRODUCTPROCESS → TBLPRSPROCESSBASIS
│   ↓ 先查 TBLPRDPRODUCTPROCESS 拿到流程编号，再查 TBLPRSPROCESSBASIS
│   ↓ 产品编码不能直接查 TBLPRSPROCESSBASIS
│
├─ 申购/采购相关 → 查 PR_PR + PR_ReqPlan
│   ↓ 查 ModifiedBy 确认操作人
│
├─ 付款申请相关 → 查 AP_APApplyHead
│   ↓ 查 CreatedBy 确认创建人
│
└─ 采购订单相关 → 查 PM_PurchaseOrder
    ↓ 查 ModifiedBy 确认修改人
```

---

## 三、人事归属（按需补充）

| 用户 | 所属模块 | 备注 |
|------|---------|------|
| 郑少青 | 申购模块 | 最近修改: 2026-08-06 (PR_PR) |
| 黄顺吉 | 申购模块 | 最近修改: 2026-09-04 (PR_PR) |
| 管理员 | 系统账号 | 通常不直接操作，可能是流程审批 |

> ⚠️ 人事信息可能变动，以实际查询结果为准。

---

## 四、更新日志

| 日期 | 更新内容 | 来源 |
|------|---------|------|
| 2026-12-08 | 新增模块 6「生产工单/发料同步」：MO_MO / MO_MOPickList（替代料落点）/ ESB_IssueWoItem_Queue（发扣料队列）/ esb_mes_wo_create；钉死"入队+定时轮询"同步机制与三步验证 SQL | 排障卡 26 连库实测（home + u9c 双库 + ESB 监控中心） |
| 2026-09-25 | 初版建立，覆盖申购/付款/采购订单/ESB/sMES 五大模块 | 实战排查积累 |

---

*本文件与 ops-knowledge/ 下的排障卡配套使用。新模块遇到时，先查本文件，如无则新增并更新。*
