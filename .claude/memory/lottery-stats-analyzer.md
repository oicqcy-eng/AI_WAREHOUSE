---
name: lottery-stats-analyzer
description: 彩票历史数据统计分析 Skill——大乐透/双色球频率统计、遗漏值计算、随机/热号/冷号组合生成，仅供娱乐参考，不提供预测功能
metadata:
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-10-12T11:16:50.224Z
---

## 位置
`.claude/skills/lottery-stats-analyzer/`

## 功能
- 统计大乐透（前区1-35后区1-12）、双色球（红球1-33蓝球1-16）历史数据的频率和遗漏值
- 生成随机、热号、冷号三种策略的参考组合
- 支持数据验证和滚动回测框架
- 无第三方依赖，纯 Node.js 实现

## 使用方法
```bash
node scripts/validate_data.js dlt data/dlt.json
node scripts/analyze.js dlt data/dlt.json
node scripts/generate_combinations.js dlt 5 20261012
node scripts/generate_combinations.js ssq 5 20261012
node scripts/backtest.js dlt data/dlt.json 100
```

## 数据来源
- 目前 data/ 下为空的测试数组 `[]`
- 需用户手动填充真实历史数据，或通过设置 `LOTTERY_DATA_URL` 环境变量使用 fetch-lottery.js 获取
- 脚本不会猜测官方API地址，需用户确认可信数据源

## 核心原则
- 仅供娱乐，不承诺任何预测能力
- 所有号码生成基于数学统计，无超自然成分
- 数据校验优先，确保输入格式正确

## 关联记忆
- [[data-validation-methodology]] — 数据口径验证方法论
- [[video-reading-capability]] — 视频识别能力（可用于分析相关视频内容）
