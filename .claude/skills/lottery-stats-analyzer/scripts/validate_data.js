#!/usr/bin/env node
const { specFor, readJson, validateDraws } = require('./common');
const [type, file] = process.argv.slice(2);
if (!type || !file) {
  console.error('用法：node scripts/validate_data.js <dlt|ssq> <json-path>');
  process.exit(2);
}
try {
  const spec = specFor(type);
  const data = readJson(file);
  const errors = validateDraws(type, data);
  if (errors.length) {
    console.error(`校验失败（${spec.label}）：`);
    errors.forEach(e => console.error(`- ${e}`));
    process.exit(1);
  }
  console.log(`校验通过：${spec.label}，${data.length} 条记录。`);
  if (data.length === 0) console.log('提示：数据集为空；请导入并核验真实开奖记录后再分析。');
} catch (err) {
  console.error(`无法校验：${err.message}`);
  process.exit(1);
}
