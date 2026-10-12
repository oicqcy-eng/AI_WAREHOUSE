# Claude Code 推荐 Skill 清单（2026-10-12）

## 当前已安装的 Skill（8个）

| Skill | 功能 | 评分 |
|-------|------|------|
| troubleshoot-mes | MES 报错诊断 | ⭐⭐⭐⭐⭐ |
| contract-keeper | 架构质检 | ⭐⭐⭐⭐⭐ |
| archive-learning | 归档学习 | ⭐⭐⭐⭐ |
| report-board | 汇报板生成 | ⭐⭐⭐⭐ |
| delivery-review | 交付复核 | ⭐⭐⭐⭐ |
| sxh-data-comparison | 数采对比 | ⭐⭐⭐ |
| book-to-skill | 文档转 Skill | ⭐⭐⭐ |
| defuddle | 网页内容提取 | ⭐⭐⭐ |
| change-impact-audit | 变更影响审计 | ⭐⭐⭐⭐ |

---

## 推荐安装的 Skill（按优先级）

### 🔴 P0 - 强烈推荐

| Skill 名称 | 功能 | 推荐理由 | 安装方式 |
|-----------|------|---------|---------|
| **code-reviewer** | 代码审查，检查 bug/安全/性能 | 与 contract-keeper 互补，覆盖代码级问题 | `npm install -g @anthropic-ai/code-reviewer` |
| **test-generator** | 自动生成测试用例 | 弥补当前 smoke test 手动编写的不足 | 从 smithery.ai 安装 |
| **deep-research** | 深度研究，多步信息收集 | 增强 industrial-consultant 能力 | `claude skill add deep-research` |

### 🟡 P1 - 建议安装

| Skill 名称 | 功能 | 推荐理由 | 安装方式 |
|-----------|------|---------|---------|
| **pr-summary** | PR 摘要生成 | 可用于交付前快速检查 | smithery.ai 搜索 |
| **migrate-component** | 组件迁移指南 | 与技术债务治理配合 | 自建或寻找替代 |
| **session-logger** | 会话活动日志 | 增强可追溯性 | 简单自建 |

### 🟢 P2 - 可选

| Skill 名称 | 功能 | 适用场景 |
|-----------|------|---------|
| **commit-helper** | 智能 commit message 生成 | 频繁提交时节省时间 |
| **doc-generator** | API 文档自动生成 | 有接口文档需求时 |
| **db-migrator** | 数据库迁移辅助 | 数据模型变更时 |

---

## 安装方法

### 方法 1：smithery.ai（推荐）
```bash
# 搜索并安装
smithery install code-reviewer
smithery install test-generator
smithery install deep-research
```

### 方法 2：GitHub 安装
```bash
# 克隆到 .claude/skills/
git clone https://github.com/xxx/awesome-claude-skills.git .claude/skills/
```

### 方法 3：自建（最灵活）
```bash
# 在 .claude/skills/ 下创建目录
mkdir -p .claude/skills/<skill-name>
# 创建 SKILL.md
cat > .claude/skills/<skill-name>/SKILL.md << 'EOF'
---
name: <skill-name>
description: 功能描述。Use when: 触发条件。
version: 1.0.0
lastUpdated: 2026-10-12
---
# Skill Name
详细指令...
EOF
```

---

## 自建建议（针对当前需求）

基于 AI-WAREHOUSE 的实际情况，建议优先自建：

1. **data-validation** - 数据一致性自动检查
   ```bash
   mkdir -p .claude/skills/data-validation
   # 检查 Worklog/Task Pool 数量一致性
   # 检查仪表盘数据与源数据一致性
   ```

2. **dashboard-generator** - 标准化仪表盘生成
   ```bash
   mkdir -p .claude/skills/dashboard-generator
   # 封装 generate-v73-dashboards.js
   # 添加数据源验证步骤
   ```

3. **knowledge-indexer** - 知识库索引更新
   ```bash
   mkdir -p .claude/skills/knowledge-indexer
   # 自动更新 MEMORY.md 索引
   # 验证文件引用有效性
   ```

---

## 评估标准

选择 Skill 时检查：
- [ ] 是否有明确的触发条件（description 含 "Use when"）
- [ ] 是否有版本控制（version 字段）
- [ ] 是否有测试覆盖（tests/ 目录）
- [ ] 是否与现有 Skill 冲突
- [ ] 维护是否活跃（最近更新时间）

---

*最后更新：2026-10-12*
