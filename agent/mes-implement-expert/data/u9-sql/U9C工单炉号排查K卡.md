# U9C 工单炉号排查 K 卡

> **系统**：U9C ERP（用友）｜ **连接**：`192.168.200.16/HWAWAYU9CDB`（`--profile u9c`）
> **关联系统**：sMES（鼎捷）— 只读展示，不维护此字段
> **建立日期**：2026-11-18
> **最后更新**：2026-11-18（连库实测确认 sMES 落点映射）
> **来源**：客户投喂 ESB 工单同步 SQL + 图表定性（"MES 是透传，不是维护"）+ 连库验证

---

## 核心结论

| 项目 | 说明 |
|------|------|
| 炉号数据来源 | `MO_MO.DescFlexField_PrivateDescSeg1`（U9C 弹性字段） |
| **sMES 落点** | **`TBLOEMOBASIS.USER_DEFINED10`**（ESB 同步写入，非其他 USER_DEFINED 列） |
| 传递方式 | 下工单时随 `esb_mes_wo_create` 队列同步至 sMES |
| MES 角色 | 只读展示，不可维护 |
| 源头未维护的结果 | 标签炉号位置空白 |
| 排查方向 | **直接去 U9C 查对应工单的 `DescFlexField_PrivateDescSeg1` 是否为空/null** |

> ⚠️ **不要试图在 sMES 里找原因** — 标签显示空白 = U9C 源头没填

### 字段映射（2026-11-18 连库实测确认）

| 系统 | 表 | 字段 | 说明 |
|------|-----|------|------|
| U9C | `MO_MO` | `DescFlexField_PrivateDescSeg1` | **炉号** |
| U9C | `MO_MO` | `DescFlexField_PrivateDescSeg2` | 操作工 |
| U9C | `MO_MO` | `DescFlexField_PrivateDescSeg3` | 物料批次 |
| U9C | `MO_MO` | `DescFlexField_PrivateDescSeg4` | 设备编号 |
| U9C | `MO_MO` | `DescFlexField_PrivateDescSeg5` | 工艺路线（HW03 厂做短码映射） |
| sMES | `TBLOEMOBASIS` | `USER_DEFINED10` | **炉号落点**（ESB 同步写入） |
| sMES | `TBLOEMOBASIS` | `USER_DEFINED01~09` | 均为 null，未使用 |

**验证样本**：9 个工单交叉比对，`USER_DEFINED10` 与 `DescFlexField_PrivateDescSeg1` 值完全一致；反向抽样（sMES 侧 `USER_DEFINED10` 非空的工单）同样对得上。`USER_DEFINED01~09` 全部为 null，证明该映射是 ESB 配置指定的单一字段，非巧合。

> 📌 详见 [K-014 — 二厂大簧 · 流程卡无炉号](../../delivery/projects/hw-spring-mes/ops-knowledge/2026-10-08_二厂大簧_sMES_流程卡无炉号.md)（同一根因的首次排查记录）

---

## K-1 — 炉号缺失排查流程

### 步骤一：确认工单是否在 U9C 端存在炉号值

```sql
-- 查指定工单的炉号字段
SELECT 
    DocNo AS wo_no,
    DescFlexField_PrivateDescSeg1 AS 炉号,
    ProductLotNo AS 批次号,
    ModifiedOn AS 最后修改时间
FROM HWAWAYU9CDB.dbo.MO_MO
WHERE DocNo = '<待查工单号>';
```

**判断**：
- `DescFlexField_PrivateDescSeg1` 有值 → U9C 已维护，问题在同步或 MES 展示逻辑
- `DescFlexField_PrivateDescSeg1` 为空/null → **源头未维护**，回 U9C 补录

### 步骤二：检查 ESB 同步状态（如 U9C 端有值但 MES 无值）

```sql
-- 查 ESB 同步队列中的工单状态
SELECT 
    wo_no,
    wo_state,
    create_code,
    create_message,
    esbmodifytime
FROM HWAWAYU9CDB.dbo.esb_mes_wo_create
WHERE wo_no = '<待查工单号>';
```

**判断**：
- 队列中有记录且 `create_message` 无报错 → 同步成功，去 sMES 查
- 队列中无记录 → 工单尚未下发，需查看下发时机
- `create_message` 有报错 → 同步失败，按报错信息排查

### 步骤三：sMES 侧验证（如 U9C + ESB 均正常）

```sql
-- 查 sMES 侧炉号是否已同步到位
SELECT MONO, USER_DEFINED10
FROM TBLOEMOBASIS
WHERE MONO = '<待查工单号>';
```

**判断**：
- `USER_DEFINED10` 有值且与 U9C 一致 → 同步成功，问题在展示/打印逻辑
- `USER_DEFINED10` 为空/null → 同步未落地，排查 ESB 接口配置或同步时机
- 工单在 sMES 中不存在 → 尚未下发，需确认下发链路

---

## K-2 — 工艺路线映射（仅限重庆厂）

`WH03`（仓库代码 1011103）下的工艺路线在做短码映射：

| U9C 原始值 | sMES 展示值 |
|-----------|------------|
| HW03_CL01 | CL01 |
| HW03_CL02 | CL02 |
| HW03_CL03 | CL03 |
| HW03_CL04 | CL04 |
| HW03_CL05 | CL05 |
| 其他 | 原值透传 |

> 非 HW03 仓库的工单，`工艺路线` 直接透传原始值

---

## K-3 — 批量诊断：炉号为空的工单清单

用于审计某段时间内炉号缺失的工单分布：

```sql
-- 查最近 7 天创建的、炉号为空的工单
SELECT 
    A.DocNo AS wo_no,
    A.DescFlexField_PrivateDescSeg1 AS 炉号,
    B.Name AS item_name,
    A.OldStartDate AS plan_date_s,
    G.Code AS factory_no,
    J.Code AS warehouse_no
FROM HWAWAYU9CDB.dbo.MO_MO A
LEFT JOIN HWAWAYU9CDB.dbo.CBO_ItemMaster B ON A.ItemMaster = B.ID
LEFT JOIN HWAWAYU9CDB.dbo.Base_Organization G ON A.Org = G.ID
LEFT JOIN HWAWAYU9CDB.dbo.CBO_Wh J ON A.CompleteWh = J.ID
WHERE A.DescFlexField_PrivateDescSeg1 IS NULL
  AND A.CreatedOn >= DATEADD(day, -7, GETDATE());
```

---

## K-4 — 两个「炉号」字段区分（易混淆）

U9C 侧存在两个不同业务环节的炉号数据，**不是两个录入入口**：

| | 工单级炉号 | 条码级炉号 |
|---|---|---|
| U9C 表 | `MO_MO.DescFlexField_PrivateDescSeg1` | `Cust_U9CBarCode_BarCodeMain.CDefine1` |
| 同步到 MES | `TBLOEMOBASIS.USER_DEFINED10` | **不进 MES** |
| 业务环节 | 下工单时随工单同步 | 发料时从条码扩展表读取 |
| 使用方 | 流程卡打印（工单级） | 材料标签打印（K-018 材料拉丝流转卡） |
| 空白时排查 | 查 `MO_MO.DescFlexField_PrivateDescSeg1` | 查 `Cust_U9CBarCode_BarCodeMain.CDefine1` |

> **MES 取哪个，取决于业务场景，不是二选一。** 材料标签上炉号空白 → 查 `CDefine1`，跟工单级 `PrivateDescSeg1` 无关。

---

## 关联资源

- **SQL 文件**：[U9C工单炉号查询-SQL.sql](U9C工单炉号查询-SQL.sql)
- **材料标签打印 K 卡**：[K-018 — 材料标签打印程序](../../delivery/projects/hw-spring-mes/input/yi_chang_da_huang/knowledge/knowledge_cards.md#k-018)（含 `CDefine1` 条码级炉号）
- **工单级炉号首次排查**：[K-014 — 二厂大簧 · 流程卡无炉号](../../delivery/projects/hw-spring-mes/ops-knowledge/2026-10-08_二厂大簧_sMES_流程卡无炉号.md)
- **物料 BOM 材质**：`CBO_ItemMaster.DescFlexField_PrivateDescSeg13`（客户编号）、原材料挂在 BOM 行
- **U9C 核心链路手册**：[U9C核心链路-表结构与排障.md](U9C核心链路-表结构与排障.md)
