#!/usr/bin/env node
/**
 * 统计检验模块 —— 验证历史数据是否服从随机分布
 * 使用卡方检验、游程检验等方法
 */

const path = require('node:path');
const { specFor, readJson, validateDraws, statsForPool } = require('./common');

// ========== 卡方检验 ==========

/**
 * 卡方统计量计算
 * @param {number[]} observed 观测频数
 * @param {number[]} expected 期望频数
 * @returns {number} 卡方统计量
 */
function chiSquare(observed, expected) {
  let chi2 = 0;
  for (let i = 0; i < observed.length; i++) {
    if (expected[i] > 0) {
      chi2 += Math.pow(observed[i] - expected[i], 2) / expected[i];
    }
  }
  return chi2;
}

/**
 * 卡方检验 p值近似（使用Wilson-Hilferty近似）
 * @param {number} chi2 卡方统计量
 * @param {number} df 自由度
 * @returns {number} p值（近似）
 */
function chiSquarePValue(chi2, df) {
  if (df <= 0) return 1;
  const x = chi2 / df;
  const z = (Math.pow(x, 1 / 3) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
  // 标准正态分布CDF近似
  const p = 0.5 * (1 + erf(z / Math.sqrt(2)));
  return 1 - p;
}

/**
 * 误差函数近似
 */
function erf(x) {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}

/**
 * 对频率数据进行卡方检验
 * @param {object} frequency 频率统计 {number: count}
 * @param {number} totalDraws 总期数
 * @param {number} poolSize 池大小
 * @param {number} drawCount 每期抽取数
 * @returns {{chi2: number, df: number, pValue: number, significant: boolean}}
 */
function testFrequency(chapter, totalDraws, poolSize, drawCount) {
  const expected = totalDraws * drawCount / poolSize;
  const observed = Object.values(chapter);
  const df = poolSize - 1;
  const chi2 = chiSquare(observed, Array(poolSize).fill(expected));
  const pValue = chiSquarePValue(chi2, df);

  return {
    chi2: chi2.toFixed(4),
    df,
    pValue: pValue.toFixed(6),
    significant: pValue < 0.05,
    expected: expected.toFixed(2)
  };
}

// ========== 游程检验 ==========

/**
 * 计算游程数
 * @param {number[]} sequence 二值序列（0或1）
 * @returns {{runs: number, expectedRuns: number, stdDev: number}}
 */
function runTest(sequence) {
  const n = sequence.length;
  const n1 = sequence.filter(v => v === 1).length;
  const n0 = n - n1;
  if (n0 === 0 || n1 === 0) return { runs: n, expectedRuns: n, stdDev: 0 };

  // 计算实际游程数
  let runs = 1;
  for (let i = 1; i < n; i++) {
    if (sequence[i] !== sequence[i - 1]) runs++;
  }

  // 期望游程数
  const expectedRuns = (2 * n0 * n1) / (n0 + n1) + 1;
  // 标准差
  const stdDev = Math.sqrt(
    (2 * n0 * n1 * (2 * n0 * n1 - n0 - n1)) /
    ((n0 + n1) ** 2 * (n0 + n1 - 1))
  );

  return { runs, expectedRuns: expectedRuns.toFixed(2), stdDev: stdDev.toFixed(4) };
}

// ========== 主分析函数 ==========

function analyzeData(type, draws) {
  const spec = specFor(type);
  const results = {};

  for (const pool of spec.pools) {
    const { frequency, omission } = statsForPool(draws, pool);
    const totalDraws = draws.length;
    const poolSize = pool.max - pool.min + 1;
    const drawCount = pool.count;

    // 卡方检验
    const observed = Array.from({ length: poolSize }, (_, i) => frequency[pool.min + i] || 0);
    const expected = totalDraws * drawCount / poolSize;
    const chi2 = chiSquare(observed, Array(poolSize).fill(expected));
    const df = poolSize - 1;
    const pValue = chiSquarePValue(chi2, df);

    // 游程检验（检查奇偶交替）
    const oddSequence = Array.from({ length: poolSize }, (_, i) => (pool.min + i) % 2);
    // 按出现顺序排列的奇偶序列
    const orderSequence = [];
    draws.forEach(draw => {
      const nums = pool.scalar ? [draw[pool.key]] : draw[pool.key];
      nums.forEach(n => orderSequence.push(n % 2));
    });
    const runs = runTest(orderSequence);

    results[pool.label] = {
      poolSize,
      drawCount,
      totalDraws,
      chiSquare: {
        statistic: chi2.toFixed(4),
        df,
        pValue: pValue.toFixed(6),
        significant: pValue < 0.05,
        interpretation: pValue < 0.05 ? '⚠️ 可能偏离随机分布' : '✅ 符合随机分布预期'
      },
      runTest: {
        actualRuns: runs.runs,
        expectedRuns: runs.expectedRuns,
        stdDev: runs.stdDev,
        interpretation: Math.abs(runs.runs - runs.expectedRuns) < 2 * parseFloat(runs.stdDev)
          ? '✅ 游程数正常'
          : '⚠️ 游程数异常'
      },
      top5Hot: Object.entries(frequency)
        .map(([n, c]) => ({ number: parseInt(n), count: c }))
        .sort((a, b) => b.count - a.count || a.number - b.number)
        .slice(0, 5),
      top5Cold: Object.entries(frequency)
        .map(([n, c]) => ({ number: parseInt(n), count: c, omission: omission[parseInt(n)] }))
        .sort((a, b) => a.count - b.count || a.number - b.number)
        .slice(0, 5)
    };
  }

  return results;
}

// ========== CLI入口 ==========
const [type, file] = process.argv.slice(2);
if (!type || !file) {
  console.error('用法：node scripts/statistical_test.js <dlt|ssq> <json-path>');
  process.exit(2);
}

// 路径验证：防止路径穿越攻击
const SCRIPT_DIR = path.resolve(__dirname);
const DATA_DIR = path.resolve(SCRIPT_DIR, '..', 'data');
// 处理相对路径：相对于脚本目录解析（与readJson保持一致）
const resolvedFile = path.resolve(SCRIPT_DIR, '..', file);
const normalizedResolved = resolvedFile.replace(/\\/g, '/');
const normalizedDataDir = DATA_DIR.replace(/\\/g, '/');
if (!normalizedResolved.startsWith(normalizedDataDir + '/') && normalizedResolved !== normalizedDataDir) {
  console.error(`❌ 路径访问被拒绝：${file}`);
  console.error(`   允许的路径: ${DATA_DIR}/`);
  process.exit(1);
}

try {
  const data = readJson(resolvedFile);
  const errors = validateDraws(type, data);
  if (errors.length) throw new Error(errors.join('\n'));

  console.log(`# ${specFor(type).label}统计检验报告`);
  console.log(`数据期数：${data.length}\n`);

  const results = analyzeData(type, data);

  for (const [label, result] of Object.entries(results)) {
    console.log(`## ${label}`);
    console.log(`池大小：${result.poolSize}，每期抽取：${result.drawCount}期`);
    console.log(`\n📊 卡方检验：`);
    console.log(`   统计量：${result.chiSquare.statistic}`);
    console.log(`   自由度：${result.chiSquare.df}`);
    console.log(`   p值：${result.chiSquare.pValue}`);
    console.log(`   结论：${result.chiSquare.interpretation}`);
    console.log(`\n📊 游程检验：`);
    console.log(`   实际游程：${result.runTest.actualRuns}`);
    console.log(`   期望游程：${result.runTest.expectedRuns}`);
    console.log(`   标准差：${result.runTest.stdDev}`);
    console.log(`   结论：${result.runTest.interpretation}`);
    console.log(`\n🔥 热号TOP5：${result.top5Hot.map(h => `${h.number}(${h.count}次)`).join(', ')}`);
    console.log(`❄️ 冷号TOP5：${result.top5Cold.map(c => `${c.number}(${c.count}次,遗漏${c.omission ?? '永'}期)`).join(', ')}`);
    console.log('');
  }

  console.log('---');
  console.log('说明：');
  console.log('- 卡方检验p值<0.05表示频率分布显著偏离均匀分布（可能存在偏差）');
  console.log('- 游程检验用于检测序列中的自相关性');
  console.log('- 即使检验显著，也不代表可以预测下期号码');

} catch (err) {
  console.error(`分析失败：${err.message}`);
  process.exit(1);
}
