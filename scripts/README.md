# 工具脚本 (scripts/)

> **定位**: 项目级辅助工具脚本
> **目录**: setup/（初始化脚本）、utils/（工具函数）

模块相关的部署脚本请参见 cicd/scripts/。

## 换机迁移（backup-portable / restore-new-pc）

本仓库大部分内容靠 **git + GitHub** 随仓库走（`git clone` 即得，含全部历史）。
但下面 3 类"工作必需"资产在 git 之外，换新电脑时需单独备份还原：

| 资产 | 位置 | 说明 |
|------|------|------|
| Claude 记忆 + 用户配置 | `~/.claude/projects/d--AI-WAREHOUSE/memory/` + `~/.claude/settings.json` | 工作规则/口径铁律（不备份则新电脑上助手不认你的习惯） |
| DB 凭据 | `agent/mes-implement-expert/config/db.local.json`（gitignore） | 三个 MES 库连接信息，不入库 |
| 客户原始资料 | 各厂 `raw/`（gitignore） | 原件/截图；归档后资料已进 `input/`、`knowledge/`（git 管理） |
| ~~收件暂存区~~ | `delivery/inbox/`（gitignore） | **不备份**（2026-12-13 定版）： inbox 是待归档的临时输入窗口，归档产物已在 git 层，换机不搬 |
| tmp 的 npm 清单 | `tmp/package.json`、`tmp/package-lock.json`（gitignore） | `tmp/` 整体被 git 排除，清单也进不了 git；备份脚本单独收进 zip 的 `_meta/tmp/`，还原时放回 `tmp/`，否则 `cd tmp; npm install` 无清单可装 |
| 插件/MCP 注册 | `~/.claude/plugins/`（约 230MB，git/zip 都不含本体） | 备份脚本只带 `installed_plugins.json` + `known_marketplaces.json`；本体需按 `bootstrap/claude-plugin-mcp-registry.json` 清单重装 |

### 备份前——记忆/Skills 对齐（2026-12-11 新增）

Claude 的持久记忆住在**仓库外**（`~/.claude/projects/d--AI-WAREHOUSE/memory/`），会话里新写的卡片只落 C 盘；仓库 `.claude/memory/` 是随 git 走的副本。两边各写各的会漂移，**备份前先对齐**：

```powershell
node scripts\check-memory-sync.js --skills        # 只检测：卡片/索引/skills 漂移与悬空链接
node scripts\check-memory-sync.js --fix --skills  # 按 mtime 新→旧补齐（只新增/覆盖，绝不删除）
```

检测四项：卡片集合差、MEMORY.md 索引是否两处一致、索引悬空链接、仅存在于 `~/.claude/skills/` 而仓库缺的 skill（仓库 skills/ 为唯一维护源）。

### 旧电脑——一键备份

```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup-portable.ps1
# 可选: -OutDir 指定zip输出目录; -Name 指定文件名
```

生成 `AI-WAREHOUSE-portable-<时间戳>.zip`（含记忆/凭据/被忽略资料；**2026-12-13 实测 2.6GB / 13377 个文件**，剔除 inbox 后比 12-11 的 3.7GB 小约 1.1GB）。默认跳过 `node_modules/`、`__pycache__`、`*.pyc`、`*.log`、`delivery/inbox/`，跳过清单写进 zip 内 `_skipped_deps.txt`；确需一起打包加 `-IncludeDeps`。

⚠ **备份的覆盖边界**：脚本靠 `git ls-files --others --ignored` 枚举，**只收被 gitignore 的文件**；而新电脑 `git clone` 只能拿到**已 push 的提交**。所以「未跟踪 + 未忽略」的文件两处都不进，换机即丢。脚本的 `[3b]` 步骤会在备份当场把这类文件列出来（2026-12-13 实测 92 个，含 `scripts/check-memory-sync.js` 自身、当月 worklog、新 Skill 目录、新记忆卡）。**备份前先 commit + push。**

### 新电脑——三步还原

```powershell
# 1. 拉仓库（含历史）
git clone https://github.com/oicqcy-eng/AI_WAREHOUSE.git
cd AI_WAREHOUSE

# 2. 还原记忆/凭据/客户资料（含环境预检）
powershell -ExecutionPolicy Bypass -File scripts\restore-new-pc.ps1 -ZipPath <zip路径>

# 3. 重建 Node 依赖 + 验证连库
cd tmp; npm install
node agent/mes-implement-expert/tools/query-mes.js -q "SELECT 1" --profile home
```

**环境预检**（还原脚本内置，2026-08-23 增强）：脚本开头自动检测 `git / node / npm / tmp依赖` 四项，缺什么打印 winget 安装命令；加 `-AutoInstall` 可自动装；只想检测不还原用 `-SkipRestore`。

> ⚠️ 环境要求：新电脑需安装 **Node.js**（工具脚本依赖）；MES/U9/LIMS 库需在能访问的**内网**。
> ⚠️ zip 包含 DB 凭据，拷贝/存放注意保密（勿上传公共网盘）。
> ⚠️ 装软件/内网不通等需要判断的场景，最省事是在新电脑上**直接开 Claude Code 会话**，让 AI 全程辅助检测、安装、验证。
> 详细场景见 [BUILDING.md 换机迁移章节](../BUILDING.md#换机迁移指南)。

### 详细操作教程（保存起来，换电脑照着做）

**《[换机迁移操作教程.md](换机迁移操作教程.md)》** 已沉淀在 scripts/ 下，包含：旧电脑准备 → 新电脑装环境 → 还原 → 判断还原成功（**不靠连库**）→ 换成新公司/新项目数据库怎么改（`db.local.json` profiles）→ 常见问题。换机前把这份教程 + zip 一起拷走即可。

### ⚠️ 模型接入层（换机启动不了的头号原因）

上面两个脚本**不覆盖模型接入配置**——它由 cc-switch 写入用户级 `~/.claude/settings.json`，既不在 git、也不在 zip 里，换机必丢 → Claude Code 回落官方 API、无有效 key → **启动失败**。

这一层由仓库 **`bootstrap/`** 补齐：

```powershell
powershell -ExecutionPolicy Bypass -File bootstrap\deploy.ps1 -Verify   # 还原后自检四项
powershell -ExecutionPolicy Bypass -File bootstrap\deploy.ps1           # 部署配置
powershell -ExecutionPolicy Bypass -File bootstrap\deploy.ps1 -Capture  # cc-switch 切换后存回仓库
```

详见 [bootstrap/README.md](../bootstrap/README.md)。**换机完整顺序：clone → restore-new-pc.ps1 → bootstrap\deploy.ps1 -Verify → 重开 Claude Code 窗口。**

### ⚠️ 插件 / MCP 注册层（2026-12-11 实测发现的缺口）

`settings.json` 里有 `enabledPlugins`/`extraKnownMarketplaces`，但**插件本体与注册表在 `~/.claude/plugins/`（约 230MB），不在 git、也不在便携 zip 里**。新电脑装完 Claude Code 后插件全空 → 周报转 PPT / 管控卡 / 连库 MCP 这些能力直接不可用。

已把该层转成**可照抄的清单**（不含任何密钥）：[`bootstrap/claude-plugin-mcp-registry.json`](../bootstrap/claude-plugin-mcp-registry.json) —— 18 个插件 + 7 个 marketplace 源 + MCP server 定义。新电脑按清单 `marketplace add` → `plugin install`，再补 `agent/mes-implement-expert/config/mcp-sqlserver-home.env`（凭据，gitignore）。

> 待用户决策（未擅自改动备份脚本）：是否把 `~/.claude/plugins/installed_plugins.json` + `known_marketplaces.json` 也纳入 `backup-portable.ps1`。注意插件缓存 230MB 不建议整包进 zip，只带这两个注册表文件即可。
