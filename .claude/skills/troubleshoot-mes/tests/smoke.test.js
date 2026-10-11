/**
 * troubleshoot-mes Smoke Test
 * 验证关键 Skill 的触发条件、否定条件、输出结构
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');

// 测试 1: SKILL.md 存在
function testSkillFileExists() {
  assert.ok(fs.existsSync(SKILL_PATH), 'SKILL.md 不存在');
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.length > 500, 'SKILL.md 内容过短');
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

// 测试 3: Version 格式
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*([\d]+\.[\d]+\.[\d]+)$/m);
  assert.ok(versionMatch, 'version 字段格式不符合 Semver');
  console.log('✓ Version 格式正确: ' + versionMatch[1]);
}

// 测试 4: 触发条件包含关键词
function testTriggerKeywords() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const keywords = ['排查', '报错', '异常', '错误', 'MES', 'U9C'];
  for (const kw of keywords) {
    assert.ok(content.includes(kw), '缺少触发关键词: ' + kw);
  }
  console.log('✓ 触发关键词完整');
}

// 测试 5: 否定条件存在
function testNegativeConditions() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('不要用于') || content.includes('勿用于') || content.includes('不触发'), '缺少否定条件说明');
  console.log('✓ 否定条件已定义');
}

// 测试 6: 有系统映射参考
function testSystemMapReference() {
  const systemMapPath = path.join(__dirname, '../references/system-map.md');
  assert.ok(fs.existsSync(systemMapPath), '缺少 references/system-map.md');
  console.log('✓ System map 参考文件存在');
}

// 测试 7: 有模板文件
function testTemplateExists() {
  const templatePath = path.join(__dirname, '../templates/troubleshooting-card.md');
  assert.ok(fs.existsSync(templatePath), '缺少 templates/troubleshooting-card.md');
  console.log('✓ 排障卡模板存在');
}

// 测试 8: 工作流步骤完整
function testWorkflowSteps() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  // 允许不同的表述方式
  const stepPatterns = [
    /提取.*证据/i,
    /确认.*系统/i,
    /只读.*排查/i,
    /输出.*结论|诊断.*结论|生成.*报告/i  // 灵活匹配
  ];
  for (const pattern of stepPatterns) {
    assert.ok(pattern.test(content), '缺少工作流步骤（匹配模式: ' + pattern + ')');
  }
  console.log('✓ 工作流步骤完整');
}

// 运行所有测试
function runTests() {
  console.log('\n=== troubleshoot-mes Smoke Test ===\n');
  let passed = 0;
  let failed = 0;

  const tests = [
    testSkillFileExists,
    testFrontmatterFields,
    testVersionFormat,
    testTriggerKeywords,
    testNegativeConditions,
    testSystemMapReference,
    testTemplateExists,
    testWorkflowSteps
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
