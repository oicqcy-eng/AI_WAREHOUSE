#!/usr/bin/env node
// Generic, opt-in importer. No unverified official API URL is hard-coded.
const fs = require('node:fs');
const path = require('node:path');
const { specFor, validateDraws } = require('./common');

async function main() {
  const [type] = process.argv.slice(2);
  if (!type) throw new Error('用法：LOTTERY_DATA_URL=<可信JSON接口> node scripts/fetch-lottery.js <dlt|ssq>');
  specFor(type);
  const url = process.env.LOTTERY_DATA_URL;
  if (!url) throw new Error('未设置 LOTTERY_DATA_URL。请先确认可信数据源及其授权、格式；脚本不会猜测官方 API。');
  const parsed = new URL(url);
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('数据地址必须是 HTTP(S) URL');
  const response = await fetch(parsed, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`数据源返回 HTTP ${response.status}`);
  const payload = await response.json();
  const draws = Array.isArray(payload) ? payload : payload.draws;
  if (!Array.isArray(draws)) throw new Error('接口响应必须是开奖记录数组，或包含 draws 数组；请先编写适配器映射到规范字段');
  const errors = validateDraws(type, draws);
  if (errors.length) throw new Error(`数据校验失败：\n${errors.join('\n')}`);
  const output = path.resolve(__dirname, `../data/${type}.json`);
  fs.writeFileSync(output, JSON.stringify(draws, null, 2) + '\n', 'utf8');
  console.log(`已保存 ${draws.length} 条经结构校验的记录：${output}`);
  console.log('注意：结构校验不等于来源真实性核验，请核对期号、日期及号码与可信来源一致。');
}
main().catch(err => { console.error(`导入失败：${err.message}`); process.exit(1); });
