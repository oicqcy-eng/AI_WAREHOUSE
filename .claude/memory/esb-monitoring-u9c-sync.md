---
name: esb-monitoring-u9c-sync
description: ESB监控中心(192.168.200.20:3301)是反查U9C↔sMES同步逻辑的取证入口；同步机制=入队+定时轮询，非即时事件
metadata:
  node_type: memory
  type: reference
  originSessionId: 6801fdc1-422c-4d9a-bc9b-1c00a46d5125
  modified: 2026-12-09T03:46:46.701Z
---

**ESB 平台（鼎华智能）取证入口**：`http://192.168.200.20:3301`。用户 2026-12-08 提供账号，**凭据不入仓/不入记忆**，需要时现问。

**为什么值得记**：`TBLOEMOMATERIALLIST_ERP`（MES 侧镜像表）只记录"收到什么"，不记录"U9C 侧为什么推/没推"。ESB 监控中心能补上这块——**点开服务监控事件详情，直接暴露 U9C 侧同步 SQL**，可反推接口逻辑与替代料物理落点。

**两个取证动作**：
1. **监控中心 → 定时任务页**：看同步频率（界面标注 工单新增 每 10s、发扣料 每 7s）。⚠️ **2026-12-09 连库复核纠正**：队列 `sync_time` 的 gap 指纹显示发扣料**实际消费节奏 ~10s 一批**（近30天 10s gap 2,874 次为主），7s 是 ESB 界面设定值、非实测落库节奏。排障以队列 `sync_time` 为准，界面标注只作设定参考。
2. **监控中心 → 服务监控**：按"业务关键词 = 工单号"搜 → 点开事件详情。详情 textarea 里有 U9C 侧完整 SQL（发扣料 SQL 暴露了 `MO_MOPickList` 的 `IsSubstitute`/`SubstitutedItem` 替代料逻辑与 `std_qty=ROUND(STDReqQty/ProductQty,8)` 重算逻辑）。

**2026-12-09 全链路重梳理**（连库 home+u9c + ESB WSDL/注册表免认证实测），单一真源见 `agent/mes-implement-expert/data/u9-sql/U9C-MES-ESB对接机制.md`。要点：
- **outbox 模式**：U9C 侧**数据库触发器**入队（`mes_u9c_wo_create_*` on `MO_MO`；`trg_…_ESB_IssueWoItem_Queue` on `T_U9_BarScanDetails`；`TR_PM_RcvLine_IQC_Outbox_I`），业务动作只写本库队列，不感知 ESB 可用性 → "业务已做没到 MES"≠业务没做，是队列未消费/消费失败。
- **双向 linked server = 物理通道**：U9C 实例 `MES`→192.168.200.18、MES 实例 `ERP`→192.168.200.16（SQLNCLI）。**确认环**：U9C 引擎跨库读 `MES.TBLSYSERPDOCUMENTLOG`（ERPNo=发料条码）命中后才置 `sync_status=1`（`sync_msg` 实证"ERP轮询MES…命中后回写成功"）。回调配置 `CALLECID/CALLECIP` 为空 → 走拉取确认非推送回调。
- **需求镜像 5s 无差别全量重推**：`TBLOEMOMATERIALLIST_ERP`（6.4M 行）单行可重推 175,506 次/月、值不变——**纠正**"值变化才重推"旧认知；6.4M 行膨胀主因在此（性能隐患，待确认触发任务）。
- **积压画像**：发扣料 `sync_status=0` 共 9,512 条 = 3,128 工单本不进 home（重庆/未同步，非故障）+ **44 真缺口**（home 有工单但发料没到，需排查）；未同步仍在持续新增。
- **判定陷阱**：`esbmodifytime` 三态（NULL=未推 / 1999-01-01 哨兵=已推但报错 / 正常=成功）；`create_message` 是共享"最后一条错误"槽、常指向别工单，**不可给单工单定性**。

**关联**：[[issue-barcode-matching-tables]]（已发料≠已匹配≠已上料）、[[u9c-issue-check-ops-knowledge-first]]（查 U9C 发料先 grep ops-knowledge）。完整机制（表结构/快照/重推/替代料落点/速查判定）见 `data/u9-sql/U9C-MES-ESB对接机制.md` + 排障卡 `delivery/projects/hw-spring-mes/ops-knowledge/2026-12-08_三厂小簧_sMES_工单用料状态_数量不足.md` §4。
