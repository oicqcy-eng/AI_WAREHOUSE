# 知识卡片 — sMES_Production_61100 数据字典（K-621）

> 从 `SMES_621数据库设计文档20250313.html` 提炼，卡片编号 **K-621-01** 起（与三厂小簧项目 K-001~007 区分）。
> 五要素：业务对象 / 关键表 / 字段口径 / 接口规则 / 待确认项。所有字段以资料原文为准。

## K-621-01: 在制品/工单/报工（WIP）

- **业务对象**: 生产批(Lot)、工单(MO)、序号(PCS)、报工、包装、外包、处置、看板
- **关键表**: `tblWIPLot_Report_Offline`(报工作业)、`tblWIPCont_DailyWorkReport`(日结报工单)、`tblOEMOSource`(工单来源)、`tblWIPBarCode`(条码主档)、`tblWIPCont_PCSNo`(成品序号)、`tblWIPPCSDisposition*`(处置)、`tblWIPOS*`(外包)、`tblWIPMaterialDemandBoard`(叫料看板)
- **字段口径**:
  - 核心键：`LotNo`(批号)+`OPNo`(作业站)+`ReportDate`(日期)+`EquipmentNo`(设备)+`UserNo`(人员) 组合主键
  - 报工数：`GOODQTY`(良品数)/`FAILQTY`(不良数)，`STATUS`(状态 numeric)
  - 人时机时口径：`EMPTime_s`(人时秒)=EMPTimeSum_s−EMPLot_s−EMPLotSum_s；`EQPTime_s`(机时秒)同理
  - 条码：`BarCode`(标签号)+`BarcodeQty`(数量)，`ProductDate`(生产日期=出站日期)、`BarCodeVldDate`(有效日期=出站日期)
- **接口规则**: `tblWIPCont_DailyWorkReport_ERP`(日结报工单抛转历程)、`tblWIPCont_ERPMtlList`(倒扣料抛转) → 与 ERP 集成
- **待确认项**: PCS 序号体系存在多张新旧表（`tblWIPCont_PCSNo` 标注"旧表格"），正反追溯以哪张为准需确认

## K-621-02: 日结报工与暂存

- **业务对象**: 每日报工单、人员/设备/批次上下线区间暂存、人时机时成本分摊
- **关键表**: `tblWIPCont_DailyWorkReport`(报工单信息)、`tblWIPTemp_DailyWR_*`(每日暂存：EMPTime人时分摊/EQPTime机时分摊/LotOn批次区间/ReportQty数量)、`tblWIPCont_DailyWorkMESNO`(报工单号)
- **字段口径**: 每日暂存按 `生产批×设备×人员×日期` 切分，为工价/成本核算准备
- **待确认项**: 暂存表 `_DailyWR_LotRealOn`(有效上线) 与 `_LotOn`(上线) 的差异规则

## K-621-03: SMT 产线

- **业务对象**: SMT 区域/设备/料站/Feeder/台车/卷料/工具/点检维护/产品序号投产出
- **关键表**: `tblSMTProcessBasis`(产品工序主档)、`tblSMDPDLinePositionBasis`(工位)、`tblSMTFeederList*`(料站)、`tblSMTFeederBasis`(Feeder主档)、`tblSMTReelBasis`(卷料)、`tblSMTMFU*`(台车)、`tblSMTTool*`(工具)、`tblSMTMaintain*`(维修)、`tblSMTProductPostIn/OutLog`(序号投入/产出)
- **字段口径**: `ProcessNo` 以 GUID 生成(`SYS_GUID()`/`NEWID()`)，`ProductNo`+`ProductVersion`(默认`'01'`) 双键；`ISSUESTATE` 为数据状态
- **接口规则**: `tblSMTEQPResource*`(设备资源履历)、`tblSMTResourceActionLog`(资源动作)
- **待确认项**: SMT 与通用 WIP 的序号追溯链路衔接方式

## K-621-04: 模治具/设备/保养

- **业务对象**: 模治具(ACC)台账、定期保养(PM)、维修、寿命、备品；设备台账、点检、稼动原因
- **关键表**: `tblEQPEquipmentAccessoryMap`(设备-模治具对应)、`tblACCChangeTime`(换模时间)、`tblEMSACCLog_Repair`(维修历程)、`tblACCRegularPMPlanBasis/Detail`(保养计划)、`tblEMSACCRegularPMLog`(保养历程)、`tblEQPEquipmentCheckUpRate`(多频率点检)、`tblEQPEquipmentReason`(稼动原因)、`tblEMSACCSubstitutionUsed`(备品使用)
- **字段口径**: 复合主键 `EquipmentNo`+`AccessoryNo`+`AccessoryVersion`；换模时间含 `PrepareTime`(换模准备)/`LoadTime`(上模标准)/`UnloadTime`(下模标准)；模治具类别 `ACCESSORYTYPE`、版次 `AccessoryVersion`
- **待确认项**: `tblEQPACCRepairItem`(维修项目 675 字段)、`tblEMSCombineACCLog`(组合历程 251 字段) 超大表设计用途

## K-621-05: 注塑 Recipe

- **业务对象**: 注塑设备、Recipe 主档/明细、生产阶段、自变量检核、QC
- **关键表**: `tblINJRecipeBasis`(Recipe主档)、`tblINJEQPRecipe`(设备Recipe)、`tblINJLotRecipe`(生产批绑定Recipe)、`tblINJPhaseBasis`(阶段定义)、`tblINJRecipeCheckLog*`(自变量检核)、`tblINJRecipeQCLog*`(检验Recipe)
- **字段口径**: `RecipeNo` GUID 主键；`ProdPhase`(生产阶段：0试模/1试样/2试产/3量产)；`Invalid`(0生效中/1已失效)；`RecipeVer` 版本(默认'1')；`ProductNo`/`AccessoryType`/`OPNo` 可填空=忽略条件并注明"请加索引"
- **待确认项**: Recipe 检核的自变量阶段规则细节

## K-621-06: 产品主档/工艺/包装

- **业务对象**: 产品属性、双单位、设备规格、包装规则、组合标签、NC 码、工段流程
- **关键表**: `tblPRDProperty`(产品属性)、`tblPRDDoubleUnitNoBasis`(双单位)、`tblPRDEquipmentSpec`(设备规格)、`tblPRDPackRule*`(包装规则)、`tblPRDGroupLabel*`/`tblPRDLabel_*`(组合标签)、`tblPRDNCCodeBasisNew`(NC程序码)、`tblPSSection*`(工段/流程节点)
- **字段口径**: 产品属性复合主键 `ProductNo`+`ProductVersion`+`PropertyNo`，另带 `PROCESSNO`+`PROCESSVERSION`+`OPNO` 扩展；包装规则 `主档-明细-产品对应-关联` 四表结构
- **待确认项**: 双单位(`tblPRDDoubleUnitNoBasis`)与单位换算(`tblPRDOPUnitConversion`)的口径关系

## K-621-07: 工价/作业站

- **业务对象**: 作业站/子作业/产品/设备工价、急件/返工价、暂停设定、人员改价记录
- **关键表**: `tblOPMOP`(作业站工价)、`tblOPMOPSUBOP`(子作业)、`tblOPMPRDOP`(产品作业站)、`tblOPMEQP`(设备工价)、`tblOPMUpdateLog`(改价记录)、`tblOPWait`(暂停设定)、`tblOPLeanProperty`(检验项目设定)
- **字段口径**: 工价六价 `Piece/Time × 标/急/返`(计件/计时 × 标价/急价/返价)；`PriceType`(工价类型 numeric)、`Isabled`(启用)、`EffectDate`(生效时间，组合主键)；价格精度 numeric(23,8)
- **待确认项**: 工价与报工(人时机时)的核算勾稽关系

## K-621-08: 安灯/系统/用户/ERP

- **业务对象**: 安灯(Andon)讯息/等级/设备状态、系统功能事件、用户班别群组、载具、ERP 集成、报表/SPC、工单BOM
- **关键表**: `tblSLightState`(安灯现况)、`tblSLightEQPState`(设备现况)、`tblSLightTypeBasis`(分类)、`tblSYSFunctionEvent`(系统功能事件)、`tblUSRCategoryBasis/Detail`(报工群组)、`tblUsrShiftGroup*`(班别)、`tblVEHVehicleBasis`(载具)、`tblERPTransactionXMLLog_Basis`(ERP数据接收)、`tblOEMOMaterialList_Unused`(工单BOM)、`tblRPTStatisticsCondition`(自定义报表)、`tblSPCQCForm`(检验单)
- **字段口径**:
  - 安灯：`SLightTypeNo` 分类代号(SLEquipment机台/SLQuality质量/SLMaterial物料/SLProd生产)；`SLightState`(0绿灭/1红闪/2紫闪)；`SLightLevel`(0未启用/1无记录/2需记录)；`ResponseLevel`(回应等级0/1/2/3)；接收/确认/结束时间三时间戳
  - 工单来源：`tblOEMOSource` 键 `MONO`+`RONO`+`ItemNo`，`MOSOURCE`(工单来源 numeric)
  - ERP 数据：`tblERPTransactionXMLLog_Basis` 为 XML 报文接收表，说明注明"过多可删"
- **待确认项**: 安灯等级与响应升级(`ResponseLevel`)的业务规则；ERP 报文重收机制

## K-621-09: 标签打印模式（6 种打印型别 + 2 类配置路径）

> **本卡只记华纬实测事实**（`sMES_Home_Prod` 只读连库，快照日 2026-11-30）+ 字段字典。
> **鼎捷标准功能/操作手顺/支持矩阵/优先级链 → 见 [`../smes-v61-training/PL108-标签列印.md`](../smes-v61-training/PL108-标签列印.md)**，本卡不复制培训内容（两体系分离铁律）。
> 官方原件：`../smes-v61-training/raw/PL108_标签列印操作简报.pptx`（86 页，2026-11-30 用户投喂 inbox）
> 配套查询：`../smes-621-sql/标签打印查询模板.sql`（10 查询，已逐条连库跑通）
> ⚠️ 行数/日期为快照值，生产库持续写入会漂移，引用时以重跑为准。

- **业务对象**: 标签模板、标签↔作业站/产品绑定、出站自动打印、入库标签打印、标签补印、流程卡、打印日志

### ⚠️ 连库核实补充（本会话 2026-12-12）：

- ✅ `TBLWIPCONT_PARTIALOUT` 与 `TBLWIPSUBOPCONT_PARTIALOUT` 均有 2 个出站标签型别（OPNO 有值=出站/OPNO 空=入库）+ 入库 `tblWIPBarCode`；华纬根本不走外包作业 `TBLWIPOSBASIS` 为 0 行 → type4/`TBLWIPOSBASIS` 无实际作业根源，仅残留历史记录。
- ✅ `tblWIPBarCode` 有 10 条 `OPNO` 为空的入库型标签，并非走 `TBLPRDLABELBASIS`/`TBLPRDLABELMAP`/`TBLPRDLabel_PRDOP` 配置打出（该表全 0 条，实测这 10 条是另一自定义入口）。
- ✅ type4(`PRINTTYPE=4`) 全库 41,953 记录，全是 `OPNO` 有值→出站型，且 `TBLWIPOSBASIS` 为 0 行。结论：华纬把 type4 当某种出站标签打印使用，**与官方「外包单列印 / PRINTNO=外包单号」语义不符**（已知华纬根本不走外包作业）。
- ✅ `TBLPRDLABELBASIS`、`TBLPRDLABELMAP`、`TBLPRDLabel_PRDOP` 均 0 行；`tblPRDLabel_PRDOP` 有 27 行（非 0，但全是废纸样/演示数据，非实体配置）。
- ✅ 样本 `BQ-001` 只在 `TBLPRDLABELDETAIL`（3 片段）出现，不在 `TBLPRDLABELBASIS`；且不满足官方「格式档名开头必须 `BARCODE-`」约束 → 残留配置或另一入口（如工作平台泡泡按钮/自定义报表同名）未确认。

### ⚠️ 待确认项（保留原卡已有）：

1. ❓ type4 `PRINTTYPE=4` 在官方字典「外包单列印」语义与华纬实际用法（出站标签）之间的**真实映射关系**，需鼎捷/现场确认它到底对应哪个作业
2. ❓ `tblWIPBarCode` 华纬全 0、`tblWIPOSBASIS` 全 0 这两张表在何种业务场景下会被置位/使用，是否仅在与 ERP/智物流入库对接时才写入 1
3. ❓ 组合标签 / 包装标签 / 成品序号(PCSTYPE) 是否规划启用
4. ❓ 入库标签的「产品标签对应」配置疑似未落地：菜单 `PRODUCT_LABEL_MAP_BASIS` 推测对应 `TBLPRDLABELMAP`（结构 `PRODUCTNO/LABELTYPE/LABELNO/Copies` 与字典描述吻合，**但表映射未经鼎捷确认**，勿当事实引用）；该表 **0 行**，`TBLPRDPRODUCTLABELRULE*` 亦 0 行；而 `tblWIPBarCode` 有 10 条 `OPNO` 为空的入库型标签 → 这 10 张并非走该配置打出。PL108「产品标签对应设定」/「产品多标签对应设定」各落到哪张物理表、与 `tblPRDLabel_PRDOP`(27行) 的优先级关系，需确认

> **本卡只记华纬实测事实**（`sMES_Home_Prod` 只读连库，快照日 2026-11-30）+ 字段字典。
> **鼎捷标准功能/操作手顺/支持矩阵/优先级链 → 见 [`../smes-v61-training/PL108-标签列印.md`](../smes-v61-training/PL108-标签列印.md)**，本卡不复制培训内容（两体系分离铁律）。
> 官方原件：`../smes-v61-training/raw/PL108_标签列印操作简报.pptx`（86 页，2026-11-30 用户投喂 inbox）
> 配套查询：`../smes-621-sql/标签打印查询模板.sql`（10 查询，已逐条连库跑通）
> ⚠️ 行数/日期为快照值，生产库持续写入会漂移，引用时以重跑为准。

- **业务对象**: 标签模板、标签↔作业站/产品绑定、出站自动打印、入库标签打印、标签补印、流程卡、打印日志

- **关键表**:
  | 表 | 用途 | 实测行数 |
  |---|---|---|
  | `TBLPRDLABELBASIS` | 标签模板主档 | 25（24 BARCODE + 1 OTHER） |
  | `TBLPRDLABELDETAIL` | 标签片段（字段绑定） | 483 |
  | `tblPRDLabel_OP` | 作业站→标签绑定 | 17 |
  | `tblPRDLabel_PRDOP` | 产品+作业站→标签绑定 | 27 |
  | `tblPRDLabel_PRD` | 产品→标签绑定 | 0（未用） |
  | `TBLRPTREPORTBASIS` | 自定义报表（类型二配置） | 271 |
  | `tblWIPBarCode` | 标签主档（出站+入库） | 223,491 |
  | `tblWIPBarCodeDetail` | 标签↔生产批明细 | — |
  | `TBLWIPPRINTLOG` | **打印型别记录（PRINTTYPE 真源）** | 233,382 |
  | `tblPRDGroupLabel*` | 组合标签 | 0（未实装） |
  | `TBLPRDPACKINGLABELRULE*` | 包装标签规则 | 0（未实装） |
  | `tblWIPBoxPacking` | 包装序号 | 0（未实装） |

- **字段口径（仅记华纬库内观察到的取值；标准语义见 PL108）**:
  - **`PRINTTYPE` 真源表 = `TBLWIPPRINTLOG`**（9 列：ID/PRINTTYPE/PRINTNO/CREATOR/CREATEDATE/EDITDATE/EDITOR/GUID/ORIGINGUID）。字典 `01-wip-workorder.md` 把该字段说明挂在 `tblWIPPositionCollectMTLSet` 标题下，**实测该列只存在于 `TBLWIPPRINTLOG`**（字典将多表摊平所致）→ 引用以 `TBLWIPPRINTLOG` 为准
  - `LABELTYPE` 华纬取值分布：`BARCODE` 24 / `OTHER` 1；**`PCSTYPE`/`REBACK`/`PACK` 均 0**
  - `PIECESOURCE` 华纬取值分布：**483 片段全部 `UD`**（其余 16 种官方来源在华纬无样本）；涉及 28 个标签编号
  - `FORMATFILETYPE` 华纬取值：**25 张全 `PDF`**，无 bartender 样本
  - `FORMATFILENAME` 华纬样例：`BARCODE-001`~`BARCODE-30001`、`BARCODE-2BGJ`、`BARCODE-002金晟`、`BARCODE-TEST`；⚠️ 另有 `BQ-001` **只存在于 `TBLPRDLABELDETAIL`(3 片段 LOTNO/LOTQTY/BARCODE) 而不在 `TBLPRDLABELBASIS`**，且不满足官方「开头必须 `BARCODE-`」约束 → 见待确认⑦
  - `IsGroup` / `GroupType`：`tblPRDLabel_PRDOP` 27 条**全部 `IsGroup=0` + `GroupType=1`**（即无组合标签、包装位标志常置 1）
  - `Copies`：华纬绑定记录**全部 1**
  - `InState`（`tblWIPBarCode`）：⚠️ **223,491 条全为 0，无 `1` 样本** —— 「已标签入库」标志在华纬从未被置位，含义需甄审（勿据此断言"未入库"）
  - `DefaultPrinter`：华纬多数为 `''` 或 `NULL`，即未预设打印机
  - **出站 vs 入库判别（华纬库内可复现）**：`tblWIPBarCode.OPNO` **有值 223,483 条 / 为空 10 条**；此判别与 PL108 补印章节「出站标签作业站栏有值、入库标签该栏为空」相互印证 → ✅ 已实测
  - `UDSQL`（`TBLPRDLABELBASIS`）：抽样 25 张**全部有自定义 SQL**，与「片段选 UD 必须填 SQL」一致

- **两类配置路径在华纬的落地状态**（路径定义与适用场景见 PL108 §3.1）:
  | 路径 | 华纬状态 |
  |---|---|
  | **类型一**（标签基础数据） | ✅ 已落地：25 模板 + 483 片段（全 `UD`、全有 `UDSQL`、全 `PDF`） |
  | **类型二**（自定义报表 `TBLRPTREPORTBASIS`） | ✅ 部分落地：`RUNCARDMASTER`(834 字符 SQL) + `RUNCARDDETAIL`(1,698 字符 SQL) 均已配且 ISSUESTATE=2；❌ `OS_Master`/`OS_Detail`/`MOLDREPAIRCARD` 未配 |

- **华纬实测启用情况（2026-11-30，`--profile home`）**:
  | 模式 | 打印记录数 | 首次 | 最近 | 判定 |
  |---|---|---|---|---|
  | 批次流程卡(`PRINTTYPE=1`) | 1,156（去重 PRINTNO 857） | 2024-11-05 | 2026-11-30 | ✅ 在用（PRINTNO 样例 `MO1012609070067-001` = 生产批号） |
  | 标签打印(`PRINTTYPE=3`) | 190,275（去重 180,230） | 2024-09-26 | 2026-11-30 | ✅ **主力**（PRINTNO 样例 `B2026112100247` = BARCODE） |
  | `PRINTTYPE=4` | 41,953（去重 41,953） | 2025-02-26 | 2026-11-30 | ❓ 语义存疑，见待确认① |
  | `PRINTTYPE=5` 模治具维修单 | **无记录**（该值在库中不出现） | — | — | ❌ 未使用 |
  | `PRINTTYPE=6` 包装序号 | **无记录** | — | — | ❌ 未实装 |
  | 成品序号(`PCSTYPE`) | 模板 0 张；`tblWIPCont_PCSNo`/`tblWIPTEMPCont_PCSNo`/`tblWIPCont_PCSMTLLot` 均 0 行 | — | — | ❌ 未实装 |
  | 组合标签 | `tblPRDGroupLabelBasis`/`tblPRDGroupLabelMAP` 0 行；绑定表 `IsGroup` 全 0 | — | — | ❌ 未实装 |
  | 包装标签/包装序号 | `TBLPRDPACKINGLABELRULE*`/`TBLPRDPRODUCTLABELRULE*`/`tblWIPBoxPacking` 全 0 | — | — | ❌ 未实装 |
  | 外包出货 | `TBLWIPOSBASIS` **0 行** | — | — | ❌ 未走外包作业 |

- **待确认项**:
  1. ❓ **`PRINTTYPE=4` 语义存疑（最重要，未解决）**：字典标注「外包单列印 / PRINTNO=外包单号」，但华纬该型别全部 `PRINTNO` 是 BARCODE 形态（`B2026…`），且 **LEFT JOIN `tblWIPBarCode` 后全部落入「出站型(OPNO 有值)」，0 条未匹配、0 条入库型**（2026-11-30 复核）。同时 `TBLWIPOSBASIS`(外包单主档) **0 行** → 华纬根本没走外包作业，却存在这个型别的打印记录。与 type3 去重条码重叠仅 583/41951 → **不是补印**。**结论：华纬实际把 type4 用作某种出站标签打印，与字典语义不符，需向鼎捷/现场确认它到底对应哪个作业**
  2. `InState`(`tblWIPBarCode`) 华纬**全 0，无 `1` 样本** → 「已标签入库」标志从未置位；是否仅在与 ERP/智物流入库对接时才写 1 属推断，**未经样本验证，勿据此断言"未入库"**
  3. 组合标签 / 包装标签 / 成品序号(PCSTYPE) 是否规划启用
  4. ❓ **入库标签的「产品标签对应」配置疑似未落地**：菜单 `PRODUCT_LABEL_MAP_BASIS` 推测对应 `TBLPRDLABELMAP`（列结构 `PRODUCTNO/LABELTYPE/LABELNO/Copies` 与字典描述吻合，**但表映射未经鼎捷确认，勿当事实引用**）；该表 **0 行**，`TBLPRDPRODUCTLABELRULE*` 亦 0 行；而 `tblWIPBarCode` 有 10 条 `OPNO` 为空的入库型标签 → 这 10 张并非走该配置打出。PL108「产品标签对应设定」/「产品多标签对应设定」各落到哪张物理表、与 `tblPRDLabel_PRDOP`(27行) 的优先级关系，需确认
  5. `OS_Master`/`OS_Detail`/`MOLDREPAIRCARD` 自定义报表未配；若未来走外包/模治具维修需按 PL108 补配
  6. ⚠️ **字典勘误**：`01-wip-workorder.md` 把 `PRINTTYPE` 说明挂在 `tblWIPPositionCollectMTLSet` 区块下，**实测该列只存在于 `TBLWIPPRINTLOG`**（字典将多表摊平在一个标题下所致）→ 引用以 `TBLWIPPRINTLOG` 为准
  7. ⚠️ **孤儿标签编号 `BQ-001`**：只存在于 `TBLPRDLABELDETAIL`（3 片段 `LOTNO`/`LOTQTY`/`BARCODE`，均 `UD`）而**不在 `TBLPRDLABELBASIS`**，且不满足官方「格式档名开头必须 `BARCODE-`」约束 → 是残留配置还是另一入口（如工作平台泡泡按钮/自定义报表同名）未确认
  8. ⚠️ **快照数字会漂移**：同一轮查询中 `tblWIPBarCode` 223,491→223,502、type4 41,951→41,962、type1 1,156→1,157。引用本卡数字须带日期，且**不可拿两次查询互相证伪**；要准数就重跑 `../smes-621-sql/标签打印查询模板.sql` 查询①⑩

## 通用观察（跨模块，非事实勿引用）

- **主键风格**：多数主表用 GUID(`nvarchar(50)`/`(64)`) 或 业务组合键；`ProductNo+ProductVersion` 双键贯穿产品相关表
- **审计字段**：几乎每表含 `Creator/CreateDate/Editor/EditDate`，部分双份(大小写)重复定义
- **索引提示**：字段说明内嵌"请加索引""可填空=忽略此条件"等提示，是实施建索引的重要线索
- **待清理表**：标注「旧表格」「过多可删」的表勿作主数据依据

## 规范

- 卡片仅记录**资料原文已含**的表/字段，未编造
- 五要素缺项标「待确认」；原件存 `delivery/inbox/SMES_621数据库设计文档20250313.html`
- 字段级全量明细见同目录 `01~08-*.md`，本文件是领域视角的提炼

## K-621-10: 检验单删除前置核查

检验单（PQC/IQC/FQC）删除脚本的 **7 步核查流程 + 10 维影响查询模板**。

**核心问题**：
- 物理删除 `tblSPCQCForm`/`TBLWIPFIRSTCHECK`/`TBLWIPLOTSPCLOG` 时，611 行子表（含 116 行已填检验结果）会被孤儿；
- 全库 `STATUS=9`（作废）为 0，厂区从未用鼎捷「作废」功能；
- 首检表 `TBLWIPFIRSTCHECK` 只有 385 行能在检验单主表找到 QCFORMNO → 首检记录基本独立于「检验单」概念；
- 同一品号 CP 项目因多次上传，QCITEMNO 前缀出现 `XH_Q4-1…`、`CP21106-…`、`CP-21106-…` 三种，**重传是累积不是替换**；

**实测基准（2026-12-01）**：
| 项目 | 值 |
|------|----|
| 主表行数（此品号） | 22 行（FORM 2 / FIRSTCHECK 6 / SPCLOG 14） |
| 子表孤儿合计 | 611 行 |
| 已填检验结果行 | 116 行（删了不可恢复） |
| 跨品号污染 | 0 行 → 删除范围安全 |
| STATUS=9 作废单 | 全库 0 行 |

**用法**：
```bash
node ../../tools/query-mes.js 检验单影响面核查-SQL.sql -p itemno=21106-001331 --show N
# N=1~10 依次看：总览 → 主表明细 → 首检细查 → SPC日志细查 → 防错 → 厂区分布 → 价值评估 → 生产中 → 基线核查 → 全库判读
```

关联 SQL 模板：`smes-621-sql/检验单影响面核查-SQL.sql`
