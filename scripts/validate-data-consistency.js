#!/usr/bin/env node
/**
 * validate-data-consistency.js — 跨数据源一致性校验
 *
 * 校验范围：
 *   1. Worklog 日志 → 任务池引用一致性
 *   2. 任务池 → 周报/仪表盘数据引用一致性（如适用）
 *   3. 工作日志枚举值合法性（调用 worklog-schema.js）
 *
 * 用法：
 *   node scripts/validate-data-consistency.js [--json] [--detail]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WORKLOG_DIR = path.join(ROOT, 'agent/mes-report-agent/data/worklog');
const LOGS_DIR = path.join(WORKLOG_DIR, 'logs');
const TASK_FILE = path.join(WORKLOG_DIR, 'task-pool.json');
const SCHEMA = require(path.join(ROOT, 'agent/mes-report-agent/tools/worklog-schema.js'));

const { OPTIONS, OUTSIDERS, validateRecord } = SCHEMA;

function loadJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return null; }
}

function scanLogs() {
  const files = fs.readdirSync(LOGS_DIR).filter(f => f.endsWith('.json')).sort();
  const logs = [];
  files.forEach(f => {
    const data = loadJson(path.join(LOGS_DIR, f));
    if (Array.isArray(data)) {
      data.forEach(rec => { rec._sourceFile = f; logs.push(rec); });
    }
  });
  return logs;
}

function scanTasks() {
  const data = loadJson(TASK_FILE);
  return Array.isArray(data) ? data : [];
}

function validateLogs(logs, tasks) {
  const taskIds = new Set(tasks.map(t => t._id).filter(Boolean));
  const issues = { error: [], warn: [], info: [] };

  logs.forEach((rec, idx) => {
    // 1. 枚举合法性
    const validation = validateRecord(rec, 'log');
    validation.forEach(v => {
      if (v.level === 'error') issues.error.push({ idx, id: rec._id, ...v });
      else if (v.level === 'warn') issues.warn.push({ idx, id: rec._id, ...v });
    });

    // 2. 关联任务引用
    if (rec['关联任务'] && !taskIds.has(rec['关联任务'])) {
      issues.warn.push({
        idx,
        id: rec._id,
        field: '关联任务',
        value: rec['关联任务'],
        msg: `关联任务「${rec['关联任务']}」在任务池中不存在`
      });
    }
  });

  return issues;
}

function printReport(issues, asJson = false, detail = false) {
  if (asJson) {
    console.log(JSON.stringify(issues, null, 2));
    return;
  }

  console.log('=== 数据一致性校验报告 ===\n');
  console.log(`日志总数: ${issues._totalLogs || 0}`);
  console.log(`任务总数: ${issues._totalTasks || 0}`);
  console.log(`错误数: ${issues.error.length}`);
  console.log(`警告数: ${issues.warn.length}`);
  console.log(`信息数: ${issues.info.length}\n`);

  if (issues.error.length > 0) {
    console.log('--- 错误 ---');
    issues.error.slice(0, detail ? undefined : 10).forEach(e => {
      console.log(`  [${e.id || 'idx:' + e.idx}] ${e.field}: ${e.msg}`);
    });
    if (issues.error.length > 10) console.log(`  ... 还有 ${issues.error.length - 10} 条错误`);
    console.log();
  }

  if (issues.warn.length > 0) {
    console.log('--- 警告 ---');
    issues.warn.slice(0, detail ? undefined : 10).forEach(w => {
      console.log(`  [${w.id || 'idx:' + w.idx}] ${w.field}: ${w.msg}`);
    });
    if (issues.warn.length > 10) console.log(`  ... 还有 ${issues.warn.length - 10} 条警告`);
    console.log();
  }

  if (issues.info.length > 0) {
    console.log('--- 信息 ---');
    issues.info.forEach(i => console.log(`  ${i.msg}`));
    console.log();
  }

  const hasIssues = issues.error.length > 0 || issues.warn.length > 0;
  console.log(hasIssues ? '⚠️ 发现问题' : '✅ 数据一致');
  return !hasIssues;
}

function main() {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const detail = args.includes('--detail');

  console.log('扫描日志文件...');
  const logs = scanLogs();
  console.log(`加载任务池...`);
  const tasks = scanTasks();

  console.log(`发现 ${logs.length} 条日志，${tasks.length} 条任务\n`);

  const issues = validateLogs(logs, tasks);
  issues._totalLogs = logs.length;
  issues._totalTasks = tasks.length;

  const ok = printReport(issues, asJson, detail);
  process.exit(ok ? 0 : 1);
}

main();
