---
name: use-fixed-trace-not-adhoc-probing
description: "查工单/链路问题先跑固定链路脚本（trace-mes.js）或 SQL 模板库，禁止逐步探测；探测模式是\"查询很慢\"的根因"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-30T11:57:29.716Z
---

用户反馈（2026-10-30）：trace-mes.html 链路追踪几秒出结果，而我每次查数据都要很久。根因不是 SQL 慢（实测 cq 连接+查询 750ms），而是我的**探测式工作流**：grep字典→手写SQL→跑→错→改→再跑，每轮叠加 node 进程启动+新建连接+模型判断，5-6 轮下来观感极慢。

**Why:** trace-mes.js 快的本质是"固定路径"——5 个预定义步骤（工单主表→生产批→产品流程→发料明细→ESB）一次性跑完，零试探。注：trace-mes.html 页面本身是内置演示数据（DEMO_DATA+setTimeout），真正跑库的是配套 CLI。

**How to apply:**
1. 工单类问题 → 直接 `node scripts/trace-mes.js <MONO> --profile home|cq`，不逐步手查
2. 常规查询（报工/发料/设备/生产批等）→ 先查 `agent/mes-implement-expert/data/smes-621-sql/` 的 25 个模板，`-p` 参数化直接跑，不重写 SQL
3. 只有全新场景才手写 SQL 探测，且第一轮就把假设收窄（一次查多字段，而非逐步加列）
4. home(192.168.200.18) 与 cq(172.16.64.11) 是两台独立库，遇 socket hang up 先确认 profile/网络而非改写 SQL
5. **Step5 跨库（2026-11-25 修复）**：trace-mes.js 的 ESB 步已改为固定走 `u9c` profile——`esb_iqc_receipt_outbox` 是 **U9C ERP 库**（192.168.200.16/HWAWAYU9CDB）的表，不在 sMES 库，原实现连 home/cq 会 `Invalid object name`。现 Step1 用 `--out` CSV 收集产品编码传进 ctx，Step5 用 `item_code` 查 U9C（跨库不能 JOIN sMES 表）。sync_status 映射：0待同步/1同步中/2已同步/3失败。

相关：[[mes-readonly-db-connected]] [[u9c-issue-check-ops-knowledge-first]] [[u9c-db-connected]]