#!/usr/bin/env node
/**
 * 形态筛选器 —— 基于组合数学计算各形态的理论概率
 * 排除极端形态，缩小候选组合范围
 */

const { specFor, makeRng } = require('./common');

// ========== 理论概率计算 ==========

/**
 * 组合数 C(n,k)
 */
function comb(n, k) {
  if (k > n || k < 0) return 0;
  if (k === 0 || k === n) return 1;
  if (k > n - k) k = n - k;
  let result = 1;
  for (let i = 1; i <= k; i++) {
    result = result * (n - i + 1) / i;
  }
  return Math.round(result);
}

/**
 * 大乐透前区组合数 C(35,5)
 */
function dltFrontTotal() { return comb(35, 5); }
/**
 * 大乐透后区组合数 C(12,2)
 */
function dltBackTotal() { return comb(12, 2); }
/**
 * 大乐透总组合数
 */
function dltTotal() { return dltFrontTotal() * dltBackTotal(); }

/**
 * 双色球红球组合数 C(33,6)
 */
function ssqRedTotal() { return comb(33, 6); }
/**
 * 双色球蓝球选择数 16
 */
function ssqBlueTotal() { return 16; }
/**
 * 双色球总组合数
 */
function ssqTotal() { return ssqRedTotal() * ssqBlueTotal(); }

// ========== 形态概率计算 ==========

/**
 * 计算前区奇偶比分布
 * @param {number} oddCount 奇数个数
 * @returns {number} 该奇偶比的组合数
 */
function frontOddEvenCombos(oddCount, type = 'dlt') {
  if (type === 'dlt') {
    // 前区1-35：奇数18个(1,3,...,35)，偶数17个(2,4,...,34)
    return comb(18, oddCount) * comb(17, 5 - oddCount);
  } else {
    // 红球1-33：奇数17个(1,3,...,33)，偶数16个(2,4,...,32)
    return comb(17, oddCount) * comb(16, 6 - oddCount);
  }
}

/**
 * 计算前区大小比分布
 * @param {number} smallCount 小号个数（前区1-17或红球1-16）
 */
function frontSmallBigCombos(smallCount, type = 'dlt') {
  if (type === 'dlt') {
    // 前区1-35：小号1-17共17个，大号18-35共18个
    return comb(17, smallCount) * comb(18, 5 - smallCount);
  } else {
    // 红球1-33：小号1-16共16个，大号17-33共17个
    return comb(16, smallCount) * comb(17, 6 - smallCount);
  }
}

/**
 * 计算区间分布组合数（分成3区间）
 */
function frontZoneCombos(zoneCounts, type = 'dlt') {
  if (type === 'dlt') {
    // 前区3区间：01-12(12个), 13-24(12个), 25-35(11个)
    const zones = [12, 12, 11];
    let result = 1;
    for (let i = 0; i < 3; i++) {
      result *= comb(zones[i], zoneCounts[i]);
    }
    return result;
  } else {
    // 红球3区间：01-11(11个), 12-22(11个), 23-33(11个)
    const zones = [11, 11, 11];
    let result = 1;
    for (let i = 0; i < 3; i++) {
      result *= comb(zones[i], zoneCounts[i]);
    }
    return result;
  }
}

/**
 * 计算连号组合数（至少有一组连号）
 * 使用容斥原理近似计算
 */
function combosWithConsecutive(total, select, minConsec = 2) {
  // 无连号的组合数 = C(total-minConsec+1, select)
  const noConsec = comb(total - minConsec + 1, select);
  return comb(total, select) - noConsec;
}

/**
 * 计算和值分布（近似正态）
 */
function sumRangeCount(frontTotal, select, minSum, maxSum) {
  // 精确计算复杂，使用正态近似
  // 均值 = select * (total+1) / 2
  // 方差 ≈ select * (total^2 - 1) / 12
  const mean = select * (frontTotal + 1) / 2;
  const variance = select * (frontTotal * frontTotal - 1) / 12;
  const stdDev = Math.sqrt(variance);

  // 标准正态分布累积概率近似
  const z1 = (minSum - 0.5 - mean) / stdDev;
  const z2 = (maxSum + 0.5 - mean) / stdDev;

  // 使用简单近似
  const phi = (z) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989422804;
    return d * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  };

  return comb(frontTotal, select) * (phi(z1) - phi(z2));
}

// ========== 形态筛选器 ==========

/**
 * 检查组合是否为极端形态
 * @returns {{isExtreme: boolean, reasons: string[], totalCombinations: number, filteredCombinations: number}}
 */
function analyzeCombination(numbers, type) {
  const spec = specFor(type);
  const frontSpec = spec.pools[0];
  const total = frontSpec.max;
  const count = frontSpec.count;

  const reasons = [];
  let filteredCombinations = 1;

  // 1. 全奇/全偶
  const oddCount = numbers.filter(n => n % 2 === 1).length;
  if (oddCount === count) {
    reasons.push(`全奇数（${count}奇0偶）`);
    filteredCombinations *= 0; // 排除
  } else if (oddCount === 0) {
    reasons.push(`全偶数（0奇${count}偶）`);
    filteredCombinations *= 0;
  }

  // 2. 全小/全大（以中间值划分）
  const mid = Math.floor((frontSpec.min + frontSpec.max) / 2);
  const smallCount = numbers.filter(n => n <= mid).length;
  if (smallCount === count) {
    reasons.push(`全小号（${count}个≤${mid}）`);
    filteredCombinations = 0;
  } else if (numbers.every(n => n > mid)) {
    reasons.push(`全大号（${count}个>${mid}）`);
    filteredCombinations = 0;
  }

  // 3. 连号检查
  const sorted = [...numbers].sort((a, b) => a - b);
  let maxConsec = 1, curConsec = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] === 1) {
      curConsec++;
      maxConsec = Math.max(maxConsec, curConsec);
    } else {
      curConsec = 1;
    }
  }
  if (maxConsec >= 4) {
    reasons.push(`超长连号（${maxConsec}连）`);
    filteredCombinations = 0;
  }

  // 4. 区间集中检查
  const zoneSize = Math.ceil(total / 3);
  const zoneCounts = [0, 0, 0];
  sorted.forEach(n => {
    const zone = Math.min(2, Math.floor((n - frontSpec.min) / zoneSize));
    zoneCounts[zone]++;
  });
  if (zoneCounts.some(c => c === count)) {
    reasons.push(`号码集中单一区间`);
    filteredCombinations = 0;
  }

  // 5. 等差数列检查
  if (sorted.length >= 3) {
    const diffs = [];
    for (let i = 1; i < sorted.length; i++) diffs.push(sorted[i] - sorted[i - 1]);
    const allSame = diffs.every(d => d === diffs[0]);
    if (allSame && diffs[0] > 0) {
      reasons.push(`等差数列（公差${diffs[0]}）`);
      filteredCombinations = 0;
    }
  }

  return {
    isExtreme: reasons.length > 0,
    reasons,
    oddCount,
    smallCount,
    maxConsec,
    zoneCounts,
    totalCombinations: type === 'dlt' ? dltTotal() : ssqTotal()
  };
}

/**
 * 生成符合形态约束的随机组合
 */
function generateValidCombination(type, rng = Math.random) {
  const spec = specFor(type);
  let combo;
  let attempts = 0;
  const maxAttempts = 100;

  do {
    combo = {};
    for (const pool of spec.pools) {
      const nums = [];
      while (nums.length < pool.count) {
        const n = Math.floor(rng() * (pool.max - pool.min + 1)) + pool.min;
        if (!nums.includes(n)) nums.push(n);
      }
      combo[pool.key] = nums.sort((a, b) => a - b);
    }

    // 检查是否为极端形态
    const analysis = analyzeCombination(combo[spec.pools[0].key], type);
    attempts++;
  } while (combosWithConsecutive(spec.pools[0].max, spec.pools[0].count) > 0 && attempts < maxAttempts);

  return combo;
}

/**
 * 生成统计报告
 */
function generateStatsReport(type) {
  const spec = specFor(type);
  const front = spec.pools[0];
  const total = type === 'dlt' ? dltTotal() : ssqTotal();

  const report = {
    type,
    label: spec.label,
    totalCombinations: total,
    frontPool: { min: front.min, max: front.max, count: front.count },
   奇偶分布: {},
    大小分布: {},
    连号概率: {},
    区间分布: {}
  };

  // 奇偶分布
  for (let i = 0; i <= front.count; i++) {
    const combos = frontOddEvenCombos(i, type);
    report.奇偶分布[`${i}奇${front.count-i}偶`] = {
      combos,
      probability: (combos / total * 100).toFixed(4) + '%'
    };
  }

  // 大小分布
  const mid = Math.floor((front.min + front.max) / 2);
  for (let i = 0; i <= front.count; i++) {
    const combos = frontSmallBigCombos(i, type);
    report.大小分布[`${i}小${front.count-i}大`] = {
      combos,
      probability: (combos / total * 100).toFixed(4) + '%'
    };
  }

  // 连号概率
  const totalFront = comb(front.max, front.count);
  const noConsec = comb(front.max - front.count + 1, front.count);
  report.连号概率 = {
    无连号: { combos: noConsec, probability: (noConsec / totalFront * 100).toFixed(2) + '%' },
    有连号: { combos: totalFront - noConsec, probability: ((totalFront - noConsec) / totalFront * 100).toFixed(2) + '%' }
  };

  // 区间分布
  const zoneSize = Math.ceil(front.max / 3);
  const zones = ['1段', '2段', '3段'];
  const zoneBounds = [
    `${front.min}-${front.min + zoneSize - 1}`,
    `${front.min + zoneSize}-${front.min + 2 * zoneSize - 1}`,
    `${front.min + 2 * zoneSize}-${front.max}`
  ];
  report.区间分布 = { zones: zoneBounds, zoneSize };

  return report;
}

// 导出
module.exports = {
  comb,
  dltTotal,
  ssqTotal,
  frontOddEvenCombos,
  frontSmallBigCombos,
  combosWithConsecutive,
  analyzeCombination,
  generateValidCombination,
  generateStatsReport
};
