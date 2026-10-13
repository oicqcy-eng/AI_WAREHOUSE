---
name: smes-vs-lims-system-boundary
description: 华纬多系统/多服务器拓扑：共库sMES_Home_Prod(除重庆/无锡泽根外的sMES)、独立服务器(重庆sMES/无锡泽根sMES/LIMS)、独立系统(U9/玖坤)，资产按系统分库
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-21T14:18:19.863Z
---

华纬 MES 项目存在**多系统、多服务器**体系，资料/资产按系统分库，不得混放。**服务器拓扑（2026-08-14 用户确认）**：

1. **sMES 共库**—— `192.168.200.18/sMES_Home_Prod` 一个库：三厂小簧/一厂大簧/二厂大簧等**除重庆、无锡泽根外**的 sMES 全在此库；通用资产（数据字典 `data/smes-621/`、通用查询 `data/smes-621-sql/`）一份共享，各厂区不复制；厂区限定 SQL 进 `input/<厂区>/sql/`。查询默认 profile `home`
2. **独立 MES 服务器**—— **重庆 sMES、无锡泽根 sMES** 各自独立服务器/独立库，非共库；查询走 `--profile cq / 泽根`（`config/db.local.json` profiles），不能用 home 连接
3. **LIMS 实验室系统**—— 独立服务器独立库（`data/lims/`），与 sMES 不相通，不混入 smes-621*
4. **U9C ERP**（用友）—— 独立服务器 **`192.168.200.16/HWAWAYU9CDB`**（SQL Server 2019，7554 表全 dbo）；**2026-08-21 已连库启用**（`--profile u9c`，只读账号 u9_readonly_user，凭据仅 db.local.json）；IQC 对接核心表 `esb_iqc_receipt_outbox`（到货单同步队列，29 列，8-21 有测试单）；资产 `data/u9-sql/`（[[u9c-db-connected]]）；MES 从 U9 取数的接口查询
5. **老 MES 玖坤**—— 华纬上一代旧系统，仅涉点检表导出（见 [[smes-vs-jiukun-system-boundary]]）

**Why:** 用户 2026-08-14 明确更正——重庆并非与三厂/一厂共库，而是**独立服务器**（无锡泽根同）。早期「三厂小簧/一厂大簧/重庆共库」的说法作废。若不区分服务器拓扑，会把重庆查询误发到 home 连接、把独立库资产混入 smes-621。
**How to apply:** 归档资料先判体系/服务器（重庆/泽根/LIMS→各自独立；sMES 通用→smes-621*；U9→u9-sql）；查库先选对 profile（`--profile cq`）；归属拿不准时按 [[input-archive-ask-when-unclear]] 请用户判断。规则已固化 CLAUDE.md「系统体系与共享资产（2026-08-14 修正）」。
