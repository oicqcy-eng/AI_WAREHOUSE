/**
 * sxh-data-comparison Smoke Test
 * 验证数采进度累积轨迹 Skill 的核心功能和约束
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');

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

// 测试 3: 包含输入规格说明
function testInputSpecification() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('输入') || content.includes('报告'), '缺少输入规格说明');
  console.log('✓ 输入规格已定义');
}

// 测试 4: 包含输出路径规范
function testOutputPath() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('output/') || content.includes('累计轨迹'), '缺少输出路径说明');
  console.log('✓ 输出路径规范已定义');
}

// 测试 5: 包含口径定义
function testCaliberDefinition() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('已完成') && content.includes('通电未调试'), '缺少口径定义');
  console.log('✓ 关键口径已定义');
}

// 测试 6: 包含不做事项（边界约束）
function testBoundaryConstraints() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('不做') || content.includes('不修改') || content.includes('不自动'), '缺少边界约束');
  console.log('✓ 边界约束已定义');
}

// 测试 7: 版本格式正确
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*(\d+\.\d+\.\d+)/m);
  assert.ok(versionMatch, 'version 格式不符合 SemVer');
  console.log('✓ Version 格式正确: ' + versionMatch[1]);
}

// 测试 8: CHANGELOG 存在
function testChangelogExists() {
  const changelogPath = path.join(__dirname, '../CHANGELOG.md');
  assert.ok(fs.existsSync(changelogPath), 'CHANGELOG.md 不存在');
  console.log('✓ CHANGELOG.md 存在');
}

// 测试 9: 否定条件存在
function testNegativeConditions() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('勿用于') || content.includes('不走'), '缺少否定条件');
  console.log('✓ 否定条件已定义');
}

// 运行所有测试
function runTests() {
  console.log('\n=== sxh-data-comparison Smoke Test ===\n');
  let passed = 0, failed = 0;

  const tests = [
    testSkillFileExists, testFrontmatterFields, testInputSpecification,
    testOutputPath, testCaliberDefinition, testBoundaryConstraints,
    testVersionFormat, testChangelogExists, testNegativeConditions
  ];

  for (const test of tests) {
    try { test(); passed++; }
    catch (e) { console.log('✗ ' + test.name + ': ' + e.message); failed++; }
  }

  console.log('\n=== 结果: ' + passed + '/' + tests.length + ' ===');
  if (failed > 0) process.exit(1);
}

runTests();
