---
name: u9c-issue-check-ops-knowledge-first
description: 排查U9C发料/领料问题时，必须先grep ops-knowledge/找同类卡，再查库；不能凭记忆猜表名
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-22T02:04:05.993Z
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
---

排查 U9C 发料/领料类问题时，**必须先翻 ops-knowledge/ 找同类排障卡**，再查数据库。

**为什么**：2026-10-22 排查 MO1012610160079 时，排障卡 009（17 天前）已明确写"生产领料单"是正确表名，但我没先查知识库就凭记忆查了 `MO_IssueDoc`，结果 0 行就误判为"U9C 无发料记录"。

**How to apply:**
- 收到 U9C 发料/领料类问题 → 第一步 `grep "ops-knowledge/" | grep -i "领料\|发料\|Issue"`
- 有同类卡 → 直接复用已验证的表名/SQL
- 没有 → 再查 `INFORMATION_SCHEMA.TABLES` 确认表结构

**关联**：[[u9c-db-connected]]、[[smes-vs-jiukun-system-boundary]]

---

## 🔧 工具级强制执行（2026-10-22）

**规则已从「文档约束」升级为「工具自动执行」**，不再依赖记忆。

在 `agent/mes-implement-expert/tools/query-mes.js` 中新增：
- `--profile u9c` 时**自动扫描** `ops-knowledge/` 全部 47 张排障卡
- 命中关键词分两级：
  - 🔴 **高度相关**（含 `MO_IssueDoc` / `生产领料单` / `领料单`）→ 直接列出，优先看
  - 🟡 **沾边**（仅含 `领料` / `发料` / `Issue`）→ 列出但标注需自行判断
- 无论怎么问，只要走 `query-mes.js --profile u9c`，检查就自动发生

**效果**：即使不触发 troubleshoot-mes skill（比如直接说"查一下这个工单的发料"），工具也会在查库前打印相关排障卡。

**教训**：规则写在 SKILL.md 里只在 skill 触发时生效；真正可靠的执行方式是把检查写进工具本身——**工具不靠记忆**。