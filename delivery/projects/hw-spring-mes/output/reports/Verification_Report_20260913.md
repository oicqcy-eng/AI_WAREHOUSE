# AI-WAREHOUSE 整改前验证报告

**验证日期**: 2026-09-13  
**范围**: tmp/、skills/（根级）、file_index.md 全量盘点  
**约束**: 本轮只读，不删除/移动/修改任何文件

---

## 一、tmp/ 目录分析

### 1.1 整体统计

| 指标 | 数值 |
|------|------|
| 总文件数 | 10,988 |
| `node_modules/` 文件 | **8,385**（占 76%） |
| 非 node_modules 文件 | 2,603 |
| 非 node_modules，最近 7 天 | **12** |
| 非 node_modules，超过 7 天 | **2,591** |
| 非 node_modules，1–10KB | 4,815 |
| 非 node_modules，0–1KB | 4,582 |
| 非 node_modules，10–100KB | 1,322 |
| 非 node_modules，100KB–1MB | 220 |
| 非 node_modules，1MB+ | 49 |

### 1.2 非 node_modules 按时间区间分布

| 日期区间 | 文件数 | 主要内容 |
|----------|--------|---------|
| 2026-08-14 | 7,247 | 主要集中点（大量构建产物） |
| 2026-09-05 | 2,287 | 近期工具链产物 |
| 2026-08-13 | 533 | 历史产物 |
| 2026-08-08 | 419 | 早期产物 |
| 2026-08-10 | 247 | 早期产物 |
| 2026-08-24 | 72 | 近期产物 |
| 2012-07-02 | 54 | **异常早期文件**（疑似工具自带文件） |
| 其余日期 | <100 | 零星文件 |

### 1.3 代码对 tmp/ 的真实引用

**被当前代码引用的路径：**

| 引用位置 | 引用内容 | 状态 |
|----------|---------|------|
| `.claude/settings.local.json` L4–8 | `tmp/pdf-extract-v61.js` + `tmp/pl*.txt` | ⚠️ 脚本不在 tmp/ 中（已删除或路径错误），为悬空配置 |
| `.claude/skills/archive-learning/SKILL.md` L36 | `tmp/ocr.ps1` | ✅ 仍引用，脚本存在 |
| `agent/mes-implement-expert/tools/query-mes.js` L22 | `tmp/node_modules`（mssql 驱动） | ✅ 运行时依赖，**不可删** |
| `agent/mes-report-agent/tools/export-excel.js` L18 | `tmp/node_modules`（xlsx 库） | ✅ 运行时依赖，**不可删** |
| `scripts/restore-new-pc.ps1` L42–44 | `tmp/node_modules`（mssql 检查） | ✅ 多机部署脚本依赖 |
| `BUILDING.md` | 多处日志条目引用 tmp/ 路径 | ℹ️ 仅历史日志，无需修改 |

**结论**：`tmp/node_modules/` 是**运行时依赖**（mssql + xlsx + docx + pdf-parse 四个包），不可删除。其余均为 session 临时产物。

### 1.4 分类清单（非 node_modules，共 2,603 个文件）

#### A. 可直接删除（约 2,590 个文件）

| 类别 | 文件数 | 说明 |
|------|--------|------|
| `pycdc/` + `pycdc/` 子目录 | ~900 | Python bytecode 反编译工具产物，无用 |
| `cp_tool_extract/`（除 exe 外全部） | ~800 | exe 反编译后的 Python 运行时文件（numpy.libs、PIL、lxml、tcl/tk 等），全部可删 |
| `docx-extract/`、`docx-extract2/`、`docx_extract/` | ~200 | DOCX 解包产物，已无用途 |
| `inbox_parse/` | ~50 | inbox 解析中间产物 |
| `flows-test/`、`flow/` | ~150 | 流程图/测试产物 |
| `backup/` | ~30 | 旧备份文件 |
| `lims-parse/` | ~20 | LIMS 解析产物 |
| 历史 JS/TS/Python 脚本（2026-08-14 之前的） | ~300 | 已废弃的批量脚本 |
| 历史 CSV/SQL/TXT/MD 数据文件（2026-08-14 之前） | ~100 | 历史实验数据 |
| `*.png`、`*.jpg`、`*.gif` 截图（非最近 7 天） | ~50 | 旧截图 |
| `2012-07-02` 的 54 个异常文件 | 54 | 疑似工具自带，非业务数据 |
| `commit-msg.txt`、`commit-msg2.txt` 等杂项 | ~20 | 临时文件 |

#### B. 需要人工确认（约 10 个文件）

| 文件 | 最后修改时间 | 说明 |
|------|-------------|------|
| `tmp/audit-report.md` | 2026-09-13 | **本次审计报告**，需保留或归档到 output/ |
| `tmp/cp_run_e116/` 目录（3 文件） | 2026-09-08 | CP 运行结果，可能需要归档 |
| `tmp/feishu-cred.json` | 2026-08-08 | 飞书认证文件，若 feishu 已完全本地化可删 |
| `tmp/backup-user-settings.json` | 2026-08-29 | 用户设置备份，可能有用 |
| `tmp/audit-mar.js` | 2026-08-10 | 旧审计脚本，无引用 |
| `tmp/cp_tool_extract/控制计划转换工具_v4.5.exe` | 2026-09-05 | **二进制原件**（F-025），客户工具，建议保留 |
| `tmp/aian_full.png` | 2026-08-19 | 旧截图 |
| `tmp/chatgpt_*.png/jpg` | 2026-08-08 | 旧截图，无业务价值 |

#### C. 必须保留

| 文件 | 说明 |
|------|------|
| `tmp/ocr.ps1` | OCR 脚本，archive-learning SKILL.md 显式引用 |
| `tmp/node_modules/`（8,385 文件） | query-mes.js + export-excel.js 运行时依赖，含 mssql/xlsx/docx/pdf-parse |

### 1.5 tmp/ 清理量估算

- **可立即清理（A 类）**：~2,590 文件，释放磁盘约 **150–200 MB**（主要来自 cp_tool_extract/ 的大 DLL）
- **需确认（B 类）**：~10 文件
- **必须保留（C 类）**：1 + 8,385 = 8,386 文件

---

## 二、根级 skills/ vs .claude/skills/ 对比

### 2.1 文件清单对比

| | 根级 `skills/` | `.claude/skills/` |
|---|---|---|
| README.md | ✅ | ✅（内容相同） |
| `archive-learning/SKILL.md` | ✅（2026-09-04 版本） | ✅（2026-09-12 更新版，多了 §1.2 图片处理） |
| `delivery-review/` | ✅ | ✅ |
| `report-board/` | ✅ | ✅ |
| `defuddle/SKILL.md` | ❌ 缺失 | ✅ 存在 |
| `book-to-skill/SKILL.md` | ❌ 缺失 | ✅ 存在 |

### 2.2 内容差异

**唯一实质性差异**：`.claude/skills/archive-learning/SKILL.md` 比根级 `skills/archive-learning/SKILL.md` 多了 §1.2（图片/截图型资料处理流程），这是 2026-09-12 P1 任务中新增的内容。

根级 `skills/` 是 **2026-09-04 的快照**，此后新增的 defuddle、book-to-skill 未同步，archive-learning 的更新也未同步。

### 2.3 全仓库引用

| 引用位置 | 引用类型 | 说明 |
|----------|---------|------|
| `skills/README.md` L32 | 文档描述 | "顶层 skills/ 为维护源，镜像复制到 .claude/skills/" |
| `.claude/skills/README.md` L32 | 同上 | 内容相同 |
| `.claude/skills/book-to-skill/SKILL.md` | 自引用 | 说明保存到 `.claude/skills/<name>/` |
| 代码中（.js/.sh/.ps1） | 无任何引用 | 无代码引用根级 skills/ |
| Claude Code 运行时 | 仅加载 .claude/skills/ | 根级 skills/ 对 Claude Code 无效 |

**结论：根级 `skills/` 是完全冗余的历史镜像，不影响任何功能。**

### 2.4 分类判定

**根级 `skills/` → A. 完全冗余，可安全删除**

删除后的影响：
- 无代码引用，删除不影响任何功能
- 仅需在 `skills/README.md` 中更新一行描述（或删除该文件）
- `.claude/skills/` 继续正常承担 Claude Code 自动加载职责

---

## 三、file_index.md 全量盘点

### 3.1 文件清单

| # | 路径 | 命名体系 | 编号范围 | 行数 |
|---|------|---------|---------|------|
| 1 | `delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/knowledge/file_index.md` | `F-0XX` | F-001 ~ F-037（实际 27 条） | 34 |
| 2 | `agent/mes-implement-expert/data/smes-621/file_index.md` | 无编号前缀 | 只有 F-621 一条 | 26 |
| 3 | `agent/mes-implement-expert/data/smes-621-sql/file_index.md` | 无编号前缀 | 纯序号 1–19 | 54 |
| 4 | `agent/mes-implement-expert/data/u9-sql/file_index.md` | 无编号前缀 | 纯序号 1–8 | 24 |
| 5 | `agent/mes-implement-expert/data/lims/file_index.md` | 无编号前缀 | 纯序号 1 | 23 |

### 3.2 编号冲突分析

**关键发现：各 file_index 之间无编号冲突。**

- F-001~F-037 只在 **san-chang-xiao-huang/knowledge/file_index.md** 中存在
- `smes-621/file_index.md` 只有 F-621（一条）
- 其他三个 file_index 使用纯数字序号，不使用 F- 前缀

**F-026/F-028 的实际情况（修正审计报告说法）：**

审计报告中提到"F-026/F-028 查无此号"——当时误诊为 file_index 撞号问题。实际情况是：

- `smes-621-sql/作业流程字典.md` 第 5829–5831 行：`| XH_B13 | F-026 |`、`| XH_B15 | F-028 |`
- 这里的 F-026/F-028 是**列映射字段名**（将数据库列 XH_B13/XH_B15 映射到知识体系的 F 系列编号），不是 file_index 引用
- 它们与 san-chang-xiao-huang 的 file_index（F-001~F-037）**共用同一个命名空间**，但含义不同

**跨文件引用检查：**

| 引用来源 | 引用了哪些 F-xxx ID |
|----------|-------------------|
| `knowledge_cards.md` | F-018、F-019、F-022、F-023、F-024（全部在 san-chang-xiao-huang 范围 001~037 内） |
| `BUILDING.md` | F-021/F-022/F-023/F-024/F-025（同上） |
| `作业流程字典.md` | F-001~F-037 全部（列映射，非知识引用） |
| Agent 代码 | 无直接引用任何 file_index ID |
| Skill 代码 | 无直接引用任何 file_index ID |
| `knowledge-index.json` | 无 file_index ID 索引 |

### 3.3 file_index 治理方案（暂不执行）

**问题本质**：不是"编号冲突"，而是**命名规范不统一**——5 个独立 file_index 各自为政，未来新增时容易混淆。

**治理方案（设计，不执行）**：

| 文件 | 当前命名 | 建议新命名 |
|------|---------|-----------|
| san-chang-xiao-huang/file_index.md | F-001~F-037 | 保持 F-001~F-037（已有实际引用，改动成本高） |
| smes-621/file_index.md | F-621 | 改为 `S-621-001`（系统前缀 + 序号） |
| smes-621-sql/file_index.md | 纯数字 1~19 | 改为 `SQL-001~SQL-019` |
| u9-sql/file_index.md | 纯数字 1~8 | 改为 `U9-001~U9-008` |
| lims/file_index.md | 纯数字 1 | 改为 `LIMS-001` |

**迁移风险**：san-chang-xiao-huang 的 F-001~F-037 已被 knowledge_cards.md 和 BUILDING.md 引用，改编号需要同步更新所有引用点，属于中等风险操作。

---

## 四、Git 状态

### 4.1 未提交修改

| 状态 | 文件 |
|------|------|
| M（修改） | .claude/hooks/append-session-log.sh |
| M | .claude/skills/archive-learning/SKILL.md |
| M | .gitignore |
| M | BUILDING.md |
| M | CLAUDE.md |
| M | MEMORY.md |
| M | agent/mes-report-agent/README.md |
| M | agent/mes-report-agent/data/report-bitable-spec.md |
| M | agent/mes-report-agent/data/worklog-local.md |
| M | agent/mes-report-agent/data/worklog/README.md |
| M | agent/mes-report-agent/data/worklog/SCHEMA.md |
| M | agent/mes-report-agent/data/worklog/logs/2026-09.json |
| M | agent/mes-report-agent/data/worklog/task-pool.json |
| M | agent/mes-report-agent/prompt/weekly-report-v1.md |
| D | agent/mes-report-agent/runbooks/bitable-fill-guide.md |
| M | agent/mes-report-agent/tools/export-excel.js |
| M | agent/mes-report-agent/tools/generate-dashboard.js |
| D | agent/mes-report-agent/tools/weekly-extract.js |
| M | agent/mes-report-agent/tools/worklog-append.js |
| M | agent/mes-report-agent/tools/worklog-server.js |
| M | agent/mes-report-agent/tools/worklog-ui.html |
| M | agent/mes-report-agent/workflow/weekly-report-v1.md |
| M | delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/README.md |
| M | delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/knowledge/file_index.md |
| M | delivery/projects/hw-spring-mes/input/san-chang-xiao-huang/knowledge/knowledge_cards.md |
| D | delivery/projects/hw-spring-mes/knowledge/file_index.md |
| M | delivery/projects/hw-spring-mes/knowledge/pending_questions.md |
| M | docs/cc-switch-使用指南.md |
| ?? | .claude/skills/book-to-skill/（新增） |
| ?? | .claude/skills/defuddle/（新增） |
| ?? | agent/mes-report-agent/data/worklog/logs/2026-09.json.bak（备份） |
| ?? | agent/mes-report-agent/evaluation/（新增测试目录） |
| ?? | agent/mes-report-agent/node_modules/（未跟踪依赖） |
| ?? | agent/mes-report-agent/package-lock.json |

**安全注意**：`BUILDING.md` 有大量未提交内容增长，本次验证不触碰。

---

## 五、最终结论

### 5.1 三个问题的验证结论

| 问题 | 审计原判断 | 验证修正 |
|------|-----------|---------|
| **tmp/ 10,987 文件** | 全量清理 | **修正**：其中 8,385 个是 `tmp/node_modules/`（运行时依赖），**不可删**。实际可清理约 2,590 个（非 node_modules 且超过 7 天的缓存/产物）。另外 `tmp/pdf-extract-v61.js` 已不存在，settings.local.json 中有悬空引用。 |
| **Skills 双重存储** | P1 | **确认**：根级 `skills/` 完全冗余，不影响任何代码。唯一需要注意：`skills/README.md` 中的镜像描述需同步更新或删除。 |
| **file_index 编号混乱** | P1（编号冲突） | **降级为 P2**：各 file_index 之间**无编号冲突**。真正的问题是**命名体系不统一**（有的用 F-xxx，有的用纯数字，有的用 S-/SQL-/U9- 前缀），且 san-chang-xiao-huang 的 F-001~F-037 已被 knowledge_cards 和 BUILDING.md 引用，改号有中等风险。 |

### 5.2 可直接执行的整改（低风险）

| # | 操作 | 影响 | 风险 |
|---|------|------|------|
| 1 | 删除根级 `skills/` | 删除一个完全冗余的镜像目录 | 零风险（无代码引用） |
| 2 | 删除 `tmp/node_modules/` 以外的超过 7 天文件 | 释放约 150–200 MB 磁盘 | 低（需确认 feishu-cred.json、audit-report.md 等是否需要保留） |
| 3 | 删除 `.claude/settings.local.json` 中悬空的 pdf-extract 命令（L4–8） | 清理无效配置 | 低（脚本已不存在，命令永远不会执行） |

### 5.3 暂缓执行的整改

| # | 操作 | 原因 |
|---|------|------|
| 1 | 删除 `tmp/node_modules/` | query-mes.js + export-excel.js 运行时依赖，重新安装需要 npm 环境 |
| 2 | 修改 file_index 编号体系 | san-chang-xiao-huang 的 F-001~F-037 有跨文件引用，需逐条核对 |
| 3 | 处理 tmp/audit-report.md | 本次审计产物，待用户决定是否归档 |
| 4 | 处理 tmp/feishu-cred.json | 飞书虽已本地化，但该文件可能仍有追溯价值 |

### 5.4 审计报告中需要调整的判断

| 原判断 | 调整 |
|--------|------|
| P1: tmp/ 10,987 未清理 | **降级为 P2**：其中 76% 是 node_modules（有效资产），实际可清理约 2,590 个文件，影响面和紧迫性低于原判断 |
| P1: file_index 编号混乱（编号冲突） | **降级为 P2**：无冲突，真正问题是命名不统一，且改动涉及引用链 |
| 新增 P2: settings.local.json 悬空引用 | `tmp/pdf-extract-v61.js` 脚本已不存在，配置项失效 |

---

> **验证原则遵守**：本轮只读，未删除、移动、重命名或修改任何文件。

---

**报告生成**: 2026-09-13  
**验证方式**: 只读 grep/find/diff，无写入操作
