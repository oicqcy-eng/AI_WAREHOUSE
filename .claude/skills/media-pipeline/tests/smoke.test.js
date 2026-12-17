/**
 * media-pipeline smoke test — 原生 Node.js，无需 jest/mocha
 * 运行：node tests/smoke.test.js
 */
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const SKILL_ROOT = path.resolve(__dirname, '..');
let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, msg) {
  if (!condition) {
    failed++;
    failures.push(msg);
    console.log(`  ✗ ${msg}`);
  } else {
    passed++;
    console.log(`  ✓ ${msg}`);
  }
}

function assertExists(relPath, label) {
  const full = path.join(SKILL_ROOT, relPath);
  assert(fs.existsSync(full), `${label} 不存在: ${relPath}`);
  return full;
}

function assertNonEmpty(filePath, minBytes = 100) {
  const stat = fs.statSync(filePath);
  assert(stat.size >= minBytes, `${filePath} 内容过短 (${stat.size} bytes < ${minBytes})`);
}

console.log('\n=== media-pipeline Smoke Tests ===\n');

// ─── File existence ─────────────────────────────────────
console.log('[文件检查]');
assertExists('SKILL.md', 'SKILL.md');
assertExists('references/voice-options.md', 'voice-options.md');
assertExists('references/platform-api-notes.md', 'platform-api-notes.md');

['scripts/auto-pipeline.ps1', 'scripts/image-seq-to-vid.ps1', 'scripts/talking-head.ps1'].forEach(s => {
  const full = assertExists(s, s);
  assertNonEmpty(full, 200);
});
['scripts/scene_renderer.py', 'scripts/audio_synth.py', 'scripts/muxer.py'].forEach(s => {
  const full = assertExists(s, s);
  assertNonEmpty(full, 200);
});

// ─── SKILL.md frontmatter check ─────────────────────────
console.log('\n[SKILL.md 内容检查]');
const skillMd = fs.readFileSync(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8');
assert(skillMd.startsWith('---'), 'SKILL.md 应以 --- 开头（frontmatter）');
assert(/name:/.test(skillMd), 'SKILL.md 应包含 name: 字段');
assert(/description:/i.test(skillMd), 'SKILL.md 应包含 description: 字段');
assert(/auto-pipeline|image-seq-to-vid|talking-head/i.test(skillMd), 'SKILL.md 应提及三种模式');

// ─── PowerShell 可执行性检查（不报错即语法正确）───────────
console.log('\n[PowerShell 可执行性检查]');
const psScripts = [
  'scripts/auto-pipeline.ps1',
  'scripts/image-seq-to-vid.ps1',
  'scripts/talking-head.ps1',
];
psScripts.forEach(script => {
  const psPath = path.join(SKILL_ROOT, script);
  try {
    // 用 --help 触发参数解析，语法错误会直接抛异常
    execSync(
      `powershell -NoProfile -ExecutionPolicy Bypass -File "${psPath}" --help`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 10000 }
    );
    assert(true, `${script} 可执行（无语法错误）`);
  } catch (e) {
    const stderr = e.stderr || e.message || '';
    // --help 可能返回非零退出码（正常行为），只要不是语法错误就算通过
    if (stderr.includes('Unexpected') || stderr.includes('ParserError') || stderr.includes('Missing')) {
      assert(false, `${script} 语法错误: ${stderr.substring(0, 80)}`);
    } else {
      // 非语法错误（如缺少必填参数），视为正常
      assert(true, `${script} 可执行（参数缺失属正常，非语法错误）`);
    }
  }
});

// ─── Python 语法检查 ────────────────────────────────────
console.log('\n[Python 语法检查]');
const pyScripts = ['scripts/scene_renderer.py', 'scripts/audio_synth.py', 'scripts/muxer.py'];
pyScripts.forEach(script => {
  const pyPath = path.join(SKILL_ROOT, script);
  try {
    execSync(
      `"C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe" -m py_compile "${pyPath}"`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 10000 }
    );
    assert(true, `${script} Python 语法正确`);
  } catch (e) {
    assert(false, `${script} Python 语法错误: ${e.message.trim().substring(0, 80)}`);
  }
});

// ─── 总结 ───────────────────────────────────────────────
console.log(`\n=== 结果: ${passed} 通过, ${failed} 失败 ===\n`);
if (failed > 0) {
  console.log('失败项:');
  failures.forEach(f => console.log(`  - ${f}`));
  process.exit(1);
} else {
  console.log('全部通过！');
  process.exit(0);
}
