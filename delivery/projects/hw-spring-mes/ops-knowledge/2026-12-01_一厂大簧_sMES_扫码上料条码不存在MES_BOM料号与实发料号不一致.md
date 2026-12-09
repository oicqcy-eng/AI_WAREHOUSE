# 排障卡 024 — 一厂大簧 · 扫码上料「当前条码不存在MES中」— U9C已发料但BOM料号与实发料号不一致

> **系统**：sMES / U9C 集成 ｜ **厂区**：一厂大簧 ｜ **功能**：手机 APP 物料管理 → 扫码上料
> **首次记录**：2026-12-01
> **关联工单**：MO1012611270114
> **关联人**：杨华光

---

## 一、症状

- 报错文字：「当前条码不存在MES中，确认是否已发料或已同步发料信息！」
- 场景：手机 APP 物料管理模块，扫码上料校验失败
- 界面显示：对应物料 **已发 0 / 状态 缺料**
- 关键矛盾点：**U9C 侧有发料记录（且已同步至 sMES），但 sMES 报工仍提示条码不存在**

---

## 二、排查思路（固定路径）

### Step 1：确认工单本体已在 sMES

```sql
-- profile=home
SELECT MONO, MOSTATE, PRODUCTNO FROM TBLOEMOBASIS WHERE MONO='<工单号>';
-- ✅ 有记录 → 工单已同步，跳到 Step 2
-- ❌ 0 行 → 参考排障卡 #002 / #003（U9→sMES 工单未同步）
```

### Step 2：查 sMES 材料清单（BOM 侧期望料号）

```sql
SELECT MATERIALNO, REQUIREQTY, ORGMATERIALQTY
FROM Tbloemomateriallist WHERE ltrim(rtrim(MONO))='<工单号>';
```

记录返回的 `MATERIALNO`（记为 **料号A**），以及 `ORGMATERIALQTY`（是否为 0）。

### Step 3：查 sMES 发料现况（ESB 实际到达的料号）

```sql
-- profile=home
SELECT MATERIALNO, MATERIALLOTNO, QTY, STATE
FROM TBLOEMOMATERIALINBASIS_ERP
WHERE ltrim(rtrim(MONO))='<工单号>';
```

记录该表中的 `MATERIALNO`（记为 **料号B**）。

### ⭐ 关键比对（判断根因类型）

| 情况 | 料号A vs 料号B | 含义 |
|------|--------------|------|
| A = B，ORGMATERIALQTY=0 | 料号一致 | 见排障卡 #010（车间未上料）或 #021（配置限制） |
| A ≠ B，ORGMATERIALQTY=0 | **料号不一致** | ← **本案根因**，跳至 Step 4 |
| A ≠ B，ORGMATERIALQTY>0 | 料号不一致但有部分匹配 | 可能部分条码已入条码主表，部分未入；继续 Step 4 验证 |

### Step 4：查「发料条码 ↔ 工单用料清单」匹配状态（真正的卡控证据）⭐

> ⛔ **本步 2026-12-02 已纠正**：原写法用 `tblWIPBarCode` 验证发料条码，**该表不是原材料发料条码表**——
> 全库 `BarCodeNo LIKE 'Y1%'` 实测 **0 行**，连已成功上料的 MO1012611080003 的 4 张 Y 条码也不在其中。
> 照原写法查必然得 0 行，会误判成「条码从未进入条码主表」。**不得再用该表做发料条码验证。**

```sql
-- profile=home
-- 4a. 事件队列：发料事件是否已进入 MES、匹配到什么状态
SELECT EventID, Barcode, MONO, MATERIALNO, SUBSTITUTE_MATERIALNO, MATERIALLOTNO,
       IssueQty, MatchState, CreateTime
FROM CUS_ESBIssueV2Event
WHERE ltrim(rtrim(MONO))='<工单号>' ORDER BY CreateTime;

-- 4b. 匹配落链结果：条码是否已绑定到工单用料清单
SELECT Barcode, MONO, MATERIALNO, SUBSTITUTE_MATERIALNO, MATERIALLOTNO,
       IssueQty, SourceDocNo, MatchState, CreateTime
FROM CUS_ESBIssueBarcodeLink
WHERE ltrim(rtrim(MONO))='<工单号>' ORDER BY Barcode;
```

| 结果 | 含义 |
|------|------|
| `MatchState='已匹配'` 且落链表有行 | 条码已绑定工单，卡控已通过 → 转查 `TBLWIPEQPMATERIALSTATE`（是否未上料） |
| `MatchState='待匹配'` / 落链表 0 行 | **条码未被匹配到用料清单** ← 料号错配的直接证据（本案） |
| `MatchState='已保留'` | 事件已入但保留待处理，需看是否后续转匹配 |

> ⚠️ **三个状态必须分开读**：`已匹配`（条码绑定成功）≠ `已上料`（`TBLWIPEQPMATERIALSTATE` 有行）≠ `已发料`（U9C 领料单已过账）。
> 全库实测（12-02）：`已匹配` 的 105 个工单中 26 个仍未上料 —— 匹配成功不代表车间已上料。

### Step 5：确认 U9C 发料权威凭证（生产领料单）⭐ 12-02 新增

`ESB_IssueWoItem_Queue` 只是同步队列，**发料的权威凭证是生产领料单**（参见排障卡 015：表名不是 `MO_IssueDoc` 通用发料单那套口径，行表用 `MO_IssueDocLine`）：

```sql
-- profile=u9c
SELECT im.Code AS 实发料号, im.Name AS 材料名称, im.SPECS AS 规格,
       l.IssueQty AS 发料数量, l.IssuedQty AS 已过账数量, l.SubstituteQty AS 替代数量,
       l.LotNo AS 批次, d.DocNo AS 领料单号, d.CreatedOn AS 发料时间
FROM MO_IssueDocLine l
JOIN MO_IssueDoc d ON d.ID = l.IssueDoc
JOIN CBO_ItemMaster im ON im.ID = l.Item
JOIN MO_MO m ON m.ID = l.MO
WHERE m.DocNo = '<工单号>' ORDER BY d.CreatedOn;
```

- `IssuedQty = IssueQty` → 领料已过账，**不是未发料**
- **`SubstituteQty = 0` 而实发料号 ≠ BOM 组件料号 → 发料时手工选了另一牌号，未走替代料流程**（本案关键判据）

### Step 5b：查 U9C 产品 BOM 组件（判断错配源头在 ERP 还是在仓库）⭐ 12-02 新增

```sql
-- profile=u9c
SELECT bm.ID AS bom_id, bm.BOMVersionCode AS 版本, bm.IsEffective AS 是否有效, bm.Status AS 状态,
       im_c.Code AS 组件料号, im_c.Name AS 组件名称, im_c.SPECS AS 规格
FROM CBO_BOMMaster bm
JOIN CBO_ItemMaster im_p ON im_p.ID = bm.ItemMaster
JOIN CBO_BOMComponent c ON c.BOMMaster = bm.ID
JOIN CBO_ItemMaster im_c ON im_c.ID = c.ItemMaster
WHERE im_p.Code = '<产品编码>' ORDER BY bm.CreatedOn DESC, im_c.Code;
```

> 若 **U9C BOM 组件 = 料号A 而实发 = 料号B** → 错配源头在 **U9C 发料环节**（仓库/计划手工选料），不在 MES 同步侧。
> 若 **U9C BOM 组件 = 料号B** → ERP BOM 已更新、MES 清单是旧快照，走重同步。

### Step 6：结论与处理方向

**料号不一致时的两种业务情形**（需先向工艺部/仓库确认，不可自行判断）：

| 情形 | 判断依据 | 处理方式 |
|------|---------|---------|
| 产品 BOM 定义错误（旧料号未替换为新料号） | 工艺部确认真实用料为新料号 | ① 更新产品基础资料/BOM ② 删该工单材料清单后重同步 |
| 仓库发错料（误选其他料号） | 工艺部确认 BOM 料号为正确用料 | ① 仓库在 U9C 撤料 ② 按 BOM 正确料号重新发料 |

---

## 三、结论模板

```
【报错】当前条码不存在MES中，确认是否已发料或已同步发料信息！
【现象】U9C 发料队列有 N 条记录（sync_status=1），sMES TBLOEMOMATERIALINBASIS_ERP 有 N 条同步记录（STATE=1），
        但 Tbloemomateriallist.MATERIALNO ≠ TBLOEMOMATERIALINBASIS_ERP.MATERIALNO
【根因】发料料号与工单用料清单不一致，条码未匹配到工单清单（CUS_ESBIssueV2Event 停'待匹配'、CUS_ESBIssueBarcodeLink 0 行）
【建议】联系工艺部确认产品用料料号 → 决定是改 BOM 还是撤料重发
```

---

## 四、已排除项

- ❌ 不是 U9C 未发料（ESB_IssueWoItem_Queue 有记录）
- ❌ 不是 ESB 同步失败（sync_status=1，TBLOEMOMATERIALINBASIS_ERP 有记录）
- ❌ 不是批次号格式异常（MATERIALLOTNO 为正常批次号格式）
- ❌ 不是车间未上料的锅（TBLWIPEQPMATERIALSTATE 0 行是拦截的结果，非原因）
- ❌ 不是条码打印问题（条码由 U9C 正确生成）
- ❌ 不是同步时差（发料日期即为今日，ESB 已完成同步）

---

## 五、12-02 复核补录（同工单二次报错，连库复测 + 本卡两处纠正）

> 2026-12-02 杨华光在同一工单 MO1012611270114 上再次扫码上料（生产批 -001，进站 3000，条码 Y1012611270052），
> 报错文案与 12-01 完全相同。**库里状态自 12-01 起无任何变化**，属同一问题重复暴露，不是新故障。

### 5.1 12-02 连库实测数据（比 12-01 更完整）

| 环节 | 表 | 实测 |
|------|----|------|
| 工单本体 | `TBLOEMOBASIS` | 1 行：MOSTATE=3，PRODUCTNO=21101-013952，MOQTY=3000，FACTORYNO=101（一厂大簧） |
| 生产批 | `TBLWIPLOTBASIS` | 1 行：MO1012611270114-001，LOTSTATE=1 |
| 用料清单 | `Tbloemomateriallist` / `TBLOEMOMATERIALLIST_ERP` | MATERIALNO=**11314-000014**（SAE9254淬 13.0），STDQTY=2.55，REQUIREQTY=8500，ORGMATERIALQTY=**0**，OPNO=LOTCREATE；2.55×3000=**7650** 与界面「本次应耗 7649.9」吻合 |
| U9C 领料单 | `MO_IssueDoc`+`MO_IssueDocLine` | 领料单 **LL1012612010043**（12-01 13:17），4 行 **11321-000027**（B55SiCr-S淬 13.0），批次 U2611199，2040/2044/2048/2052 合计 **8184 kg**，IssuedQty=IssueQty，**SubstituteQty=0** |
| ESB 队列 | `ESB_IssueWoItem_Queue` | 4 行 sync_status=1，条码 Y1012611270021/0027/**0052**/0772（扫的 0052 确为本工单发料条码） |
| sMES 发料现况 | `TBLOEMOMATERIALINBASIS_ERP` | 4 行 11321-000027 / U2611199 / STATE=1（MTI612013233~235、237） |
| **匹配状态** | `CUS_ESBIssueV2Event` / `CUS_ESBIssueBarcodeLink` | 事件 4 行 **MatchState='待匹配'**（12-01 13:15 入队，至 12-02 未变）；落链表 **0 行** |
| 上料现况 | `TBLWIPEQPMATERIALSTATE` | **0 行** |
| U9C 产品 BOM | `CBO_BOMMaster`/`CBO_BOMComponent` | 21101-013952 的 4 个 BOM（版本 A01，IsEffective=true，Status=2）组件**全部是 11314-000014** |

### 5.2 同产品横向对照法（⭐ 本卡新增的定位利器，比单工单排查快得多）

产品 21101-013952 共 5 张工单，料号一致性一目了然：

| 工单 | 开立日 | 清单料号 | U9C 实发料号 | 结果 |
|------|--------|---------|-------------|------|
| MO1012608210061 | 08-24 | 11314-000014 | 11314-000014 | ✅ |
| MO1012609240077 | 09-24 | 11314-000014 | 11314-000014 | ✅ |
| MO1012610230095 | 10-23 | **11321-000027** | 11321-000027 | ✅ |
| MO1012611080003 | 11-08 | **11321-000027** | 11321-000027 | ✅ 条码已匹配 + 已上料 InputQty 6255 |
| **MO1012611270114** | **11-27** | **11314-000014** | **11321-000027** | ❌ 唯一错配 |

```sql
-- profile=home  同产品工单清单料号一览（先跑这条，错配一眼可见）
SELECT b.MONO, b.PRODUCTNO, b.MOQTY, b.CreateDate,
       a.MATERIALNO AS 清单料号, a.REQUIREQTY, a.ORGMATERIALQTY
FROM Tbloemomateriallist a
JOIN TBLOEMOBASIS b ON ltrim(rtrim(a.MONO))=ltrim(rtrim(b.MONO))
WHERE b.PRODUCTNO='<产品编码>' ORDER BY b.CreateDate DESC;
```

> **判读要点**：若同产品**较新**工单清单料号与**较旧**工单不同，且实发一直跟清单一致，说明料号切换过；
> 若出现「清单料号回到旧值、实发仍是新值」（本案），指向 **ERP 侧 BOM/工单用料未更新到位**，需工艺部确认哪一个是当前正确用料。

### 5.3 全库相关性统计（用于判断"个案 vs 体系"）

```sql
-- profile=home  料号错配与上料失败的相关性
SELECT x.hit, CASE WHEN s.MONo IS NOT NULL THEN '已上料' ELSE '未上料' END AS 上料,
       COUNT(DISTINCT x.MONO) AS mo_cnt
FROM (SELECT DISTINCT e.MONO,
        CASE WHEN EXISTS(SELECT 1 FROM Tbloemomateriallist l
                         WHERE ltrim(rtrim(l.MONO))=ltrim(rtrim(e.MONO))
                           AND l.MATERIALNO=e.MATERIALNO)
             THEN '清单含实发料号' ELSE '清单不含实发料号' END AS hit
      FROM CUS_ESBIssueV2Event e) x
LEFT JOIN (SELECT DISTINCT ltrim(rtrim(MONo)) AS MONo FROM TBLWIPEQPMATERIALSTATE) s
       ON s.MONo = ltrim(rtrim(x.MONO))
GROUP BY x.hit, CASE WHEN s.MONo IS NOT NULL THEN '已上料' ELSE '未上料' END;
```

12-02 实测：清单含实发料号 → 已上料 212 / 未上料 111；清单不含实发料号 → 已上料 **1** / 未上料 **26**。
**结论：料号错配与上料失败高度相关，但不是唯一原因**（111 个料号一致的工单也没上料，属未上料/未排产等其他原因）。

匹配状态全库分布（12-02）：`待匹配` 1513 行 / 251 工单，`已保留` 105 / 91，`已匹配` 596 / 105。
`待匹配` 中 998 行已超过 7 天 → **积压长期存在，不是同步时差**。

### 5.4 本卡两处纠正（⚠2026-12-02）

| 12-01 原写法 | 纠正 |
|---|---|
| Step 4 用 `tblWIPBarCode` 验证发料条码 | ❌ **该表不含原材料 Y 开头发料条码**（全库 `BarCodeNo LIKE 'Y1%'` = 0 行，连成功上料工单的条码也不在）。照原写法必得 0 行 → 会得出「条码从未进入条码主表」的假结论。正确表：`CUS_ESBIssueV2Event` + `CUS_ESBIssueBarcodeLink` |
| U9C 侧仅查 `ESB_IssueWoItem_Queue` | 补 **`MO_IssueDoc`+`MO_IssueDocLine`（生产领料单）** 为发料权威凭证，可看 IssueQty/IssuedQty/**SubstituteQty**；并补 `CBO_BOMMaster`+`CBO_BOMComponent` 判断错配源头 |

> ⚠ 若鼎捷或厂区同事此前按 12-01 版 Step 4 用 `tblWIPBarCode` 排查过同类问题，其「条码未入主表」的结论需重新核实。

### 5.5 12-02 诊断结论

- **不是**未发料（领料单 LL1012612010043 已过账，IssuedQty=IssueQty）
- **不是**ESB 未同步（sync_status=1，发料现况 STATE=1）
- **不是**批次号格式异常（U2611199 标准格式）
- **根因（事实层）**：工单用料清单要 11314-000014，实发 11321-000027，条码停在 `待匹配`、落链表 0 行 → 扫码校验找不到该条码与工单清单的绑定 → 「当前条码不存在MES中」，界面已发 0/缺料，上料记录 0 行
- **判断层（须业务确认）**：U9C 自身 BOM 组件也是 11314-000014 且 `SubstituteQty=0`，说明发料时手工选了另一牌号、未走替代料流程；结合 10-23 起该实发料号已连续用于同产品，**高度可能是产品已换料而 ERP BOM 未更新** —— 属工艺部判断范围，AI 不代判

---

## 六、相关资产

- 同类卡：#023（同类型，料号差异较小案例）；#009 U9C 未发料；#010 有发料清单但无发料现况；#021 配置限制；#015 领料单表名纠正
- SOP 参考：`ops-knowledge/快速判定规则.md` SOP 9.2「当前条码不存在MES中 = 发料料号与产品 BOM 不一致」
- 核心表：`Tbloemomateriallist` / `TBLOEMOMATERIALLIST_ERP`（清单期望）、`TBLOEMOMATERIALINBASIS_ERP`（发料现况实到）、**`CUS_ESBIssueV2Event` / `CUS_ESBIssueBarcodeLink`（条码↔清单匹配卡控，直接证据）**、`TBLWIPEQPMATERIALSTATE`（上料现况）、`MO_IssueDoc`/`MO_IssueDocLine`（U9C 领料单权威凭证）、`CBO_BOMMaster`/`CBO_BOMComponent`（U9C 产品 BOM）
- ⛔ 勿再用：`tblWIPBarCode`（不含原材料发料条码，见 5.4）
- 跟踪任务：`T-e046531c42`（worklog 任务池「一厂大簧-物料管控-产品21101-013952用料料号与实发料号长期错配（ERP BOM未随换料更新）」，P2/待启动）；关联日志 `L-e7e980c40b`

---

*归档时间：2026-12-01 | 复核补录：2026-12-02（同工单二次报错，连库复测 + 两处纠正）| 来源：troubleshoot-mes 诊断 MO1012611270114*
