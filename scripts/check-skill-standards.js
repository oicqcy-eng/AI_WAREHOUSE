#!/usr/bin/env node
/**
 * check-skill-standards.js — Skill 标准化检查脚本
 *
 * 检查 .claude/skills/ 下所有 Skill 的：
 * 1. Frontmatter 必需字段（name, description, version, lastUpdated）
 * 2. Version 格式（SemVer）
 * 3. LastUpdated 格式（YYYY-MM-DD 且为真实日期）
 * 4. CHANGELOG.md 存在且有实质内容
 *
 * 用法: node scripts/check-skill-standards.js
 * 返回码: 0=全部通过, 1=有失败项
 */

'use strict';

const fs = require('fs');
const path = require('path');

// 配置
const SKILLS_DIR = path.join(__dirname, '..', '.claude', 'skills');
const EXPECTED_SKILLS = [
  'archive-learning',
  'book-to-skill',
  'contract-keeper',
  'defuddle',
  'delivery-review',
  'report-board',
  'report-to-pptx',
  'sxh-data-comparison',
  'troubleshoot-mes'
];

// 结果收集
const results = [];

/**
 * 解析 YAML frontmatter（支持多行值）
 */
function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return null;

  const fmBlock = match[1];
  const fields = {};
  let currentKey = null;
  let currentValue = [];

  function flushValue() {
    if (currentKey) {
      fields[currentKey] = currentValue.join('\n').trim();
      currentKey = null;
      currentValue = [];
    }
  }

  for (const line of fmBlock.split('\n')) {
    const kvMatch = line.match(/^(\w+):\s*(.*)$/);
    if (kvMatch) {
      flushValue();
      currentKey = kvMatch[1];
      const val = kvMatch[2].trim();
      if (val) {
        currentValue.push(val);
      }
    } else if (line.startsWith('  ') || line.startsWith('\t')) {
      // 多行值 continuation
      currentValue.push(line.trim());
    } else if (line === '') {
      flushValue();
    }
  }
  flushValue();

  return fields;
}

/**
 * 验证 SemVer 格式
 */
function isValidSemVer(version) {
  return /^\d+\.\d+\.\d+$/.test(version);
}

/**
 * 验证日期格式并检查真实性
 */
function isValidDate(dateStr) {
  // 格式检查
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;

  // 真实日期检查
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
         date.getMonth() === month - 1 &&
         date.getDate() === day;
}

/**
 * 检查 description 是否包含触发条件
 */
function hasTriggerCondition(desc) {
  // 检查是否包含触发条件关键词
  const triggers = ['Use when', '触发', '当用户', '说', '用户说'];
  return triggers.some(t => desc.includes(t));
}

/**
 * 检查 CHANGELOG 是否有实质内容
 */
function hasSubstantialChangelog(content) {
  // 至少 6 行且包含版本块（## [1.0.0] 或 [1.0.0] 格式）
  const lines = content.split('\n');
  if (lines.length < 6) return false;
  // 匹配 Markdown heading 格式 ## [1.0.0] 或 plain text [1.0.0]
  if (!/#?\s*\[\d+\.\d+\.\d+\]/.test(content)) return false;
  return true;
}

/**
 * 检查单个 Skill
 */
function checkSkill(skillName) {
  const skillDir = path.join(SKILLS_DIR, skillName);
  const skillPath = path.join(skillDir, 'SKILL.md');
  const changelogPath = path.join(skillDir, 'CHANGELOG.md');

  const checks = {
    name: skillName,
    passed: 0,
    failed: 0,
    details: []
  };

  // 1. 检查 SKILL.md 存在
  if (!fs.existsSync(skillPath)) {
    checks.failed++;
    checks.details.push({ check: 'SKILL.md 存在', status: 'FAIL', reason: '文件不存在' });
    return checks;
  }

  const content = fs.readFileSync(skillPath, 'utf8');

  // 2. 解析 frontmatter
  const fm = parseFrontmatter(content);
  if (!fm) {
    checks.failed++;
    checks.details.push({ check: 'Frontmatter 解析', status: 'FAIL', reason: '无法解析 frontmatter' });
  } else {
    checks.passed++;
    checks.details.push({ check: 'Frontmatter 解析', status: 'PASS' });
  }

  // 3. 检查 name 字段
  if (fm && fm.name) {
    checks.passed++;
    checks.details.push({ check: 'name 字段', status: 'PASS', value: fm.name });
  } else {
    checks.failed++;
    checks.details.push({ check: 'name 字段', status: 'FAIL', reason: '缺失或为空' });
  }

  // 4. 检查 description 字段
  if (fm && fm.description && fm.description.length > 20) {
    if (hasTriggerCondition(fm.description)) {
      checks.passed++;
      checks.details.push({ check: 'description 字段', status: 'PASS', reason: '包含触发条件' });
    } else {
      checks.failed++;
      checks.details.push({ check: 'description 字段', status: 'FAIL', reason: '缺少触发条件说明' });
    }
  } else {
    checks.failed++;
    checks.details.push({ check: 'description 字段', status: 'FAIL', reason: '缺失或过短' });
  }

  // 5. 检查 version 字段
  if (fm && fm.version) {
    if (isValidSemVer(fm.version)) {
      checks.passed++;
      checks.details.push({ check: 'version 字段', status: 'PASS', value: fm.version });
    } else {
      checks.failed++;
      checks.details.push({ check: 'version 字段', status: 'FAIL', reason: '非法格式: ' + fm.version });
    }
  } else {
    checks.failed++;
    checks.details.push({ check: 'version 字段', status: 'FAIL', reason: '缺失' });
  }

  // 6. 检查 lastUpdated 字段
  if (fm && fm.lastUpdated) {
    if (isValidDate(fm.lastUpdated)) {
      checks.passed++;
      checks.details.push({ check: 'lastUpdated 字段', status: 'PASS', value: fm.lastUpdated });
    } else {
      checks.failed++;
      checks.details.push({ check: 'lastUpdated 字段', status: 'FAIL', reason: '非法日期: ' + fm.lastUpdated });
    }
  } else {
    checks.failed++;
    checks.details.push({ check: 'lastUpdated 字段', status: 'FAIL', reason: '缺失' });
  }

  // 7. 检查 CHANGELOG.md
  if (fs.existsSync(changelogPath)) {
    const changelogContent = fs.readFileSync(changelogPath, 'utf8');
    if (hasSubstantialChangelog(changelogContent)) {
      checks.passed++;
      checks.details.push({ check: 'CHANGELOG.md', status: 'PASS', lines: changelogContent.split('\n').length });
    } else {
      checks.failed++;
      checks.details.push({ check: 'CHANGELOG.md', status: 'FAIL', reason: '内容过短或无实质变更' });
    }
  } else {
    checks.failed++;
    checks.details.push({ check: 'CHANGELOG.md', status: 'FAIL', reason: '文件不存在' });
  }

  return checks;
}

/**
 * 主函数
 */
function main() {
  console.log('\n=== Skill 标准化检查 ===\n');

  // 验证 SKILLS_DIR 存在
  if (!fs.existsSync(SKILLS_DIR)) {
    console.error('错误: ' + SKILLS_DIR + ' 不存在');
    process.exit(1);
  }

  let totalPassed = 0;
  let totalFailed = 0;

  for (const skillName of EXPECTED_SKILLS) {
    const result = checkSkill(skillName);
    results.push(result);

    totalPassed += result.passed;
    totalFailed += result.failed;

    console.log(result.failed === 0 ? '✅' : '❌', skillName + ': ' + result.passed + '/' + (result.passed + result.failed) + ' 通过');

    for (const detail of result.details) {
      const icon = detail.status === 'PASS' ? '  ✓' : '  ✗';
      const extra = detail.value ? ' (' + detail.value + ')' : (detail.reason ? ': ' + detail.reason : '');
      console.log(icon + ' ' + detail.check + extra);
    }
    console.log('');
  }

  console.log('=== 总计 ===');
  console.log('通过: ' + totalPassed);
  console.log('失败: ' + totalFailed);

  if (totalFailed > 0) {
    console.log('\n存在失败项，请检查上述详细输出');
    process.exit(1);
  } else {
    console.log('\n所有检查通过');
    process.exit(0);
  }
}

main();
