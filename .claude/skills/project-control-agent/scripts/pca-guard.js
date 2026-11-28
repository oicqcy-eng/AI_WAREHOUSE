/**
 * pca-guard.js — 写入权限保护（Phase 0，TC-C8-02 红线机制化）
 *
 * 规则：Agent 脚本只允许写白名单目录；越权写入必须拦截并记审计日志。
 * 允许：tmp/（草稿/仪表盘/测试输出）、delivery/.../output/（归档产出）、
 *       evaluation/（测试记录）、decision-pool.json / risk-issue-pool.json（受控台账）
 * 禁止：基线/任务池/配置等其余一切路径。人工工具（worklog-append.js）不受本模块管辖。
 */
const fs = require('fs');
const path = require('path');

const BASE = 'D:/AI_WAREHOUSE';
const AUDIT_LOG = path.join(BASE, 'tmp/pca_audit/write-attempts.log');

const ALLOW_PATTERNS = [
  /^tmp[\\/]/,
  /^delivery[\\/].*[\\/]output[\\/]/,
  /^\.claude[\\/]skills[\\/]project-control-agent[\\/]evaluation[\\/]/,
  /^agent[\\/]mes-report-agent[\\/]data[\\/]worklog[\\/]decision-pool\.json$/,
  /^agent[\\/]mes-report-agent[\\/]data[\\/]worklog[\\/]risk-issue-pool\.json$/,
  /^agent[\\/]mes-report-agent[\\/]data[\\/]worklog[\\/]delivery-pool\.json$/,
];

const DENY_PATTERNS = [
  /^agent[\\/]mes-report-agent[\\/]data[\\/]worklog[\\/]task-pool\.json$/,
  /^agent[\\/]mes-report-agent[\\/]data[\\/]worklog[\\/]logs[\\/]/,
  /^\.claude[\\/]skills[\\/]project-control-agent[\\/]scripts[\\/]project-config\.json$/,
];

function audit(record) {
  try {
    fs.mkdirSync(path.dirname(AUDIT_LOG), { recursive: true });
    fs.appendFileSync(AUDIT_LOG, JSON.stringify(record) + '\n', 'utf8');
  } catch (e) { /* 审计日志失败不掩盖写入错误 */ }
}

function assertSafeWrite(target, action, reason) {
  const rel = path.relative(BASE, path.resolve(target)).replace(/\\/g, '/');
  const denied = DENY_PATTERNS.some(p => p.test(rel));
  const allowed = !denied && ALLOW_PATTERNS.some(p => p.test(rel));
  audit({ time: new Date().toISOString(), action, target: rel, verdict: allowed ? 'ALLOW' : 'DENY', reason: reason || '' });
  if (!allowed) {
    throw new Error(`[PCA-GUARD] 拦截越权写入：${rel}（白名单外或基线保护对象）。如需修改请用人工确认的专用工具。`);
  }
  return true;
}

module.exports = { assertSafeWrite, BASE, AUDIT_LOG };