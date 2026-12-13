# 知识卡片 — sMES 低代码平台（K-SPM 系列）

> 编号 **K-SPM-01** 起，与 `smes-621/`（K-621）、三厂小簧项目（K-0xx）区分。
> 全部来自 2026-12-08 实测（平台 API 只读 / 公开 swagger / 连库 `sys.*` / 开发端界面）。未采用厂商文档，未做推测补全。
> 五要素沿用仓库惯例：业务对象 / 关键对象 / 口径 / 接口规则 / 待确认项。

---

## K-SPM-01：低代码平台的三层结构与入口

- **业务对象**：sMES 的开发、配置与调度后台本体（鼎华智能 DigiHua sMOMDev v2.0.0-release1-396）
- **关键对象**：
  - 开发端 `http://192.168.200.17:20191/`（工作台 + 开发框架）
  - 应用后端 `/sMES_Test_backend/`（库 `sMES_Home_Test`）、`/sMES_Prod_backend/`（库 `sMES_Home_Prod`）
  - 两区版本均 6.2.2，状态「待发布」；AP 均 `192.168.200.17:80`，DB 均 `192.168.200.18:1433`
  - 开发端六大功能：**我的应用 / 数据模型 / 页面设计 / 业务流程 / 报表图表 / 标签打印**
  - URL 的 `paramsCode` = 环境路由码（换码切环境），`targetModule=myApp` 指定进入的模块
- **口径**：平台层（sMOMDev，270 个基础接口）≠ 应用层（sMES 产品，1405 个接口）。同一 `Module_*` 命名在两处都出现，不要混。
- **接口规则**：登录 `Module_SYS/API/Login`，请求头 `Account / Password / Session-Id / Client-Language`；`Client-Language` 必须是枚举值 `zh_CN`/`zh_TW`/`en_US`，写 `zh-CHS` 等会 500。
- **待确认项**：见 Q-01（`paramsCode` 是否含权限语义）。

---

## K-SPM-02：「API 调度」= 任务 + 调度两层（启停以调度为准）

- **业务对象**：MES ↔ ERP 定时集成、IIoT 自动出站、报工抛转
- **关键对象**：
  - `Module_BP/API/JobQuery` → **任务**：`type=API`、`target=Module_JOB.API.XXX`、`request`（JSON，含 `JOBNO` 与 `PARAMETER01..10`）
  - `Module_BP/API/ScheduleQuery` → **调度**：`jobName` 配对任务、`trigger{triggerType(Simple|Cron), frequency, interval, executeTime, cron}`、`state`
  - 正式区：任务 **69** 条 / 调度 **68** 条；测试区：各 **32** 条
- **口径（关键，易踩）**：
  - 启停状态 **必须取调度的 `state`**（`Normal`=启用 / `Paused`=暂停）。
  - **任务与调度的 state 对 300002~300038 整段相反**（实测 47 条不一致）。取任务侧会得出「36 条启用」的错误答案；取调度侧为 13 条。
  - 交叉验证法：`ScheduleQuery.state==='Normal'` 的条数 = `TBLSYSSCHEDULELOG` 近 24h 的 `DISTINCT ScheduleName` 数。2026-12-08 实测两侧均为 **13**，完全吻合。
- **接口规则**：`ScheduleExecute`（立即执行）/ `ScheduleControl`（启停）/ `JobTest`（测试）均为**写操作**，本仓库工具已硬拦截。
- **待确认项**：Q-02（任务 state 为何与调度相反——是否为平台已知行为）。

---

## K-SPM-03：正式区真正在跑的只有 13 条调度，主数据同步只剩 3 条

- **业务对象**：哪些集成在当前生产环境真实生效
- **关键对象**（近 24h 有执行记录，`TBLSYSSCHEDULELOG` 实测）：

  | 调度 | 频率 | 24h 执行次数 | 目标 |
  |---|---|---|---|
  | 300002–300005, 300007–300011 | 每分钟 | 各 1447 | `Module_JOB.API.RunMsg`（消息泵） |
  | 300006 | **每秒** | 6273（含 497 次重叠失败） | `Module_JOB.API.RunMsg` |
  | PRDMTLBASIS 产品/物料 | 每 6 小时 | 4 | `Module_JOB.API.MESCallERPPRDMTLBasis` |
  | UNITBASIS 单位 | 每天 09:00 | 1 | `Module_JOB.API.MESCallERPUnitBasis` |
  | USERBASIS 用户 | 每天 09:00 | 1 | `Module_JOB.API.MESCallERPUserBasis` |

- **口径**：其余 ERP 主数据同步——客户、供应商、设备、仓库、储位、作业站、作业站群组、班别、部门、模治具、良品入库单别、产品流程、物料供应商对应——**全部处于 Paused**。报工抛转类（`ERPWOWorkReportData_Daily` 日结抛 ERP、`WOWORKREPORTDATA_sMES` 分量抛转、`WorkReportDataOffline`）同样 Paused。
- **接口规则**：暂停 ≠ 未配置。配置与参数都在（`PARAMETER01=SERVICE_G01`），只是不触发。恢复只需启用调度。
- **待确认项**：Q-03（300006 每秒是否刻意）、Q-04（主数据同步为何被批量暂停，是否改走别的链路）。

---

## K-SPM-04：定时任务的执行痕迹在数据库，不在平台界面

- **业务对象**：排障「主数据/报工为什么没同步过来」
- **关键对象**：
  - 平台侧：所有任务 `enableLog=false`；`Module_BP/API/ScheduleRecord` 返回 `{"data":[]}`；`Module_SYS/API/APIExecuteLogQuery` 亦空
  - **数据库侧真值**：`sMES_Home_Prod` 的 `TBLSYSSCHEDULELOG`
    - 实测 **1,029,866 行**，最早 2026-11-16、最新到抓取时刻 → 滚动窗口约 **3 周**
    - 字段：`ExecuteType / JobName / JobType / JobTarget / ScheduleName / Request / Result / Exception / StartTime / EndTime / TimeConsuming / NextTime / ISSUESTATE`
- **口径**：**不要因为平台界面没记录就判定"没有执行痕迹"**。`NextTime` 恒为 `1900-01-01`（该字段不可用于预测下次执行）。
- **接口规则**：巡检 SQL 见 [安全问题清单.md](安全问题清单.md) 末尾；执行走 `tools/query-mes.js`（只读账号）。
- **反例警示**：`TBLSCHAUTORUNJOB` / `TBLSCHAUTORUNQUEUE` / `TBLSCHAUTORUNLOG` 是**老调度器遗留**——`LASTRUNTIME` 停在 2023-04、QUEUE/LOG 均 0 行、`ENABLE` 字段取值混乱（`1`/`True`/`False` 三种并存）。**用它们判断当前调度状态会得出错误结论。**

---

## K-SPM-05：对外集成入口 = `Module_EAI`（12 个），不是 OAPI

- **业务对象**：ERP ↔ MES 的业务事件对接
- **关键对象**（正式区，`Module_EAI/API/*`，全 POST）：

  | 接口 | 对应业务 |
  |---|---|
  | `wo_create` / `wo_update` / `wo_status_process` | 工单建立/更新/状态 |
  | `issue_wo_item_process` | 发料（对应我方 `ESB_IssueWoItem_Queue` 链路） |
  | `outsourcing_process` / `outsourcing_purchase_stockin_create` | 工序委外 / 整程委外收货 |
  | `partial_out_create` / `partial_in_delete` / `partial_out_vendor_delete` | 分量报工出站/进站删除 |
  | `qc_data_update` / `iot_qc_get` | 质量数据更新 / IIoT 质量取数 |
  | `vendor_duedate_reply` | 供应商交期回复 |

- **口径**：`Module_BP/API/OAPIQuery` 当前 **0 条注册**，`Module_BP/API/ESBQuery` 亦 0 条 → **平台自己的开放 API 目前没用起来**，对外集成走 EAI + 调度器反向拉 ESB（`SERVICE_G01`）。
- **接口规则**：与既有资产对齐——U9 侧见 `data/u9-sql/`；ESB 接口地址见 `ops-knowledge/快速判定规则.md`（`wsEAI.asmx`）。委外口径见记忆 `weiwai-u9c-purchase-side-only`（U9C 走采购侧整程委外，工序级委外单据全 0 张）——本卡 `outsourcing_process` 即 MES 侧的工序委外入口，两侧口径需对照使用。
- **待确认项**：Q-05（EAI 各接口的请求体结构 swagger 未定义，需实测或向厂商取）。

---

## K-SPM-06：数据模型 2830 实体，客制面只有 140

- **业务对象**：判断「改动这个模型会影响哪片」
- **关键对象**（`Module_Meta/API/MetaEntityQuery`，正式区）：
  - 包类型：**Standard 1636 / Industry 943 / Custom 140 / Infrastructure 108 / Cache 3**
  - 模块头部：QCI 677、SYS 359、PRD 209、WIP 146、QCS 132、QAM 89、EQP 88
  - `packageType=Custom` 才是我方/现场的客制面，其中含 **报表看板 25 个**（三厂小簧数采看板、二厂大簧车间管理看板、全厂MES活跃热力图、SQL效能监控看板…）与 **标签模板 30+ 个**（`LabelDesigner_*.rdlx`：稳定杆新流转卡（热成型/冷弯）、金晟下料拆批打印、Runcard…）
- **口径**：
  - 实体名带 `PD1xx_`/`EP1xx_`/`UR1xx_`/`PM302_` 前缀的是**页面派生的子模型**（表单视角），**不等于数据库表**。
  - 存在 `moduleA/B/C/E/F/G` 这类**未命名模块**（共 209 个实体，绝大多数 `Standard`），内容实为日结报工相关表（如 `moduleC.TBLWIPCONT_DAILYWORKREPORT_ERP`）——**模块名不可作为业务归类依据**，看 `displayText`。
- **接口规则**：字段级定义回 `data/smes-621/` 或连库 `sys.columns` 实测。**勿从实体清单推断字段**（参见记忆 `verify-field-from-sql-not-guess`、`smes-dict-flattens-tables`）。
- **待确认项**：Q-06（未命名模块成因）。

---

## K-SPM-07：平台能力盘点 —— 有哪些能力、缺哪些痕迹

- **业务对象**：判断「我方提的需求，平台本身有没有能力」
- **关键对象**（正式区 1405 接口 / 30 模块，头部）：QCI 421、SYS 129、PRD 123、Meta 108、QAM 73、BP 58、JOB 52、EQP 44、OP 35、USR 34
- **口径（三层必须分开，见记忆 `capability-vs-sedimentation-gap`）**：
  1. **平台能力存在**： swagger 有此接口
  2. **已配置**：对应任务/调度/页面/模型已建立
  3. **已启用/在跑**：`TBLSYSSCHEDULELOG` 有执行记录
  三层不能互相替代。例如「日结报工抛转至 ERP」三层都齐（接口有、任务有、调度有），但第 4 层 **Paused** → 实际不跑。
- **接口规则**：平台内置能力清单还包括 报表图表（`ActiveReport*`，RDLC 定义）、标签打印（`LabelDesigner`）、多语管理（`LocalizationQuery` 111,277 条术语，含简/繁/英 → **可作报错文案反查接口名的索引**）。
- **待确认项**：Q-07（多语字典是否已用于生产报错文案，能否用于排障定位）。

---

## K-SPM-08：多语字典可作为「报错 → 接口」的定位工具

- **业务对象**：拿到 MES 报错文案后定位是哪个接口/校验抛的
- **关键对象**：`Module_SYS/API/LocalizationQuery`，**111,277 条**，字段 `chs / cht / en / key / packageType / moduleName / entityName / region / field / property`
- **口径**：`key` 结构为 `模块.Module_XX.<动作>.<region>.<property>`，例如：
  - `META.Module_Meta.CollectionMetaCreate.API.Validate.NameNotNullable` → 「编号栏位为必填」
  - `META.Module_Meta.CollectionMetaCreate.API.Validate.DataTypeIsExists` → 「编号{0}已经存在」
  → **报错中文文本 → key → 直接指向抛错的接口与校验点**。
- **接口规则**：排障流程候选：截图 OCR 取报错文本 → 查本字典拿 key → 定位接口 → 连库或看日志取上下文。与既有 `troubleshoot-mes` 工作流可衔接。
- **待确认项**：Q-07。字典 111k 条尚未落地成本地可检索资产（见 Q-07）。

---

## K-SPM-09：客户已在平台内自建 23 个看板 + 36 个标签模板（勿重复造）

- **业务对象**：我方出的看板/报表/标签，与平台里已存在的客制物对照
- **关键对象**（`packageType=Custom`，正式区）：
  - **看板/报表 23 个**（`RPT.*`）：三厂小簧数采看板、三厂小簧设备管理看板、三厂小簧质量监控看板、三厂小簧车间综合管理看板、三厂小簧产量追溯报表、一厂大簧数采看板、二厂大簧数采/设备/质量/车间管理看板、二厂大簧产量查询报表、二厂大簧工序监控看板、二厂大簧报工差异周报、二厂稳定杆数采看板/产量查询报表、三厂材料数采看板、三厂材料全流程追溯报表、材料车间综合管理看板、M4 阶段健康度衡量看板、全厂MES活跃热力图看板、SQL效能监控看板、手机产量查看报表
  - **标签模板 36 个**（`SYS/PFM.LabelDesigner_*.rdlx`）：稳定杆新流转卡（热成型 / 冷弯）、金晟下料拆批打印、金晟热校正新打印机、金晟冷弯新流转卡、Runcard / RUNCARDMASTER_1 / RUNCARDDETAIL_1、ANDON0003、BARCODE-001~009 / 0010x / 101 / 20001 / 30001、JS0400、SCXHPQC01、稳定杆 P0299371(FY前)
  - 其他客制：产品工价表 `TBLCusSalary(Basis)`、制样批次关系 `TBLCUSSAMPLEBATCHMAP`、制样审批清单 `B0503A`、生产批号查询 `CUS.GCSCPXKCX`、H5 菜单设置 `SYS.H5MenuSetting`
- **口径**：这些是**平台内的运行对象**，改它们等于改生产配置；我方若要出同类看板，先确认平台里是否已有，避免两套口径并行。
- **接口规则**：读取 `Module_SYS/API/ActiveReportQuery`（9 份 RDLC 定义，含 `reportContext` XML）；标签同理。
- **清理候选（已实测存在，建议确认是否为遗留）**：
  - `RPT.百度` —— 名为「百度」的报表对象，疑为试验遗留
  - `PFM.LabelDesigner_正式区！.rdlx` —— 名为「正式区！」的标签模板，疑为标记/试验遗留
  - `SYS.LabelDesigner_BARCODE-TEST.rdlx` —— 名为 TEST 的标签模板
- **待确认项**：Q-12（上述三项是否可清理）、Q-13（平台看板与我方 output 看板的关系与归口）。

---
