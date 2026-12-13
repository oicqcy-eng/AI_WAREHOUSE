---
name: memory-sync-before-backup
description: 换机/备份前必须先跑 scripts/check-memory-sync.js 对齐 C盘记忆与仓库 .claude/memory，再 Capture、再 backup-portable
metadata:
  node_type: memory
  type: feedback
  originSessionId: 600c9322-f830-425b-94eb-de17b7a0f95a
  modified: 2026-12-11T08:06:56.388Z
---

用户 2026-12-11 要求「把 C 盘 AI 智能体文件同步到仓库，之后备份，供换机使用」。这类同步此前靠手工做过（fdd084d0「同步10-30后新增13条记忆+更新4条」），容易漏。

**Why:** Claude 的持久记忆真源在仓库外 `~/.claude/projects/d--AI-WAREHOUSE/memory/`（每会话自动加载那份），仓库 `.claude/memory/` 只是随 git 走的副本。两边各写各的：会话新卡片只落 C 盘，仓库改的卡片不落 C 盘 → 备份缺一半。2026-12-11 实测漂移 14 张卡片 + 2 张仓库独有卡 + 7 条索引悬空链接。可脚本校验的事按 CLAUDE.md 纲领下沉到脚本，不靠文字规则「记得同步」。

**How to apply:**
1. 换机备份前一条命令：`node scripts\check-memory-sync.js --fix --skills`（按 mtime 新→旧补齐，只新增/覆盖，**绝不删除**；`--skills` 顺带把仅存在 `~/.claude/skills/` 的 skill 拉回仓库——仓库 skills/ 为唯一维护源）。
2. 再 `bootstrap\deploy.ps1 -Capture`（settings.json 抓回仓库）。
3. 再 `scripts\backup-portable.ps1` 出便携 zip。
4. `-CaptureFree` 需**先停 FreeLLMAPI**，否则复制到不一致的 sqlite 快照；本会话正跑在 localhost:3001 上，AI 不可自行停它，须由用户操作。

关联：[[bootstrap-config-hub]] [[always-settle-knowledge]] [[transitional-files-cleanup-20261205]]
