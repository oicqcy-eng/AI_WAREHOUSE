#!/usr/bin/env node
/**
 * 高级统计分析
 *
 * 提供更丰富的统计指标，帮助理解概率分布：
 * - 区间分布（1-10, 11-20, 21-30, 31-35）
 * - 奇偶比分析
 * - 大小比分析
 * - 连号统计
 * - 重号统计
 * - 跨度分析
 */

const { specFor, readJson, validateDraws, statsForPool } = require('./common');

function analyzeDistribution(draws, pool) {
  // 区间分布
  const rangeSize = Math.ceil((pool.max - pool.min + 1) / 4);
  const ranges = {};
  for (let i = 0; i < 4; i++) {
    const start = pool.min + i * rangeSize;
    const end = pool.min + (i + 1) * rangeSize - 1;
    ranges[`${start}-${end}`] = 0;
  }

  draws.forEach(draw => {
    const nums = pool.scalar ? [draw[pool.key]] : draw[pool.key];
    nums.forEach(n => {
      const rangeKey = Object.keys(ranges).find(r => {
        const [start, end] = r.split('-').map(Number);
        return n >= start && n <= end;
      });
      if (rangeKey) ranges[rangeKey]++;
    });
  });

  return ranges;
}

function analyzeOddEven(draws, pool) {
  let oddCount = 0, evenCount = 0;

  draws.forEach(draw => {
    const nums = pool.scalar ? [draw[pool.key]] : draw[pool.key];
    nums.forEach(n => {
      if (n % 2 === 1) oddCount++;
      else evenCount++;
    });
  });

  return { odd: oddCount, even: evenCount };
}

function analyzeConsecutive(draws, pool) {
  let consecutiveSets = 0;
  let maxConsecutive = 0;
  let currentConsecutive = 0;

  draws.forEach(draw => {
    const nums = pool.scalar ? [draw[pool.key]] : [...draw[pool.key]].sort((a, b) => a - b);

    for (let i = 1; i < nums.length; i++) {
      if (nums[i] - nums[i-1] === 1) {
        currentConsecutive++;
        consecutiveSets++;
        maxConsecutive = Math.max(maxConsecutive, currentConsecutive);
      } else {
        currentConsecutive = 0;
      }
    }
  });

  return { sets: consecutiveSets, maxStreak: maxConsecutive };
}

function analyzeSpan(draws, pool) {
  const spans = [];

  draws.forEach(draw => {
    const nums = pool.scalar ? [draw[pool.key]] : [...draw[pool.key]].sort((a, b) => a - b);
    const span = nums[nums.length - 1] - nums[0];
    spans.push(span);
  });

  const avgSpan = spans.reduce((a, b) => a + b, 0) / spans.length;
  const minSpan = Math.min(...spans);
  const maxSpan = Math.max(...spans);

  return { avg: avgSpan.toFixed(2), min: minSpan, max: maxSpan };
}

function analyzeRepeats(draws, pool) {
  let repeatCount = 0;
  const lastNums = new Set();

  draws.forEach((draw, idx) => {
    if (idx === 0) return;

    const nums = pool.scalar ? [draw[pool.key]] : draw[pool.key];
    nums.forEach(n => {
      if (lastNums.has(n)) repeatCount++;
    });

    // 更新上一期的号码
    const prevDraw = draws[idx - 1];
    const prevNums = pool.scalar ? [prevDraw[pool.key]] : prevDraw[pool.key];
    prevNums.forEach(n => lastNums.add(n));
  });

  return repeatCount;
}

function main() {
  const [type, file] = process.argv.slice(2);

  if (!type || !file) {
    console.error('用法：node advanced_analysis.js <dlt|ssq> <json-path>');
    process.exit(2);
  }

  try {
    const spec = specFor(type);
    const data = readJson(file);
    const errors = validateDraws(type, data);

    if (errors.length > 0) {
      console.error('数据校验失败：');
      errors.forEach(e => console.error(`  - ${e}`));
      process.exit(1);
    }

    if (data.length === 0) {
      console.log('暂无数据。请先导入历史开奖记录。');
      process.exit(0);
    }

    console.log(`# ${spec.label}高级统计分析报告`);
    console.log(`数据期数：${data.length}`);
    console.log(`数据范围：${data[0].date} 至 ${data[data.length-1].date}`);
    console.log('');

    // 对每个分区进行分析
    for (const pool of spec.pools) {
      console.log(`## ${pool.label}分析`);

      // 频率统计
      const { frequency, omission } = statsForPool(data, pool);
      const entries = Object.keys(frequency).map(Number).map(n => ({
        number: n,
        frequency: frequency[n],
        omission: omission[n]
      }));

      // 区间分布
      const dist = analyzeDistribution(data, pool);
      console.log('\n区间分布：');
      Object.entries(dist).forEach(([range, count]) => {
        const pct = (count / (data.length * pool.count) * 100).toFixed(1);
        console.log(`  ${range}: ${count}次 (${pct}%)`);
      });

      // 奇偶分析
      const oddEven = analyzeOddEven(data, pool);
      const total = oddEven.odd + oddEven.even;
      console.log('\n奇偶分布：');
      console.log(`  奇数：${oddEven.odd}次 (${(oddEven.odd/total*100).toFixed(1)}%)`);
      console.log(`  偶数：${oddEven.even}次 (${(oddEven.even/total*100).toFixed(1)}%)`);

      // 连号分析
      const consec = analyzeConsecutive(data, pool);
      console.log('\n连号统计：');
      console.log(`  出现连号的期数：${consec.sets}次`);
      console.log(`  最长连号 streak：${consec.maxStreak}`);

      // 跨度分析
      const span = analyzeSpan(data, pool);
      console.log('\n跨度分析：');
      console.log(`  平均跨度：${span.avg}`);
      console.log(`  最小跨度：${span.min}`);
      console.log(`  最大跨度：${span.max}`);

      // 重号分析
      const repeats = analyzeRepeats(data, pool);
      console.log('\n重号统计：');
      console.log(`  相邻期重号总数：${repeats}个`);
      console.log(`  平均每期间隔重号：${(repeats / data.length).toFixed(2)}个`);

      console.log('');
    }

    console.log('---');
    console.log('免责声明：以上统计仅描述历史数据分布特征，不构成任何预测或投资建议。');
    console.log('彩票开奖是独立随机事件，历史数据不影响未来结果。');

  } catch (err) {
    console.error(`分析失败：${err.message}`);
    process.exit(1);
  }
}

main();
