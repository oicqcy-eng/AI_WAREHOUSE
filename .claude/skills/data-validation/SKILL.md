---
name: data-validation
description: >
  数据一致性自动校验——检查 Worklog/Task Pool/仪表盘数据是否一致。
  Use when: 生成报表前、修改数据后、用户质疑数据准确性时。
  核心原则：数据必须可追溯，不一致必须报警。
version: 1.0.0
lastUpdated: 2026-10-12
---

# 数据一致性校验 Skill

## 定位
在生成任何报表或仪表盘前，先验证数据源的一致性，避免"数据错位"问题。

## 检查项

### 1. Worklog 数据完整性
```bash
# 统计各月度文件记录数
for f in agent/mes-report-agent/data/worklog/logs/*.json; do
  count=$(node -e "console.log(require('$f').length)")
  echo "$(basename $f): $count 条"
done

# 总计
total=$(find agent/mes-report-agent/data/worklog/logs -name "*.json" -exec cat {} \; | jq length)
echo "Worklog 总计: $total 条"
```

### 2. Task Pool 数量
```bash
node -e "console.log('Task Pool:', require('./agent/mes-report-agent/data/worklog/task-pool.json').length, '条')"
```

### 3. 仪表盘数据 vs 源数据
```bash
# 检查仪表盘中的数字是否与源数据一致
grep -o "Worklog <b>[0-9]*条</b>" delivery/projects/hw-spring-mes/output/*V7*.html
```

### 4. 厂区数据隔离验证
```bash
# 检查每个厂区的 Worklog 数量
node -e "
const logs = require('./agent/mes-report-agent/data/worklog/logs/2026-10.json');
const sxh = logs.filter(l => l.所属项目 && l.所属项目.includes('小簧'));
const ycd = logs.filter(l => l.所属项目 && l.所属项目.includes('大簧'));
const cq = logs.filter(l => l.所属项目 && l.所属项目.includes('重庆'));
console.log('三厂小簧:', sxh.length);
console.log('一厂大簧:', ycd.length);
console.log('重庆:', cq.length);
"
```

## 输出格式

```
=== 数据一致性校验报告 ===
日期：2026-10-12

【Worklog 统计】
  2026-10.json: XX 条
  2026-09.json: XX 条
  ...
  总计: XXX 条

【Task Pool】
  总数: XXX 条

【仪表盘数据】
  三厂小簧: Worklog XXX条 ✅
  一厂大簧: Worklog XXX条 ✅
  重庆: Worklog XXX条 ✅

【一致性检查】
  仪表盘显示 vs 源数据: 一致 ✅
  厂区隔离: 正常 ✅

【结论】
  数据一致性校验通过
```

## 禁止行为
- ❌ 不验证就直接生成仪表盘
- ❌ 不检查厂区数据是否串户
- ❌ 不使用硬编码数字
