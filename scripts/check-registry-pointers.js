#!/usr/bin/env node
/**
 * check-registry-pointers.js — 定版登记表指针完整性校验（只读）
 *
 * 目的：定版登记表/能力总目录 里用反引号写的文件指针，必须真实存在。
 *       2026-12-05 清理时发现大量「登记表指向已不在 output/ 的文件」，
 *       这类漂移靠人工核对不可靠，下沉为脚本校验。
 *
 * 规则：
 *   - 解析 output/定版登记表.md 与 output/能力总目录.md 中形如 `path/file.ext` 的引用
 *   - 忽略：SKILL.md/CLAUDE.md/README、含通配符 *、纯 skill 名、workflow 名
 *   - 解析基址：`knowledge/` 前缀 → 项目根；`archive/` 前缀 → 项目根；其余 → output/
 *   - 命中范围：output/ + knowledge/ + archive/transitional*（归档区引用允许指向归档）
 *   - 命中失败 → issue（level=error）
 *
 * 返回 { pass, issues }，供 validate-contract.js 调用。
 */
'use strict';
const path = require('path');
const fs = require('fs');

const PROJECT = path.join(__dirname, '..', 'delivery', 'projects', 'hw-spring-mes');
const REPO_ROOT = path.join(__dirname, '..');
/** 仓库根相对层：跨项目标准/规范类指针从这里解析，不在 output/knowledge/archive 三集内 */
const ROOT_LAYERS = ['docs/', '.claude/', 'scripts/', 'agent/', 'memory/', 'base/', 'manufacturing/', 'operations/', 'shared/', 'ai/'];
const INDEX_FILES = ['output/定版登记表.md', 'output/能力总目录.md'];
const FILE_EXT = /\.(md|xlsx|xls|csv|sql|html|png|jpg|jpeg|svg|pdf|docx|pptx|txt|js|py|json|xml)$/i;
const IGNORE_TOKENS = [/SKILL\.md$/, /CLAUDE\.md$/, /README\.md$/, /\*/, /^\w[\w-]*$/];

function collectExisting() {
  const sets = { out: new Set(), know: new Set(), arch: new Set() };
  const walk = (root, dir, set) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(root, full, set);
      else set.add(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  const outRoot = path.join(PROJECT, 'output');
  const knowRoot = path.join(PROJECT, 'knowledge');
  walk(outRoot, outRoot, sets.out);
  walk(knowRoot, knowRoot, sets.know);
  const archRoot = path.join(__dirname, '..', 'archive');
  if (fs.existsSync(archRoot)) {
    for (const e of fs.readdirSync(archRoot, { withFileTypes: true })) {
      if (e.isDirectory() && e.name.startsWith('transitional')) {
        const sub = path.join(archRoot, e.name);
        walk(sub, sub, sets.arch);
      }
    }
  }
  return sets;
}

function resolveRef(ref, sets) {
  const r = ref.trim().replace(/^\.\/+/, '');
  // 仓库根相对层（跨项目标准/规范）：直接按仓库根存在性判定
  if (ROOT_LAYERS.some((l) => r.startsWith(l))) return fs.existsSync(path.join(REPO_ROOT, r));
  if (r.startsWith('knowledge/')) return sets.know.has(r.replace(/^knowledge\//, ''));
  if (r.startsWith('archive/') || r.startsWith('transitional')) {
    const bare = r.replace(/^archive\//, '').replace(/^transitional[^/]*\//, '');
    return sets.arch.has(bare) || sets.arch.has(r);
  }
  const stripped = r.replace(/^output\//, '');
  return sets.out.has(stripped) || sets.out.has(r) || sets.know.has(r) || sets.know.has(stripped) || sets.arch.has(stripped);
}

function runRegistryPointerCheck() {
  const sets = collectExisting();
  const issues = [];
  let checked = 0;

  for (const idx of INDEX_FILES) {
    const file = path.join(PROJECT, idx);
    if (!fs.existsSync(file)) {
      issues.push({ file: idx, msg: '索引文件不存在', level: 'error' });
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    const refs = new Set();
    for (const m of text.matchAll(/`([^`\n]+)`/g)) {
      const ref = m[1].trim();
      if (!FILE_EXT.test(ref)) continue;
      if (IGNORE_TOKENS.some((t) => t.test(ref))) continue;
      refs.add(ref);
    }
    for (const ref of refs) {
      checked++;
      if (!resolveRef(ref, sets)) {
        issues.push({ file: idx, msg: `指针不存在: \`${ref}\``, level: 'error' });
      }
    }
  }
  return { pass: issues.length === 0, checked, issues };
}

module.exports = { runRegistryPointerCheck };

if (require.main === module) {
  const r = runRegistryPointerCheck();
  console.log('');
  console.log('[REGISTRY] 定版登记表/能力总目录 指针完整性');
  console.log(`  检查指针数: ${r.checked}`);
  if (r.pass) console.log('  [OK] 全部指针存在');
  else r.issues.forEach((i) => console.log(`  [${i.level.toUpperCase()}] ${i.file} → ${i.msg}`));
  process.exit(r.pass ? 0 : 1);
}
