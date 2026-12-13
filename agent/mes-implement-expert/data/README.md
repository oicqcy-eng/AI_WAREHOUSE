# data — 数据资产

**MES实施专家** 的数据模型与样本。**原则**: 只存数据字典与脱敏样本，客户现场数据不入库。

## 文件说明

| 文件 | 用途 |
|------|------|
| `dictionary.md` | 数据字典：Agent 会引用的业务数据字段定义 |
| `samples.md` | 脱敏样本数据：few-shot/评估用 |
| `smes-621/` | 通用 SMES 数据字典（sMES_Production_61100，192表）解析库，见下方说明 |
| `smes-621-sql/` | 鼎捷 sMES 通用查询 SQL 资产库，见下方说明 |
| `smes-v61-training/` | **鼎捷 MES V6.1 官方培训沉淀库**（标准功能 vs 客户实测差异，跨客户通用产品知识），见下方说明 |
| `mes-module-taxonomy.md` | **鼎捷标准能力 ↔ Worklog 业务模块对照表**（三层结构：能力层/沉淀层/厂区适用层），跨厂区通用 |
| `u9-sql/` | **U9 ERP（用友）接口查询 SQL 资产库**（MES←U9 发料取数），见下方说明 |
| `iiot/` | **鼎华智能 IIoT 数采平台资产库**（重庆数采系统，独立于 sMES；时序数据在 InfluxDB 8086），见下方说明 |
| `smom-platform/` | **sMES 低代码平台（DigiHua sMOMDev）资产库**——开发端/调度后台：接口清单、任务与调度台账、数据模型清单、页面清单、安全问题清单，见下方说明 |

## smes-621 数据字典（通用）

> `smes-621/` 是从客户数据字典《SMES_621数据库设计文档20250313.html》解析 + 连库实测补录的**通用 MES 数据字典**（数据库 sMES_Production_61100，**580 表**：192 主字典 + 68 核心查询表补录 + 320 真·生产独有业务核心批量补录）。原件存本目录 `smes-621/raw/`（gitignore）。

- 入口: `smes-621/README.md`（模块地图）
- **16 个模块文件**: `01-wip-workorder.md` … `08-andon-system-erp.md`（主字典 192 表）+ `09-core-ops-补录.md`（68 张核心查询表补录，2026-08-21）+ `10-wip-补录.md`~`16-usr-oem-补录.md`（320 张真·生产独有业务核心批量补录，2026-08-23）
- 领域提炼: `smes-621/knowledge-cards.md`（K-621 系列）
- 引用方式: 回答字段/表结构问题时可查 `[smes-621]`

## smes-621-sql 通用查询 SQL 资产库

> `smes-621-sql/` 是鼎捷 sMES 数据库（`sMES_Production_61100`）内的**通用查询 SQL**，与 smes-621 数据字典配套。
> **体系边界**：本目录 SQL 均为**鼎捷 sMES** 查询，与**老 MES（玖坤）无关**（玖坤仅涉及设备点检表导出专项，见 task T-970e6a2c96）。

- 入口: `smes-621-sql/README.md`（查询清单 25 个）+ `file_index.md`
- 引用方式: 回答查询类问题时查 `[smes-621-sql]`

## smes-v61-training 鼎捷 MES V6.1 官方培训沉淀库

> `smes-v61-training/` 是**鼎捷 sMES V6.1 官方培训简报**的学习沉淀（跨客户通用产品知识，不绑定任何具体项目/厂区）。官方培训为标准功能，对应客户有实施差异，沉淀均以**自我批判/自我验证**视角记录「标准功能 vs 库内实测差异」。
> 学习进度：2026-08-23 第一批 5 模块（PL101/201/208/210/214）；2026-08-24 第二批 8 模块（PL111/102/103/104/202/204/205/207），**13 模块全部分析沉淀完毕**，用户后续会继续投放剩余模块。

- 入口: `smes-v61-training/README.md`（模块清单 + 差异判定图例 + 流程图资产说明）
- 模块文件（13 个，含各模块功能点位全录）：`PL101-生产模型管理.md`（45 点位）`PL102-设备稼动管理.md` `PL103-工单管理.md` `PL104-生产任务中心.md`（45 作业，8 模块最大）`PL111-系统配置.md` `PL201-设备维保.md` `PL202-车间物料管控.md` `PL204-eSOP.md` `PL205-模治具寿命管理.md` `PL207-Andon预警.md` `PL208-追溯.md` `PL210-看板管理.md` `PL214-IIoT.md`
- **流程图资产**: `smes-v61-training/flows/<模块>/` 精选代表图（每模块 5-8 张，随 md 入库，文件名保留 `PL1XX_模块名_pXXX_N.png` 可回溯）；全量 2100+ 图在本地 `raw/flows-all/`（gitignore）+ 每模块 `INDEX.md` 图片索引
- 原件 PDF: 存本地 `smes-v61-training/raw/`（gitignore）
- 引用方式: 回答鼎捷 MES 功能/模块操作/标准流程问题时查 `[smes-v61-training]`

## u9-sql U9 ERP 接口查询 SQL 资产库

> `u9-sql/` 是 **U9 ERP（用友）** 接口查询 SQL，MES 从 U9 取发料/领料数据的接口契约，与 sMES 数据库查询分开放。

- 入口: `u9-sql/README.md`（业务背景 + 表结构）+ `file_index.md`
- 关键表: `ESB_IssueWoItem_Queue`（发料队列）`MO_MOPickList`（领料清单）`MO_MO`（工单）`CBO_ItemMaster`（物料）`Base_UOM`（单位），跨库关联 MES `TBLOEMOBASIS`
- 引用方式: 回答 U9 接口/发料同步类问题时查 `[u9-sql]`

## iiot 鼎华智能 IIoT 数采平台资产库

> `iiot/` 是**重庆数采平台**（鼎华智能 IIoT v2.2.6.0）的资产库。数采实时数据在 **InfluxDB(8086)** 时序库，**不落 sMES**；MES 与数采当前各自为政（2026-08-14 探查）。
> 体系边界：IIOT ≠ sMES ≠ LIMS ≠ U9，四套独立系统互不混入。

- 入口: `iiot/README.md`（服务器拓扑/端口/凭据现状/待打通点）
- 引用方式: 回答数采/采集数据类问题时查 `[iiot]`

## smom-platform sMES 低代码平台资产库

> `smom-platform/` 是 **sMES 低代码开发/调度后台**（鼎华智能 DigiHua sMOMDev v2.0.0）的资产库。用户口中「低代码平台也有 API 调度」即此系统。
> 三个入口：开发端 `192.168.200.17:20191`、测试区 `/sMES_Test_backend/`、正式区 `/sMES_Prod_backend/`（同 AP 同 DB）。
> 体系边界：本目录只记**平台层**（能力/调度/模型/页面）。业务表结构 → `smes-621/`；查询 → `smes-621-sql/`；U9 → `u9-sql/`；IIoT → `iiot/`。

- 入口: `smom-platform/README.md`（体系定位 + 三条最该记住的结论）+ `file_index.md`（SPM-0xx）
- 关键成果: 接口清单 1405 条 / 任务 69 + 调度 68（**启用 13**）/ 实体 2830（客制 140）/ 页面 265 / 安全问题 S-01~S-07
- 只读工具: `tools/smom-api.js`（`login` / `call` / `ledger` / `raw`），写操作路径硬拦截无绕过开关；凭据 `config/smom.local.json`（gitignore）
- 引用方式: 回答「平台有没有某能力」「定时任务为什么没跑」「MES↔ERP 接口入口」类问题时查 `[smom-platform]`

## 与业务模块数据的关系

| 数据 | 源头 | 说明 |
|------|------|------|
| 工单/排程 | `manufacturing/work-order/` `scheduling/` | 本目录只引用字段定义 |
| 设备OEE | `manufacturing/equipment/` | 同上 |
| 质量NCR | `manufacturing/quality/` | 同上 |
| 追溯批次 | `manufacturing/traceability/` | 同上 |

## 规范

1. **字典先行**: 任何被 Agent 引用的字段先入 `dictionary.md`
2. **脱敏**: 样本数据客户名/人员名/真实编码一律替换（如「机加工厂A」）
3. **真实数据查询**: 通过 `tools/query-templates.sql` 只读查询，不落地入库
