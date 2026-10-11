/**
 * delivery-review Smoke Test
 * 验证交付复核 Skill 的核心功能和约束
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');
const SCRIPTS_DIR = path.join(__dirname, '../scripts');
const README_PATH = path.join(__dirname, '../README.md');

// 测试 1: SKILL.md 存在且可读
function testSkillFileExists() {
  assert.ok(fs.existsSync(SKILL_PATH), 'SKILL.md 不存在');
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.length > 500, 'SKILL.md 内容过短');
  console.log('✓ SKILL.md 存在 (' + content.length + ' 字符)');
}

// 测试 2: Frontmatter 必需字段
function testFrontmatterFields() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(fmMatch, '缺少 frontmatter');

  const fm = fmMatch[1];
  assert.ok(fm.includes('name:'), '缺少 name');
  assert.ok(fm.includes('description:'), '缺少 description');
  assert.ok(fm.includes('version:'), '缺少 version');
  assert.ok(fm.includes('lastUpdated:'), '缺少 lastUpdated');
  console.log('✓ Frontmatter 必需字段完整');
}

// 测试 3: 脚本文件存在（scan-sensitive.sh）
function testScanScriptExists() {
  const possibleScripts = [
    path.join(SCRIPTS_DIR, 'scan-sensitive.sh'),
    path.join(SCRIPTS_DIR, 'scan-sensitive.ps1')
  ];
  const exists = possibleScripts.some(p => fs.existsSync(p));
  assert.ok(exists, 'scan-sensitive 脚本不存在');
  console.log('✓ 敏感信息扫描脚本存在');
}

// 测试 4: README 存在（含脚本说明）
function testReadmeExists() {
  assert.ok(fs.existsSync(README_PATH), 'README.md 不存在');
  const content = fs.readFileSync(README_PATH, 'utf8');
  assert.ok(content.length > 200, 'README.md 内容过短');
  console.log('✓ README.md 存在 (' + content.length + ' 字符)');
}

// 测试 5: 包含完整性检查步骤
function testCompletenessCheck() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('完整性') || content.includes('需求'), '缺少完整性检查说明');
  console.log('✓ 完整性检查步骤已定义');
}

// 测试 6: 包含合规/脱敏检查
function testComplianceCheck() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('脱敏') || content.includes('敏感'), '缺少脱敏检查说明');
  console.log('✓ 合规脱敏检查已定义');
}

// 测试 7: 包含质量检查标准
function testQualityCheck() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('结论先行') || content.includes('质量') || content.includes('术语'), '缺少质量检查标准');
  console.log('✓ 质量检查标准已定义');
}

// 测试 8: 包含输出格式规范
function testOutputFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('✅') || content.includes('⚠️') || content.includes('❌'), '缺少输出格式符号');
  console.log('✓ 输出格式规范已定义');
}

// 测试 9: 版本格式正确
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*(\d+\.\d+\.\d+)/m);
  assert.ok(versionMatch, 'version 格式不符合 SemVer');
  console.log('✓ Version 格式正确: ' + versionMatch[1]);
}

// 测试 10: 否定条件存在
function testNegativeConditions() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('勿用于') || content.includes('不要'), '缺少否定条件');
  console.log('✓ 否定条件已定义');
}

// 运行所有测试
function runTests() {
  console.log('\n=== delivery-review Smoke Test ===\n');
  let passed = 0, failed = 0;

  const tests = [
    testSkillFileExists, testFrontmatterFields, testScanScriptExists,
    testReadmeExists, testCompletenessCheck, testComplianceCheck,
    testQualityCheck, testOutputFormat, testVersionFormat, testNegativeConditions
  ];

  for (const test of tests) {
    try { test(); passed++; }
    catch (e) { console.log('✗ ' + test.name + ': ' + e.message); failed++; }
  }

  console.log('\n=== 结果: ' + passed + '/' + tests.length + ' ===');
  if (failed > 0) process.exit(1);
}

runTests();
