#!/usr/bin/env node
/**
 * check-shucai-standard.js — 数采标准化方案文档包的结构门禁（只读，不改文档）
 *
 * 规则：STYLE-1 TABLE-1 HEAD-1 HARD-1 HARD-2 MTX-1 MTX-2 NEUTRAL-1 LEAK-1
 *       CLAUSE-1 CLAUSE-2 FEE-1 APX-1 PTR-1
 *
 * Issue = { rule, file, line?, msg, level: 'error' | 'warn' }
 *
 * CLI:
 *   node scripts/check-shucai-standard.js --all
 *   node scripts/check-shucai-standard.js --file <path> --doc-kind standard|appendix|mapping|existing
 * 退出码：0 = 无 error 级问题；1 = 有。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const MAIN_STANDARD = path.join(ROOT, 'docs', '数采标准化方案_V1.md');
const APPENDIX_DIR = path.join(ROOT, 'docs', '数采标准附件');
const MAPPING_BOOK = path.join(ROOT, 'docs', '数采对接实现映射_鼎捷天枢+sMES_V1.md');

const APPENDIX_FILES = [
  'A_供应商协议与点位开放确认书_V1.md',
  'B_标准点位表模板_V1.md',
  'C_招标技术条款_V1.md',
  'D_合同条款建议_设备采购_V1.md',
  'E_到货数采验收单_V1.md',
  'F1_新建项目数采可行性调查表_V1.md',
  'F2_存量设备数采摸底表_V1.md',
  'G_数采集成商与平台准入条款_V1.md',
  'H_设备侧与数采侧接口交接单_V1.md',
  'I_可采性豁免申请表_V1.md'
];

const EXISTING_DOCS = [
  path.join(ROOT, 'docs', '数采设备配置模板库.md'),
  path.join(ROOT, 'docs', '数采设备点位配置标准库.md'),
  path.join(ROOT, 'docs', '数采设备类型字典.md'),
  path.join(ROOT, 'docs', '数采设备类型字典_数据库版.md'),
  path.join(ROOT, 'docs', '设备协议开放要求函模板.md'),
  path.join(ROOT, 'docs', '设备协议开放要求函模板_V2.md')
];

const POINTER_TOKEN = '数采标准化方案_V1';
const STYLE_REQUIRED = ['13px', '12px'];
const NEUTRAL_BANNED = ['天枢', '鼎捷', 'Digiwin', 'sMES'];
const FACTORY_BANNED = ['三厂小簧', '一厂大簧', '二厂大簧', '金晟', '泽根', '重庆华纬'];

/** 通用协议/PLC 型号/地址/点位后缀 token：不是厂区设备编号，扫描泄漏前先行遮蔽 */
const LEAK_MASK = [
  /S7-\d{3,4}/g,
  /S7comm/g,
  /FX\d[UHS]\b/g,
  /RS(232|485|422)/g,
  /\bTG\d+\b/g,
  /\bDB\d*\.?DBD?\d*/g,
  /\bAR\d+[A-Z]*/g,
  /\bIEC\s?\d{4}/g,
  /\bDL\/T\s?\d{3}(-\d{4})?/g,
  /\bGB\/T\s?\d{4}/g,
  /\b\d{2,5}\s*(ms|s|秒)\b/g,
  /\b(502|102|4840|1883|443|8080)\b/g,
  // 独立条款编号（C-1 / D-6 / G-16）遮蔽；带前导连字符的多段编号（如 JS-C-15）不遮蔽，仍按设备编号检出
  /(?<![A-Za-z0-9-])[CDG]-\d{1,2}(?![0-9])/g
];

const DEVICE_ID_RE = /(?<![A-Za-z0-9])[A-Z]{1,4}[A-Z0-9]*-?\d{2,}(?![0-9])/g;
const DEVICE_COUNT_RE = /\d+\s*台/;
const DELIVERY_PATH_RE = /delivery\/projects\/[^)\n]*input\//;

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function issue(rule, file, line, msg, level) {
  return { rule, file, line, msg, level: level || 'error' };
}

// ---------- STYLE ----------
function checkStyleBlock(md, file) {
  const f = file || '<inline>';
  if (!/<style[\s>]/.test(md)) {
    return [issue('STYLE-1', f, 1, '缺少统一 <style> 块（字体小两号约定）')];
  }
  const missing = STYLE_REQUIRED.filter(px => !md.includes(px));
  if (missing.length) {
    return [issue('STYLE-1', f, lineOf(md, md.indexOf('<style')), `<style> 块缺字号：${missing.join(', ')}`)];
  }
  return [];
}

// ---------- HEADING ----------
function checkHeadingDepth(md, maxLevel, file) {
  const f = file || '<inline>';
  const issues = [];
  md.split('\n').forEach((line, i) => {
    const m = /^(#{1,6})\s/.exec(line);
    if (m && m[1].length > maxLevel) {
      issues.push(issue('HEAD-1', f, i + 1, `标题层级 ${m[1].length} 超过 ${maxLevel} 级`));
    }
  });
  return issues;
}

// ---------- TABLE ----------
function checkTableWidth(md, maxCols, file) {
  const f = file || '<inline>';
  const issues = [];
  const lines = md.split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) return;
    // 只判定表头行：下一行是分隔行
    const next = (lines[i + 1] || '').trim();
    if (!/^\|[\s|:-]+$/.test(next)) return;
    const cols = trimmed.split('|').length - 2;
    if (cols > maxCols) {
      issues.push(issue('TABLE-1', f, i + 1, `表格 ${cols} 列，超过 ${maxCols} 列上限`));
    }
  });
  return issues;
}

// ---------- HARD LINES ----------
function checkHardlines(md, file) {
  const f = file || '<inline>';
  const declared = new Set();
  const re = /底线\s*([1-4])/g;
  let m;
  while ((m = re.exec(md)) !== null) declared.add(m[1]);

  const missing = ['1', '2', '3', '4'].filter(n => !declared.has(n));
  if (missing.length) {
    return [issue('HARD-1', f, 1, `硬底线缺条：底线 ${missing.join('、底线 ')}`)];
  }

  // 豁免边界：必须有一行同时把底线 2 与底线 4 写为不得豁免
  const protectedOk =
    /底线\s*2[^\n]{0,40}底线\s*4[^\n]{0,40}不得豁免/.test(md) ||
    /底线\s*4[^\n]{0,40}底线\s*2[^\n]{0,40}不得豁免/.test(md);

  // 允许豁免的范围：先移除"不得豁免"子句，再看剩余部分提到哪些底线
  const permitted = md
    .replace(/[^\n]*?不得豁免/g, '')
    .split('\n')
    .filter(line => /可豁免|豁免范围|允许豁免/.test(line));
  const wronglyExempted = new Set();
  permitted.forEach(line => {
    let mm;
    const r2 = /底线\s*([1-4])/g;
    while ((mm = r2.exec(line)) !== null) {
      if (mm[1] === '2' || mm[1] === '4') wronglyExempted.add(mm[1]);
    }
  });

  if (!protectedOk || wronglyExempted.size) {
    const why = wronglyExempted.size
      ? `底线 ${[...wronglyExempted].join('、底线 ')} 被写成可豁免`
      : '未声明"底线 2 与底线 4 不得豁免"';
    return [issue('HARD-2', f, 1, `豁免边界错误：${why}`)];
  }
  return [];
}

// ---------- MATRIX ----------
function checkMatrix(md, file) {
  const f = file || '<inline>';
  const lines = md.split('\n');
  let headerLine = -1;
  let colA = -1;
  let colB = -1;

  lines.forEach((line, i) => {
    if (headerLine >= 0) return;
    if (!line.trim().startsWith('|')) return;
    const cells = line.split('|').slice(1, -1);
    const a = cells.findIndex(c => c.includes('配置 A'));
    const b = cells.findIndex(c => c.includes('配置 B'));
    if (a >= 0 && b >= 0) {
      headerLine = i;
      colA = a;
      colB = b;
    }
  });

  if (headerLine < 0) {
    return [issue('MTX-1', f, 1, '分级矩阵缺"配置 A / 配置 B"两版（须同表两列）')];
  }

  const rows = lines.slice(headerLine + 2);
  const levelCell = {};
  rows.forEach(line => {
    const t = line.trim();
    if (!t.startsWith('|')) return;
    const cells = t.split('|').slice(1, -1);
    const labelMatch = /^\s*(L[1-5])\b/.exec(cells[0] || '');
    if (!labelMatch) return;
    if (!levelCell[labelMatch[1]]) levelCell[labelMatch[1]] = cells;
  });

  const missingLevels = ['L1', 'L2', 'L3', 'L4', 'L5'].filter(l => !levelCell[l]);
  if (missingLevels.length) {
    return [issue('MTX-1', f, headerLine + 1, `分级矩阵缺应用层行：${missingLevels.join('、')}`)];
  }

  const violations = [];
  ['L3', 'L4'].forEach(level => {
    const bVal = (levelCell[level][colB] || '').trim();
    if (bVal.includes('必须')) {
      violations.push(`${level}（配置 B 写成"必须"，应为可选/加分项）`);
    }
  });
  if (violations.length) {
    return [issue('MTX-2', f, headerLine + 1, `无消费系统的层被写成硬要求：${violations.join('；')}`)];
  }
  void colA;
  return [];
}

// ---------- NEUTRAL ----------
function checkNeutral(md, file) {
  const f = file || '<inline>';
  const issues = [];
  NEUTRAL_BANNED.forEach(word => {
    const re = new RegExp(word, 'g');
    let m;
    while ((m = re.exec(md)) !== null) {
      issues.push(issue('NEUTRAL-1', f, lineOf(md, m.index), `平台中立性：出现 "${word}"（只允许出现在映射册）`));
    }
  });
  return issues;
}

// ---------- LEAKAGE ----------
function maskGenericTokens(md) {
  let out = md;
  LEAK_MASK.forEach(re => {
    out = out.replace(re, m => ' '.repeat(m.length));
  });
  return out;
}

function checkLeakage(md, file) {
  const f = file || '<inline>';
  const scanned = maskGenericTokens(md);
  const issues = [];

  let m;
  DEVICE_ID_RE.lastIndex = 0;
  while ((m = DEVICE_ID_RE.exec(scanned)) !== null) {
    issues.push(issue('LEAK-1', f, lineOf(md, m.index), `疑似厂区设备编号 "${m[0]}"（标准须用通用设备类别）`));
  }
  FACTORY_BANNED.forEach(name => {
    const re = new RegExp(name, 'g');
    let mm;
    while ((mm = re.exec(scanned)) !== null) {
      issues.push(issue('LEAK-1', f, lineOf(md, mm.index), `出现厂区名称 "${name}"`));
    }
  });
  const count = DEVICE_COUNT_RE.exec(scanned);
  if (count) {
    issues.push(issue('LEAK-1', f, lineOf(md, count.index), `出现台数计数 "${count[0]}"（不复用厂区既有台数）`));
  }
  const dp = DELIVERY_PATH_RE.exec(scanned);
  if (dp) {
    issues.push(issue('LEAK-1', f, lineOf(md, dp.index), `指向交付区输入资料路径 "${dp[0]}"`));
  }
  return issues;
}

// ---------- CLAUSE REFS ----------
function collectRefs(md, prefix) {
  const refs = new Set();
  const re = new RegExp(`(?<![A-Za-z0-9])${prefix}-(\\d{1,2})(?![0-9])`, 'g');
  let m;
  while ((m = re.exec(md)) !== null) refs.add(`${prefix}-${Number(m[1])}`);
  return refs;
}

function collectDefs(md, prefix) {
  const defs = new Set();
  const re = new RegExp(`^#{1,6}\\s+${prefix}-(\\d{1,2})\\b`, 'gm');
  let m;
  while ((m = re.exec(md)) !== null) defs.add(`${prefix}-${Number(m[1])}`);
  return defs;
}

function checkClauseRefs(mainMd, appendixMd, prefix, files) {
  const mainFile = (files && files.main) || '<main>';
  const apxFile = (files && files.appendix) || `<appendix-${prefix}>`;
  const refs = collectRefs(mainMd, prefix);
  const defs = collectDefs(appendixMd, prefix);

  if (!defs.size && !refs.size) return [];

  const issues = [];
  [...refs].filter(r => !defs.has(r)).forEach(r => {
    issues.push(issue('CLAUSE-1', apxFile, undefined, `主标准引用 ${r}，附件未定义该条款`));
  });
  [...defs].filter(d => !refs.has(d)).forEach(d => {
    issues.push(issue('CLAUSE-2', mainFile, undefined, `附件定义了 ${d}，主标准未引用`));
  });
  return issues;
}

// ---------- FEE CLAUSE ----------
function checkFeeClause(appendixCMd, file) {
  const f = file || '<appendix-C>';
  const required = ['单独列项', '缺项视为未响应'];
  const missing = required.filter(s => !appendixCMd.includes(s));
  if (!missing.length) return [];
  return [issue('FEE-1', f, undefined, `附件 C 费用单列条款缺关键表述：${missing.join('、')}`)];
}

// ---------- POINTER ----------
function checkPointerLine(lines, token) {
  const head = lines.slice(0, 12);
  const found = head.some(line => line.includes(token));
  if (found) return [];
  return [issue('PTR-1', '<existing>', undefined, `前 12 行缺少指向 ${token} 的定位说明`)];
}

// ---------- APPENDIX REGISTRY ----------
function checkAppendixRegistry(dir) {
  return APPENDIX_FILES
    .filter(name => !fs.existsSync(path.join(dir, name)))
    .map(name => issue('APX-1', path.relative(ROOT, path.join(dir, name)), undefined, `附件文件缺失：${name}`));
}

// ---------- doc-level checks ----------
const DOC_KIND_RULES = {
  standard: { headingMax: 2, neutral: true, leak: true, style: true },
  appendix: { headingMax: 3, neutral: true, leak: true, style: true },
  mapping: { headingMax: 3, neutral: false, leak: true, style: true },
  existing: { headingMax: 6, neutral: false, leak: false, style: false }
};

function checkDocument(md, docKind, file) {
  const rules = DOC_KIND_RULES[docKind] || DOC_KIND_RULES.standard;
  const issues = [];
  if (rules.style) issues.push(...checkStyleBlock(md, file));
  issues.push(...checkHeadingDepth(md, rules.headingMax, file));
  issues.push(...checkTableWidth(md, 4, file));
  if (rules.neutral) issues.push(...checkNeutral(md, file));
  if (rules.leak) issues.push(...checkLeakage(md, file));
  return issues;
}

// ---------- runAll ----------
function readIfExists(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch (e) {
    return null;
  }
}

function runAll() {
  const issues = [];
  const rel = p => path.relative(ROOT, p).replace(/\\/g, '/');

  const mainMd = readIfExists(MAIN_STANDARD);
  if (mainMd === null) {
    issues.push(issue('MISSING', rel(MAIN_STANDARD), undefined, '主标准文件不存在', 'warn'));
  } else {
    issues.push(...checkDocument(mainMd, 'standard', rel(MAIN_STANDARD)));
    if (/##\s*5\./.test(mainMd)) issues.push(...checkHardlines(mainMd, rel(MAIN_STANDARD)));
    if (/##\s*5\./.test(mainMd)) issues.push(...checkMatrix(mainMd, rel(MAIN_STANDARD)));
  }

  issues.push(...checkAppendixRegistry(APPENDIX_DIR));

  APPENDIX_FILES.forEach(name => {
    const p = path.join(APPENDIX_DIR, name);
    const md = readIfExists(p);
    if (md === null) return;
    issues.push(...checkDocument(md, 'appendix', rel(p)));
    if (name.startsWith('C_')) {
      issues.push(...checkFeeClause(md, rel(p)));
      if (mainMd) {
        issues.push(...checkClauseRefs(mainMd, md, 'C', { main: rel(MAIN_STANDARD), appendix: rel(p) }));
      }
    }
    if (name.startsWith('D_') && mainMd) {
      issues.push(...checkClauseRefs(mainMd, md, 'D', { main: rel(MAIN_STANDARD), appendix: rel(p) }));
    }
    if (name.startsWith('G_') && mainMd) {
      issues.push(...checkClauseRefs(mainMd, md, 'G', { main: rel(MAIN_STANDARD), appendix: rel(p) }));
    }
  });

  const mappingMd = readIfExists(MAPPING_BOOK);
  if (mappingMd === null) {
    issues.push(issue('MISSING', rel(MAPPING_BOOK), undefined, '映射册文件不存在', 'warn'));
  } else {
    issues.push(...checkDocument(mappingMd, 'mapping', rel(MAPPING_BOOK)));
  }

  EXISTING_DOCS.forEach(p => {
    const md = readIfExists(p);
    if (md === null) return;
    issues.push(...checkPointerLine(md.split('\n'), POINTER_TOKEN));
  });

  return { pass: !issues.some(i => i.level === 'error'), issues };
}

// ---------- CLI ----------
function main(argv) {
  const args = argv.slice(2);
  if (args.includes('--all')) {
    const result = runAll();
    result.issues.forEach(i => {
      console.log(`[${i.level.toUpperCase()}] ${i.rule} ${i.file || ''}${i.line ? ':' + i.line : ''} ${i.msg}`);
    });
    console.log(result.pass ? 'pass: true' : 'pass: false');
    process.exit(result.pass ? 0 : 1);
  }

  const fileIdx = args.indexOf('--file');
  if (fileIdx < 0) {
    console.log('用法: node scripts/check-shucai-standard.js --all | --file <path> --doc-kind standard|appendix|mapping|existing');
    process.exit(2);
  }
  const file = args[fileIdx + 1];
  const kindIdx = args.indexOf('--doc-kind');
  const docKind = kindIdx < 0 ? 'standard' : args[kindIdx + 1];
  const md = fs.readFileSync(file, 'utf8');
  const issues = checkDocument(md, docKind, path.relative(ROOT, file).replace(/\\/g, '/'));
  issues.forEach(i => {
    console.log(`[${i.level.toUpperCase()}] ${i.rule} ${i.file || ''}${i.line ? ':' + i.line : ''} ${i.msg}`);
  });
  console.log(issues.some(i => i.level === 'error') ? 'pass: false' : 'pass: true');
  process.exit(issues.some(i => i.level === 'error') ? 1 : 0);
}

module.exports = {
  checkStyleBlock,
  checkHeadingDepth,
  checkTableWidth,
  checkHardlines,
  checkMatrix,
  checkNeutral,
  checkLeakage,
  checkClauseRefs,
  checkFeeClause,
  checkPointerLine,
  checkAppendixRegistry,
  checkDocument,
  runAll,
  TARGETS: { MAIN_STANDARD, APPENDIX_DIR, MAPPING_BOOK, APPENDIX_FILES, EXISTING_DOCS }
};

if (require.main === module) main(process.argv);
