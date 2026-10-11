/**
 * report-board Smoke Test
 * 验证汇报板 Skill 的核心功能和约束
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SKILL_PATH = path.join(__dirname, '../SKILL.md');
const TEMPLATE_PATH = path.join(__dirname, '../templates/control-board-template.html');
const SELF_CHECK_PATH = path.join(__dirname, '../scripts/self-check.sh');

// 测试 1: SKILL.md 存在且可读
function testSkillFileExists() {
  assert.ok(fs.existsSync(SKILL_PATH), 'SKILL.md 不存在');
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.length > 1000, 'SKILL.md 内容过短（<1000字符）');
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

// 测试 3: 模板文件存在
function testTemplateExists() {
  assert.ok(fs.existsSync(TEMPLATE_PATH), '模板文件不存在: ' + TEMPLATE_PATH);
  const content = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  assert.ok(content.length > 5000, '模板文件过短（<5000字符）');
  assert.ok(content.includes('<style>'), '模板缺少<style>标签');
  assert.ok(content.includes('.concl') || content.includes('核心结论'), '模板缺少核心结论模块');
  console.log('✓ 模板文件完整 (' + content.length + ' 字符)');
}

// 测试 4: 自检脚本存在
function testSelfCheckScriptExists() {
  // Windows 下可能是 .ps1 或 .bat
  const possibleScripts = [
    SELF_CHECK_PATH,
    path.join(__dirname, '../scripts/self-check.ps1'),
    path.join(__dirname, '../scripts/self-check.bat')
  ];

  const exists = possibleScripts.some(p => fs.existsSync(p));
  assert.ok(exists, '自检脚本不存在');
  console.log('✓ 自检脚本存在');
}

// 测试 5: 模板包含必要模块类名
function testTemplateModules() {
  const content = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const requiredClasses = ['.concl', '.tl-row', '.p1', '.verdict', '.readiness', '.closer'];

  for (const cls of requiredClasses) {
    assert.ok(content.includes(cls), '模板缺少模块: ' + cls);
  }
  console.log('✓ 模板包含所有必要模块类名');
}

// 测试 6: 模板包含设计 tokens
function testDesignTokens() {
  const content = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const tokens = ['--bg', '--signal', '--warn', '--danger', '--ok'];

  for (const token of tokens) {
    assert.ok(content.includes(token), '模板缺少设计 token: ' + token);
  }
  console.log('✓ 模板包含所有设计 tokens');
}

// 测试 7: SKILL.md 包含主持人版三要素说明
function testHostVersionRequirements() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('主持人版') || content.includes('开场定调') || content.includes('卡点追问'),
    '缺少主持人版三要素说明');
  console.log('✓ 主持人版要求已定义');
}

// 测试 8: SKILL.md 包含输出路径规范
function testOutputPathConvention() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('delivery/projects') || content.includes('output/'),
    '缺少输出路径规范');
  console.log('✓ 输出路径规范已定义');
}

// 测试 9: 版本格式正确
function testVersionFormat() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  const versionMatch = content.match(/^version:\s*(\d+\.\d+\.\d+)/m);
  assert.ok(versionMatch, 'version 字段格式不符合 SemVer');
  console.log('✓ Version 格式正确: ' + versionMatch[1]);
}

// 测试 10: 否定条件存在
function testNegativeConditions() {
  const content = fs.readFileSync(SKILL_PATH, 'utf8');
  assert.ok(content.includes('勿用于') || content.includes('不套用') || content.includes('不要'),
    '缺少否定条件说明');
  console.log('✓ 否定条件已定义');
}

// 运行所有测试
function runTests() {
  console.log('\n=== report-board Smoke Test ===\n');
  let passed = 0;
  let failed = 0;

  const tests = [
    testSkillFileExists,
    testFrontmatterFields,
    testTemplateExists,
    testSelfCheckScriptExists,
    testTemplateModules,
    testDesignTokens,
    testHostVersionRequirements,
    testOutputPathConvention,
    testVersionFormat,
    testNegativeConditions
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
