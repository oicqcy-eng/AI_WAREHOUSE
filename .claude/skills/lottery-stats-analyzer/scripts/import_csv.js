#!/usr/bin/env node
/**
 * CSV 转 JSON 导入脚本
 * 将 zhgiggs/lottery-dlt 仓库的 CSV 数据转换为标准 JSON 格式
 */

const fs = require('node:fs');
const path = require('node:path');

function parseCSV(csvText) {
  const lines = csvText.trim().split('\n');
  const headers = lines[0].split(',');

  return lines.slice(1).map(line => {
    const values = line.split(',');
    const row = {};
    headers.forEach((header, i) => {
      row[header.trim()] = values[i] ? values[i].trim() : '';
    });
    return row;
  });
}

function csvToDLT(csvData) {
  return csvData.map(row => ({
    issue: row['开奖期号'],
    date: row['开奖日期'],
    frontNumbers: [
      parseInt(row['前区1']),
      parseInt(row['前区2']),
      parseInt(row['前区3']),
      parseInt(row['前区4']),
      parseInt(row['前区5'])
    ].sort((a, b) => a - b),
    backNumbers: [
      parseInt(row['后区1']),
      parseInt(row['后区2'])
    ].sort((a, b) => a - b)
  }));
}

function main() {
  const args = process.argv.slice(2);
  const csvPath = args[0];

  if (!csvPath) {
    console.error('用法：node import_csv.js <csv文件路径>');
    console.error('示例：node import_csv.js dlt.csv');
    process.exit(2);
  }

  try {
    const csvContent = fs.readFileSync(csvPath, 'utf8');
    const csvData = parseCSV(csvContent);

    console.log(`读取到 ${csvData.length} 行 CSV 数据`);

    // 转换为 DLT 格式
    const dltData = csvToDLT(csvData);

    // 保存到 data 目录
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const outputFile = path.join(dataDir, 'dlt_real.json');
    fs.writeFileSync(outputFile, JSON.stringify(dltData, null, 2) + '\n', 'utf8');

    console.log(`✅ 成功转换 ${dltData.length} 期数据`);
    console.log(`📁 已保存至：${outputFile}`);
    console.log(`📅 数据范围：${dltData[0]?.date} 至 ${dltData[dltData.length-1]?.date}`);
    console.log(`🔢 期号范围：${dltData[0]?.issue} 至 ${dltData[dltData.length-1]?.issue}`);

    // 显示样本数据
    console.log('\n样本数据：');
    console.log(JSON.stringify(dltData.slice(0, 3), null, 2));

  } catch (error) {
    console.error(`❌ 导入失败：${error.message}`);
    process.exit(1);
  }
}

main();
