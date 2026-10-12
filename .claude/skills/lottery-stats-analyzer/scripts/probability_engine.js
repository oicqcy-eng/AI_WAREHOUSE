#!/usr/bin/env node
/**
 * 概率引擎 —— 计算精确组合数和理论分布
 * 不预测号码，只描述每种形态在所有组合中的理论占比
 */

const { specFor } = require('./common');

// ========== 组合数学 ==========

/**
 * 组合数 C(n,k) 精确计算（支持大整数）
 */
function comb(n, k) {
  if (k > n || k < 0) return 0n;
  if (k === 0 || k === n) return 1n;
  if (k > n - k) k = n - k;
  let result = 1n;
  for (let i = 1; i <= k; i++) {
    result = result * BigInt(n - i + 1) / BigInt(i);
  }
  return result;
}

/**
 * 大乐透前区组合数 C(35,5)
 */
function dltFrontCombos() { return comb(35, 5); }
/**
 * 大乐透后区组合数 C(12,2)
 */
function dltBackCombos() { return comb(12, 2); }
/**
 * 大乐透总组合数
 */
function dltTotalCombos() { return dltFrontCombos() * dltBackCombos(); }

/**
 * 双色球红球组合数 C(33,6)
 */
function ssqRedCombos() { return comb(33, 6); }
/**
 * 双色球蓝球选择数 16
 */
function ssqBlueCombos() { return 16n; }
/**
 * 双色球总组合数
 */
function ssqTotalCombos() { return ssqRedCombos() * ssqBlueCombos(); }

// ========== 理论分布计算 ==========

/**
 * 奇偶分布组合数
 */
function oddEvenDistribution(type) {
  const spec = specFor(type);
  const pool = spec.pools[0];
  const total = comb(pool.max - pool.min + 1, pool.count);
  const odds = Math.ceil((pool.max - pool.min + 1) / 2);
  const evens = Math.floor((pool.max - pool.min + 1) / 2);

  const dist = {};
  for (let o = 0; o <= pool.count; o++) {
    const e = pool.count - o;
    const combos = comb(odds, o) * comb(evens, e);
    dist[`${o}奇${e}偶`] = {
      combos,
      probability: (Number(combos) / Number(total) * 100).toFixed(4) + '%'
    };
  }
  return { dist, total };
}

/**
 * 大小分布组合数
 */
function smallBigDistribution(type) {
  const spec = specFor(type);
  const pool = spec.pools[0];
  const total = comb(pool.max - pool.min + 1, pool.count);
  const mid = Math.floor((pool.min + pool.max) / 2);
  const smalls = mid - pool.min + 1;
  const bigs = pool.max - mid;

  const dist = {};
  for (let s = 0; s <= pool.count; s++) {
    const b = pool.count - s;
    const combos = comb(smalls, s) * comb(bigs, b);
    dist[`${s}小${b}大`] = {
      combos,
      probability: (Number(combos) / Number(total) * 100).toFixed(4) + '%'
    };
  }
  return { dist, total };
}

/**
 * 区间分布组合数
 */
function zoneDistribution(type) {
  const spec = specFor(type);
  const pool = spec.pools[0];
  const total = comb(pool.max - pool.min + 1, pool.count);
  const zoneSize = Math.ceil((pool.max - pool.min + 1) / 3);
  const zones = [];
  for (let i = 0; i < 3; i++) {
    const start = pool.min + i * zoneSize;
    const end = Math.min(pool.max, start + zoneSize - 1);
    zones.push({ label: `${start}-${end}`, count: end - start + 1 });
  }

  // 枚举所有区间分布 (a,b,c) where a+b+c = count
  const dist = {};
  for (let a = 0; a <= pool.count; a++) {
    for (let b = 0; b <= pool.count - a; b++) {
      const c = pool.count - a - b;
      if (c < 0 || c > zones[2].count) continue;
      const combos = comb(zones[0].count, a) * comb(zones[1].count, b) * comb(zones[2].count, c);
      const key = `${a}区${b}区${c}区`;
      dist[key] = {
        combos,
        probability: (Number(combos) / Number(total) * 100).toFixed(4) + '%'
      };
    }
  }
  return { dist, total, zones };
}

/**
 * 连号分布组合数
 */
function consecutiveDistribution(type) {
  const spec = specFor(type);
  const pool = spec.pools[0];
  const total = comb(pool.max - pool.min + 1, pool.count);

  // 无连号的组合数 = C(n-k+1, k)
  const noConsec = comb(pool.max - pool.min + 1 - pool.count + 1, pool.count);
  const withConsec = total - noConsec;

  return {
    '无连号': {
      combos: noConsec,
      probability: (Number(noConsec) / Number(total) * 100).toFixed(2) + '%'
    },
    '有连号': {
      combos: withConsec,
      probability: (Number(withConsec) / Number(total) * 100).toFixed(2) + '%'
    }
  };
}

/**
 * 和值分布（动态规划近似）
 */
function sumDistribution(type) {
  const spec = specFor(type);
  const pool = spec.pools[0];
  const n = pool.max - pool.min + 1;
  const k = pool.count;

  // 使用动态规划计算和值分布
  // dp[i][j] = 使用前i个数中选j个的不同和值的组合数
  const minSum = k * pool.min;
  const maxSum = k * pool.max;
  const dp = new Array(maxSum - minSum + 1).fill(0n);
  dp[0] = 1n;

  for (let num = pool.min; num <= pool.max; num++) {
    const newDp = new Array(maxSum - minSum + 1).fill(0n);
    for (let s = minSum; s <= maxSum; s++) {
      if (dp[s - minSum] > 0n) {
        const newSum = s + num;
        if (newSum <= maxSum) {
          newDp[newSum - minSum] += dp[s - minSum];
        }
      }
    }
    // 这里需要更复杂的DP，简化处理
    for (let s = minSum; s <= maxSum; s++) {
      dp[s - minSum] += newDp[s - minSum] || 0n;
    }
  }

  return { min: minSum, max: maxSum };
}

// ========== 报告生成 ==========

function generateReport(type) {
  const spec = specFor(type);
  const total = type === 'dlt' ? dltTotalCombos() : ssqTotalCombos();

  return {
    type,
    label: spec.label,
    totalCombinations: total.toString(),
    totalCombinationsFormatted: Number(total).toLocaleString(),
    oddEven: oddEvenDistribution(type),
    smallBig: smallBigDistribution(type),
    zone: zoneDistribution(type),
    consecutive: consecutiveDistribution(type)
  };
}

function printReport(report) {
  console.log(`# ${report.label}概率引擎报告`);
  console.log(`总组合数: ${report.totalCombinationsFormatted}`);
  console.log('');

  console.log('## 奇偶分布');
  Object.entries(report.oddEven.dist).forEach(([k, v]) => {
    console.log(`  ${k}: ${v.combos.toString()} 种 (${v.probability})`);
  });

  console.log('');
  console.log('## 大小分布');
  Object.entries(report.smallBig.dist).forEach(([k, v]) => {
    console.log(`  ${k}: ${v.combos.toString()} 种 (${v.probability})`);
  });

  console.log('');
  console.log('## 区间分布');
  report.zone.zones.forEach((z, i) => console.log(`  区间${i+1}: ${z.label} (${z.count}个号码)`));
  Object.entries(report.zone.dist).forEach(([k, v]) => {
    if (Number(v.combos) > 0) {
      console.log(`  ${k}: ${v.combos.toString()} 种 (${v.probability})`);
    }
  });

  console.log('');
  console.log('## 连号分布');
  Object.entries(report.consecutive).forEach(([k, v]) => {
    console.log(`  ${k}: ${v.combos.toString()} 种 (${v.probability})`);
  });
}

// CLI入口
const [type] = process.argv.slice(2);
if (!type || !['dlt', 'ssq'].includes(type)) {
  console.error('用法：node scripts/probability_engine.js <dlt|ssq>');
  process.exit(2);
}
const report = generateReport(type);
printReport(report);

module.exports = {
  comb,
  dltTotalCombos,
  ssqTotalCombos,
  oddEvenDistribution,
  smallBigDistribution,
  zoneDistribution,
  consecutiveDistribution,
  generateReport,
  printReport
};
