/**
 * book-to-skill Smoke Test
 * 验证文档转 Skill Skill 的核心功能和约束
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');

// 测试 1: SKILL.md 存在且可读
function testSkillFileExists() {
  assert.ok(fs.existsSync(SKILL_PATH), 'SKILL.md 不存在');
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.length > 200, 'SKILL.md 内容过短');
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

// 测试 3: 包含工作流步骤
function testWorkflowSteps() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('Read') && content.includes('Extract') && content.includes('Structure'),
    '缺少工作流步骤说明');
  console.log('✓ 工作流步骤已定义');
}

// 测试 4: 包含 Skill 结构模板
function testStructureTemplate() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('# <Skill Name>') || content.includes('Purpose') || content.includes('Steps'),
    '缺少 Skill 结构模板');
  console.log('✓ Skill 结构模板已定义');
}

// 测试 5: 版本格式正确
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*(\d+\.\d+\.\d+)/m);
  assert.ok(versionMatch, 'version 格式不符合 SemVer');
  console.log('✓ Version 格式正确: ' + versionMatch[1]);
}

// 测试 6: CHANGELOG 存在
function testChangelogExists() {
  const changelogPath = path.join(__dirname, '../CHANGELOG.md');
  assert.ok(fs.existsSync(changelogPath), 'CHANGELOG.md 不存在');
  console.log('✓ CHANGELOG.md 存在');
}

// 测试 7: 否定条件存在
function testNegativeConditions() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('不要用于') || content.includes('勿用于'), '缺少否定条件');
  console.log('✓ 否定条件已定义');
}

// 运行所有测试
function runTests() {
  console.log('\n=== book-to-skill Smoke Test ===\n');
  let passed = 0, failed = 0;

  const tests = [
    testSkillFileExists, testFrontmatterFields, testWorkflowSteps,
    testStructureTemplate, testVersionFormat, testChangelogExists,
    testNegativeConditions
  ];

  for (const test of tests) {
    try { test(); passed++; }
    catch (e) { console.log('✗ ' + test.name + ': ' + e.message); failed++; }
  }

  console.log('\n=== 结果: ' + passed + '/' + tests.length + ' ===');
  if (failed > 0) process.exit(1);
}

runTests();
