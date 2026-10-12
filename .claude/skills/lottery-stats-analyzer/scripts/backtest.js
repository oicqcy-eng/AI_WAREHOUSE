#!/usr/bin/env node
const { specFor, readJson, validateDraws, makeRng, combinationFromStrategy, intersectionCount } = require('./common');
const [type, file, windowText='100'] = process.argv.slice(2);
const windowSize = Number(windowText);
if (!type || !file || !Number.isInteger(windowSize) || windowSize < 1) {
  console.error('用法：node scripts/backtest.js <dlt|ssq> <json-path> [训练窗口期数]');
  process.exit(2);
}
try {
  const spec = specFor(type), data = readJson(file);
  const errors = validateDraws(type, data);
  if (errors.length) throw new Error(errors.join('\n'));
  if (data.length <= windowSize) {
    console.error(`数据不足：需要至少 ${windowSize+1} 期，当前 ${data.length} 期。`);
    process.exit(1);
  }
  const strategies = ['random','hot','cold'];
  const totals = Object.fromEntries(strategies.map(s=>[s,{ draws:0, poolHits:spec.pools.map(()=>0), exactDraws:0 }]));
  for (let i=windowSize; i<data.length; i++) {
    const history = data.slice(Math.max(0, i-windowSize), i);
    for (const strategy of strategies) {
      const rng = makeRng((i+1)*7919 + (strategy==='random'?17:strategy==='hot'?31:47));
      const combo = combinationFromStrategy(type, history, strategy, rng);
      let allExact = true;
      spec.pools.forEach((pool, pidx) => {
        const actual = data[i][pool.key];
        const predicted = combo[pool.key];
        const hits = intersectionCount(actual, predicted);
        totals[strategy].poolHits[pidx] += hits;
        const needed = pool.scalar ? 1 : pool.count;
        if (hits !== needed) allExact = false;
      });
      totals[strategy].draws++;
      if (allExact) totals[strategy].exactDraws++;
    }
  }
  console.log(`# ${spec.label}滚动回测`);
  console.log(`数据期数：${data.length}；训练窗口：${windowSize}；测试期数：${data.length-windowSize}`);
  for (const strategy of strategies) {
    const t = totals[strategy];
    console.log(`\n${strategy}:`);
    console.log(`  各池累计命中：${spec.pools.map((p,i)=>`${p.label} ${t.poolHits[i]}`).join('；')}`);
    console.log(`  完整命中整期次数：${t.exactDraws}`);
  }
  console.log('\n解释限制：本回测仅比较描述性命中表现。随机基准只抽取一条随机组合路径，结果会有波动；热号/冷号策略的历史表现不代表未来优势。');
} catch (err) {
  console.error(`回测失败：${err.message}`);
  process.exit(1);
}
