#!/usr/bin/env node
const { specFor, readJson, validateDraws, makeRng, combinationFromStrategy } = require('./common');
const [type, countText='3', seedText=String(Date.now())] = process.argv.slice(2);
const count = Number(countText), seed = Number(seedText);
if (!type || !Number.isInteger(count) || count < 1 || count > 100 || !Number.isFinite(seed)) {
  console.error('用法：node scripts/generate_combinations.js <dlt|ssq> <注数1-100> [数字seed]');
  process.exit(2);
}
try {
  const spec = specFor(type);
  const dataFile = require('node:path').resolve(__dirname, `../data/${type}.json`);
  const data = readJson(dataFile);
  const errors = validateDraws(type, data);
  if (errors.length) throw new Error(errors.join('\n'));
  const strategies = ['random', 'hot', 'cold'];
  const rng = makeRng(seed);
  const fmt = arr => (Array.isArray(arr) ? arr : [arr]).map(n=>String(n).padStart(2,'0')).join(' ');
  console.log(`# ${spec.label}娱乐参考组合`);
  console.log(`历史数据：${data.length} 条；seed：${seed}`);
  if (!data.length) console.log('提示：当前数据文件为空，热号/冷号策略没有历史依据，将退化为随机组合。');
  for (const strategy of strategies) {
    console.log(`\n## ${strategy === 'random' ? '随机' : strategy === 'hot' ? '历史频率靠前' : '当前遗漏较大'}（${strategy}）`);
    for (let i=0; i<count; i++) {
      const combo = combinationFromStrategy(type, data, strategy, rng);
      const parts = spec.pools.map(p=>fmt(combo[p.key]));
      console.log(`${String(i+1).padStart(2,'0')}. ${parts.join(' + ')}`);
    }
  }
  console.log('\n每组合法单注组合的理论中奖概率相同；冷热策略不提高中奖概率。');
} catch (err) {
  console.error(`生成失败：${err.message}`);
  process.exit(1);
}
