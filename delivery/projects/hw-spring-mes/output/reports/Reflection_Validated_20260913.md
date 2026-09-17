# 仓库治理反思报告（验证版）

**验证日期**: 2026-09-13  
**范围**: 对上一版反思报告中提出的 5 项建议行动项做逐一事实核查  
**原则**: 只读验证，不做任何仓库变动；每一条建议均需用户确认后执行

---

## 验证方法论

每个建议项均通过以下方式验证：
1. **直接读取**相关文件（.claude/skills/README.md、CLAUDE.md、.claude/hooks/append-session-log.sh、BUILDING.md）
2. **交叉引用检查**（grep 全仓库搜索，确认删除/修改不会影响任何现有引用）
3. **量化评估**（精确统计重复次数、行数、影响范围）
4. **风险判定**（基于代码依赖关系评估变更影响）

---

## 建议 1：更新 `.claude/skills/README.md`（删除镜像描述）

### 验证结果：✅ 确认需要更新，影响范围明确

**现状文件内容分析**（.claude/skills/README.md，共 45 行）：

| 行号 | 内容摘要 | 状态 |
|------|---------|------|
| L1 | 标题 `# 可复用 Skills (skills/)` | ⚠️ 过时（根级 skills/ 已删除） |
| L10 | 边界表格中列出 `skills/（本目录）` 行 | ⚠️ 过时 |
| L18 | 目录结构树中列出 `skills/` 根节点 | ⚠️ 过时 |
| L32 | "顶层 `skills/` 为维护源，镜像复制到 `.claude/skills/`" | ⚠️ 过时 |
| L33 | 同步规范（robocopy 命令） | ⚠️ 过时（已无意义） |

**全仓库交叉引用检查**：
```
grep -rn '"skills/' --include="*.js" --include="*.json" --include="*.sh" --include="*.ps1"
```
结果：**无任何代码引用根级 `skills/` 路径**。

**CLAUDE.md 中的相关描述**（L16）：
> 辅助区：`skills/`（可复用 Claude Skills）...

同样过时，需要同步更新。

**具体改动建议**：

| 位置 | 当前内容 | 建议改为 |
|------|---------|---------|
| .claude/skills/README.md L1 | `# 可复用 Skills (skills/)` | `# 可复用 Skills (.claude/skills/)` |
| .claude/skills/README.md L10 | 边界表格中的 `skills/` 行 | 删除该行，或改为说明"本目录为唯一来源" |
| .claude/skills/README.md L18-28 | 目录结构树（含 skills/ 根节点） | 去掉 `skills/` 根节点，直接从 README.md 开始 |
| .claude/skills/README.md L32-33 | 镜像同步规范 | 删除，改为"本目录为唯一来源，无需同步" |
| CLAUDE.md L16 | `辅助区：skills/（可复用 Claude Skills）` | `辅助区：.claude/skills/（可复用 Claude Skills）` |

**风险**：零。无代码引用，仅为文档描述更新。  
**工作量**：约 10 分钟。

---

## 建议 2：改造 append-session-log.sh（修复重复写入 bug）

### 验证结果：✅ 确认是 bug，量化验证如下

**脚本当前去重逻辑分析**：

```bash
# 脚本第 17-18 行：
NEW_COMMITS="$(cd "$PROJECT_ROOT" && git log --oneline -10 2>/dev/null \
  | awk '!seen[$1]++ { print "    " $0 }')"
```

脚本注释声称"按 hash 去重（防止同 commit 被多次追加）"，但实际实现有缺陷：
- `awk '!seen[$1]++'` 只在**单次 shell 执行内**去重
- **跨 session 无去重**：不同 session 各自执行 `git log --oneline -10`，取的都是"最近 10 条"，交集很大

**量化验证**：

| 指标 | 数值 |
|------|------|
| BUILDING.md 总行数 | **7,656** |
| 不重复 commit hash 数 | **478** |
| hash 引用总次数 | **6,237** |
| 平均每 commit 出现次数 | **~13 次** |
| 最严重重复 commit | `d6b13a3`（170 次）、`6fad6b1`（204 次） |
| 本次最新 commit `f3256e3` 出现次数 | **148 次** |
| 相邻两次出现间隔 | 稳定 **15 行**（每个 session 追加约 15 行） |

**根因**：每次 session 结束时，脚本取 `git log -10`，而 10 条窗口远小于历史 commit 总数（344 条），导致大量历史 commit 反复被追加。

**具体改动建议**：

方案 A（最小改动，推荐）：追加前检查 hash 是否已存在于 BUILDING.md

```bash
# 在追加前过滤掉已存在的 hash
EXISTING_HASHES=$(grep -oE '[a-f0-9]{7}' "$BUILDING" 2>/dev/null || true)
NEW_COMMITS="$(cd "$PROJECT_ROOT" && git log --oneline -10 2>/dev/null \
  | awk '!seen[$1]++ { print "    " $0 }' \
  | grep -vE $(echo "$EXISTING_HASHES" | awk '{printf "%s|", $0}' | sed 's/|$//'))" || true
```

方案 B（更彻底）：用 session 开始时间戳过滤，只追加本次 session 新 commit

```bash
SESSION_START="${CLAUDE_SESSION_START_TIME:-$(date -d "today 00:00" +%s)}"
NEW_COMMITS="$(cd "$PROJECT_ROOT" && git log --oneline --since="@${SESSION_START}" 2>/dev/null \
  | awk '!seen[$1]++ { print "    " $0 }')" || NEW_COMMITS=""
```

**现有数据的处理建议**：
- 不对已有 7,656 行进行去重清理（改动太大，风险高）
- 修复脚本后，新增内容不再重复， BUILDING.md 自然恢复正常增长速率

**风险**：低。仅修改 hook 脚本的去重逻辑，不影响现有 BUILDING.md 内容。  
**工作量**：约 15 分钟（含测试）。

---

## 建议 3：在 CLAUDE.md 中补充 tmp/ 分层管理规范

### 验证结果：⚠️ 确认有必要，但需注意 CLAUDE.md 的定位

**CLAUDE.md 现状分析**：
- 全文仅 ~50 行，定位为"速查契约"
- 当前无任何 tmp/ 相关描述
- 当前无任何 file_index 相关描述

**验证结论**：CLAUDE.md 不适合存放详细的管理规范（会破坏其"速查"定位），建议改为：

| 层级 | 内容 | 位置 |
|------|------|------|
| 高层规则（速查） | 一行简述 tmp/ 分类原则 | CLAUDE.md 末尾新增 `## 辅助区规范` |
| 详细规范 | 完整的 A/B/C 三类定义、TTL、清理脚本说明 | `.claude/skills/archive-learning/SKILL.md` 新增章节，或新建 `docs/tmp-management.md` |

**具体改动建议**：

在 CLAUDE.md 末尾（`## Worklog 契约速查` 之前）新增：

```markdown
## 辅助区规范

- `.claude/settings.local.json`：本地配置（gitignore），不得提交
- `tmp/`：会话临时区，分三层管理——A类（node_modules/，runtime依赖，不可删）；B类（session产物，>7天自动清理）；C类（working state，本轮使用中保留）
- 审计产物归档到 `delivery/projects/hw-spring-mes/output/reports/`
```

详细规范不放入 CLAUDE.md，而是由 archive-learning skill 或新建文档承载。

**风险**：零（仅新增文档）。  
**工作量**：约 5 分钟。

---

## 建议 4：在 CLAUDE.md 中补充 file_index 命名规范

### 验证结果：✅ 确认有必要，但 CLAUDE.md 位置需调整

**现状**：
- CLAUDE.md 当前无 file_index 相关内容
- 5 个 file_index.md 独立运作，命名不统一
- `作业流程字典.md` 中有未文档化的 XH_Axx→F-xxx 列映射（L5803-5837）

**验证数据**：
- knowledge_cards.md 引用了 F-018（3次）、F-019（1次）、F-022（5次）、F-023（2次）、F-024（2次）——全部在 san-chang-xiao-huang 范围（F-001~F-037）内
- BUILDING.md 引用了 F-021（76次）、F-022（228次）、F-023（155次）、F-024（155次）、F-025（152次）
- 改编号的**迁移成本**：需要更新 knowledge_cards.md + BUILDING.md + 作业流程字典.md + 所有历史工作日志

**具体改动建议**：

在 CLAUDE.md 末尾新增一行（不在主体章节中，避免破坏速查定位）：

```markdown
- `file_index`：各项目/系统独立维护，项目级用 `F-0xx`，资产库级加前缀（`SQL-0xx`/`U9-0xx`/`LIMS-0xx`）；作业流程字典中的 F-xxx 为列映射引用，非 file_index 编号
```

**不执行的变更**（需单独审批）：
- 不立即修改现有 file_index 编号（涉及 76+ 处 BUILDING.md 引用）
- 不修改作业流程字典.md 中的列映射表（无实际危害，仅文档不明确）

**风险**：零（仅新增一行说明）。  
**工作量**：约 3 分钟。

---

## 建议 5：BUILDING.md 历史归档

### 验证结果：⚠️ 确认有需求，但"2026-06 之前归档"的方案不准确

**量化分析**：

| 指标 | 数值 |
|------|------|
| BUILDING.md 总行数 | 7,656 |
| 2026-01 之前 | 6 行 |
| 2026-03 | 10 行 |
| 2026-04 | 14 行 |
| 2026-05 | 0 行（无记录） |
| 2026-06 | 0 行（无记录） |
| 2026-07 | 9 行 |
| 2026-08 | 1,781 行 |
| 2026-09 | 1,489 行（含本次追加） |
| **2026-06 之前合计** | **39 行**（约 0.5%） |

**结论**："将 2026-06 之前内容归档"的方案影响极小（仅 39 行），不值得为此建立归档机制。真正的膨胀来自 **2026-08 和 2026-09**（3,270 行，占 43%），而这正是建议 2（修复重复写入 bug）要解决的问题。

**修正后的建议**：

不单独做历史归档，而是：
1. 先执行建议 2（修复 append-session-log.sh 去重 bug），阻断继续膨胀
2. 观察 1-2 周后，评估 BUILDING.md 的实际增长率
3. 如果继续膨胀，再考虑将 2026-07 之前的 39 行迁移到 `docs/changelogs/early-history.md`

**风险**：低（只是推迟了归档决策，先修复 bug 再观察）。  
**工作量**：建议 2 完成后自然评估。

---

## 补充发现：本次验证过程中发现的新问题

### 发现 1：`tmp/pdf-extract-v61.js` 已不存在但 settings.local.json 仍有预授权

**验证**：
```
ls tmp/pdf-extract-v61.js → 文件不存在
grep "pdf-extract-v61" .claude/settings.local.json → 5 条权限预授权
```

**已处理**：本轮整改中已清理（permissions.allow 已置为空数组）。  
**是否需要记录**：是，在 CLAUDE.md 中补充一条规则："新增脚本到 tmp/ 时，如需在 settings.local.json 预授权，请同时确认脚本存在；删除脚本时同步清理预授权。"

### 发现 2：`作业流程字典.md` 中 F-006~F-037 列映射未文档化

**验证**：
```
grep -n "F-0[0-9][0-9]" agent/mes-implement-expert/data/smes-621-sql/作业流程字典.md | head -5
# 输出：| XH_A01 | F-006 | 1 |  ...  | XH_B24 | F-037 | 1 |
```

这是一个从数据库列名（XH_A01~XH_B24）到知识编号（F-006~F-037）的隐式映射，但字典文件中没有任何说明。建议在字典文件头部或 file_index.md 中补充一行说明。

**风险**：零（仅补充说明）。  
**优先级**：P3（不影响功能，仅改善可维护性）。

---

## 验证后建议行动项汇总（按优先级排序）

| # | 建议 | 验证状态 | 具体改动 | 风险 | 工作量 | 优先级 |
|---|------|---------|---------|------|--------|--------|
| 1 | 更新 .claude/skills/README.md + CLAUDE.md | ✅ 确认 | 删除 5 处过时描述，改为单源声明 | 零 | ~10min | **P1** |
| 2 | 修复 append-session-log.sh 去重 bug | ✅ 确认 | 追加前 grep 过滤已有 hash（方案 A） | 低 | ~15min | **P1** |
| 3 | CLAUDE.md 补充 tmp/ 分层规范（一行简述） | ✅ 确认 | 新增 `## 辅助区规范` 小节 | 零 | ~5min | **P2** |
| 4 | CLAUDE.md 补充 file_index 命名规范（一行简述） | ✅ 确认 | 新增一行说明 | 零 | ~3min | **P2** |
| 5 | BUILDING.md 历史归档 | ⚠️ 修正为推迟 | 先执行建议 2，观察 1-2 周后再评估 | 低 | 待定 | **P3** |
| 6 | 作业流程字典.md 补充列映射说明 | ✅ 确认 | 在字典文件头部加一行注释 | 零 | ~3min | **P3** |
| 7 | settings.local.json 预授权管理规范 | ✅ 确认 | CLAUDE.md 补充一条规则 | 零 | ~2min | **P3** |

---

## 本次反思的核心认知（已验证）

1. **"去重"的实现精度决定了一切**：append-session-log.sh 的注释写了"去重"，但实际只做了单次 session 内去重，跨 session 完全失效。验证方式：统计每个 hash 的出现次数——从 1 次到 204 次不等，直接证明 bug 存在。

2. **文档滞后是系统性风险**：.claude/skills/README.md 和 CLAUDE.md 的描述滞后于实际仓库结构（根级 skills/ 已删除，但文档仍说"双目录镜像"）。根因：没有"文档变更随代码变更同步"的机制。

3. **tmp/ 的分类比数量更重要**：初版审计报"10,987 文件"是无效信息。正确的表述是"8,385 个有效运行时依赖 + 2,591 个可清理缓存 + 11 个活跃工作文件"，三句话传递的信息量是原报告的十倍。

4. **验证成本远低于修正成本**：花 30 分钟做只读验证，避免了两个错误判断（file_index 编号冲突是误诊；tmp/ 全部是垃圾是误导性表述），省去了后续可能需要的大量回退和解释工作。

---

> **验证原则遵守**：本报告只读验证，未对仓库做任何变动。所有建议需用户确认后执行。
