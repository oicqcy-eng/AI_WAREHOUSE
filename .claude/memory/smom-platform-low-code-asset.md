---
name: smom-platform-low-code-asset
description: sMES 低代码平台（sMOMDev/20191）资产位置与两个必踩陷阱：启停状态取调度侧不取任务侧；定时任务执行痕迹在 TBLSYSSCHEDULELOG 不在平台界面
metadata:
  node_type: memory
  type: project
  originSessionId: 72d1cc25-ff81-4481-bcb7-b713931599ad
  modified: 2026-12-08T17:06:47.400Z
---

用户口中「低代码平台也有 API 调度」= **鼎华 DigiHua sMOMDev**，资产库在 `agent/mes-implement-expert/data/smom-platform/`（2026-12-08 建档，归属：跨厂区共用）。

入口：开发端 `192.168.200.17:20191`；应用后端 `/sMES_Test_backend/`(sMES_Home_Test) 与 `/sMES_Prod_backend/`(sMES_Home_Prod)。URL 的 `paramsCode` 是环境路由码。

只读工具 `agent/mes-implement-expert/tools/smom-api.js`（`login`/`call`/`ledger`/`raw`），写操作路径硬拦截无绕过开关；凭据在 gitignore 的 `config/smom.local.json`。

**两个陷阱（都已实测踩过）：**
1. 任务(JobQuery) 与 调度(ScheduleQuery) 各有一个 `state`，对 300002~300038 整段相反（47 条不一致）。**启停必须取调度的 state**。取任务侧会得「36 条启用」，正确是 **13 条**。验证法：`ScheduleQuery.state==='Normal'` 条数 == `TBLSYSSCHEDULELOG` 近 24h `DISTINCT ScheduleName` 数。
2. 平台界面/API 侧 `enableLog=false` 且 `ScheduleRecord` 返回空 → 看着像"定时任务没留痕"，**错**。真值在 `sMES_Home_Prod` 的 `TBLSYSSCHEDULELOG`（实测 103 万行、滚动约 3 周，含 StartTime/EndTime/TimeConsuming/Exception）。勿用 `TBLSCHAUTORUNJOB/QUEUE/LOG`（老调度器遗留，停在 2023-04）。

**2026-12-08 实测基线**：正式区 69 任务/68 调度/启用 13；实体 2830（客制 Custom 仅 140）；页面 265；接口 1405。真正在跑的主数据同步只有 3 条（产品/物料 6h、单位、用户），其余 ERP 主数据同步全部 Paused。安全问题 7 条见该目录 `安全问题清单.md`。

勿由接口/实体清单推断字段（swagger 仅 1 个 schema）——字段口径回 [[smes-dictionary-coverage-gap]] 或连库 `sys.columns`，参见 [[verify-field-from-sql-not-guess]]。体系边界沿用 [[smes-vs-lims-system-boundary]]。
