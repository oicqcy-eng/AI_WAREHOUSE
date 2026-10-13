---
name: warehouse-priority-mes-ops
description: 用户长期重点是搭建 MES 项目实施运维仓库；MES 只读连库已于 2026-08-14 启用
metadata:
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-14T07:42:04.267Z
---

用户的长期工作重点是**搭建 MES 项目实施运维仓库**（AI_WAREHOUSE 本身）。工作日志（本地化+录入页）、周报/月报/仪表盘、MES 只读连库均已成体系。

**MES 只读连库已于 2026-08-14 启用**（此前 2026-08-09 用户曾明确暂缓，见 [[mes-readonly-db-connected]]）。连接 sMES_Home_Prod（192.168.200.18），账号 hwmes_read_user 仅 db_datareader，工具 tools/query-mes.js 强制只读。

**Why:** 连库曾是用户心中的下一步但当时时机未到；08-14 用户明确「要启用」后落地完成。

**How to apply:**
- 查 MES 生产数据走 `agent/mes-implement-expert/tools/query-mes.js`（只读）
- 凭据在 gitignore 的 `config/db.local.json`，绝不入库
- 厂区限定 SQL：`delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/sql/`；通用版：`agent/mes-implement-expert/data/smes-621-sql/`
