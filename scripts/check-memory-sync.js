#!/usr/bin/env node
/**
 * check-memory-sync.js — C盘 AI 智能体资产 ↔ 仓库 漂移检测与同步
 *
 * 背景：Claude Code 的持久记忆住在仓库外（%USERPROFILE%\.claude\projects\d--AI-WAREHOUSE\memory），
 *       会话里新写的卡片只落 C 盘；仓库 .claude/memory/ 是随 git/备份走的副本。
 *       两边各写各的 → 换机时缺一半。本脚本把"对齐"变成一条可重复校验的命令，不靠记忆。
 *
 * 检测四项：
 *   [1] 记忆卡片集合：只在 C / 只在仓库 / 两边内容不同
 *   [2] MEMORY.md 索引：两边是否一致（C 是自动加载的那份，仓库是 git 副本）
 *   [3] 索引链接：每条链接指向的卡片是否真实存在（悬空=不可检索）
 *   [4] 用户级 Skills：~/.claude/skills/<name> 是否存在仓库 .claude/skills/ 没有的
 *                 （仓库 skills/README.md 定版：仓库为唯一维护源，用户级不得独有）
 *
 * 用法:
 *   node scripts/check-memory-sync.js            # 只检测，不动文件
 *   node scripts/check-memory-sync.js --json     # 机器可读
 *   node scripts/check-memory-sync.js --fix      # 按 mtime 新→旧补齐（只新增/覆盖，绝不删除）
 *   node scripts/check-memory-sync.js --fix --skills  # 同时把用户级独有 skill 拉回仓库
 *
 * 换机前完整动作（本脚本只负责记忆+skills 对齐）：
 *   1) node scripts/check-memory-sync.js --fix
 *   2) powershell -File bootstrap\deploy.ps1 -Capture -CaptureFree
 *   3) powershell -File scripts\backup-portable.ps1
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const FIX = args.includes('--fix');
const JSON_OUT = args.includes('--json');
const WITH_SKILLS = args.includes('--skills');

function findRepoRoot() {
  let d = path.resolve(__dirname);
  while (d !== path.parse(d).root) {
    if (fs.existsSync(path.join(d, 'CLAUDE.md'))) return d;
    d = path.dirname(d);
  }
  return 'D:\\AI_WAREHOUSE';
}

const REPO = findRepoRoot();
const MEMORY_LIVE = path.join(os.homedir(), '.claude', 'projects', 'd--AI-WAREHOUSE', 'memory'); // Claude 自动加载
const MEMORY_REPO = path.join(REPO, '.claude', 'memory');                                        // git 副本
const SKILLS_LIVE = path.join(os.homedir(), '.claude', 'skills');
const SKILLS_REPO = path.join(REPO, '.claude', 'skills');

const report = {
  repoRoot: REPO,
  memoryLive: MEMORY_LIVE,
  memoryRepo: MEMORY_REPO,
  onlyInLive: [],
  onlyInRepo: [],
  contentDiff: [],
  indexMismatch: null,
  danglingLinks: { live: [], repo: [] },
  skillsOnlyInLive: [],
  fixed: [],
  errors: [],
};

function listMd(dir) {
  if (!fs.existsSync(dir)) { report.errors.push(`目录不存在: ${dir}`); return []; }
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
}

function same(a, b) {
  try { return fs.readFileSync(a).equals(fs.readFileSync(b)); } catch (e) { return false; }
}

function mtimeOf(p) { try { return fs.statSync(p).mtimeMs; } catch (e) { return 0; } }

function copyAdd(src, dst, label) {
  if (!FIX) return;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  report.fixed.push(`${label}: ${path.basename(src)} → ${dst}`);
}

// ---- [1] 记忆卡片集合 ----
const liveMd = listMd(MEMORY_LIVE);
const repoMd = listMd(MEMORY_REPO);
for (const f of liveMd) {
  if (f === 'MEMORY.md') continue;
  const dst = path.join(MEMORY_REPO, f);
  if (!repoMd.includes(f)) {
    report.onlyInLive.push(f);
    copyAdd(path.join(MEMORY_LIVE, f), dst, 'C盘→仓库');
  } else if (!same(path.join(MEMORY_LIVE, f), dst)) {
    report.contentDiff.push(f);
    const lM = mtimeOf(path.join(MEMORY_LIVE, f)), rM = mtimeOf(dst);
    if (lM >= rM) copyAdd(path.join(MEMORY_LIVE, f), dst, 'C盘→仓库(较新)');
    else copyAdd(dst, path.join(MEMORY_LIVE, f), '仓库→C盘(较新)');
  }
}
for (const f of repoMd) {
  if (f === 'MEMORY.md') continue;
  const src = path.join(MEMORY_REPO, f);
  if (!liveMd.includes(f)) {
    report.onlyInRepo.push(f);
    copyAdd(src, path.join(MEMORY_LIVE, f), '仓库→C盘');
  }
}

// ---- [2] MEMORY.md 索引一致 ----
const idxLive = path.join(MEMORY_LIVE, 'MEMORY.md');
const idxRepo = path.join(MEMORY_REPO, 'MEMORY.md');
const idxOk = fs.existsSync(idxLive) && fs.existsSync(idxRepo) && same(idxLive, idxRepo);
if (!idxOk && fs.existsSync(idxLive) && fs.existsSync(idxRepo)) {
  report.indexMismatch = { liveBytes: fs.statSync(idxLive).size, repoBytes: fs.statSync(idxRepo).size };
  if (FIX) {
    // 索引以条目多的那份为基准（并集方向安全：条目少的那份一定缺内容）
    const cnt = (p) => (fs.readFileSync(p, 'utf8').match(/^- \[/gm) || []).length;
    const a = cnt(idxLive), b = cnt(idxRepo);
    const src = a >= b ? idxLive : idxRepo;
    const dst = a >= b ? idxRepo : idxLive;
    copyAdd(src, dst, `索引(条目 ${Math.max(a, b)} 份为准)`);
  }
}

// ---- [3] 索引悬空链接 ----
function dangling(idxFile, cardDir) {
  if (!fs.existsSync(idxFile)) return [];
  const out = [];
  for (const m of fs.readFileSync(idxFile, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
    const rel = m[1];
    // 允许三种去向：本记忆目录内卡片 / 仓库根相对路径 / 相对记忆目录（含 ../ 跨目录指针）
    if (fs.existsSync(path.resolve(cardDir, rel))) continue;
    if (fs.existsSync(path.resolve(REPO, rel))) continue;
    out.push(rel);
  }
  return out;
}
report.danglingLinks.live = dangling(idxLive, MEMORY_LIVE);
report.danglingLinks.repo = dangling(idxRepo, MEMORY_REPO);

// ---- [4] 用户级独有 Skills ----
if (WITH_SKILLS) {
  const skillDirs = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => {
    try { return fs.statSync(path.join(d, f)).isDirectory(); } catch (e) { return false; }
  }) : []);
  for (const s of skillDirs(SKILLS_LIVE)) {
    if (!skillDirs(SKILLS_REPO).includes(s)) {
      report.skillsOnlyInLive.push(s);
      if (FIX) {
        fs.cpSync(path.join(SKILLS_LIVE, s), path.join(SKILLS_REPO, s), { recursive: true });
        report.fixed.push(`Skill 拉回仓库: ${s}`);
      }
    }
  }
}

// ---- 判定 ----
const drifted =
  report.onlyInLive.length || report.onlyInRepo.length || report.contentDiff.length ||
  report.indexMismatch || report.danglingLinks.live.length || report.danglingLinks.repo.length ||
  report.skillsOnlyInLive.length || report.errors.length;

if (JSON_OUT) { console.log(JSON.stringify(report, null, 2)); process.exit(drifted && !FIX ? 1 : 0); }

console.log('=== 记忆/Skills 同步检查 ===');
console.log(`C盘(自动加载): ${MEMORY_LIVE}`);
console.log(`仓库(git副本): ${MEMORY_REPO}`);
console.log('');
const L = (k, arr) => console.log(`${k}: ${arr.length ? arr.join(', ') : '无'}`);
L('卡片 仅C盘有', report.onlyInLive);
L('卡片 仅仓库有', report.onlyInRepo);
L('卡片 内容不一致', report.contentDiff);
console.log(`索引 MEMORY.md 一致: ${idxOk ? '是' : '否' + (report.indexMismatch ? ` (C ${report.indexMismatch.liveBytes}B / 仓库 ${report.indexMismatch.repoBytes}B)` : '')}`);
L('索引悬空链接(两边都不存在)', report.danglingLinks.live.concat(report.danglingLinks.repo).filter((v, i, a) => a.indexOf(v) === i));
if (WITH_SKILLS) L('Skill 仅C盘有(仓库缺)', report.skillsOnlyInLive);
if (report.errors.length) L('错误', report.errors);
if (FIX && report.fixed.length) { console.log('\n--- 已补齐 ---'); report.fixed.forEach((x) => console.log('  ' + x)); }
console.log('');
if (drifted && !FIX) {
  console.log('⚠ 存在漂移。加 --fix 按 mtime 新→旧补齐（只新增/覆盖，不删除）。');
  process.exit(1);
} else if (FIX) {
  console.log('✅ 已对齐。下一步: bootstrap\\deploy.ps1 -Capture -CaptureFree，再 scripts\\backup-portable.ps1');
} else {
  console.log('✅ C盘记忆与仓库记忆完全一致，可直接备份。');
}
