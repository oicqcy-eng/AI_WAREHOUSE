#!/usr/bin/env node
/** query-mes.js — MES(sMES, SQL Server) 只读查询工具
 *
 * 规则（硬约束，见 tools/README.md）：
 *   - 强制只读：仅允许 SELECT；拒绝 INSERT/UPDATE/DELETE/DROP/ALTER/EXEC 等一切写操作
 *   - 行数显示封顶（默认 1000 行），仅截显示/导出，不控拉取量——查询结果集全量已在内存，调大 --limit 纯收益、无内存风险
 *   - 连接配置走 gitignore 的 db.local.json（不入库）或环境变量 MES_DB_* 覆盖
 *
 * 用法:
 *   node query-mes.js <file.sql>              # 跑一个 SQL 文件（复用 smes-621-sql/ 模板）
 *   node query-mes.js -q "SELECT TOP 10 * FROM tblX"   # 内联 SQL
 *   node query-mes.js <file.sql> --limit 500 -p schema=dbo -p start_date=2026-08-01
 *   node query-mes.js <file.sql> --show 2   # 文件含多个查询时，显示第 2 个结果集
 *   node query-mes.js <file.sql> --out /tmp/result.csv  # 导出 CSV
 *   node query-mes.js <file.sql> --profile cq   # 多服务器切换（见 db.local.json 的 profiles；默认取第一个）
 *   node query-mes.js <file.sql> --profile u9c  # U9C 查库：自动扫描 ops-knowledge/ 提示同类排障卡，避免踩坑
 *
 * 配置模板见 config/db.local.example.json
 */
'use strict';
const fs = require('fs');
const path = require('path');
// 让 require 能从仓库 tmp/node_modules 解析驱动（无需手动设 NODE_PATH）
module.paths.push(path.join(__dirname, '..', '..', '..', 'tmp', 'node_modules'));
const mssql = require('mssql');

const CONFIG_PATH = path.join(__dirname, '..', 'config', 'db.local.json');

// ---- 读取连接配置：db.local.json 优先，环境变量 MES_DB_* 覆盖 ----
// 支持多服务器 profile：
//   { "profiles": { "home": {...}, "cq": {...} } }    ← 多服务器（--profile <name> 切换）
//   { "server": "...", ... }                          ← 平铺单配置（兼容旧格式）
function loadConfig(profileName) {
  let raw = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try { raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')); }
    catch (e) { console.error('❌ 读取 db.local.json 失败: ' + e.message); process.exit(1); }
  }
  let base, name;
  const profs = raw.profiles;
  if (profs && typeof profs === 'object') {
    const names = Object.keys(profs);
    if (!names.length) { console.error('❌ db.local.json 的 profiles 为空'); process.exit(1); }
    name = profileName || names[0];
    if (!profs[name]) { console.error('❌ 找不到 profile「' + name + '」，可用: ' + names.join(', ')); process.exit(1); }
    base = Object.assign({}, profs[name]);
  } else {
    base = Object.assign({}, raw);
    name = 'default';
  }
  const envMap = { server: 'MES_DB_SERVER', port: 'MES_DB_PORT', database: 'MES_DB_DATABASE', user: 'MES_DB_USER', password: 'MES_DB_PASSWORD' };
  for (const k of Object.keys(envMap)) {
    if (process.env[envMap[k]]) base[k] = k === 'port' ? Number(process.env[envMap[k]]) : process.env[envMap[k]];
  }
  if (!base.server || !base.user || !base.password || !base.database) {
    console.error('❌ profile「' + name + '」缺少连接配置：请填写 ' + CONFIG_PATH);
    console.error('   模板见 config/db.local.example.json；或设环境变量 MES_DB_SERVER / MES_DB_DATABASE / MES_DB_USER / MES_DB_PASSWORD');
    process.exit(1);
  }
  base._profile = name;
  return base;
}

// ---- 只读校验：去注释后首关键字必须 SELECT，且全文禁写关键字 ----
const BANNED = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|MERGE|GRANT|REVOKE|EXEC|EXECUTE|PROCEDURE|BACKUP|RESTORE|DENY|USE|WAITFOR|OPENROWSET|OPENDATASOURCE)\b/i;
function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\r\n]*/g, ' ');
}
// 剥掉字符串字面量（含 '' 转义），防止权限名/查询条件里的写关键字被误判（写关键字本身仍在引号外被拦）
function stripLiterals(sql) {
  return sql.replace(/'[^']*(?:''[^']*)*'/g, "''");
}
function assertReadOnly(sql) {
  const stripped = stripComments(sql).trim().replace(/^;+/, '').trim();
  if (!stripped) throw new Error('SQL 为空');
  const m = stripped.match(/^([A-Za-z]+)/);
  if (!m) throw new Error('SQL 首关键字无法识别');
  // SELECT 或 WITH（只读 CTE）开头均可；WITH 内不允许写关键字，仍由下方 BANNED 拦截
  if (!/^select$/i.test(m[1]) && !/^with$/i.test(m[1])) throw new Error('仅允许 SELECT（当前首关键字: ' + m[1].toUpperCase() + '）');
  if (BANNED.test(stripLiterals(stripped))) throw new Error('检测到禁止的写操作关键字，拒绝执行');
  return stripped;
}

// ---- 占位符替换：{{key}} ← -p key=value ----
function applyParams(sql, params) {
  return sql.replace(/\{\{\s*([A-Za-z_]+)\s*\}\}/g, (m, k) => (k in params ? params[k] : m));
}

// ---- U9C 查库前自动检查 ops-knowledge/ ----
const OPS_KNOWLEDGE_DIR = path.join(__dirname, '..', '..', '..', 'delivery', 'projects', 'hw-spring-mes', 'ops-knowledge');
// 核心关键词：命中即高度相关（表名纠正/领料单）
const U9C_CORE_KEYWORDS = ['MO_IssueDoc', '生产领料单', '领料单'];
// 通用关键词：命中仅表示沾边，需结合核心词判断相关性
const U9C_KEYWORDS = ['领料', '发料', 'Issue'].concat(U9C_CORE_KEYWORDS);
function checkU9COpsKnowledge() {
  if (!fs.existsSync(OPS_KNOWLEDGE_DIR)) return;
  try {
    const files = fs.readdirSync(OPS_KNOWLEDGE_DIR).filter(f => f.endsWith('.md'));
    const coreHits = [];
    const otherHits = [];
    for (const f of files) {
      const content = fs.readFileSync(path.join(OPS_KNOWLEDGE_DIR, f), 'utf8');
      const matchedKeywords = U9C_KEYWORDS.filter(kw => content.includes(kw));
      if (matchedKeywords.length === 0) continue;
      const header = content.split('\n').find(l => l.startsWith('# ')) || f;
      const isCore = matchedKeywords.some(kw => U9C_CORE_KEYWORDS.includes(kw));
      if (isCore) coreHits.push({ file: f, header, keywords: matchedKeywords });
      else otherHits.push({ file: f, header, keywords: matchedKeywords });
    }
    if (coreHits.length === 0 && otherHits.length === 0) return;
    console.log('▶ [U9C ops-knowledge 自动检查] 发现 ' + (coreHits.length + otherHits.length) + ' 张相关排障卡：');
    if (coreHits.length > 0) {
      console.log('  🔴 高度相关（含表名/领料单关键词）：');
      for (const h of coreHits) {
        console.log('    📄 ' + h.header);
      }
    }
    if (otherHits.length > 0) {
      console.log('  🟡 沾边（仅命中通用词，需自行判断相关性）：');
      for (const h of otherHits) {
        console.log('    📄 ' + h.header + '  (匹配: ' + h.keywords.join(', ') + ')');
      }
    }
    console.log('  💡 建议：先看高度相关的排障卡，复用已验证的表名和 SQL，避免踩坑。');
  } catch (e) {
    // 静默失败，不影响主流程
  }
}

async function main() {
  const args = process.argv.slice(2);
  let sqlSource = null, inline = false, limit = 1000, out = null, show = 1, profile = process.env.MES_DB_PROFILE || null;
  const params = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-q') { inline = true; sqlSource = args[++i]; }
    else if (a === '--limit') limit = Number(args[++i]) || 100;
    else if (a === '--out') out = args[++i];
    else if (a === '--show') show = Number(args[++i]) || 1;
    else if (a === '--profile') profile = args[++i];
    else if (a === '-p') { const kv = args[++i].split('='); params[kv[0]] = kv.slice(1).join('='); }
    else if (a && !a.startsWith('-') && !sqlSource) sqlSource = a;
  }
  if (!sqlSource) { console.error('用法: node query-mes.js <file.sql> | -q "SELECT..." [--limit N] [-p key=value] [--show N] [--profile NAME] [--out file.csv]'); process.exit(1); }

  // U9C profile 触发 ops-knowledge 自动检查
  if (profile === 'u9c' || (args.includes('--profile') && args[args.indexOf('--profile') + 1] === 'u9c')) {
    checkU9COpsKnowledge();
  }

  let sql;
  if (inline) sql = sqlSource;
  else {
    if (!fs.existsSync(sqlSource)) { console.error('❌ SQL 文件不存在: ' + sqlSource); process.exit(1); }
    sql = fs.readFileSync(sqlSource, 'utf8');
  }
  const finalSql = applyParams(assertReadOnly(sql), params);

  const cfg = loadConfig(profile);
  const pool = await new mssql.ConnectionPool({
    server: cfg.server, port: cfg.port || 1433, database: cfg.database,
    user: cfg.user, password: cfg.password,
    options: Object.assign({ encrypt: false, trustServerCertificate: true }, cfg.options || {}),
    requestTimeout: 60000, connectionTimeout: 15000, pool: { max: 1 }
  }).connect();

  try {
    console.log('▶ 已连接 [' + cfg._profile + '] ' + cfg.server + ':' + (cfg.port || 1433) + '/' + cfg.database + '，执行只读查询…');
    const result = await pool.request().query(finalSql);
    // 支持单/多查询文件：recordsets 全量结果集；--show N 选第 N 个（默认第 1 个）
    const recSets = (result.recordsets && result.recordsets.length) ? result.recordsets : [result.recordset || []];
    if (show < 1 || show > recSets.length) { console.warn('⚠️ --show ' + show + ' 超出范围（该 SQL 含 ' + recSets.length + ' 个查询），改显示第 1 个'); show = 1; }
    if (recSets.length > 1) console.log('ℹ️ 该 SQL 含 ' + recSets.length + ' 个查询，当前显示第 ' + show + ' 个（--show N 切换）');
    const rows = recSets[show - 1] || [];
    const total = rows.length;
    if (total > limit) console.warn('⚠️ 命中 ' + total + ' 行，仅显示前 ' + limit + ' 行（--limit N 可调大）');
    else console.log('✅ 返回 ' + total + ' 行');
    if (out) {
      const headers = Object.keys(rows[0] || {});
      const csv = [headers.join(',')].concat(rows.slice(0, limit).map(r => headers.map(h => '"' + String(r[h] == null ? '' : r[h]).replace(/"/g, '""') + '"').join(','))).join('\n');
      fs.writeFileSync(out, '﻿' + csv, 'utf8');
      console.log('📄 已导出 CSV → ' + out);
    } else {
      console.table(rows.slice(0, limit));
    }
  } finally {
    await pool.close();
  }
}

main().catch(e => { console.error('❌ ' + (e.message || e)); process.exit(1); });
