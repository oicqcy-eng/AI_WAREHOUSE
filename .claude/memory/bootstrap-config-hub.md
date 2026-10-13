---
name: bootstrap-config-hub
description: 换机配置中枢 bootstrap/——模型接入真值随仓库走，deploy.ps1 部署到 ~/.claude/settings.json；PS 脚本必须 UTF-8 with BOM
metadata: 
  node_type: memory
  type: project
  modified: 2026-09-14T15:43:10.217Z
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
---

**换机后智能体启动不了的根因**：模型接入层在仓库外。`~/.claude/settings.json`（含 `ANTHROPIC_BASE_URL` / `ANTHROPIC_AUTH_TOKEN` / 模型名）由 cc-switch 写入，**既不进 git、也不在便携备份 zip 里**，换机/换用户账户必丢 → Claude Code 回落官方 Anthropic API → 无有效 key → 启动失败。

**2026-09-14 定版解法**：建 `D:\AI_WAREHOUSE\bootstrap\` 作为配置中枢——真值随仓库走，脚本部署到 Claude Code 认的固定位置。

| 环节 | 位置 / 命令 |
|------|------------|
| 配置真值 | `bootstrap/settings.user.local.json`（含 key，gitignore，靠便携 zip 传递） |
| 模板 | `bootstrap/settings.user.example.json`（脱敏，入库） |
| 部署 | `bootstrap\deploy.ps1` |
| 抓回仓库 | `bootstrap\deploy.ps1 -Capture`（**cc-switch 切换后必跑**，否则仓库留旧 provider） |
| 自检 | `bootstrap\deploy.ps1 -Verify`（配置/端点/DB/依赖 四项） |

**为什么不用项目级**：Claude Code 优先级 **项目级 > 用户级**，把 env 放 `.claude/settings.json` 会压住 cc-switch 的多 provider 切换（08-29 踩坑已回滚，见 [[machine-migration-deps]]）。保持用户级单一写入点。

**五个换机依赖层**（缺一不可）：① 模型接入 `~/.claude/settings.json` ② 网络出口（代理 TUN/fake-ip，实测 `api.deepseek.com` 解析到 198.18.x.x 保留段）③ DB 凭据 `db.local.json` ④ `tmp/node_modules`（mssql/xlsx/docx/jszip）⑤ FreeLLMAPI 的 `~\freellmapi\.env` + `server\data\freeapi.db` + **node_modules/**（需 `npm install` 重建）。

**⑤ 的关键约束**：`.env` 里的 `ENCRYPTION_KEY` 是解密 `freeapi.db` 中全部 provider key 的**唯一钥匙**——只拷 db 不拷 `.env`，所有 key 全废。由 `-CaptureFree` / `-DeployFree` 处理（抓取前须停服务避免半写快照；部署时目标更新则拒绝覆盖，需 `-Force`）。**node_modules/ 不随仓库走**（需单独 `npm install`）。

**FreeLLMAPI 排障要点**：面板 `localhost:5173` 打不开 ≠ 配置不生效，是两件事——① 服务是前台 `npm run dev` 进程，关窗口/重启即停且**无自启动**；② Claude Code 走不走它只看 `ANTHROPIC_BASE_URL` 是否指向 `localhost:3001`（当前实测指向 `api.deepseek.com/anthropic` 直连，**未走 FreeLLMAPI**）。统一 key 持久化在 db 的 settings 表，**重启不变**（源码 `db/index.ts` 的 `getUnifiedApiKey`）。**npm install 一次后，node_modules/ 持续可用**。

**编码坑**：PowerShell 5.1 对**无 BOM** 的 `.ps1` 按 GBK 解码 → 中文注释乱码 + `Unexpected token` / `string is missing the terminator`。**凡手写 .ps1 存 UTF-8 with BOM**；反之 `deploy.ps1` 写出的 JSON **必须无 BOM**（Claude Code 解析带 BOM 的 JSON 会失败）。Edit 工具写回会去掉 BOM，改完 `.ps1` 后要补。
