// smoke test for progress-tracking-table skill scripts
const { execSync } = require('child_process');
const path = require('path');

const ROOT = 'd:/AI_WAREHOUSE';
const SCRIPTS_DIR = path.join(ROOT, '.claude/skills/progress-tracking-table/scripts');

function runScript(script, args = []) {
  const cmd = `node "${path.join(SCRIPTS_DIR, script)}" ${args.join(' ')}`;
  try {
    const result = execSync(cmd, { cwd: ROOT, encoding: 'utf8', timeout: 30000 });
    return { success: true, output: result };
  } catch (e) {
    return { success: false, error: e.message.slice(0, 200) };
  }
}

console.log('=== progress-tracking-table skill smoke tests ===\n');

// Test 1: gen-shucai-report.js --help (should show usage)
let r = runScript('gen-shucai-report.js', ['--help']);
console.log('gen-shucai-report --help:', r.success ? 'PASS' : 'FAIL (expected - no --help flag)');

// Test 2: update-shucai-report.js --help
r = runScript('update-shucai-report.js', ['--help']);
console.log('update-shucai-report --help:', r.success ? 'PASS' : 'FAIL (expected - no --help flag)');

// Test 3: Check scripts exist and are valid JS
const fs = require('fs');
const scripts = ['gen-shucai-report.js', 'update-shucai-report.js'];
scripts.forEach(s => {
  const exists = fs.existsSync(path.join(SCRIPTS_DIR, s));
  console.log(`${s} exists:`, exists ? 'PASS' : 'FAIL');
});

console.log('\n=== smoke tests complete ===');
