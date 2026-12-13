# U9C ↔ sMES · ESB 对接机制（全链路梳理）

> **建档**：2026-12-09，连库实测（home `sMES_Home_Prod` 192.168.200.18 + u9c `HWAWAYU9CDB` 192.168.200.16）+ ESB 中心 WSDL/注册表免认证实测。
> **定位**：本文件是 U9C↔sMES 对接**机制**的单一真源。表结构/断连排查细节见 [U9C核心链路-表结构与排障.md](U9C核心链路-表结构与排障.md)；排障 SOP 见 `delivery/projects/hw-spring-mes/ops-knowledge/`。本文件只管"逻辑与机制"，不复制表字段清单。
> **事实分级**：【钉死】= 本轮只读实测可复述；【线索】= 指向上游/厂商，需确认；【旧认知纠正】= 与既有卡/台账不一致处，注明原出处。

---

## 0. 一句话总览

**U9C（用友 U9C ERP）与 sMES（鼎捷 MES）之间没有"实时事件总线"。** 靠一套 **outbox + 双向跨库轮询 + 双向 linked server** 的机制把工单、发料、用料需求、主数据搬过来：

- U9C 侧**数据库触发器**把业务动作写进**队列表（outbox）**；
- 一个**轮询引擎**（每 ~10s）扫队列 → 推给 MES 的 **SOAP EAI 端点（`wsEAI.asmx`）** → MES 落业务表；
- 推完后 U9C **反向轮询 MES 的日志表**（经 linked server `MES`）拿到"已接收"证据，再回置队列 `sync_status=1`。

全程**无即时事件、无回调**（回调配置 `CALLECID/CALLECIP` 为空，走的是拉取确认而非推送确认）。这是理解所有"同步时差/停推/未同步"现象的地基。

---

## 1. 角色与物理拓扑【钉死】

| 角色 | 地址 | 说明 | 证据 |
|------|------|------|------|
| **ESB 引擎**（鼎华 Digiwin Service Engine） | `192.168.200.20:3301` | `entry.serviceengine.cross.digiwin.com`；前端是 Vue SPA，后端 `WebService.asmx`（SOAP） | WSDL 免认证可读 |
| **MES 应用/后端** | `192.168.200.17`（AP） | sMES 生产库在 `192.168.200.18`；EAI 端点 `/sMES_Production_MESws_EAI/wsEAI.asmx` | 连库 + WSDL |
| **U9C ERP 库** | `192.168.200.16/HWAWAYU9CDB` | 用友 U9C，7554 表全 dbo | `--profile u9c` |
| **重庆 sMES** | `172.16.64.11` | 独立服务器/独立库，**不进 home 共库** | 记忆 `smes-vs-lims-system-boundary` |

**双向 linked server（本机制的物理通道，【钉死】）**：
- U9C 实例上有 `MES` → `192.168.200.18`（SQLNCLI），可从 U9C 侧 `OPENQUERY(MES, ...)` 读 MES 表。
- MES 实例上有 `ERP` → `192.168.200.16`（SQLNCLI），可从 MES 侧读 U9C 表。
- 两条都实测可跨读（`MES.TBLSYSERPDOCUMENTLOG`、`ERP.ESB_IssueWoItem_Queue` 均取到行）。→ **同步引擎直接跨库读写，不只靠 SOAP**。

---

## 2. ESB 产品注册表（免认证可读）【钉死】

`POST /WebService.asmx` → `getProdList`（无入参）返回 **6 个注册产品**：

| 产品 | id | 形态 | 关键配置 |
|------|-----|------|---------|
| sQMS（生产/测试） | `sQMS_Production` / `sQMS_Test` | WebService 产品（有 wsdl） | wsdl=…`MESws_EAI_QMS/wsEAI.asmx` |
| **sMES**（生产/测试） | `sMES_Production` / `sMES_Test` | **WebService 产品（有 wsdl）** | wsdl=`http://192.168.200.17:80/sMES_Production_MESws_EAI/wsEAI.asmx` |
| **U9**（生产/测试） | `U9C_DB_Production` / `U9C_DB_Test` | **DB 产品（无 wsdl，只填 IP）** | ip=`192.168.200.16`（生产） |

每个产品：`retrytimes=3 / retryinterval=3000ms / timezone=+8`。

**关键解读**：**U9C 注册为"DB 产品"而非 WebService** —— 它没有对外 SOAP 接口，对接走的是**它的库表（outbox 队列）**；sMES 是 WebService 产品，暴露 `wsEAI.asmx`。这决定了数据方向：
> **U9C → MES 走 outbox 队列 + MES 的 EAI 端点；U9C 反向确认走 linked server 直接读 MES 库。**

---

## 3. MES EAI 端点契约（`wsEAI.asmx`）【钉死】

`targetNamespace=http://www.imestech.com/wsEAI`（imestech=鼎捷旧称），4 个操作，**全部 string in / string out**：

| 操作 | 入参 | 用途 |
|------|------|------|
| `invokeSrv` | `InXml`（一段 XML） | 推业务报文（工单/发料/用料等）给 MES |
| `invokeSrv_ResolvedXML` | `MethodName` + `InXml` | 指定方法名的 XML 调用 |
| `callbackSrv` | `InXml` | 回调（**当前配置未启用**，见 §7） |
| `syncProd` | `InXml` | 产品/主数据同步 |

> 报文是**黑盒 XML**，具体字段以 MES 侧落表结果反推（本文件不猜字段，见 §4 落点）。

---

## 4. 入队侧：U9C 数据库触发器（outbox 模式）【钉死存在性，定义不可见】

U9C 库 `sys.triggers` 实测 13 个，与对接相关的挂载（**触发器定义对本只读账号不可读，DefLen=null，只能钉到"挂在哪张表"**）：

| 触发器 | 挂载表 | 写的队列（outbox） | 业务 |
|--------|--------|--------------------|------|
| `mes_u9c_wo_create_insert/update/delete` | `MO_MO`（工单主表） | `esb_mes_wo_create` | 工单增/改/删 → 入队 |
| `trg_T_U9_BarScanDetails_ESB_IssueWoItem_Queue` | `T_U9_BarScanDetails`（扫码明细） | `ESB_IssueWoItem_Queue` | 仓库发料扫码 → 入队 |
| `TR_PM_RcvLine_IQC_Outbox_I` | `PM_RcvLine`（采购收货行） | `esb_iqc_receipt_outbox` | 到货单 → 入队 |

**机制含义（outbox 模式）**：业务系统**只写本库队列**（与业务同事务/近事务），不感知 ESB 是否可用；队列由独立轮询消费。所以**"业务已做、数据没到 MES" ≠ 业务没做，而是队列还没被消费/或消费失败**。

MES 侧触发器（`sys.triggers` 14 个，多为业务增强，不涉 ESB 入队）；发料落点表见 §5。

---

## 5. 消费侧 + 三条数据链路的落点【钉死】

### 5.1 三条链路一张图

```
U9C 业务动作
   │ 触发器
   ▼
outbox 队列（U9C 库）            轮询引擎(~10s)              sMES 落点
────────────────────────────────────────────────────────────────────────
工单   MO_MO ─→ esb_mes_wo_create ──推/拉──→ wsEAI.invokeSrv → TBLOEMOBASIS / TBLWIPLOTBASIS
发料   T_U9_BarScanDetails ─→ ESB_IssueWoItem_Queue ─→ wsEAI   → TBLOEMOMATERIALINBASIS_ERP（已领）
                                                          并落 CUS_ESBIssueV2Event / CUS_ESBIssueBarcodeLink（匹配卡控）
用料需求(MBOM快照) ──(周期重推)──→ wsEAI.syncProd/invokeSrv → TBLOEMOMATERIALLIST_ERP（需求侧镜像）
主数据 PRD/Unit/User ──(MES 调度反向拉 SERVICE_G01)──→ 各主数据表
```

### 5.2 发料链路（钉死）

- 队列 `ESB_IssueWoItem_Queue`：`barcode == doc_no`（**发料条码即生产领料单号**，如 `Y1012612090044`），`source_cvouchtype='生产领料单'`，`issue_to_type=3`。
- **节奏**：`sync_time` 阶梯间隔分布 → **10s 为主导 gap（近30天 2,874 次 10s），其余为 10 的倍数/叠加** → 实际"每 10s 处理一小批"，非逐条即时。
- **确认闭环**：`sync_status=1` 的 `sync_msg` 全为 `ERP轮询MES.TBLSYSERPDOCUMENTLOG命中后回写成功`（47,390 条）→ **U9C 引擎跨库读 MES 的 `TBLSYSERPDOCUMENTLOG`（ERPNo=发料条码）拿到"已接收"行，才置 1**。
- **已领落地**：MES `TBLOEMOMATERIALINBASIS_ERP`（47,158 行，`QTY` 全 >0）逐工单 `SUM(QTY)` ≈ 需求表 `TBLOEMOMATERIALLIST.ORGMATERIALQTY`（实测近 7 天基本相等）。

### 5.3 用料需求/快照（钉死 + 纠正旧认知）

- **需求侧** = `TBLOEMOMATERIALLIST`（13,793 行，`ORGMATERIALQTY` 有值）：MES 校验"需求 vs 已领"读这张。
- **需求镜像** = `TBLOEMOMATERIALLIST_ERP`（**6.41M 行**，`ORGMATERIALQTY` **恒 0**）：追加式快照，只记"需求侧 BOM/用量/替代料推送历史"，**已领不进这张**（与卡 026 §4.2 一致，钉死）。
- **⚠️【旧认知纠正】** 卡 026 §4.3 说"用工单被再次重推（工单数量/BOM 修订触发）"。**本轮实测补充：存在无差别全量重推** —— 单行（`MONO+MATERIALNO`）可被重推到 **175,506 次/月**（`MO1022611010001`），间隔 ~5s（158,448 次 5s gap），**且 175,506 个版本 `STDQTY/REQUIREQTY/SUBMAT` 全相同（各 1 个 distinct 值）**。即镜像表膨胀主因是**周期 5s 快照重推，值不变**，不是"值变化才重推"。→ 6.4M 行主要由此累出；性能/存储隐患，触发任务待确认。
  - 镜像表 `MTLSyncMode=1`（全部 641 万行）、`SOURCEOFINFO=0`；`KeyMaterials=1` 占 53 万行（关键料标记）。

### 5.4 匹配卡控（钉死，沿用卡 024）

- `CUS_ESBIssueV2Event`（3,019 行，`MatchState`: 待匹配 2,155 / 已匹配 770 / 已保留 140，**仍在持续新增**，最新 2026-12-09）。
- `CUS_ESBIssueBarcodeLink`（573 行，`MatchState`: 待核对 497 / 已匹配 76，**停在 2026-11-10**）。
- **三态分离铁律**（沿用）：已发料（U9C 领料单过账）≠ 已匹配（条码绑定工单清单）≠ 已上料（`TBLWIPEQPMATERIALSTATE` 有行）。

---

## 6. 轮询/时差定量（钉死）

| 项 | 实测值 | 依据 |
|----|--------|------|
| 发扣料处理节奏 | **~10s 一批**（10s 主导 gap） | `ESB_IssueWoItem_Queue.sync_time` 近30天 gap 分布 |
| 发料"入队→确认"时差 | 中位偏长（1–60min 占 31k/47k），非"7s 即达" | `create_time→sync_time` |
| 需求快照重推 | **~5s 无差别重推**（值不变） | 镜像表单行 175,506 版本/月 |
| 主数据同步 | 产品/物料 **6h**、单位 **天**、用户 **天**（仅 3 条在跑） | `TBLSYSSCHEDULELOG` 近24h |

> **⚠️【旧认知纠正】** 卡 026 §4.4 记"发扣料 `Production_U9C_issue.wo.item.process` 每 7s"。**本轮实测数据指纹是 ~10s 阶梯**（发扣料）；7s/10s 是 ESB 监控中心界面标注的轮询设定值，队列实际消费节奏受批大小/锁竞争影响落在 10s 量级。排障时**以队列 `sync_time` 实测为准**，界面标注仅作设定参考。

---

## 7. 回调未启用 + 配置层（钉死）

- MES `TBLSYSERPSETTING`（3 行）：`EAI_TYPE=1(OTHER)` 配了 `ERP_WSURL=…3301/WebService.asmx`、`CALLEDIP=192.168.200.16`、`CALLEDID=U9C_DB_Production`，但 **`CALLECID=''`、`CALLECIP=''`（回调回传地址为空）**。
- → 与 §5.2 自洽：MES **不回调** U9C，靠 U9C **反向轮询** MES 日志确认。`callbackSrv` 端点存在但未启用。
- 旁证（沿用 `TROUBLESHOOTING_ESB_RESTFUL_EMPTY` 卡）：`RESTful URL 1/2/3 为空` 的日志洪泛 = 回调目标未配，非同步故障。

---

## 8. "未同步/待推"积压画像（本轮新增，【线索+钉死混合】）

**发扣料队列 `sync_status=0` 共 9,512 条（占 16.7%）**，按"工单是否在 home MES"拆分：

| 类型 | 工单数 | 判读 |
|------|-------|------|
| **home MES 无此工单**（该进重庆库/工单本身没同步） | **3,128** | **非故障**：共库只服务三厂/一厂，这些单本就不进 home |
| **home MES 有此工单但发料没到**（真缺口） | **44** | **真需排查**：工单在了、发料没落，扫料会卡"缺料/条码不存在" |

- 未同步记录**仍在持续新增**（近7天 407 条 / 142 工单），非纯历史遗留。
- **U9C 侧触发器覆盖起点 ~2026-04**：`esb_mes_wo_create` 里 2025 及更早工单 97% 无队列行，**2026-04 起 100% 有队列行** → 历史"未同步"多为触发器上线前存量，非当前链路断。
- 工单创建队列 `esbmodifytime` 三态（**陷阱**）：`NULL`=从未推（18,037）；`1999-01-01`=**哨兵值=已推但收到错误响应**（`create_code='0000-999999'`，如"产品主档找不到版本号"）；正常时间戳=已推成功。**判"真待推"用 `modifytime > esbmodifytime`，不能用 `esbmodifytime IS NULL` 单判。**
- `create_message`/`update_message` 是**共享"最后一条错误"槽**，常指向别的工单号（实测 2,376/2,428 行不可归因）→ **不能用来给单个工单定性**，只能当"最近报过什么错"。

**wo_state（队列）↔ MO_MO.DocState（源表）映射**（需厂商确认枚举值）：
`86↔3`(主体，疑完工/关闭)、`1↔2`(疑已审核/下达)、`87↔3/2`、`88↔3/2`、`0↔0/1`。**枚举语义为【线索】，不下定论。**

---

## 9. MES 侧调度现状（钉死，沿用 smom-platform 台账）

home 正式区 `TBLSYSSCHEDULELOG` 近24h 仅 **13 条在跑**：10 条 `RunMsg` 消息泵（300002–300011，其中 300006 **每秒**）+ 3 条主数据（PRDMTLBASIS 6h / UNITBASIS 天 / USERBASIS 天）。

**→ 工单/发料/用料同步不是 MES 侧调度驱动的**（日志无 ESB 类任务记录）：同步引擎跑在 **U9C 侧（触发器 + 轮询 + 跨库）**，MES 是被消费端 + 主数据反向拉。排查"为什么没同步"应先查 **U9C 队列**（§5/§8），再查 MES 落点，不要先查 MES 调度。

---

## 10. 速查判定（排障时 30 秒定位）

```
"工单/发料没到 MES" 报错
   │
   ├─ ① 查 home MES：TBLOEMOBASIS 有工单吗？
   │      ├─ 无 → 该工单本就不进 home（重庆/未同步），转 U9C esb_mes_wo_create 看 esbmodifytime 三态（§8）
   │      └─ 有 → 进 ②
   │
   ├─ ② 查 U9C ESB_IssueWoItem_Queue（wo_no）：
   │      ├─ 0 行 → 仓库没发料/发料扫码没入队（业务侧）
   │      ├─ sync_status=1 → 发料已确认进 MES，去查 §5.2 落点/§5.4 匹配卡控（"已发≠已匹配≠已上料"）
   │      └─ sync_status=0 → 卡队列：先判"home 有工单吗"（§8）——有=真缺口找鼎捷触发；无=不属 home
   │
   └─ ③ 发料料号 ≠ 清单料号 → 替代料未维护（MO_MOPickList.IsSubstitute/SubstitutedItem），见卡 026
```

**禁忌（沿用铁律）**：① 发料条码查 `CUS_ESBIssueV2Event`/`CUS_ESBIssueBarcodeLink`，**勿用 `tblWIPBarCode`**（成品标签主档，不含原材料 Y 开头条码）；② 不同料号/不同单位数量**不能直接比大小**；③ 字段从 SQL alias 读，不凭表名猜。

---

## 11. 待确认清单（需上游/厂商）

| # | 事项 | 指向 | 现状 |
|---|------|------|------|
| Q1 | 发扣料/工单轮询引擎的**部署位置与真实周期**（ESB 中心？U9C SQL Agent？MES 调度？） | 鼎捷/厂内 IT | 数据指纹~10s；引擎本体未直接观测 |
| Q2 | 需求镜像 **5s 无差别全量重推**的触发任务（是否可改"仅变更推"省 6.4M 行） | 鼎捷 | 疑似性能隐患 |
| Q3 | `wo_state`(0/1/86/87/88) 与 `DocState` 的**枚举真值** | 用友/鼎捷 | 本轮只钉到映射分布 |
| Q4 | 44 个"home 有工单但发料没到"的**真缺口工单**是否需批量重推 | 我方 + 鼎捷 | 待与用户确认处置 |
| Q5 | 触发器定义（`mes_u9c_wo_create_*` 等）的 SQL | 需 sa 权限 | 只读账号不可读 |

---

## 关联

- 表结构/断连：[U9C核心链路-表结构与排障.md](U9C核心链路-表结构与排障.md)
- 对接场景全集：[U9C-ESB对接场景清单.md](U9C-ESB对接场景清单.md)
- 平台层（调度/接口）：`../smom-platform/`（K-SPM-02/03/04/05）
- 排障 SOP：`delivery/projects/hw-spring-mes/ops-knowledge/`（卡 009/021/024/026、快速判定规则 §五/§五之三）
- 记忆：`esb-monitoring-u9c-sync`（ESB 监控中心取证入口）
