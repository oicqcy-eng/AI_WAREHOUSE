/**
 * 生成示例历史数据（用于测试和演示）
 * 注意：这是模拟数据，非真实开奖结果
 * 使用目的：验证 Skill 功能正常，演示统计分析流程
 */

const fs = require('node:fs');
const path = require('node:path');

function generateSampleDLTData() {
  const draws = [];
  const startDate = new Date('2024-01-01');

  // 生成近100期大乐透数据（模拟）
  for (let i = 0; i < 100; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i * 3); // 每隔3天一期

    // 前区：从1-35中选5个不重复号码
    const frontNumbers = generateUniqueNumbers(1, 35, 5);
    // 后区：从1-12中选2个不重复号码
    const backNumbers = generateUniqueNumbers(1, 12, 2);

    draws.push({
      issue: `24${String(i + 1).padStart(3, '0')}`,
      date: date.toISOString().split('T')[0],
      frontNumbers: frontNumbers.sort((a, b) => a - b),
      backNumbers: backNumbers.sort((a, b) => a - b)
    });
  }

  return draws;
}

function generateSampleSSQData() {
  const draws = [];
  const startDate = new Date('2024-01-01');

  // 生成近100期双色球数据（模拟）
  for (let i = 0; i < 100; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i * 2); // 每隔2天一期（周二、周四、周日）

    // 红球：从1-33中选6个不重复号码
    const redNumbers = generateUniqueNumbers(1, 33, 6);
    // 蓝球：从1-16中选1个号码
    const blueNumber = Math.floor(Math.random() * 16) + 1;

    draws.push({
      issue: `2024${String(i + 1).padStart(3, '0')}`,
      date: date.toISOString().split('T')[0],
      redNumbers: redNumbers.sort((a, b) => a - b),
      blueNumber: blueNumber
    });
  }

  return draws;
}

function generateUniqueNumbers(min, max, count) {
  const numbers = [];
  while (numbers.length < count) {
    const num = Math.floor(Math.random() * (max - min + 1)) + min;
    if (!numbers.includes(num)) {
      numbers.push(num);
    }
  }
  return numbers;
}

function main() {
  const dataDir = path.join(__dirname, '..', 'data');

  // 确保数据目录存在
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  // 生成并保存大乐透数据
  const dltData = generateSampleDLTData();
  fs.writeFileSync(
    path.join(dataDir, 'dlt.json'),
    JSON.stringify(dltData, null, 2) + '\n',
    'utf8'
  );
  console.log(`✅ 已生成 ${dltData.length} 条大乐透示例数据`);

  // 生成并保存双色球数据
  const ssqData = generateSampleSSQData();
  fs.writeFileSync(
    path.join(dataDir, 'ssq.json'),
    JSON.stringify(ssqData, null, 2) + '\n',
    'utf8'
  );
  console.log(`✅ 已生成 ${ssqData.length} 条双色球示例数据`);

  console.log('\n📊 数据格式示例：');
  console.log('大乐透:', JSON.stringify(dltData[0], null, 2));
  console.log('双色球:', JSON.stringify(ssqData[0], null, 2));

  console.log('\n⚠️  重要说明：');
  console.log('以上数据为模拟数据，仅用于测试和演示');
  console.log('如需真实历史数据，请从官方渠道获取并手动导入');
}

main();
