# file_index — smes-621 通用查询 SQL

> 归档来源: `delivery/inbox/SQL/` + `delivery/inbox/`（2026-08-14 追加 2 份）· 归档日期: 2026-08-06 · 状态: 已归档（复制，原件保留 inbox）

## 通用查询（18 个）→ `data/smes-621-sql/`

| # | 文件 | 类型 | 归档位置 | 状态 |
|---|------|------|----------|:----:|
| 1 | 不良原因-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 2 | 员工-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 3 | 子作业上下工时查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 4 | 子作业人员现况查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 5 | 工单现况查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 6 | 成品序列号质量追溯-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 7 | 標準參數表查詢-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 8 | 模治具現況查詢-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 9 | 模治具維修歷程查詢-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 10 | 点检项目-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 11 | 物料-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 12 | 生产批历程查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 13 | 生产批操作历程-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 14 | 订单工单查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 15 | 设备-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 16 | 设备生产查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 17 | 模治具寿命管理历程-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 18 | 物料-生产批使用历程-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ |
| 19 | 生产批趋势查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ | 新增（按生产批 MONO 汇总产量趋势，含 08:00 业务日窗口） |
| 20 | 设备状态审计查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ | 新增（`TBLCUSEQUIPMENTSTATE_AUDIT` 全列） |
| 21 | 子作业报工查询-SQL.sql | SQL-通用 | `data/smes-621-sql/` | ✓ | 新增（`TBLWIPSUBOPCONT_PARTIALOUT` 全列，确认 `INPUTOTY` 拼写坑） |

## 厂区限定（3 个）→ `delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/sql/`

| # | 文件 | 类型 | 限定厂区 | 归档位置 | 状态 |
|---|------|------|---------|----------|:----:|
| 17 | 大簧生產批現況查詢-SQL.sql | SQL-厂区限定 | 华纬一厂大簧（设备前缀 101-01-DH / PROCESSTYPE=弹簧流程） | `projects/hw-spring-mes/input/san-chang-xiao-huang/sql/` | ✓ |
| 18 | 稳定杆生產批現況查詢-SQL.sql | SQL-厂区限定 | 华纬稳定杆厂（PROCESSTYPE=稳定杆流程） | `projects/hw-spring-mes/input/san-chang-xiao-huang/sql/` | ✓ |
| 19 | 金晟-生產批現況查詢-SQL.sql | SQL-厂区限定 | 华纬金晟厂（主要产品稳定杆 / PROCESSTYPE=金晟流程） | `projects/hw-spring-mes/input/san-chang-xiao-huang/sql/` | ✓ |

## 断连对冲沉淀（非 inbox 归档，AI 连库实测编制）

| 文件 | 类型 | 说明 |
|------|------|------|
| `sMES核心链路-表结构与排障.md` | 链路手册 | 五链路（报工/权限/生产批/点检/发料）编排 + 判据 + 排障环节；配合 `../smes-621/` 192 表字典 + 本目录查询模板，断连也能判断链路、定位环节（2026-08-21 编制） |
| `检验单影响面核查-SQL.sql` | SQL-通用（**自建）** | 删除/作废/重传控制计划前必跑的 10 维影响查询 |
| `标签打印查询模板.sql` | SQL-通用（**自建**） | 标签/流程卡打印模式盘点与排障，**10 查询**：①打印型别总览 ②标签模板清单 ③标签类别实装判定 ④片段来源分布 ⑤单标签字段构成(`-p labelno=`) ⑥三粒度绑定关系 ⑦**出站vs入库区分**(`OPNO` 有值=出站/为空=入库) ⑧单条码打印履历(`-p barcode=`) ⑨类型二自定义报表检查 ⑩功能实装体检。⚠️参数语法 `{{name}}`（非 `@name`）。依 PL108 官方手册 + 连库实测建立，10 条已逐条跑通（2026-11-30 编制）；关联知识卡 K-621-09、标准沉淀 [PL108-标签列印.md](../smes-v61-training/PL108-标签列印.md) |
| `报工趋势-按周按月-SQL.sql` | SQL-通用（**索引补登**） | 报工趋势按 ISO 周/按月汇总，`-p prefix= -p from=`；⚠️ 口径警示「报工量=各工序加总，同工单经 N 道工序会重复计入，≠ 产量」。**该文件此前已在库但未登记于本索引与 README，2026-11-30 盘点时发现并补登** |
| `sMES全量表清单.md` + `.csv` | 表清单 | 1472 表断连地图 + 与 192 字典差异分析（1281 未覆盖 → 68 核心表已补录结构，其余按需沉淀）（2026-08-21 实测，2026-08-23 甄审表数口径修正） |
| `发料查询-SQL-SSMS直接执行.sql` | SSMS 手动版 | 发料问题查询的 SSMS 直接执行版（`@mono` 变量整段 F5），2026-08-21 找回生成。⚠️ **仍是三视角**：模板 `发料查询-SQL.sql` 已于 2026-12-09 扩为五视角，本 SSMS 现场版未同步——④ 要打 639 万行 HEAP 表，是否加入现场 F5 版待用户决定（未擅改） |
| `报工口径合集-V3.3版本.md` | **口径规范（现行 V3.3）** | 17 节口径权威文档：表结构/报工笔数/投入产出/完成率判据/点检/停机/补录/分次续报/跨天/班次/厂区前缀 + V3.3 新增 [具体新增内容待确认]。**出数前自查用**（2026-11-10 V1.0→V3.3） |
| `报工口径合集.md` | 口径规范（已归档只读） | 无版本号原始文档，不再更新，仅留档对照 | 
| `报工口径合集_V1.0_2026-11-10.md` | 口径规范（已归档只读） | V1.0 原样快照（12 节），不再更新，仅留档对照 | 
| `报工口径合集V3.0版本.md` | 口径规范（已归档只读） | V3.0 版本，不再更新，仅留档对照 | 
| `报工口径合集 -V3.1版本.md` | 口径规范（已归档只读） | V3.1 版本，不再更新，仅留档对照 |

## 备注

- 判定依据：文件名/注释/`PROCESSTYPE` 限定条件（弹簧/稳定杆/金晟流程）→ 厂区专属；其余按业务维度查询 → 通用
- 敏感信息检查：全部 25 个查询文件**无**连接串/账号/密码/IP/库名（08-21 检查时为 22，后续新增 3 个 SSMS/权限模板已复核）
- 2026-08-14 追加 2 份（源 `delivery/inbox/`，原件保留 inbox + raw/）：
  - `模治具寿命管理历程-SQL.sql` 查 `TBLEMSACCESSORYSTATELOG` 状态/寿命历程（含 AddLife/RealAddLife），与「模治具維修歷程查詢」（tblEMSACCLog_Repair 维修日志）**不同维度，新增**
  - `物料-生产批使用历程-SQL.sql` 为「物料-SQL.sql」的**带工序变体**（多 TBLOPBASIS 出 OPNO/OPNAME，轻量版）
- 2026-08-16 `发料查询-SQL.sql` 扩展为**三视角**（8-15 首版仅①发料核对；8-16 用户投喂 4 张截图 + 连库实测补②③）：
  - ①发料核对（`Tbloemomateriallist`+`Tbloemobasis`，U9 需求/已领/缺料）——「条码不存在 MES」主查
  - ②扫码上料状态（`TBLWIPEQPMATERIALSTATE`，17列，InputQty 已上料 vs Qty 需求、InputMaterialNo/MaterialLotNo/设备/OPNo=LOTCREATE）——上料数量对不上时查，排障卡 `ops-knowledge/2026-08-16_一厂大簧_sMES_扫码上料数量核对.md`
  - ③报工进站核对（`TBLWIPCONT_MATERIAL` 按 LOGGROUPSERIAL 前缀=生产批汇总 USEQTY，对比①需求/已领）——实际扣料 vs 理论需求闭环
- 2026-12-09 `发料查询-SQL.sql` 由三视角扩为**五视角**（源于排障卡 026 复核；①②③口径不变，`--show 1|2|3` 老用法仍有效）：
  - ④清单推送历史（`TBLOEMOMATERIALLIST_ERP`，**按值 GROUP BY** 判"推了几次/值变没变"）——该表 HEAP 零索引 639 万+ 行、追加式重复推送（全库去重后仅约 1.56 万组），直接 ORDER BY 或把 COUNT(*) 当版本数必然误判
  - ⑤三态分离+料号交叉（`CUS_ESBIssueV2Event` × `TBLOEMOMATERIALLIST_ERP` 两侧对照）——已发料/已匹配/已上料 各态有没有发生 + 料号错配判定；⛔ 作废"用事件表 MATERIALNO vs SUBSTITUTE_MATERIALNO 判料号不一致"（全库 3,019 行两列 100% 相同）
  - ①同步纠正：主键为 `(MONO,MATERIALNO,OPNO,SUBSTITUTEMATERIALNO,PositionNo)`，投影补 OPNO/PositionNo/替代料列（同工单同料号合法多行且数值不同）；`SUBSTITUTEMATERIALNO` 别名由"原料条码"更正为"替代料编号"（全库 13,779 行中 13,776 行它等于主料本身，不是条码）
  - 出处：排障卡 `delivery/projects/hw-spring-mes/ops-knowledge/2026-12-08_三厂小簧_sMES_工单用料状态_数量不足.md` §9（五视角已逐条跑通：本案工单 + 正常工单 MO1012611300060 双向验证）
