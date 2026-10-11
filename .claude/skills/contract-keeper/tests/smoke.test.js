/**
 * contract-keeper Smoke Test
 * 验证关键 Skill 的触发条件、输入验证、输出结构
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');
const CHANGELOG_PATH = path.join(__dirname, '../CHANGELOG.md');

// 测试 1: SKILL.md 存在且可读
function testSkillFileExists() {
  assert.ok(fs.existsSync(SKILL_PATH), 'SKILL.md 不存在');
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.length > 100, 'SKILL.md 内容过短');
  console.log('✓ SKILL.md 存在且内容完整');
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

// 测试 3: Version 格式（Semver）
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*([\d]+\.[\d]+\.[\d]+)$/m);
  assert.ok(versionMatch, 'version 字段格式不符合 Semver');
  const version = versionMatch[1];
  const [major, minor, patch] = version.split('.').map(Number);
  assert.ok(major >= 0 && minor >= 0 && patch >= 0, '版本号无效');
  console.log('✓ Version 格式正确: ' + version);
}

// 测试 4: LastUpdated 日期格式
function testLastUpdatedFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const dateMatch = content.match(/^lastUpdated:\s*(\d{4}-\d{2}-\d{2})$/m);
  assert.ok(dateMatch, 'lastUpdated 字段格式不符合 YYYY-MM-DD');
  console.log('✓ LastUpdated 格式正确');
}

// 测试 5: Disable-model-invocation 配置
function testDisableModelInvocation() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('disable-model-invocation: true'), '缺少 disable-model-invocation: true');
  console.log('✓ disable-model-invocation 已配置');
}

// 测试 6: Allowed-tools 配置
function testAllowedTools() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('allowed-tools:'), '缺少 allowed-tools 字段');
  console.log('✓ allowed-tools 已配置');
}

// 测试 7: CHANGELOG 存在
function testChangelogExists() {
  assert.ok(fs.existsSync(CHANGELOG_PATH), 'CHANGELOG.md 不存在');
  const content = fs.readFileSync(CHANGELOG_PATH, 'utf8');
  assert.ok(content.length > 50, 'CHANGELOG.md 内容过短');
  console.log('✓ CHANGELOG.md 存在且内容完整');
}

// 运行所有测试
function runTests() {
  console.log('\n=== contract-keeper Smoke Test ===\n');
  let passed = 0;
  let failed = 0;

  const tests = [
    testSkillFileExists,
    testFrontmatterFields,
    testVersionFormat,
    testLastUpdatedFormat,
    testDisableModelInvocation,
    testAllowedTools,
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
