/**
 * archive-learning Smoke Test
 * 验证归档学习 Skill 的核心功能和约束
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');
const SCRIPTS_DIR = path.join(__dirname, '../scripts');

// 测试 1: SKILL.md 存在且可读
function testSkillFileExists() {
  assert.ok(fs.existsSync(SKILL_PATH), 'SKILL.md 不存在');
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.length > 2000, 'SKILL.md 内容过短（<2000字符）');
  console.log('✓ SKILL.md 存在且内容完整 (' + content.length + ' 字符)');
}

// 测试 2: Frontmatter 必需字段
function testFrontmatterFields() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatterMatch, '缺少 frontmatter');

  const fm = frontmatterMatch[1];
  assert.ok(fm.includes('name:'), '缺少 name 字段');
  assert.ok(fm.includes('description:'), '缺少 description 字段');
  assert.ok(fm.includes('version:'), '缺少 version 字段');
  assert.ok(fm.includes('lastUpdated:'), '缺少 lastUpdated 字段');
  console.log('✓ Frontmatter 必需字段完整');
}

// 测试 3: 脚本文件存在
function testScriptsExist() {
  const requiredScripts = ['ocr.ps1', 'video-ocr.ps1', 'video-analyze.ps1'];
  const existingScripts = fs.readdirSync(SCRIPTS_DIR).filter(f => f.endsWith('.ps1'));

  for (const script of requiredScripts) {
    const found = existingScripts.some(s => s === script);
    assert.ok(found, '缺少脚本: ' + script);
  }
  console.log('✓ 所有必需脚本存在 (' + existingScripts.length + ' 个 .ps1 文件)');
}

// 测试 4: inbox 扫描路径定义
function testInboxPathsDefined() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('delivery/inbox/'), '缺少全局 inbox 路径');
  assert.ok(content.includes('projects/<项目>/input/inbox/'), '缺少项目级 inbox 路径');
  console.log('✓ Inbox 扫描路径已定义');
}

// 测试 5: 归属判断表存在
function testOwnershipTableExists() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('归属') || content.includes('判断归属'), '缺少归属判断逻辑');
  assert.ok(content.includes('共享池') || content.includes('docs/industry-knowledge'), '缺少共享池说明');
  assert.ok(content.includes('待确认') || content.includes('pending'), '缺少待确认处理机制');
  console.log('✓ 归属判断逻辑已定义');
}

// 测试 6: 知识 vs 动作分流规则
function testKnowledgeVsActionSeparation() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('知识') && content.includes('动作'), '缺少知识/动作分流说明');
  console.log('✓ 知识/动作分流规则已定义');
}

// 测试 7: 输出路径规范
function testOutputPathConvention() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const expectedPaths = [
    'delivery/projects/',
    'input/',
    'knowledge/',
    'output/'
  ];

  for (const p of expectedPaths) {
    assert.ok(content.includes(p), '缺少输出路径: ' + p);
  }
  console.log('✓ 输出路径规范已定义');
}

// 测试 8: 否定条件存在
function testNegativeConditions() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('勿用于') || content.includes('不承担') || content.includes('不要'),
    '缺少否定条件说明');
  console.log('✓ 否定条件已定义');
}

// 测试 9: 版本格式正确
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*(\d+\.\d+\.\d+)/m);
  assert.ok(versionMatch, 'version 字段格式不符合 SemVer');
  console.log('✓ Version 格式正确: ' + versionMatch[1]);
}

// 测试 10: CHANGELOG 存在
function testChangelogExists() {
  const changelogPath = path.join(__dirname, '../CHANGELOG.md');
  assert.ok(fs.existsSync(changelogPath), 'CHANGELOG.md 不存在');
  const content = fs.readFileSync(changelogPath, 'utf8');
  assert.ok(content.length > 50, 'CHANGELOG.md 内容过短');
  console.log('✓ CHANGELOG.md 存在 (' + content.length + ' 字符)');
}

// 运行所有测试
function runTests() {
  console.log('\n=== archive-learning Smoke Test ===\n');
  let passed = 0;
  let failed = 0;

  const tests = [
    testSkillFileExists,
    testFrontmatterFields,
    testScriptsExist,
    testInboxPathsDefined,
    testOwnershipTableExists,
    testKnowledgeVsActionSeparation,
    testOutputPathConvention,
    testNegativeConditions,
    testVersionFormat,
    testChangelogExists
  ];

  for (const test of tests) {
    try {
      test();
      passed++;
    } catch (e) {
      console.log('✗ ' + test.name + ': ' + e.message);
      failed++;
    }
  }

  console.log('\n=== 测试结果 ===');
  console.log('通过: ' + passed + '/' + tests.length);
  if (failed > 0) {
    console.log('失败: ' + failed);
    process.exit(1);
  }
}

runTests();
