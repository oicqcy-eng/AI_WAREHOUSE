---
name: u9c-db-connected
description: U9C ERP数据库已连库启用(2026-08-21)：192.168.200.16/HWAWAYU9CDB/--profile u9c/只读，IQC对接核心表esb_iqc_receipt_outbox，资产data/u9-sql/
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-21T14:38:43.502Z
---

华纬 **U9C ERP（用友）数据库已连库启用（2026-08-21）**，用户提供连接信息后完成配置。

- **连接**：`192.168.200.16:1433 / HWAWAYU9CDB`（SQL Server 2019, 15.0.2000.5；7554 表全 dbo schema）；账号 `u9_readonly_user`（只读），凭据仅存 `agent/mes-implement-expert/config/db.local.json`（gitignore 不入库）
- **用法**：`node agent/mes-implement-expert/tools/query-mes.js <file> --profile u9c`（相对路径基于 cwd=仓库根）
- **IQC 对接核心表**：`esb_iqc_receipt_outbox`（U9C→MES 的 IQC 到货单同步队列，29 列，ESB 中台 outbox 模式，与发料队列 ESB_IssueWoItem_Queue 同构）；8-21 实测 1 条测试单 `TEST-IQC-20260821-001`（待检）；`sync_status=0` 待同步主查
- **资产**：`agent/mes-implement-expert/data/u9-sql/`（U9C_IQC到货单查询-SQL.sql 4视角模板 + U9C数据库字典-基础.md（含 esb_iqc_receipt_outbox 29列 + **esb_mes_wo_create 工单同步状态表 11列**）+ **U9C核心链路-表结构与排障.md** 断连对冲手册：IQC到货单/发料/工单/物料/单位五链路 + 超宽表关键字段 + 环节拆分 + 排障点 + **U9C全量表清单.md+csv**（7554 表断连地图/180 模块/ESB 接口层仅 5 表））
- **关联任务**：T-f768f52017（IQC 来料检对接 U9）、T-ea50fe8918（IQC 数据源配置模拟前置 8-28）

**Why:** U9C 是独立系统/独立服务器（见 [[smes-vs-lims-system-boundary]]），与 sMES 共库/重庆 profile 完全不同，连错 profile 报「找不到 profile」或查不到表；IQC 对接（T-f768f52017）目前唯一能直接取数的连库通道。
**How to apply:** 查 U9C 数据用 `--profile u9c`，先看 `data/u9-sql/U9C数据库字典-基础.md` 已实测表；新模块用到时按「用到即验证」沉淀，不全量扫 7554 表；队列 sync_status 由 MES 侧消费更新，AI 连库只读绝不 UPDATE。
