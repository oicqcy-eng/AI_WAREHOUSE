---
name: smes-backup-gap-fullmode
description: sMES_Home_Prod(192.168.200.18)恢复模式已切FULL但无日志备份+备份与库同卷E:，两个待整改备份缺口(2026-11-30连库实测)
metadata:
  node_type: memory
  type: project
  originSessionId: f5d7db23-1ce4-4d59-86af-444b70805dc8
  modified: 2026-11-30T07:36:49.393Z
---

sMES 共库 `sMES_Home_Prod`（192.168.200.18）备份体系两个缺口，2026-11-30 连库（home profile，`msdb.dbo.backupset`/`sys.database_files`）实测确认：

1. **日志备份缺失**：恢复模式已于 2026-11-30 由"简单"切"完整"（`sys.databases.recovery_model_desc='FULL'`，智能运维预警 79515238 闭环），但该库备份链自 2024-09-18 至今共 421 条**全部为全备（'D'，每日 04:00 SQLSERVERAGENT 自动跑），从未有过日志备份（'L'）**。完整模式下事务日志只增不减，不建定时日志备份计划 → LDF 撑爆磁盘 → 数据库宕机（当前 LDF 总 17GB/已用 1.2GB，切换刚发生才没爆）。**缺口：日志备份计划待 DBA 建立。**
2. **备份与库同卷**：数据库文件在 `E:\Program Files\Microsoft SQL Server\MSSQL15.MSSQLSERVER\MSSQL\DATA\`，每日全备输出在 `E:\backup\sMES_Home_Prod\`，**同在 E 卷**，违反《MES服务器管理规范》§4.2"备份不与库同物理盘"。E 卷故障连库带备份一起丢。**缺口：全备输出迁独立盘/NAS 待 DBA 整改。**

**Why**：完整模式下这两个缺口叠加 = 真宕机时既可能丢最近时段数据（无 L 回放），又可能库和备份同盘一起没。
**How to apply**：涉及该库恢复演练/扩容/告警跟进时先核对这两条是否已整改；未整改则恢复只能回到最近全备（每日 04:00），中间时段损失需如实上报。详见 [[smes-cleanup-tool-config-audit]] 同库背景、[[dont-hedge-numbers-ask-first]] 数字口径。
