---
name: knowledge-indexer
description: >
  知识库索引自动维护——新增知识文件后自动更新 MEMORY.md 索引。
  Also includes script: update-knowledge-index.js for automated index rebuilding.
  Use when: 新建 memory/*.md 文件、新增 docs/industry-knowledge/ 文件时。
  核心原则：知识入库必更新索引，否则等于未入库。
version: 1.1.0
lastUpdated: 2026-10-18
---

# 知识库索引维护 Skill

## 定位
确保新增的知识文件能被正确检索，维护 MEMORY.md 索引与实际情况一致。

## 索引格式

MEMORY.md 每行格式：
```markdown
- [文件名](文件名.md) — 一句话描述：关键细节；日期/案例
```

## 自动索引流程

### Step 1: 扫描新增文件
```bash
# 检查 memory/ 目录下新增文件
find ~/.claude/projects/d--AI-WAREHOUSE/memory -name "*.md" -newer MEMORY.md

# 检查 docs/industry-knowledge/ 下新增文件
find docs/industry-knowledge -name "*.md" -newer README.md
```

### Step 2: 提取元数据
```javascript
const fs = require('fs');
const content = fs.readFileSync('文件路径', 'utf8');
const match = content.match(/^---\n([\s\S]*?)\n---/);
if (match) {
  const fm = match[1];
  const name = fm.match(/^name:\s*(.+)$/m)?.[1];
  const desc = fm.match(/^description:\s*(.+)$/m)?.[1];
  console.log(name, desc);
}
```

### Step 3: 更新 MEMORY.md
```bash
# 在 MEMORY.md 末尾添加索引行
echo "- [文件名](文件名.md) — 描述" >> ~/.claude/projects/d--AI-WAREHOUSE/memory/MEMORY.md
```

## 自动化脚本

### 全量重建索引
```bash
node .claude/skills/knowledge-indexer/scripts/update-knowledge-index.js
```

### 监听模式（可选）
```bash
node .claude/skills/knowledge-indexer/scripts/update-knowledge-index.js --watch
```

**脚本说明**：
- 扫描 `memory/` 目录下所有 `.md` 文件
- 提取 frontmatter 中的 `name`、`description` 字段
- 生成 `MEMORY.md` 索引文件
- 输出扫描统计信息

### 数据一致性校验
```bash
node scripts/validate-data-consistency.js [--json] [--detail]
```

**功能**：校验 Worklog 日志与任务池的引用一致性，检查枚举合法性。

## 检查清单

新增知识文件后，必须确认：
- [ ] MEMORY.md 已有对应索引行
- [ ] 索引格式正确（方括号+圆括号+破折号）
- [ ] 描述简洁准确（不超过 50 字）
- [ ] 无重复索引（同一文件只索引一次）

## 索引修复命令

```bash
# 检查缺失的索引
for f in ~/.claude/projects/d--AI-WAREHOUSE/memory/*.md; do
  name=$(basename $f .md)
  if ! grep -q "\[$name\]" ~/.claude/projects/d--AI-WAREHOUSE/memory/MEMORY.md; then
    echo "缺失索引: $name"
  fi
done
```

## 禁忌
- ❌ 新增文件不更新索引
- ❌ 索引内容与文件实际内容不符
- ❌ 同一文件多条索引
