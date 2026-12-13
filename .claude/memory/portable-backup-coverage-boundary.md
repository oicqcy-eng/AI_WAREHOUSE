---
name: portable-backup-coverage-boundary
description: "便携备份 zip 的覆盖边界：inbox 不备份(2026-12-13定版)、.venv跳过、\"未跟踪且未忽略\"文件 git 与 zip 两边都不收须先 commit+push"
metadata:
  node_type: memory
  type: feedback
  originSessionId: d1ee225f-2539-48a9-9a2e-7023c675cc12
  modified: 2026-12-13T02:29:09.613Z
---

2026-12-13 移机备份时用户定版「INBOX 里面文件夹的东西不要备份」。随后对产出 zip 做结果审计，查出备份机制的结构性边界。

**覆盖范围（已写进 scripts/backup-portable.ps1 代码，不靠口头规则）：**
- 收：`_claude/`(记忆+settings.json) / `_db/`(db.local.json) / `_meta/tmp/`(npm 清单) / `_claude/plugins/`(注册清单) / 仓库内 **gitignore 的**资料(各厂 raw/ 原件、快照)
- 跳过：`tmp/*`、`*.log`、`node_modules/`、`__pycache__/`、**`.venv/`**、`delivery/inbox/`、上一轮 `AI-WAREHOUSE-portable*.zip`
- `delivery/inbox/` **不备份**：它是待归档的收件暂存窗口，归档产物已进 `input/`+`knowledge/`(git 层)，换机无需搬运，留本机

**Why（关键边界，易误判为"备份齐全"）：**
脚本靠 `git ls-files --others --ignored` 枚举，**只收被 gitignore 的文件**；`git clone` 只拿**已 push 的提交**。所以「未跟踪 + 未忽略」的文件两处都不进——2026-12-13 实测 92 个，含 `scripts/check-memory-sync.js` 自身、`agent/mes-report-agent/data/worklog/logs/2026-12.json`、`bootstrap/claude-plugin-mcp-registry.json`、多个新 skill 目录与 15 张新记忆卡。换机前不 commit 就会丢。
脚本已加 `[3b] 覆盖边界自检`：列出未跟踪未忽略文件 + 未推送提交数，让缺口在备份当场暴露而不是换机后发现。

**实测口径（可对照）：** 2026-12-13 zip 2.6GB / 13377 条 / 记忆卡 104 张 / inbox 命中 0；剔除 inbox 后比 12-11 的 3.7GB 小约 1.1GB。体积大头是客户 raw 原件里的厂商安装包（帆软 FineReport jar 等，207 个 ≥1MB 文件共 2.4GB），属真实原件必须保。

**How to apply:** 换机顺序 = `check-memory-sync.js --fix --skills` → `deploy.ps1 -Capture` → **commit（含 .claude/memory、新 skill、脚本）+ git push** → `backup-portable.ps1` → 读 `[3b]` 行确认无缺口。`-CaptureFree` 须用户先停 FreeLLMAPI（AI 不可自行停，本会话跑在其上）；2026-12-13 发现仓库快照停在 11-23 而本机库已更新，属待补抓项。

关联：[[memory-sync-before-backup]] [[bootstrap-config-hub]] [[transitional-files-cleanup-20261205]] [[git-github-needs-proxy]]
