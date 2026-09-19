#!/usr/bin/env node
/** validate-dashboard.js — HTML驾驶舱结构验证工具
 *
 * 用途：每次生成/修改HTML后必须运行，确保结构完整
 * 调用：node validate-dashboard.js <html文件路径>
 *
 * 验证项：
 * 1. 标签平衡（div/table/tr）
 * 2. 错误标签检测（<//等）
 * 3. 三屏结构完整性
 * 4. 表格行数平衡
 * 5. 关键内容存在性
 */
'use strict';
const fs = require('fs');
const path = require('path');

const HTML_PATH = process.argv[2];
if (!HTML_PATH) {
  console.error('用法: node validate-dashboard.js <html文件路径>');
  process.exit(1);
}

if (!fs.existsSync(HTML_PATH)) {
  console.error('❌ 文件不存在: ' + HTML_PATH);
  process.exit(1);
}

const html = fs.readFileSync(HTML_PATH, 'utf8');
const fileName = path.basename(HTML_PATH);
let errors = [];
let warnings = [];

console.log('='.repeat(60));
console.log('HTML结构验证: ' + fileName);
console.log('='.repeat(60));
console.log('');

// 1. 标签平衡检查
console.log('【1. 标签平衡检查】');
const checks = [
  { open: /<div/g, close: /<\/div>/g, name: 'DIV' },
  { open: /<table/g, close: /<\/table>/g, name: 'TABLE' },
  { open: /<tr/g, close: /<\/tr>/g, name: 'TR' },
  { open: /<thead/g, close: /<\/thead>/g, name: 'THEAD' },
  { open: /<tbody/g, close: /<\/tbody>/g, name: 'TBODY' },
  { open: /<th(?![e])/g, close: /<\/th>/g, name: 'TH' },
  { open: /<td/g, close: /<\/td>/g, name: 'TD' },
];

let allBalanced = true;
for (const check of checks) {
  const opens = (html.match(check.open) || []).length;
  const closes = (html.match(check.close) || []).length;
  const balanced = opens === closes;
  console.log('  ' + check.name + ': 开' + opens + ' 闭' + closes + (balanced ? ' ✅' : ' ❌'));
  if (!balanced) {
    allBalanced = false;
    errors.push(check.name + '标签不平衡（开' + opens + ' 闭' + closes + '）');
  }
}
console.log('');

// 2. 错误标签检测
console.log('【2. 错误标签检测】');
const errorPatterns = [
  { pattern: /<\/\//g, desc: '错误闭合标签<//', severity: 'error' },
  { pattern: /<div[^>]*<\//g, desc: '标签内嵌错误符号', severity: 'error' },
  { pattern: /<[a-zA-Z][^>]*\/>/g, desc: '自闭合标签（非XHTML）', severity: 'warn' },
];

for (const { pattern, desc, severity } of errorPatterns) {
  const matches = html.match(pattern);
  if (matches && matches.length > 0) {
    const msg = '发现' + desc + ': ' + matches.length + '处';
    if (severity === 'error') {
      console.log('  ❌ ' + msg);
      errors.push(msg);
    } else {
      console.log('  ⚠️ ' + msg);
      warnings.push(msg);
    }
  }
}
console.log('');

// 3. 三屏结构检查
console.log('【3. 三屏结构检查】');
const screens = [
  { id: '屏1', key: '项目态势驾驶舱', required: true },
  { id: '屏1b', key: '本周关键进展事件', required: true },
  { id: '屏1c', key: '关键事项', required: true },
  { id: '屏2', key: '能力覆盖证据矩阵', required: true },
  { id: '屏3', key: '里程碑偏差', required: true },
];

for (const screen of screens) {
  const found = html.includes(screen.key);
  console.log('  ' + (found ? '✅' : '❌') + ' ' + screen.id + ': ' + screen.key);
  if (screen.required && !found) {
    errors.push('缺少必需结构: ' + screen.key);
  }
}
console.log('');

// 4. 表格完整性检查
console.log('【4. 表格完整性检查】');
const tableMatches = html.match(/<table[\s\S]*?<\/table>/g) || [];
console.log('  表格总数: ' + tableMatches.length);

let tableIssues = 0;
tableMatches.forEach((table, idx) => {
  const rows = table.match(/<tr/g) || [];
  const closeRows = table.match(/<\/tr>/g) || [];
  if (rows.length !== closeRows.length) {
    console.log('  ❌ 表格' + (idx+1) + ': 行数不平衡（开' + rows.length + ' 闭' + closeRows.length + '）');
    tableIssues++;
    errors.push('表格' + (idx+1) + '行数不平衡');
  }
});

if (tableIssues === 0) {
  console.log('  ✅ 所有表格行数平衡');
}
console.log('');

// 5. 关键内容检查
console.log('【5. 关键内容检查】');
const contentChecks = [
  { key: 'V7', desc: '版本号', required: true },
  { key: 'Progress-Event', desc: '进展事件标识', required: true },
  { key: '设备数采', desc: '核心能力项', required: false },
  { key: '质量模块', desc: '核心能力项', required: false },
];

for (const { key, desc, required } of contentChecks) {
  const found = html.includes(key);
  console.log('  ' + (found ? '✅' : (required ? '❌' : '⚪')) + ' ' + desc + ' (' + key + ')');
  if (required && !found) {
    errors.push('缺少关键内容: ' + desc);
  }
}
console.log('');

// 6. 统计信息
console.log('【6. 文件统计】');
console.log('  文件大小: ' + (html.length / 1024).toFixed(1) + ' KB');
console.log('  表格数量: ' + tableMatches.length);
console.log('  进展事件: ' + ((html.match(/完成设备协议联调|三厂小簧MES周会/g) || []).length) + ' 条');
console.log('');

// 7. 总结
console.log('='.repeat(60));
console.log('【验证结果】');
if (errors.length === 0 && warnings.length === 0) {
  console.log('  ✅ 验证通过，HTML结构完整');
} else if (errors.length === 0) {
  console.log('  ⚠️ 验证通过，但有' + warnings.length + '个警告');
  warnings.forEach(w => console.log('    - ' + w));
} else {
  console.log('  ❌ 验证失败，发现' + errors.length + '个错误');
  errors.forEach(e => console.log('    - ' + e));
  if (warnings.length > 0) {
    console.log('  ⚠️ 同时有' + warnings.length + '个警告');
    warnings.forEach(w => console.log('    - ' + w));
  }
}
console.log('='.repeat(60));

// 退出码
process.exit(errors.length > 0 ? 1 : 0);
