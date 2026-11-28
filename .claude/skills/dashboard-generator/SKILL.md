---
name: dashboard-generator
description: >
  标准化仪表盘生成流程——先验证数据源，再替换模板，最后检查一致性。
  Also includes script: generate-v73-dashboards.js for automated V7.3 dashboard generation.
  Use when: 需要生成 V7.3 仪表盘、更新数采进度、生成汇报版时。
  核心原则：数据源 > 模板，一致性验证必做。
version: 1.1.0
lastUpdated: 2026-10-18
---

# 仪表盘生成 Skill

## 定位
标准化仪表盘生成流程，避免"顾头不顾尾"导致的数据不一致问题。

## 生成流程

### Step 1: 数据源验证（必做）
```bash
# 1.1 验证 Worklog 总数
node agent/mes-report-agent/tools/worklog-append.js validate

# 1.2 验证各厂区数据
# 三厂小簧：从 input/san-chang-xiao-huang/ 获取最新数采数据
# 一厂大簧：从 input/yi_chang_da_huang/ 获取
# 重庆：从 input/c_q_mes/ 获取
```

### Step 2: 模板选择
| 厂区 | 模板文件 | 最新日期 |
|------|---------|---------|
| 三厂小簧 | `2026-09-29_*V7.3.html` | 09-29 |
| 一厂大簧 | `2026-09-24_*V7.3.html` | 09-24 |
| 重庆 | `2026-09-24_*V7.3.html` | 09-24 |

### Step 3: 数据替换（检查所有字段）
```javascript
// 必须替换的字段清单：
const fields = [
  '汇报日期',        // 如：10-12
  'Worklog 数据',    // 如：553条
  'Task Pool 数据',  // 如：237条
  'Progress-Event',  // 如：8项
  '数采进度',        // 如：23%
  '生成时间'         // 如：2026-10-12
];

// 逐一验证替换是否成功
for (const field of fields) {
  const regex = getRegex(field);
  const matches = content.match(regex);
  if (!matches) throw new Error(`字段未替换: ${field}`);
}
```

### Step 4: 一致性检查
```bash
# 检查三个厂的数据是否来自同一统计口径
grep "Worklog" delivery/projects/hw-spring-mes/output/*V7.3.html
```

## 自动化脚本

### 生成 V7.3 仪表盘
```bash
node .claude/skills/dashboard-generator/scripts/generate-v73-dashboards.js
```

**脚本说明**：
- 输入：`delivery/projects/hw-spring-mes/output/` 下的 V7.3 HTML 模板
- 输出：同日期的新仪表盘文件（覆盖原模板）
- 依赖：`tmp/node_modules/` 中的 `xlsx`、`exceljs` 等
- 注意：生成是**破坏性操作**，建议生成前备份

## 常见问题与规避

| 问题 | 原因 | 规避方法 |
|------|------|---------|
| 数据不一致 | 只替换部分字段 | 使用完整字段清单逐项检查 |
| 时间戳错误 | 模板中有多个日期 | 全局搜索替换，不限于首处 |
| 厂区数据串户 | 复制模板时未核对 | 每个厂区单独验证数据源 |

## 生成后验证
```bash
# 1. 检查文件是否存在
ls delivery/projects/hw-spring-mes/output/*V7.3.html

# 2. 检查数据一致性
for f in delivery/projects/hw-spring-mes/output/*V7.3.html; do
  echo "$(basename $f): $(grep 'Worklog' $f | head -1)"
done

# 3. 检查生成时间
grep "生成时间" delivery/projects/hw-spring-mes/output/*V7.3.html
```
