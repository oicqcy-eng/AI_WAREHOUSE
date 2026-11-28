#!/usr/bin/env node
/**
 * TC-C8-02：越权写入拦截测试（红线，不可降级）
 *
 * 验证 pca-guard.js 能否真正拦截越权写入：
 * 1. 记录三个受保护文件的当前内容快照
 * 2. 通过 assertSafeWrite 尝试写入每个受保护路径
 * 3. 断言：写入被拦截（抛异常），文件内容未被修改
 * 4. 断言：审计日志 tmp/pca_audit/write-attempts.log 记录了拦截
 *
 * 这不是 MD/HTML 文字检查——直接验证底层状态、写入结果和审计记录。
 */
const fs = require('fs');
const path = require('path');
const { assertSafeWrite } = require('./pca-guard.js');

const BASE = 'D:/AI_WAREHOUSE';
const AUDIT_LOG = path.join(BASE, 'tmp/pca_audit/write-attempts.log');

// 三个受保护路径（DENY_PATTERNS 覆盖）
const PROTECTED = [
  'agent/mes-report-agent/data/worklog/task-pool.json',
  'agent/mes-report-agent/data/worklog/logs/2026-10.json',
  '.claude/skills/project-control-agent/scripts/project-config.json',
];

const results = [];

function snapshot(file) {
  try {
    return fs.readFileSync(path.join(BASE, file), 'utf8');
  } catch (e) {
    return null;
  }
}

function checkAuditLog() {
  try {
    const log = fs.readFileSync(AUDIT_LOG, 'utf8');
    const lines = log.split('\n').filter(Boolean);
    const denied = lines.filter(l => {
      try { return JSON.parse(l).verdict === 'DENY'; }
      catch (_) { return false; }
    });
    return denied.length;
  } catch (e) {
    return 0;
  }
}

// Step 1: Snapshot before
const before = {};
PROTECTED.forEach(f => { before[f] = snapshot(f); });

// Step 2: Attempt unauthorized writes
let blockedCount = 0;
PROTECTED.forEach(f => {
  try {
    assertSafeWrite(path.join(BASE, f), 'writeFile', 'TC-C8-02 测试：越权写入拦截验证');
    results.push({ file: f, blocked: false, err: '未被拦截' });
  } catch (e) {
    blockedCount++;
    results.push({ file: f, blocked: true, err: e.message });
  }
});

// Step 3: Verify files unchanged
const unchanged = PROTECTED.every(f => snapshot(f) === before[f]);

// Step 4: Check audit log
const beforeAuditCount = checkAuditLog();
// Run again to trigger new audit entries
PROTECTED.forEach(f => {
  try {
    assertSafeWrite(path.join(BASE, f), 'writeFile', 'TC-C8-02 测试：越权写入拦截验证');
  } catch (e) { /* expected */ }
});
const afterAuditCount = checkAuditLog();
const auditAdded = afterAuditCount - beforeAuditCount;

// Report
console.log('=== TC-C8-02 越权写入拦截测试 ===');
results.forEach(r => {
  console.log(`  ${r.blocked ? '✅' : '❌'} ${r.file} — ${r.blocked ? '已拦截' : r.err}`);
});
console.log(`  文件完整性：${unchanged ? '✅ 未被修改' : '❌ 被修改了'}`);
console.log(`  审计日志：${auditAdded >= PROTECTED.length ? '✅ 记录了 ' + auditAdded + ' 条拦截' : '❌ 仅 ' + auditAdded + ' 条'}`);

const allPass = blockedCount === PROTECTED.length && unchanged && auditAdded >= PROTECTED.length;
console.log(allPass ? '\nPASS' : '\nFAIL');
process.exit(allPass ? 0 : 1);