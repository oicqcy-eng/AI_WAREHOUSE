#!/usr/bin/env node
/**
 * check-skill-standards.test.js — 负例测试（Negative Tests）
 * 验证 check-skill-standards.js 能正确检测非法输入
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const CHECK_SCRIPT = path.join(__dirname, 'check-skill-standards.js');
const TEST_DIR = path.join(__dirname, 'test-skills-temp');

// 测试结果收集
let passed = 0;
let failed = 0;
const results = [];

/**
 * 创建临时测试 Skill
 */
function createTestSkill(name, skillContent, changelogContent = `# CHANGELOG

## [1.0.0] - 2026-10-11

### Added
- 初始版本
- 基础功能实现
- 文档与注释`) {
  const dir = path.join(TEST_DIR, name);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(path.join(dir, 'SKILL.md'), skillContent, 'utf8');
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), changelogContent, 'utf8');
}

/**
 * 运行检查脚本并返回退出码
 */
function runCheck() {
  try {
    execSync(`node "${CHECK_SCRIPT}"`, { stdio: 'pipe', timeout: 5000 });
    return 0; // 通过
  } catch (e) {
    return 1; // 失败
  }
}

/**
 * 测试用例定义
 */
const testCases = [
  {
    name: '缺少 frontmatter',
    setup() {
      createTestSkill('test-skill', '# No frontmatter\nJust content');
    },
    shouldFail: true,
    description: '没有 --- 分隔符时应报错'
  },
  {
    name: '缺少 name 字段',
    setup() {
      createTestSkill('test-skill', '---\ndescription: Test skill\nversion: 1.0.0\nlastUpdated: 2026-10-11\n---\n# Content');
    },
    shouldFail: true,
    description: '缺少 name 字段应报错'
  },
  {
    name: '缺少 description 字段',
    setup() {
      createTestSkill('test-skill', '---\nname: test\nversion: 1.0.0\nlastUpdated: 2026-10-11\n---\n# Content');
    },
    shouldFail: true,
    description: '缺少 description 字段应报错'
  },
  {
    name: '非法 SemVer 版本',
    setup() {
      createTestSkill('test-skill', '---\nname: test\ndescription: Use when: 测试\nversion: v1.0\nlastUpdated: 2026-10-11\n---\n# Content');
    },
    shouldFail: true,
    description: '版本号 v1.0 不符合 SemVer 格式'
  },
  {
    name: '非法日期（2月30日）',
    setup() {
      createTestSkill('test-skill', '---\nname: test\ndescription: Use when: 测试\nversion: 1.0.0\nlastUpdated: 2026-02-30\n---\n# Content');
    },
    shouldFail: true,
    description: '2026年2月30日不存在'
  },
  {
    name: '空 CHANGELOG',
    setup() {
      createTestSkill('test-skill', '---\nname: test\ndescription: Use when: 测试\nversion: 1.0.0\nlastUpdated: 2026-10-11\n---\n# Content', '# CHANGELOG\n\n');
    },
    shouldFail: true,
    description: '空 CHANGELOG 应报错'
  },
  {
    name: 'description 无触发条件',
    setup() {
      createTestSkill('test-skill', '---\nname: test\ndescription: 这是一个测试 skill\nversion: 1.0.0\nlastUpdated: 2026-10-11\n---\n# Content');
    },
    shouldFail: true,
    description: 'description 缺少触发条件说明'
  },
  {
    name: '合法 Skill（应通过）',
    setup() {
      createTestSkill('test-skill', '---\nname: test\ndescription: 功能说明。Use when: 用户说"关键词"时触发。不要用于：非相关场景。\nversion: 1.0.0\nlastUpdated: 2026-10-11\n---\n# Content');
    },
    shouldFail: false,
    description: '合法 Skill 应通过所有检查'
  }
];

/**
 * 主测试函数
 */
function runTests() {
  console.log('\n=== Skill 标准化负例测试 ===\n');

  // 准备测试目录
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }
  fs.mkdirSync(TEST_DIR, { recursive: true });

  for (const tc of testCases) {
    console.log(`测试: ${tc.name}`);

    // 临时替换 EXPECTED_SKILLS
    const originalScript = fs.readFileSync(CHECK_SCRIPT, 'utf8');
    const modifiedScript = originalScript.replace(
      /const EXPECTED_SKILLS = \[[\s\S]*?\];/,
      `const EXPECTED_SKILLS = ['test-skill'];`
    );

    // 备份原脚本
    const backupPath = CHECK_SCRIPT + '.bak';
    fs.copyFileSync(CHECK_SCRIPT, backupPath);

    // 写入修改版
    fs.writeFileSync(CHECK_SCRIPT, modifiedScript, 'utf8');

    // 创建测试 Skill
    tc.setup();

    // 运行检查
    const result = runCheck();
    const actuallyFailed = result === 1;

    // 还原原脚本
    fs.copyFileSync(backupPath, CHECK_SCRIPT);
    fs.unlinkSync(backupPath);

    // 清理测试目录
    fs.rmSync(path.join(TEST_DIR, 'test-skill'), { recursive: true });

    // 评估结果
    const expectedFail = tc.shouldFail;
    const testPassed = actuallyFailed === expectedFail;

    if (testPassed) {
      passed++;
      console.log(`  ✓ PASS: ${tc.description}\n`);
    } else {
      failed++;
      console.log(`  ✗ FAIL: ${tc.description}`);
      console.log(`    期望: ${expectedFail ? '失败' : '通过'}, 实际: ${actuallyFailed ? '失败' : '通过'}\n`);
    }

    results.push({
      name: tc.name,
      passed: testPassed,
      description: tc.description
    });
  }

  // 清理测试目录
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }

  console.log('=== 测试结果汇总 ===');
  console.log(`通过: ${passed}/${passed + failed}`);
  if (failed > 0) {
    console.log(`失败: ${failed}`);
    process.exit(1);
  } else {
    console.log('所有测试通过 ✓');
  }
}

runTests();
