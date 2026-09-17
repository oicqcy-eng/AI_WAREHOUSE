# AI-WAREHOUSE 整改后审计（Follow-up Audit）

**审计日期**: 2026-09-13  
**范围**: 对已执行整改 + 上轮建议行动项的状态做验证  
**原则**: 只读，不做任何变动

---

## 执行摘要

| 类别 | 数量 |
|------|------|
| 已确认完成（有效） | 3 项 |
| 已确认待执行（状态未变） | 4 项 |
| 新发现问题 | 3 项 |
| 误判澄清 | 1 项 |

---

## 一、已执行整改验证

### 1.1 tmp/ 清理 ✅ 有效

| 指标 | 清理前 | 清理后 | 变化 |
|------|--------|--------|------|
| 总文件数 | 10,988 | **8,396** | −2,592 |
| node_modules | 8,385 | 8,385 | 无变化（保留） |
| 非 node_modules | 2,603 | **11** | −2,592 |
| 磁盘占用 | ~350MB | 177MB | 约 −173MB |

**保留的 11 个非 node_modules 文件**：

| 文件 | 性质 | 引用方 |
|------|------|--------|
| `tmp/ocr.ps1` / `tmp/ocr.bat` | OCR 工具 | `.claude/skills/archive-learning/SKILL.md` L36 显式引用 |
| `tmp/cp_run_e116/`（4 文件） | CP 运行结果（9/8 产生） | 本轮活跃工作产物，未超过 7 天 TTL |
| `tmp/cp_tool_extract/...`（3 文件） | exe 拆解后提取的模板文件 | 控制计划转换工具 F-025 的配套产出 |
| `tmp/ai-monetization-7ways.png` / `tmp/codex-skills-10.png` | 截图 | 无代码引用，但属于近期工作产物，需用户确认是否保留 |

**结论**：清理有效，运行时依赖完整（mssql + xlsx 均验证通过）。

### 1.2 根级 skills/ 删除 ✅ 有效

| 检查项 | 结果 |
|--------|------|
| 根级 `skills/` 目录 | **不存在** |
| 代码中对根级 `skills/` 的引用 | **0 处** |
| `.claude/skills/` 完整性 | **5 个 Skill 完整保留**（archive-learning、delivery-review、report-board、defuddle、book-to-skill） |
| Claude Code 自动加载 | 不受影响（始终加载 `.claude/skills/`） |

### 1.3 settings.local.json 悬空配置清理 ✅ 有效

- 清理前：`permissions.allow` 含 5 条指向 `tmp/pdf-extract-v61.js` 的预授权（脚本已不存在）
- 清理后：`permissions.allow: []`（空数组）

---

## 二、上一轮建议行动项验证

### 2.1 建议 1：更新 .claude/skills/README.md（P1）

**验证状态**：❌ **尚未执行，问题依然存在**

**现状**：`.claude/skills/README.md`（45 行）中有 **5 处过时描述**：

| 行号 | 当前内容 | 问题 |
|------|---------|------|
| L1 | `# 可复用 Skills (skills/)` | 标题指向已删除的根级目录 |
| L10 | 边界表格中 `skills/（本目录）` 一行 | 描述已不存在的目录 |
| L18 | 目录结构树以 `skills/` 为根节点 | 路径不存在 |
| L32 | "顶层 `skills/` 为维护源，镜像复制到 `.claude/skills/`" | 镜像机制已失效 |
| L33 | robocopy 同步规范 | 无意义的操作指引 |

**CLAUDE.md 同步过时**（L16）：
> 辅助区：`skills/`（可复用 Claude Skills）...

**具体改动清单**（需用户确认）：

| 位置 | 当前 | 改为 |
|------|------|------|
| `.claude/skills/README.md` L1 | `# 可复用 Skills (skills/)` | `# 可复用 Skills (.claude/skills/)` |
| `.claude/skills/README.md` L10 | 边界表格 `skills/（本目录）` 行 | 删除，或改为"本目录为唯一来源" |
| `.claude/skills/README.md` L18-26 | 目录结构树（含 `skills/` 根节点） | 去掉根节点，从 `README.md` 直接开始 |
| `.claude/skills/README.md` L32-33 | 镜像同步规范 | 删除，改为"本目录为唯一来源，无需同步" |
| `CLAUDE.md` L16 | `辅助区：skills/（可复用 Claude Skills）` | `辅助区：.claude/skills/（可复用 Claude Skills）` |

**风险**：零（纯文档更新，无代码变更）。  
**工作量**：约 10 分钟。

---

### 2.2 建议 2：修复 append-session-log.sh 去重 bug（P1）

**验证状态**：❌ **尚未执行，bug 依然存在**

**量化验证**：

| 指标 | 数值 |
|------|------|
| BUILDING.md 总行数 | **7,671** |
| 不重复 commit hash | **478** |
| hash 总引用次数 | **6,252** |
| 平均每 commit 出现次数 | **~13 次** |
| 最严重重复 | `0049700`（319 次）、`6fad6b1`（205 次）、`31a3533`（158 次） |
| 本次最新 commit `f3256e3` 出现次数 | **148 次** |
| 相邻两次出现间隔 | 稳定 **15 行**（每个 session 追加一次） |

**根因**：脚本中 `awk '!seen[$1]++'` 只在单次 shell 执行内去重，跨 session 完全失效。每次 session 取 `git log -10`，10 条窗口与 344 条总历史交集很大，导致大量历史 commit 被反复追加。

**具体改动方案**（需用户确认）：

**方案 A（最小改动，推荐）**：在追加前过滤已有 hash

```bash
# 在现有 NEW_COMMITS 计算之后，追加之前插入：
EXISTING_HASHES=$(grep -oE '[a-f0-9]{7}' "$BUILDING" 2>/dev/null || true)
if [ -n "$EXISTING_HASHES" ]; then
  FILTER=$(echo "$EXISTING_HASHES" | awk '{printf "%s|", $0}' | sed 's/|$//')
  NEW_COMMITS="$(echo "$NEW_COMMITS" | grep -vE "^($FILTER)")"
fi
```

**方案 B（更彻底）**：用 session 时间戳过滤，只追加本次 session 新 commit

```bash
SESSION_START="${CLAUDE_SESSION_START_TIME:-$(date +%s)}"
NEW_COMMITS="$(cd "$PROJECT_ROOT" && git log --oneline --since="@${SESSION_START}" 2>/dev/null \
  | awk '!seen[$1]++ { print "    " $0 }')" || NEW_COMMITS=""
```

**对现有 7,671 行的处理**：不建议去重清理（改动太大，风险高）。修复脚本后新增内容自然恢复正常增长速率。

**风险**：低（仅修改 hook 脚本）。  
**工作量**：约 15 分钟（含测试）。

---

### 2.3 建议 3：CLAUDE.md 补充 tmp/ 分层规范（P2）

**验证状态**：❌ **尚未执行，CLAUDE.md 仍无 tmp/ 相关描述**

**验证**：`grep -n "tmp/" CLAUDE.md` → 空结果。

**具体改动**（需用户确认）：

在 `CLAUDE.md` 末尾（`## Worklog 契约速查` 之前）新增：

```markdown
## 辅助区规范

- `.claude/settings.local.json`：本地配置（gitignore），不得提交
- `tmp/`：会话临时区。A 类（`node_modules/`，runtime 依赖，不可删）；B 类（session 产物，>7 天自动清理）；C 类（working state，本轮使用中保留）
- 审计/反思产物归档到 `delivery/projects/hw-spring-mes/output/reports/`
```

**风险**：零。  
**工作量**：约 5 分钟。

---

### 2.4 建议 4：CLAUDE.md 补充 file_index 命名规范（P2）

**验证状态**：❌ **尚未执行，CLAUDE.md 仍无 file_index 相关描述**

**验证**：`grep -n "file_index" CLAUDE.md` → 空结果。

**具体改动**（需用户确认）：

在 `CLAUDE.md` 新增的 `## 辅助区规范` 小节中追加一行：

```markdown
- `file_index`：各项目/系统独立维护；项目级用 `F-0xx`，资产库级加前缀（`SQL-0xx`/`U9-0xx`/`LIMS-0xx`）；`作业流程字典.md` 中 `XH_Axx→F-xxx` 为列映射引用，非 file_index 编号
```

**风险**：零。  
**工作量**：约 3 分钟。

---

### 2.5 建议 5：BUILDING.md 历史归档（P3，已修正为推迟）

**验证状态**：确认推迟合理

**验证数据**：

| 时间段 | 行数 | 占比 |
|--------|------|------|
| 2026-01 ~ 2026-05 | 16 | 0.2% |
| 2026-06 | 0 | 0% |
| 2026-07 | 9 | 0.1% |
| 2026-08 | 1,781 | 23.2% |
| 2026-09 | 3,864 | 50.4% |
| **其他（重复 hash 行等）** | **~2,000** | **~26%** |

**修正说明**："2026-06 之前归档"仅涉及 16 行（0.2%），不值得建立归档机制。真正的问题是 **2026-08/09 的重复写入膨胀**（约占 76% 的增长来自重复）。先执行建议 2 修复 bug，再观察增长率。

---

## 三、新发现问题

### 3.1 发现 1：knowledge-index.json 未纳入 git 追踪 ⚠️ P2

**现状**：
- `knowledge-index.json`（26.7KB，6 个顶层 key：version/generatedAt/schemaVersion/domainTaxonomy/coverage/entries）
- `search-knowledge.js` 硬编码依赖它（`const INDEX_PATH = path.join(REPO_ROOT, 'knowledge-index.json')`）
- `.gitignore` 中无排除规则
- git status 中显示为 `?? knowledge-index.json`（未跟踪）

**问题**：它是知识检索的核心索引，但未被 git 追踪。换机/克隆仓库后索引丢失，需要重新生成。

**建议方案**（需用户确认）：

将 `knowledge-index.json` 加入 git 追踪。同步更新 `search-knowledge.js` 头部注释，明确说明"此文件由 archive-learning 维护，变更时需 commit"。

**风险**：低（仅新增 git 追踪）。  
**工作量**：约 5 分钟。

---

### 3.2 发现 2：agent/mes-report-agent/evaluation/ 目录缺少父级文档说明 ⚠️ P3

**现状**：
- `agent/mes-report-agent/evaluation/` 目录新增了测试基础设施（baseline.json、run-tests.js、test-cases.json 等）
- `agent/mes-report-agent/` 目录下无总览 README，无法快速了解子目录用途
- `evaluation/README.md` 存在，但未在仓库顶层文档中提及

**问题**：仓库新增了测试基础设施，但缺乏入口引导。新参与者在 `agent/mes-report-agent/` 目录下看不到测试能力的存在。

**建议方案**（需用户确认）：

在 `agent/mes-report-agent/README.md` 中新增一小节，列出各子目录用途（tools/、data/、evaluation/、workflow/、runbooks/、prompt/、config/），引导使用者快速定位。

**风险**：零。  
**工作量**：约 5 分钟。

---

### 3.3 发现 3：2026-09.json.bak 备份文件残留 🟡 P3

**现状**：`agent/mes-report-agent/data/worklog/logs/2026-09.json.bak`（8,374 bytes，2026-09-09 创建）

**.gitignore** 已包含 `*.bak` 规则，所以不会提交。但该备份文件表明 worklog 数据曾经历过写入/覆盖操作。

**问题**：备份文件的存在意味着某次写入过程中出现过异常（否则不会有备份）。值得追溯原因，但不影响当前功能。

**建议方案**（需用户确认）：

1. 确认当前 `2026-09.json` 是否健康（内容完整）
2. 如健康，删除 `.bak` 备份文件（已在 .gitignore 中，不影响 git 状态）
3. 如不健康，用 `.bak` 恢复并排查写入异常原因

**风险**：低。  
**工作量**：约 3 分钟（只需确认）。

---

## 四、上一轮误判澄清

### 4.1 原审计报告中"P1: file_index 编号冲突"→ 修正为 P2（已在上轮验证报告中说明）

本次复核确认：5 个 file_index 之间确实无编号冲突。问题本质是命名规范不统一，不属于紧急修复项。

---

## 五、建议行动项汇总（按优先级排序）

| # | 建议 | 验证状态 | 具体改动 | 风险 | 工作量 | 优先级 |
|---|------|---------|---------|------|--------|--------|
| **1** | 更新 .claude/skills/README.md + CLAUDE.md | ❌ 待执行 | 删除 5 处过时描述，改为单源声明 | 零 | ~10min | **P1** |
| **2** | 修复 append-session-log.sh 去重 bug | ❌ 待执行 | 追加前 grep 过滤已有 hash（方案 A） | 低 | ~15min | **P1** |
| **3** | CLAUDE.md 补充 tmp/ 分层规范 | ❌ 待执行 | 新增 `## 辅助区规范` 小节（3-4 行） | 零 | ~5min | **P2** |
| **4** | CLAUDE.md 补充 file_index 命名规范 | ❌ 待执行 | 在上述小节中新增一行 | 零 | ~3min | **P2** |
| **5** | 将 knowledge-index.json 纳入 git 追踪 | ❌ 待执行（新发现） | git add + 更新 search-knowledge.js 注释 | 零 | ~5min | **P2** |
| **6** | agent/mes-report-agent/README.md 补充目录说明 | ❌ 待执行（新发现） | 新增子目录用途说明 | 零 | ~5min | **P3** |
| **7** | 清理 2026-09.json.bak | ❌ 待执行（新发现） | 确认主文件健康后删除备份 | 低 | ~3min | **P3** |
| **8** | BUILDING.md 历史归档 | ⏸️ 推迟 | 先执行建议 2，观察 1-2 周后再评估 | 低 | 待定 | **P3** |
| **9** | 作业流程字典列映射说明 | ⏸️ 推迟 | 在字典文件头部加一行注释 | 零 | ~3min | **P3** |

---

## 六、仓库健康度评分（整改后）

| 维度 | 整改前 | 整改后 | 变化 |
|------|--------|--------|------|
| 磁盘健康 | 3/5（tmp/ 膨胀） | 4/5（清理有效，但 node_modules 仍占 175MB） | +1 |
| 技能系统一致性 | 3/5（双目录镜像失效） | 4/5（根级已删，但文档滞后） | +1 |
| 自动化可靠性 | 3/5（hook 有 bug） | 3/5（bug 仍存在，未修复） | 0 |
| 数据完整性 | 4/5 | 4/5（无变化） | 0 |
| 文档时效性 | 3/5 | 3/5（多处过时） | 0 |
| **综合** | **3.2/5** | **3.6/5** | **+0.4** |

---

> **审计原则遵守**：本报告只读审计，未对仓库做任何变动。所有建议需用户确认后执行。

---

**报告生成**: 2026-09-13  
**审计方式**: 只读 grep/find/统计，无写入操作
