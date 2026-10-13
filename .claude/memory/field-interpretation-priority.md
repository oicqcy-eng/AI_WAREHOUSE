---
name: field-interpretation-priority
description: 日志/任务字段取值准则——尽可能从用户描述解读最合适选项，拿不准关键字段随时问用户选择，不硬猜不偷懒
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-08-10T07:10:50.717Z
---

用户定版（2026-08-10）：**尽可能根据用户描述/分享信息解读对应字段最合适的选项；如果需要用户判定的，随时让用户选择**。

**Why:** 用户明确要求不要默认取最低档偷懒，要主动解读；但也不硬猜，关键字段拿不准就让用户选（影响周报口径和业务判断）。

**How to apply:** 取字段按优先级：①从描述解读最贴合选项（扫码上料卡住→物料管控/风险暴露；演示会定稿→方案确认）；②上下文推断（项目/协作人/日期尽量自己定）；③关键字段（结果类型/是否形成任务/优先级/业务模块/项目阶段）拿不准→**直接问用户给选择**；④确实无信息才落最低档缺省值。已写入 `data/worklog-local.md` §3.1 与 `report-bitable-spec.md` §4.4。相关：[[bitable-missing-default-policy]]（最低档兜底，仅在第④步用）
