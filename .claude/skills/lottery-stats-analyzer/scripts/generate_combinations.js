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

  const fmt = arr => (Array.isArray(arr) ? arr : [arr]).map(n=>String(n).padStart(2,'0')).join(' ');

  // 策略说明
  const strategyDescriptions = {
    'random': '随机（均匀分布）',
    'hot': '热号（历史高频号码）',
    'cold': '冷号（长期未出号码）'
  };

  console.log(`# ${spec.label}娱乐参考组合`);
  console.log(`历史数据：${data.length} 条；seed：${seed}`);
  if (!data.length) console.log('提示：当前数据文件为空，热号/冷号策略没有历史依据，将退化为随机组合。');

  // 三种策略
  const strategies = ['random', 'hot', 'cold'];

  for (const strategy of strategies) {
    console.log(`\n## ${strategyDescriptions[strategy]}（${strategy}）`);

    for (let i = 0; i < count; i++) {
      // 每个组合使用唯一种子，确保可复现但不同
      const comboSeed = seed * 1000 + i * 17 + (strategy === 'hot' ? 31 : strategy === 'cold' ? 47 : 13);
      const rng = makeRng(comboSeed);

      // 对于热号和冷号策略，添加随机扰动以生成不同组合
      const combo = combinationFromStrategy(type, data, strategy, rng);

      // 如果是热号/冷号策略，基于统计结果添加随机变化
      if (strategy !== 'random' && data.length > 0) {
        const spec = specFor(type);
        const perturbedCombo = {};

        for (const pool of spec.pools) {
          if (pool.scalar) {
            // 蓝球保持策略选择
            perturbedCombo[pool.key] = combo[pool.key];
          } else {
            // 对于多号码池，基于策略选择基础，然后添加随机变化
            const stats = require('./common').statsForPool(data, pool);
            let baseNums = [];

            if (strategy === 'hot') {
              // 按频率排序
              baseNums = Array.from({length: pool.max-pool.min+1}, (_,i) => pool.min+i)
                .sort((a,b) => stats.frequency[b]-stats.frequency[a] || a-b)
                .slice(0, pool.count);
            } else {
              // 按遗漏值排序
              baseNums = Array.from({length: pool.max-pool.min+1}, (_,i) => pool.min+i)
                .sort((a,b) => {
                  const oa = stats.omission[a], ob = stats.omission[b];
                  if (oa === null && ob !== null) return -1;
                  if (ob === null && oa !== null) return 1;
                  return (ob ?? -1) - (oa ?? -1) || a-b;
                })
                .slice(0, pool.count);
            }

            // 替换1-2个号码为随机选择（80%概率保留原策略，20%概率替换）
            const numsToReplace = rng() < 0.2 ? 1 : 0;
            if (numsToReplace > 0) {
              const replaceIdx = Math.floor(rng() * baseNums.length);
              const candidate = Array.from({length: pool.max-pool.min+1}, (_,i) => pool.min+i)
                .filter(n => !baseNums.includes(n));
              baseNums[replaceIdx] = candidate[Math.floor(rng() * candidate.length)];
            }

            perturbedCombo[pool.key] = baseNums.sort((a,b) => a-b);
          }
        }

        console.log(`${String(i+1).padStart(2,'0')}. ${spec.pools.map(p=>fmt(perturbedCombo[p.key])).join(' + ')}`);
      } else {
        console.log(`${String(i+1).padStart(2,'0')}. ${spec.pools.map(p=>fmt(combo[p.key])).join(' + ')}`);
      }
    }
  }

  console.log('\n每组合法单注组合的理论中奖概率相同；冷热策略不提高中奖概率。');
} catch (err) {
  console.error(`生成失败：${err.message}`);
  process.exit(1);
}
