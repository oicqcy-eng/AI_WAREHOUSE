# U9C 委外单据口径（连库实测）

> **系统**：U9C ERP `HWAWAYU9CDB`（`--profile u9c`，192.168.200.16）｜ **实测日期**：2026-12-02
> **触发**：2026-12-01 一厂大簧委外流程会议（用户口述：物流部门在 U9C 创建委外订单、仓库做委外收货单入库、半成品再发产线时做生产领料单）后做交叉验证
> **定位**：跨厂区共用资产。回答「华纬的委外在 U9C 里到底走哪几张单据、走不走工序委外」。**取数以实测为准，手册口径仅作参考**（手册为河南华纬组织间协同场景，与厂区内部委外不同）。

---

## 一、一句话结论

**华纬的委外在 U9C 走「采购侧委外」，不走「生产侧工序委外」。** 委外身份落在**采购侧两张单据**上：委外订单 = **全程委外订单（PO14，3,442 张）**，委外回货 = **全程委外收货（RCV11，12,040 张）**。生产订单类型里**没有委外类型**，U9C 的「工序委外发料单 / 工序外协收货 / 工序外协订单」类型**全库 0 张单据** —— 即 U9C 不启用工序级委外，只做**整程（全程）委外**。

## 二、委外收货单据类型与用量（`PM_Receivement` + `PM_RcvDocType`/`_Trl`）

| 收货类型 | Code | 单据数 | 最近一张 | 在用 |
|---|---|---:|---|:--:|
| **全程委外收货** | RCV11 | **12,040** | 2026-12-02 | ✅ 主力 |
| 过检委外收货 | RCV13 | 57 | 2026-11-30 | ✅ |
| 全程委外退货[默认] | RCV25 | 50 | 2026-11-26 | ✅ |
| 工序外协收货[默认] | RCV09 | **0** | — | ❌ 类型存在但从未开单 |
| 工序外协补货收货[默认] | RCV10 | **0** | — | ❌ |
| 全程委外补货收货 / [默认] | RCV12 | 0 | — | ❌ |
| 标准收货[默认] / MES过检收货 / VMI 系列 | RCV01/05/07/08 | 0 | — | ❌（华纬不走这些类型） |

**组织分布**：Org `101`（华纬科技股份有限公司）= 全程委外收货 11,987 / 过检 57 / 退货 48；Org `102` = 53 / 2（102 的委外收货 2026-03-19 之后停止）。

## 三、委外收货入库去向（`PM_RcvLine.Wh` → `CBO_Wh`/`CBO_Wh_Trl`）

Org 101「全程委外收货」，2026-09-01 之后：

| 仓库 | 编码 | 行数 |
|---|---|---:|
| 销售三方仓-华纬 | 1012600 | 4,460 |
| **委外加工仓-华纬** | **1012500** | 2,338 |
| **成品仓-一厂** | 1012101 | 859 |
| **半成品仓-一厂** | 1012001 | 44 |
| 钢丝仓-二厂 | 1011102 | 9 |
| 半成品仓-三厂 | 1012003 | 2 |

→ 委外回厂既入委外加工仓（货权在供应商侧）、也直接入一厂成品仓/半成品仓。**半成品回厂量小但非零。**

## 四、委外收货**不关联生产订单**，且多数也不回写采购订单行（关键卡控事实）

Org 101 全程委外收货共 43,266 行：

| 判据 | 实测 | 含义 |
|---|---|---|
| `PM_RcvLine.MONo` 有值 | **0 行** | 委外收货**完全不挂生产订单** |
| `PM_RcvLine.IsAllotTOMo` | **全部 false**（无例外） | 不做「收货分配到工单」 |
| `PM_Receivement.IsMatchPO` | **全部 false** | 收货不走「匹配采购订单」流程 |
| `PM_RcvLine.POLot`（PO 行引用） | **有值 7,039 行 / NULL 36,227 行（≈16%）** | 仅约 16% 的行带采购订单行引用 |

**含义**：
- U9C 委外收货是「独立入库」，**不核销、不回写到任何生产订单**；
- 与采购订单的关联也**不是强制卡控**（`IsMatchPO=false`，仅 16% 行带 `POLot`）—— 即实务上委外收货多数不挂在委外订单行上；
- 委外「发出数量」在 U9C 侧**没有对应单据**（工序委外发料单 0 张）；
- 若 MES 要记录委外发出/回货追溯链，**对接点在采购收货侧（RCV11），不在生产入库侧**，且发出侧只能自建。

## 五、委外订单（采购订单）类型与创建人（`PM_PurchaseOrder.DocumentType`）

### 5.1 类型用量（全组织）

| 类型 | 类型码 | 单据数 | 最近 | 在用 |
|---|---|---:|---|:--:|
| **全程委外订单** | **PO14** | **3,442**（101=3,430 / 102=10 / 104=2） | 2026-12-02 | ✅ **委外订单主力** |
| 外协服务采购（采购部） | 101PO301 | 2,373 | 2026-12-02 | ✅ 加工费/服务类 |
| 外协服务采购（采购部） | 102PO301 / PO301(117) / 其余 | 2,261 / 412 / … | 2026-12-02 | ✅ 各组织各自一套类型 |
| 外协服务采购（外联部） | 101PO302 | 512 | 2026-12-02 | ✅ |
| **工序外协订单**[默认] | **PO12** | **0** | — | ❌ 未启用 |
| **全程委外补货订单**[默认] | **PO15** | **0** | — | ❌ 未启用 |
| 外协服务采购-大簧事业部 / 稳定杆事业部 / 外联采购 | PO20/PO24/PO21/PO23 | **0** | — | ❌ 类型存在未启用 |

单号形态：`PO11012612020001`（PO1 + 组织 101 + 日期 261202 + 序号）。

### 5.2 创建人 → 部门证据链（跨系统对照，判读「谁在创建」）

U9C `CreatedBy` 存**姓名字符串**，与 sMES `TBLUSRUSERBASIS.USERNAME` 对照；因 sMES 现行部门编码 `10118*` 不在部门字典里，改用 **2026-08-15 主数据快照中的旧部门编码**解码（同一批人）：

| 单据 | 主要创建人 | 08-15 旧部门编码 | 旧编码字典名 | 判读 |
|---|---|---|---|---|
| **全程委外订单 PO14** | 王萍 820 / 周译 538 / 徐会 347 / 任迁敏 268 / 周秀红 213 / 朱奇高 195 / 王莉 175 / **赵利霞 27** | `101060201` | **供应链中心-计划物流部（弹簧）-物流成员** | ✅ **物流编制创建委外订单** |
| 外协服务采购（采购部） | 吴孟炬 1,122 / 鲁秀娟 893 | `1011601`（现 `101160202/203`） | 采购中心-采购部（已停用） | 采购编制 |
| 外协服务采购（外联部） | 赵泉 485 | `10106` | 供应链中心 | 外联/供应链编制 |
| **全程委外收货 RCV11** | 王坤 7,919 / 李雪H仓库 542 / **金春花 423** / 郑忠献 327 / 赵悦颖 296 / 张新建 292 / 杜海燕 139 / 蔡建萍 76 | `101030105` / `1060302` | **财务中心-财务部-仓库** / 财务部-仓库组 | ✅ **仓库编制创建委外收货单** |

> 关键人：`HW0810 蒋佳藤` 08-15 旧部门 `101030105` = 仓库；`HW0139 赵利霞` 旧部门 `101060201` = 计划物流部（弹簧）-物流成员。
> **时效性**：2026-11 至今仍在开「全程委外订单」的是 王萍(37)/周译(32)/朱奇高(13)/徐会(13)/王蜜(9)/周秀红(9)/郦艺嘉(8)…；**赵利霞本人最后一次开单是 2025-02-27（累计 27 张）** —— 即「物流部门在 U9C 建委外订单」是**部门口径**（计划物流部·物流成员编制的一群人在开），不等于赵利霞本人在开。写方案/定职责时按部门写，别按某一个人写。
> ⚠️ 该判读依赖「同一人旧编码 → 字典名」映射，属**跨系统推断**，不是当前字典直接解码（现行 `10118*` 段字典缺失）。引用时须注明。

## 六、发料侧单据类型用量（`MO_IssueDoc` × `MO_IssueDocType`）

| 发料类型 | Code | 单据数 | 最近 |
|---|---|---:|---|
| **生产领料单** | 1 | **67,092** | 2026-12-02 |
| **返工生产领料单** | 5 | 3,929 | 2026-12-02 |
| 标准生产跨组织发料单 | 4 | 1,889 | 2026-12-02 |
| **工序委外发料单** | **10** | **0** | — |
| 倒扣发料单 / 跨组织发料单 / 其余 | 11/12/13/2/3/6-9/14-16/56-59 | 0 | — |

另 `PM_IssueDoc`（采购发料）：`非成套领料单` Code 0 = 2,683 张（2026-12-02 仍在用）；`成套` 0 张。

> ⚠️ 排障卡 015 的教训仍适用：**生产订单领料的权威凭证是「生产领料单」业务口径**，`MO_IssueDoc` 只是通用发料单主表；本表给出的是**类型码级别**的用量分布，不改变排障卡 015 的结论。

## 七、受托生产订单不在华纬主体（`MO_MODocType`）

「受托生产订单」(6) 2,789 / 「样件受托生产订单」(8) 199 / 「期初受托生产订单」(MO02) 69，**全部在 Org `106`（无锡华纬弹簧有限公司）**；华纬主体 101 **无**受托生产订单。

→ 手册《U9C用户手册-模块地图与分析.md》里「华纬 ⇄ 河南华纬」双向委外票流（委外 PO + 委外发料 + 委外收货核销 / 受托加工销售订单 + 协同抛单）是**组织间协同**模式，**不适用于厂区内部委外**。厂区内部现行口径 = 外协服务采购 PO + 全程委外收货 RCV11 + 生产领料单，比手册链路简单得多。

华纬主体生产订单类型分布（对照用）：批量 43,576 / 样件 16,595 / 返工 7,552 / 批量自制 3,695 / 受托 0 / 样件自制 2,363 / 标准 333 —— **无委外专用类型**。

## 八、sMES 侧对应现状

- 委外供应商主数据表存在但**空**：`TBLENTSUBCONTRACTOR` / `TBLENTSUBCONTRACTORCONT` / `TBLENTSUBCONTRACTORVALUATION` 均 **0 行**。
- 无委外作业站：`TBLOPBASIS` 中 `OPNAME LIKE '%委外%' OR '%外协%'` → **0 行**。
- 无委外发/回货单表：`sys.tables` 中 `%SHIP%`/`%RECEIV%`/`CUS_*` 扫描未见委外单据表（发料侧 `CUS_ESBIssueV2Event`/`CUS_ESBIssueBarcodeLink` 是工单发料条码卡控，非委外）。

→ **MES 侧委外功能尚未落地**，与「方案二：MES 自建委外发货单/回货单，委外工序免报工」仍处待实施状态一致。

## 九、可复用取数 SQL（只读）

```sql
-- 1) 委外收货类型用量与时间窗
SELECT t.Name AS rcv_type, d.Code, COUNT(r.ID) AS docs, MAX(r.CreatedOn) AS last_on
FROM PM_RcvDocType d JOIN PM_RcvDocType_Trl t ON t.ID=d.ID
LEFT JOIN PM_Receivement r ON r.RcvDocType=d.ID
GROUP BY t.Name, d.Code ORDER BY docs DESC;

-- 2) 委外收货入库去向（按仓库）
SELECT w.Code AS wh_code, wt.Name AS wh_name, COUNT(*) AS lines
FROM PM_RcvLine l
JOIN PM_Receivement r ON r.ID=l.Receivement
JOIN PM_RcvDocType d ON d.ID=r.RcvDocType JOIN PM_RcvDocType_Trl t ON t.ID=d.ID
JOIN Base_Organization o ON o.ID=r.Org
JOIN CBO_Wh w ON w.ID=l.Wh LEFT JOIN CBO_Wh_Trl wt ON wt.ID=w.ID
WHERE o.Code='101' AND t.Name=N'全程委外收货' AND r.CreatedOn >= '2026-09-01'
GROUP BY w.Code, wt.Name ORDER BY lines DESC;

-- 3) 委外收货是否关联生产订单（两套账风险判据）
SELECT l.IsAllotTOMo, COUNT(*) AS lines
FROM PM_RcvLine l
JOIN PM_Receivement r ON r.ID=l.Receivement
JOIN PM_RcvDocType d ON d.ID=r.RcvDocType JOIN PM_RcvDocType_Trl t ON t.ID=d.ID
JOIN Base_Organization o ON o.ID=r.Org
WHERE o.Code='101' AND t.Name=N'全程委外收货' GROUP BY l.IsAllotTOMo;

-- 4) 委外订单类型与创建人
SELECT t.Name AS po_type, p.CreatedBy, COUNT(*) AS cnt, MAX(p.CreatedOn) AS last_on
FROM PM_PurchaseOrder p
JOIN PM_PODocType d ON d.ID=p.DocumentType JOIN PM_PODocType_Trl t ON t.ID=d.ID
JOIN Base_Organization o ON o.ID=p.Org
WHERE o.Code='101' GROUP BY t.Name, p.CreatedBy HAVING t.Name LIKE N'%外协%'
ORDER BY t.Name, cnt DESC;
```

**列名坑（实测踩到）**：`PM_PurchaseOrder` 的类型列是 `DocumentType`（不是 `DocType`）；收货表名是 `PM_Receivement`（不是 `PM_Receivable`）；`PM_Receivement` 的日期列是 `CreatedOn`（不是 `Create_date`）；`_Trl` 表只有 `ID/Name/Description/SysMLFlag/DescFlexField_CombineName`，**没有 `Part` 列**（不能按语言过滤，会出现同名多行，聚合用 `MIN(t.Name)` 或 `GROUP BY`）；`Base_User` 与 `PM_Receivement.CreatedBy` 直接 JOIN 会报 `nvarchar→bigint` 转换错误（CreatedBy 存的就是**姓名字符串**）。

## 十、委外虚拟仓 + 按外协厂命名库位（2026-12-07 实测补充）

**建模规律**：华纬用「**一个逻辑虚拟仓 + 每外协厂一个库位**」挂账「已发给外协厂加工、货权仍在本公司」的材料。这是 ERP 处理**钢厂/上游直发外协厂**（实物不经本公司实体仓）的通用做法，可复用为「委外在途库存」取数抓手。

`CBO_Wh` `1012500` = **委外加工仓-华纬**，其下 `CBO_Bin` 30+ 个库位**直接以外协厂命名**（实测节选）：

| 库位编码 | 库位名 | | 库位编码 | 库位名 |
|---|---|---|---|---|
| `P101027` | **金霸王弹簧** | | `P101042` | 裕荣弹簧 |
| `P101022` | 宝钢南通 | | `P101048` | 诸暨金宝弹簧 |
| `P101006` | 河南华纬 | | `P101051` | 外协库-江苏华晟 |
| `P101020` | 诸暨3A弹簧厂 | | `S101411` | 浙江万达物资 |
| `P101021` | 安徽普力森 | | `P101031` | 钱江弹簧 |

**同名库位跨仓/跨组织各有一套**（按库位名过滤必带仓库/组织条件，否则跨仓误算）：

| 仓库 | 仓名 | 金霸王库位编码 |
|---|---|---|
| `1012500` | 委外加工仓-华纬 | `P101027` |
| `1012600` | 销售三方仓-华纬 | `P101027`（另有 `Q101077` 浙江金霸王弹簧期初批量三方仓） |
| `1022500` | 委外加工仓-金晟 | `P102027` |
| `1062500` | 委外加工仓-河南 | `P106027` |

**库位级取数陷阱（实测踩到，勿再试）**：

1. `PM_RcvLine` **没有 `Bin` 列**（`sys.columns` 按 `%Bin%` 查该表返回 0 行）→ 采购收货行**只到仓库级**（`Wh`），仓库→库位的落位不落在这张表。想证明「入了某外协厂库位」不能靠收货行表。
2. 候选表 `PM_RcvLineBalanceRoute`（`InBin`/`OutBin`）全表仅 **23,452 行**，相对收货行体量**覆盖极稀疏**：按 `CreatedBy=王金敏` 过滤只命中 **12 行**（且只落 `辅料仓-三厂`），而该人在 `1012500` 有 **1,311 行**收货 → **不能用它证明库位落位**，会大面积漏判。
3. 发料侧 `PM_IssueDocLine` **有 `Bin` 列**（另有 `POLine`/`POPick`/`SourceDoc_SrcDocNo` 等源单引用列），是「发料核销某库位」的正确候选；`PM_IssueLineBalanceRoute` 全表 **0 行**（勿用）。
4. `CBO_Bin` 关键列：`Warehouse`（不是 `Wh`！按 `Wh` JOIN 会报 `Invalid column name 'Wh'`）、`Code`、`IsSingle`、`WhMan`、`MaxVolume/CurrentVolume`、`MaxWeight/CurrentWeight`、`Segment1~18`；库位名在 `CBO_Bin_Trl.Name`。
5. 期末余额候选（尚未验证哪个是现行口径）：`InvTrans_StatPeriodLineBin` 6,444,982 行 / `InvTrans_InvBalCost` 26,378 行 / `InvTrans_TransLineBin` 2,383,125 行。

```sql
-- 列出某委外虚拟仓下的「按外协厂命名」库位（复用：定位外协厂库存挂账点）
SELECT w.Code AS wh_code, wt.Name AS wh_name, b.Code AS bin_code, bt.Name AS bin_name
FROM CBO_Bin b
JOIN CBO_Wh w  ON w.ID = b.Warehouse            -- 注意：列名是 Warehouse，不是 Wh
LEFT JOIN CBO_Bin_Trl bt ON bt.ID = b.ID
LEFT JOIN CBO_Wh_Trl wt ON wt.ID = w.ID
WHERE w.Code = '1012500'
ORDER BY b.Code;

-- 同名库位在哪些仓/组织出现（防跨仓误算）
SELECT w.Code AS wh_code, wt.Name AS wh_name, b.Code AS bin_code, bt.Name AS bin_name
FROM CBO_Bin b
JOIN CBO_Wh w ON w.ID = b.Warehouse
LEFT JOIN CBO_Bin_Trl bt ON bt.ID = b.ID
LEFT JOIN CBO_Wh_Trl wt ON wt.ID = w.ID
WHERE bt.Name LIKE N'%金霸王%'
ORDER BY w.Code, b.Code;

-- 某人把采购收货入了哪些仓（仓库级，已证可用）
SELECT w.Code AS wh_code, wt.Name AS wh_name, COUNT(*) AS lines, MAX(r.CreatedOn) AS last_on
FROM PM_RcvLine l
JOIN PM_Receivement r ON r.ID = l.Receivement
JOIN Base_Organization o ON o.ID = r.Org
LEFT JOIN CBO_Wh w ON w.ID = l.Wh LEFT JOIN CBO_Wh_Trl wt ON wt.ID = w.ID
WHERE o.Code = '101' AND r.CreatedBy = N'王金敏'
GROUP BY w.Code, wt.Name ORDER BY lines DESC;
```

## 十一、发出侧口径（客户 SOP，2026-12-07 投喂）

客户《工序委外（钢厂直发金霸王）标准操作流程SOP》给出**发出侧**（原材料→外协厂）单据链，与本文件第一句结论一致（走采购侧、不走工序委外）：

| 步 | 动作 | 业务单据名 | 经办 |
|:--:|---|---|---|
| ① | 盘条采购 | 普通采购订单 | 采购（王萍） |
| ② | 钢厂直发**无实物入库** | 采购入库单（引用①） | 原材料仓管员（王金敏），收货仓=委外加工仓-金霸王库位 |
| ③ | 下达委外单 | 外协采购订单 | 物流部 |
| ④ | 委外发料 | **非成套领料单**（关联③） | 物流部（周译） |
| ⑤ | 加工完工 | 委外出库单 / 委外入库单 | 物流部 / 仓库 |

连库印证（2026-12-07）：王金敏收货 = **标准收货 RCV01 4,245 张 + 过检收货 RCV03 482 张**（最近 2026-12-07），其中入 `1012500` 共 1,311 行（RCV01 748 / RCV03 562 / RCV24 1，2025-01-09~2026-12-05）→ **入库用的是普通采购收货类型，不是委外收货类型（RCV11）**，与「入库属采购行为」口径一致。周译开 **全程委外订单 PO14 539 张**（不开 101PO301）+ **非成套领料单 399 张**；王萍开 **原材料采购 5,741 张** + PO14 829 + 101PO301 87。

**🔴 第④步「领料单关联委外订单」已结构化落库（2026-12-07 实测，可复用取数）**：`PM_IssueDocLine.Bin` 可按外协厂库位过滤 → 从 `1012500 / P101027 金霸王弹簧` 发出的领料行 **728 行**（周译 692 / 蔡齐鸣 35 / 王萍 1，最近 2026-11-23），其 `POLine` **728 行全部有值**，经 `PM_POLine`→`PM_PurchaseOrder` 解析 **全部为「全程委外订单」**，涉及 389 张委外订单。样例：`PMI1012611230001` → `PO11012611170001`。→ 「委外发出量」可从这条链直接取数，不必依赖人工备注。

⚠️ **但勿用 `PM_RcvLine.POLot` 判断「入库是否引用采购订单」**：该字段在本库**普遍不填** —— 委外虚拟仓 `1012500` 全部 16,950 收货行 POLot 100% NULL，而普通仓 `1011003 盘条仓-三厂` 64,828 行同样 100% NULL。POLot 有值只出现在部分委外收货（全库 43,266 行中 7,039 行有值）。→ **POLot 不是「断点」判据**；入库→采购订单的关联路径需另找（`PM_ASN*` / `PM_VerificationLine` / RCV26 内抛 / 单据跟踪报表）。

⚠️ **发料侧表名注意**：客户所说「非成套领料单」属 `PM_IssueDoc`/`PM_IssueDocLine`（Code 0，总量见第六节 12-02 口径 2,683 张；12-07 按人抽样：周译 399 / 边佳威 248 / 朱奇高 203 / 李苗英 129 / 胡卫静 81…），**不是** `MO_IssueDoc`（生产领料单 67,092 张）。MES 工单上料卡控吃的是生产领料单口径（排障卡 015）→ 委外发出侧发料**不进 MES 上料链路**。

⚠️ SOP 附注自称「人名与外协厂名…正式下发前请各部门据实校核确认」→ 投喂时该文件可能尚未正式下发（docProps 最后修订 2026-11-21，无版本号/生效日期）。引用时注明版本不确定。

## 十三、关联

- 项目侧结论：`delivery/projects/hw-spring-mes/input/yi_chang_da_huang/meeting-minutes/2026-12-01_一厂大簧委外流程会议结论.md`（K-022 / F-073）
- 方案沿革：K-007（10-28 两方案）→ K-008（11-05 选方案二）→ 11-25 专题会 → 12-01 分工定版
- `U9C-ESB对接场景清单.md`（#2 采购入库含委外采购 / #4 退料入库含委外发料退料 / #5 委外发料 / #6 工单发料）
- `U9C用户手册-模块地图与分析.md`（手册口径的河南华纬组织间委外链路，勿与厂区内部混用）
- 排障卡 015（生产领料单表名）
