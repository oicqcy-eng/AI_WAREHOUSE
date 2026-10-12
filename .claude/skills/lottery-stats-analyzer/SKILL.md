---
name: lottery-stats-analyzer
description: >-
  彩票历史数据统计分析工具——提供冷热号分析、遗漏值统计、区间分布、奇偶比、连号统计等高级分析。
  Use when: 用户询问彩票统计分析、概率学习、或需要娱乐性参考组合时。
  核心原则：仅供学习和娱乐，不提供预测功能；所有分析基于历史数据统计，不构成投资建议。
version: 1.1.0
lastUpdated: 2026-10-12
---

# 彩票数据统计分析工具

## 定位
提供大乐透/双色球历史数据统计分析，帮助用户学习概率统计知识，生成随机参考组合。

---

## 核心原则

### 科学立场
1. **彩票是独立随机事件**：每次开奖相互独立，历史数据不影响未来结果
2. **无预测能力**：任何统计方法都无法提高中奖概率
3. **娱乐导向**：本工具仅供学习概率统计知识，不提供投资建议

### 数据伦理
1. **来源可溯**：使用可信数据源，注明获取时间和方式
2. **格式规范**：标准化数据格式，便于验证和复现
3. **诚实声明**：明确标注模拟数据与真实数据的区别

---

## 功能模块

### 1. 数据验证 (`validate_data.js`)
```bash
node scripts/validate_data.js dlt data/dlt.json
node scripts/validate_data.js ssq data/ssq.json
```
- 校验期号、日期、号码范围
- 检查重复号码、顺序正确性
- 验证数据格式规范

### 2. 基础统计 (`analyze.js`)
```bash
node scripts/analyze.js dlt data/dlt.json
node scripts/analyze.js ssq data/ssq.json
```
- 频率统计（热号/冷号）
- 遗漏值计算
- 奇偶分布

### 3. 高级分析 (`advanced_analysis.js`) ⭐ 新增
```bash
node scripts/advanced_analysis.js dlt data/dlt.json
node scripts/advanced_analysis.js ssq data/ssq.json
```
- **区间分布**：分析号码在不同区间的分布均匀性
- **奇偶比分析**：统计奇数和偶数的出现比例
- **连号统计**：检测相邻号码的出现频率
- **跨度分析**：计算最大最小号码的差值分布
- **重号统计**：分析相邻期重复号码的情况

### 4. 组合生成 (`generate_combinations.js`)
```bash
node scripts/generate_combinations.js dlt 5 20261012
node scripts/generate_combinations.js ssq 5 20261012
```
- **随机组合**：均匀分布，数学上最公平
- **热号策略**：基于历史频率（娱乐性）
- **冷号策略**：基于遗漏值（娱乐性）
- **种子复现**：相同seed生成相同组合，便于验证

### 5. 历史回测 (`backtest.js`)
```bash
node scripts/backtest.js dlt data/dlt.json 50
node scripts/backtest.js ssq data/ssq.json 50
```
- 滚动窗口回测
- 策略对比（random vs hot vs cold）
- 命中统计与基准比较

### 6. 数据获取 (`fetch_real_data.js`) ⭐ 新增
```bash
LOTTERY_DATA_URL=https://example.com/api node scripts/fetch_real_data.js dlt
node scripts/fetch_real_data.js dlt  # 进入手动导入模式
```
- 支持环境变量配置数据源
- 自动字段映射适配
- 数据校验与保存

---

## 数据格式

### 大乐透 (DLT)
```json
[
  {
    "issue": "24001",
    "date": "2024-01-01",
    "frontNumbers": [1, 2, 3, 4, 5],
    "backNumbers": [1, 2]
  }
]
```

### 双色球 (SSQ)
```json
[
  {
    "issue": "2024001",
    "date": "2024-01-01",
    "redNumbers": [1, 2, 3, 4, 5, 6],
    "blueNumber": 7
  }
]
```

---

## 使用方法

### 快速开始
```bash
# 1. 验证数据
node scripts/validate_data.js dlt data/dlt.json

# 2. 基础分析
node scripts/analyze.js dlt data/dlt.json

# 3. 高级分析
node scripts/advanced_analysis.js dlt data/dlt.json

# 4. 生成参考组合
node scripts/generate_combinations.js dlt 5 20261012

# 5. 历史回测
node scripts/backtest.js dlt data/dlt.json 50
```

### 数据更新
```bash
# 方式1：从API获取
LOTTERY_DATA_URL=https://your-api.com/data node scripts/fetch_real_data.js dlt

# 方式2：手动导入
# 准备符合格式的JSON文件，替换 data/dlt.json 或 data/ssq.json
```

---

## 重要声明

### 数学事实
- 大乐透头奖概率：1/21,425,712
- 双色球头奖概率：1/17,721,088
- 每次开奖都是独立事件，概率恒定

### 工具定位
- ✅ 学习概率统计知识的工具
- ✅ 验证数据分析方法的平台
- ❌ 预测彩票的工具
- ❌ 提高中奖概率的方法

### 伦理责任
- 不鼓励沉迷彩票
- 不承诺任何收益
- 明确标注娱乐性质
- 倡导理性消费

---

## 技术实现

### 依赖
- Node.js 18+
- 无第三方依赖

### 核心算法
- `sampleWithoutReplacement`：不放回抽样，确保号码不重复
- `statsForPool`：频率和遗漏值计算
- `combinationFromStrategy`：多策略组合生成
- `intersectionCount`：命中数统计

### 回测框架
- 滚动窗口：使用前N期数据预测第N+1期
- 无数据泄露：预测只使用当时已开奖数据
- 多策略对比：random vs hot vs cold

---

## 与真实世界的关系

### 概率论应用
本工具可以帮助理解：
- **大数定律**：大量样本下频率趋近期望
- **独立事件**：历史不影响未来
- **均匀分布**：每个号码理论上等概率
- **方差分析**：观察短期波动与长期稳定

### 统计学实践
- 频率分布分析
- 时间序列观察
- 假设检验思想
- 数据可视化基础

---

## 版本历史

| 版本 | 日期 | 变更 |
|------|------|------|
| 1.0.0 | 2026-10-12 | 初始版本，基础统计和组合生成 |
| 1.1.0 | 2026-10-12 | 新增高级分析、数据获取脚本、回测框架 |

---

## 关联资源

- [概率论基础](https://en.wikipedia.org/wiki/Probability_theory)
- [大数定律](https://en.wikipedia.org/wiki/Law_of_large_numbers)
- [独立事件](https://en.wikipedia.org/wiki/Independent_events)
