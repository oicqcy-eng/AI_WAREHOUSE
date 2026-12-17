# file_index — U9 ERP 接口查询 SQL

> 归档来源: `raw/U9_ERP发料查询SQL.docx` · 归档日期: 2026-08-10 · 状态: 已归档（复制，原件保留本目录 `raw/`）

## U9 接口查询（3 个）→ `data/u9-sql/`

| # | 文件 | 类型 | 归档位置 | 状态 |
|---|------|------|----------|:----:|
| 1 | U9_ERP发料查询-SQL.sql | SQL-U9接口 | `data/u9-sql/` | ✓ |
| 2 | U9C_IQC到货单查询-SQL.sql | SQL-U9C接口 | `data/u9-sql/` | ✓ |
| 3 | U9C数据库字典-基础.md | U9C字典 | `data/u9-sql/` | ✓ |
| 4 | U9C核心链路-表结构与排障.md | U9C链路手册（断连对冲） | `data/u9-sql/` | ✓ |
| 5 | U9C全量表清单.md | U9C表清单（断连地图） | `data/u9-sql/` | ✓ |
| 6 | U9C全量表清单.csv | U9C全量表数据（7554行） | `data/u9-sql/` | ✓ |
| 7 | U9C用户手册-模块地图与分析.md | U9C手册分析（模块地图+对接流程+验证对照） | `data/u9-sql/` | ✓ |
| 8 | 华纬科持用友U9C用户手册.pdf | U9C手册原件（105MB，raw/ 不入 git） | `data/u9-sql/raw/` | ✓ |
| 9 | U9C-ESB对接场景清单.md | U9C↔WMS/MES 接口场景全集（10 项）+ 维护窗口记录 | `data/u9-sql/` | ✓ |
| 10 | U9C工单炉号排查K卡.md | U9C/K卡（报工标签字段溯源） | `data/u9-sql/` | ✓ |
| 11 | U9C工单炉号查询-SQL.sql | SQL-U9C查询 | `data/u9-sql/` | ✓ |
| 12 | U9C委外单据口径-实测.md | U9C 委外单据口径（连库实测 + 可复用 SQL） | `data/u9-sql/` | ✓ |
| 13 | U9C-MES-ESB对接机制.md | **U9C↔sMES 对接机制单一真源**（outbox+双向跨库轮询+双向linked server；三条链路落点/触发器入队/10s消费节奏/镜像5s无差别重推/积压画像/速查判定） | `data/u9-sql/` | ✓ |

## 备注

- U9（用友 ERP）与 sMES（鼎捷）是两套不同数据库体系，查询分目录存放
- 敏感信息检查：查询文件无连接串/账号/密码/IP；含跨库库名（`MES`/`sMES_Home_Prod`），仅作表定位用，无连接凭据
- **2026-08-21 U9C 连库启用**：服务器 192.168.200.16/HWAWAYU9CDB（SQL Server 2019），连接走 `--profile u9c`（凭据在 `config/db.local.json`，gitignore 不入库）；首次实测发现 `esb_iqc_receipt_outbox` IQC 到货单同步队列（含 8-21 测试单 TEST-IQC-20260821-001）
- **2026-08-23 U9C 用户手册分析**：449 页扫描件 OCR 全量分析（`raw/华纬科持用友U9C用户手册.pdf`），沉淀模块地图/委外链路/对接流程 + 连库验证（组织/仓库/单号规则）；验证发现**手册培训单号格式与生产库实测不一致**（如手册 `101M02409100001` vs 实测 `MO1012608230001`），生产取数以实测为准
- 后续 U9 侧新增查询（如领料/入库/条码相关接口）追加到本目录
- **2026-10-16 客户-料品绑定口径纠正**：连库实测确认真正绑定关系在 `CBO_ItemMaster.DescFlexField_PrivateDescSeg13/Seg2`，旧口径 `MO_MOSourceDocRelation.SrcCustomer` 已验证错误。沉淀 [U9C客户编号取值-SQL.sql](U9C客户编号取值-SQL.sql)（4 视角）+ [U9C核心链路-表结构与排障.md](U9C核心链路-表结构与排障.md) 主数据章节标注
- **2026-11-18 U9C 工单炉号来源沉淀**：ESB工单同步SQL（客户投喂+图表定性）确认 `MO_MO.DescFlexField_PrivateDescSeg1` = 炉号，经 `esb_mes_wo_create` 同步至 sMES；sMES 侧只读不维护。产出 [U9C工单炉号排查K卡.md](U9C工单炉号排查K卡.md) + [U9C工单炉号查询-SQL.sql](U9C工单炉号查询-SQL.sql)。排查路径：标签炉号空白 → 查 U9C `MO_MO.DescFlexField_PrivateDescSeg1`，不要往 sMES 里找原因
- **2026-11-07 U9C 发料条码取数链（来自材料标签打印程序拆解，K-018）**：发料条码明细 = `T_U9_BarScanDetails`（`cvouchtype = N'生产领料单'`，`BarCode`/`sourcecode`=工单号/`invlot`/`iquantity`/`businessdate`）；条码扩展资料 = `Cust_U9CBarCode_BarCodeMain`（`InventoryUOM`/炉号 `CDefine1`/件号 `CDescFlexField_PrivateDescSeg4`）。与 MES 侧 `TBLWIPLOTBASIS`（按 CreateDate 取最新批次）配对。⚠️ 原程序 config.json 含 sa 明文密码，未入库（Q35）
- **2026-12-09 U9C↔MES ESB 对接机制梳理（连库+ESB WSDL/注册表免认证实测）**：沉淀 [U9C-MES-ESB对接机制.md](U9C-MES-ESB对接机制.md)（对接机制单一真源）。本轮**钉死/纠正**：①出队=U9C 触发器 outbox（`mes_u9c_wo_create_*` on `MO_MO` / `trg_…_ESB_IssueWoItem_Queue` on `T_U9_BarScanDetails`，印证 K-018）②双向 linked server（U9C→`MES`@.18、MES→`ERP`@.16）为物理通道，确认环走 U9C 反读 `MES.TBLSYSERPDOCUMENTLOG`（`sync_msg` 实证）③发扣料消费节奏 ~10s（队列 `sync_time` gap 指纹，**纠正**卡 026「7s」为界面设定值）④需求镜像 `TBLOEMOMATERIALLIST_ERP` **5s 无差别全量重推、值不变**（单行 175,506 版本/月，**补充**卡 026 §4.3「值变化才重推」）⑤`esbmodifytime` 三态（NULL/1999哨兵/正常）+ `create_message` 共享错误槽不可归因 ⑥9,512 未同步发料 = 3,128 工单本不进 home + 44 真缺口。触发器定义与 wo_state 枚举为待确认（需 sa/厂商）
