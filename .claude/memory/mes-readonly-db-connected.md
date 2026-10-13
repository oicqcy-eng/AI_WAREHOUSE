---
name: mes-readonly-db-connected
description: MES(sMES_Home_Prod)只读连库已启用——工具query-mes.js、凭据db.local.json(gitignore)、账号仅db_datareader
metadata: 
  node_type: memory
  type: project
  modified: 2026-08-23T01:38:14.596Z
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
---

MES 只读连库 **2026-08-14 启用**，链路上线可用：

- **库（home）**：`sMES_Home_Prod` @ 192.168.200.18:1433（SQL Server 2019，账号可访问的唯一 sMES 库；README 旧记 `sMES_Production_61100` 为鼎捷标准命名非实际库名）
- **库（cq 重庆）**：`sMES_Home_Prod` @ 172.16.64.11:1433（独立服务器，2026-08-14 接入；设备 **98 台拆两产线**：`EQ-CQSPR-*` 弹簧线 40 + `EQ-CQSTB-*` 稳定杆线 58，2026-08-15 复核较 08-14 的 86/28 增 12 台工业机器人，见 c_q_mes/knowledge/设备口径卡.md）
- **账号**：home=`hwmes_read_user`、cq=`hwcqmes_read_user`，均仅 `db_datareader`（CONNECT+SELECT，无写角色）——实测权限声明确认只读
- **运行器**：`agent/mes-implement-expert/tools/query-mes.js`（node mssql 驱动，强制首关键字 SELECT、禁写关键字、行数封顶默认100、`-q`/文件/`-p`占位/`--out csv`/`--show N` 多查询/`--profile <name>` 多服务器）
- **凭据**：`config/db.local.json`（gitignore 不入库，含 `profiles.home`/`profiles.cq`）+ 模板 `db.local.example.json`（入库）；环境变量 `MES_DB_SERVER/DATABASE/USER/PASSWORD` 可覆盖、`MES_DB_PROFILE` 选服务器
- **已验证**：`data/smes-621-sql/不良原因-SQL.sql` 实测跑通，返回 10941 行真实数据
- **时区（实测确认）**：库内时间戳=**北京时间**（服务器 UTC+8）；mssql 驱动读回显示成 `...T15:37:36.197Z` 的 Z 串是序列化假象，以 SQL 端 `CONVERT(CHAR(10),时间,120)` 为准，过滤日期无需换算
- **报工查询链路（2026-08-14 实战）**：今日报工 = `TBLWIPCONT_EQUIPMENT`(设备进出站, 含EQUIPMENTNO/InputQty/OutputQty/STARTTIME) LEFT JOIN `TBLWIPLOTLOG_REPORT`(经 LOGGROUPSERIAL, 拿LOTNO/OPNO/MONO/PRODUCTNO) → 模板 `data/smes-621-sql/今日设备报工查询-SQL.sql`(-p prefix=101-01-DH -p date=... --show 1/2/3)。注意 `TBLWIPLOTLOG_REPORT` 含大量 OPNO='LOTCREATE' 的开批记录(DEVICENO='Batch')，非报工，勿混淆
- **安全铁律**：只读账号、SELECT-only、凭据不入 git——见 [[smes-vs-jiukun-system-boundary]] [[warehouse-priority-mes-ops]]

**How to apply:** 查 MES 数据一律走 query-mes.js，绝不直接连库写；凭据只在 db.local.json；日期按北京时间直接过滤。
