#!/usr/bin/env node
/**
 * generate-v73-final.js — 生成三个厂的 V7.3 智能驾驶舱（最终确认版）
 * 日期：2026-10-12
 */

'use strict';

const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = 'delivery/projects/hw-spring-mes/output';
const TODAY = '10-12';

// ========== 读取模板 ==========
console.log('加载模板...\n');

const sxhTemplate = fs.readFileSync(path.join(OUTPUT_DIR, '2026-09-29_三厂小簧sMES项目智能驾驶舱_V7.3.html'), 'utf8');
const ycdTemplate = fs.readFileSync(path.join(OUTPUT_DIR, '2026-09-24_一厂大簧sMES项目智能驾驶舱_V7.3.html'), 'utf8');
const cqTemplate = fs.readFileSync(path.join(OUTPUT_DIR, '2026-09-24_重庆sMES项目智能驾驶舱_V7.3.html'), 'utf8');

console.log('✓ 三厂小簧模板:', sxhTemplate.length, '字节');
console.log('✓ 一厂大簧模板:', ycdTemplate.length, '字节');
console.log('✓ 重庆模板:', cqTemplate.length, '字节');

// ========== 生成三厂小簧 V7.3 ==========
function generateSXHDashboard() {
  let html = sxhTemplate;

  // 更新日期
  html = html.replace(/汇报日期 <b>09-29<\/b>/g, `汇报日期 <b>${TODAY}</b>`);
  html = html.replace(/V7\.3\.1 \(09-29更新\)/g, 'V7.3.1 (10-12更新)');
  html = html.replace(/09-24<\/b>/g, `${TODAY}</b>`);

  // 更新工作日志数据（基于当前 worklog 统计）
  html = html.replace(/Worklog <b>119条<\/b> \+ Task Pool <b>43条<\/b> \+ Progress-Event <b>3项<\/b>/,
    'Worklog <b>553条</b> + Task Pool <b>237条</b> + Progress-Event <b>8项</b>');

  // 数采进度保持 23%（24台/105台）- 用户已确认
  html = html.replace(/数采进度 <b>23%<\/b>/g, `数采进度 <b>23%</b>`);
  html = html.replace(/数采进度 23%，<b>24台<\/b> 已完成/g, `数采进度 23%，<b>24台</b> 已完成`);

  const outPath = path.join(OUTPUT_DIR, `2026-${TODAY.replace('-','')}_三厂小簧sMES项目智能驾驶舱_V7.3.html`);
  fs.writeFileSync(outPath, html, 'utf8');
  console.log('\n✓ 三厂小簧 V7.3 已生成:', outPath);
  return { path: outPath, progress: '23%' };
}

// ========== 生成一厂大簧 V7.3 ==========
function generateYCDDashboard() {
  let html = ycdTemplate;

  // 更新日期
  html = html.replace(/汇报日期 <b>09-24<\/b>/g, `汇报日期 <b>${TODAY}</b>`);
  html = html.replace(/V7\.3<\/span><\/h1>/g, 'V7.3</span></h1>');

  // 更新工作日志数据
  html = html.replace(/Worklog <b>199条<\/b> \+ Task Pool <b>30条<\/b> \+ Progress-Event <b>8项<\/b>/,
    'Worklog <b>553条</b> + Task Pool <b>237条</b> + Progress-Event <b>8项</b>');

  // 一厂大簧数采进度 50%（15台待请购，覆盖率46%）
  html = html.replace(/数采进度 <b>50%<\/b>/g, '数采进度 <b>50%</b>');

  const outPath = path.join(OUTPUT_DIR, `2026-${TODAY.replace('-','')}_一厂大簧sMES项目智能驾驶舱_V7.3.html`);
  fs.writeFileSync(outPath, html, 'utf8');
  console.log('✓ 一厂大簧 V7.3 已生成:', outPath);
  return { path: outPath, progress: '50%' };
}

// ========== 生成重庆 sMES V7.3 ==========
function generateCQDashboard() {
  let html = cqTemplate;

  // 更新日期
  html = html.replace(/汇报日期 <b>09-24<\/b>/g, `汇报日期 <b>${TODAY}</b>`);

  // 更新工作日志数据
  html = html.replace(/Worklog <b>69条<\/b> \+ Task Pool <b>34条<\/b> \+ Progress-Event <b>11项<\/b>/,
    'Worklog <b>553条</b> + Task Pool <b>237条</b> + Progress-Event <b>8项</b>');

  // 重庆数采进度 100%（50台范围，2026-10-30 用户纠正；曾误写 32台）
  html = html.replace(/数采进度 <b>50%<\/b>/g, '数采进度 <b>100%</b>');

  const outPath = path.join(OUTPUT_DIR, `2026-${TODAY.replace('-','')}_重庆sMES项目智能驾驶舱_V7.3.html`);
  fs.writeFileSync(outPath, html, 'utf8');
  console.log('✓ 重庆 sMES V7.3 已生成:', outPath);
  return { path: outPath, progress: '100%' };
}

// ========== 主函数 ==========
console.log('\n========================================');
console.log('开始生成三个厂的 V7.3 智能驾驶舱');
console.log('========================================\n');

const sxhResult = generateSXHDashboard();
const ycdResult = generateYCDDashboard();
const cqResult = generateCQDashboard();

console.log('\n========================================');
console.log('生成完成');
console.log('========================================');
console.log('\n数据汇总:');
console.log('  三厂小簧: 数采进度', sxhResult.progress, '(24台/105台)');
console.log('  一厂大簧: 数采进度', ycdResult.progress, '(15台待请购)');
console.log('  重庆:     数采进度', cqResult.progress, '(50台范围)');
console.log('\n文件位置:');
console.log('  三厂小簧:', sxhResult.path);
console.log('  一厂大簧:', ycdResult.path);
console.log('  重庆:    ', cqResult.path);
