#!/usr/bin/env node
const { specFor, readJson, validateDraws, statsForPool } = require('./common');
const [type, file] = process.argv.slice(2);
if (!type || !file) {
  console.error('用法：node scripts/analyze.js <dlt|ssq> <json-path>');
  process.exit(2);
}
try {
  const spec = specFor(type);
  const data = readJson(file);
  const errors = validateDraws(type, data);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`# ${spec.label}统计报告`);
  console.log(`数据条数：${data.length}`);
  if (data.length) console.log(`覆盖期号：${data[0].issue} 至 ${data[data.length-1].issue}`);
  if (!data.length) {
    console.log('暂无数据。请先导入可信、已校验的历史开奖数据。');
    process.exit(0);
  }
  for (const pool of spec.pools) {
    const { frequency, omission } = statsForPool(data, pool);
    const entries = Object.keys(frequency).map(Number).map(n => ({ number:n, frequency:frequency[n], omission:omission[n] }));
    const hot = [...entries].sort((a,b) => b.frequency-a.frequency || a.number-b.number).slice(0,5);
    const cold = [...entries].sort((a,b) => {
      if (a.omission === null && b.omission !== null) return -1;
      if (b.omission === null && a.omission !== null) return 1;
      return (b.omission ?? -1) - (a.omission ?? -1) || a.number-b.number;
    }).slice(0,5);
    const fmt = x => String(x).padStart(2,'0');
    console.log(`\n## ${pool.label}`);
    console.log(`频率前五：${hot.map(x => `${fmt(x.number)}(${x.frequency}次)`).join('、')}`);
    console.log(`当前遗漏前五：${cold.map(x => `${fmt(x.number)}(${x.omission === null ? '窗口内未出现' : x.omission+'期'})`).join('、')}`);
    const odd = entries.filter(x => x.number % 2 === 1).reduce((s,x)=>s+x.frequency,0);
    const even = entries.reduce((s,x)=>s+x.frequency,0)-odd;
    console.log(`出现次数总计：${odd+even}；奇数出现次数：${odd}；偶数出现次数：${even}`);
  }
  console.log('\n注意：冷热号和遗漏值只描述历史，不构成下一期开奖预测。');
} catch (err) {
  console.error(`分析失败：${err.message}`);
  process.exit(1);
}
