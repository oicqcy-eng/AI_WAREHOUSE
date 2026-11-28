#!/usr/bin/env node
/** trace-mes.js — MES 链路追踪面板后端
 *
 * 输入工单号，自动跑完整排查链路，每一步的结果实时输出。
 * 用法: node trace-mes.js <工单号> [--profile home|cq] [--json]
 * 输出: 每个步骤的 SQL + 结果 + 耗时，最后汇总诊断结论
 */

'use strict';
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// 简易 CSV 解析：query-mes.js --out 输出的首行表头，后续为数据行
function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length < 1) return [];
  const header = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim());
  return lines.slice(1).map(line => {
    // 字段带双引号包裹时剥离引号；简单按逗号切分（query-mes 字段本身无内嵌逗号）
    const cells = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
    const row = {};
    header.forEach((h, i) => { row[h] = cells[i] || ''; });
    return row;
  });
}

const QUERY_TOOL = path.join(__dirname, '..', 'agent', 'mes-implement-expert', 'tools', 'query-mes.js');

// ── 排查步骤定义 ──
const STEPS = [
  {
    id: 1,
    name: '工单主表查询',
    table: 'TBLOEMOBASIS',
    // 声明 collect：让 query-mes 用 --out 写 CSV，供后续步骤读取结构化字段（如产品编码）
    collect: ['MONO', 'PRODUCTNO'],
    sql: (mono) => `SELECT MONO, MOSTATE, PRODUCTNO, MOQTY, DESCRIPTION, CREATOR, CREATEDATE FROM TBLOEMOBASIS WHERE MONO LIKE '%${mono}%'`,
    interpret: (rows) => {
      if (rows.length === 0) return { ok: false, msg: '工单不存在' };
      const r = rows[0];
      const stateMap = { 0: '未确认', 1: '签核中', 2: '已确认', 3: '已下线', 6: '线边仓', 99: '工单结案' };
      return { ok: true, msg: `工单 ${r.MONO}，状态=${stateMap[r.MOSTATE] || r.MOSTATE}，产品=${r.PRODUCTNO}，数量=${r.MOQTY}` };
    }
  },
  {
    id: 2,
    name: '生产批查询',
    table: 'TBLWIPLOTBASIS',
    sql: (mono) => `SELECT BASELOTNO, MONO, PRODUCTNO, LOTSTATE FROM TBLWIPLOTBASIS WHERE MONO LIKE '%${mono}%'`,
    interpret: (rows) => {
      if (rows.length === 0) return { ok: false, msg: '生产批不存在' };
      return { ok: true, msg: `批号=${rows[0].BASELOTNO}，LOTSTATE=${rows[0].LOTSTATE}` };
    }
  },
  {
    id: 3,
    name: '产品流程关联查询',
    table: 'TBLPRDPRODUCTPROCESS',
    sql: (mono) => {
      // 先查工单拿产品编码，再查流程关联
      return `SELECT PP.PRODUCTNO, PP.PROCESSNO, PP.ISSUESTATE FROM TBLPRDPRODUCTPROCESS PP JOIN TBLOEMOBASIS O ON PP.PRODUCTNO = O.PRODUCTNO WHERE O.MONO LIKE '%${mono}%'`;
    },
    interpret: (rows) => {
      if (rows.length === 0) return { ok: false, msg: '产品流程未关联' };
      return { ok: true, msg: `流程=${rows[0].PROCESSNO}，ISSUESTATE=${rows[0].ISSUESTATE}` };
    }
  },
  {
    id: 4,
    name: '发料明细查询',
    table: 'Tbloemomateriallist',
    sql: (mono) => `SELECT TOP 5 MATERIALNO, REQUIREQTY, ORGMATERIALQTY FROM Tbloemomateriallist WHERE MONO LIKE '%${mono}%'`,
    interpret: (rows) => {
      if (rows.length === 0) return { ok: false, msg: '发料记录为空' };
      const r = rows[0];
      const need = r.REQUIREQTY || 0, issued = r.ORGMATERIALQTY || 0;
      return { ok: issued > 0, msg: `需求=${need}，已领=${issued}，缺料=${need - issued}` };
    }
  },
  {
    id: 5,
    name: 'U9C IQC 收货同步查询',
    table: 'esb_iqc_receipt_outbox',
    profile: 'u9c', // esb_iqc_receipt_outbox 属 U9C ERP 库(192.168.200.16)，不在 sMES 库 → 固定走 u9c profile
    // 用 Step1 拿到的产品编码 item_code 查 U9C IQC 收货同步，不回查 sMES 表（跨库不能 JOIN）
    sql: (mono, ctx) => {
      const products = ctx.products || [];
      const cond = products.length
        ? products.map(p => `item_code LIKE N'%${p}%'`).join(' OR ')
        : `receipt_no LIKE N'%${mono}%'`;
      return `SELECT TOP 5 item_code, receipt_no, qc_conclusion, sync_status, last_error,
        CONVERT(varchar(19),created_time,120) AS sync_time
        FROM esb_iqc_receipt_outbox WHERE ${cond} ORDER BY created_time DESC`;
    },
    interpret: (rows) => {
      if (rows.length === 0) return { ok: false, msg: 'U9C 无该产品的 IQC 收货同步记录（材料未走 IQC 或未同步）' };
      const s = rows[0].sync_status;
      const st = { 0: '待同步', 1: '同步中', 2: '已同步', 3: '失败' }[s] ?? s;
      return { ok: s === 2, msg: `产品=${rows[0].item_code}，收货单=${rows[0].receipt_no}，IQC=${rows[0].qc_conclusion}，同步状态=${st}，时间=${rows[0].sync_time}` };
    }
  }
];

// ── 执行单个步骤 ──
function runStep(step, mono, profile, ctx) {
  const sql = step.sql(mono, ctx);
  // ESB 表属 U9C 库，跨服务器：步骤自身带 profile 则覆盖主 profile，否则用主 profile
  const targetProfile = step.profile || profile;
  const start = Date.now();
  try {
    const args = ['node', [QUERY_TOOL, '--profile', targetProfile, '-q', sql]];
    let csvText = null;
    // 需要结构化行时，用 --out 写临时 CSV 再回读，避免解析 console.table
    if (step.collect) {
      const tmp = path.join(os.tmpdir(), `trace-step${step.id}-${process.pid}.csv`);
      args[1].push('--out', tmp);
      try {
        execFileSync(args[0], args[1], { encoding: 'utf8', timeout: 30000, cwd: path.join(__dirname, '..') });
        csvText = fs.readFileSync(tmp, 'utf8');
      } finally {
        try { fs.unlinkSync(tmp); } catch (e) {}
      }
      return { ...step, sql, elapsed: Date.now() - start, ok: true, rows: parseCsv(csvText || '') };
    }
    const stdout = execFileSync(args[0], args[1], {
      encoding: 'utf8',
      timeout: 30000,
      cwd: path.join(__dirname, '..')
    });
    const elapsed = Date.now() - start;
    return { ...step, sql, elapsed, ok: true, raw: stdout };
  } catch (e) {
    const elapsed = Date.now() - start;
    return { ...step, sql, elapsed, ok: false, error: e.message };
  }
}

// ── 主流程 ──
function main() {
  const args = process.argv.slice(2);
  const mono = args[0];
  const profileIdx = args.indexOf('--profile');
  const profile = profileIdx >= 0 ? args[profileIdx + 1] : 'home';
  const jsonMode = args.includes('--json');

  if (!mono) {
    console.error('用法: node trace-mes.js <工单号> [--profile home|cq] [--json]');
    process.exit(1);
  }

  const results = [];
  const ctx = { products: [] };
  for (const step of STEPS) {
    const r = runStep(step, mono, profile, ctx);
    results.push(r);
    // Step1 声明 collect 时，把结构化行里的产品编码收集进 ctx，供后续跨库步骤(Step5 U9C)使用
    if (r.rows && r.rows.length) {
      for (const row of r.rows) {
        const p = (row.PRODUCTNO || '').replace(/['"]/g, '').trim();
        if (p && !ctx.products.includes(p)) ctx.products.push(p);
      }
    }
  }

  if (jsonMode) {
    console.log(JSON.stringify({ mono, profile, steps: results }, null, 2));
  } else {
    // 人类可读输出
    console.log(`\n🔍 链路追踪: 工单 ${mono} | profile=${profile}\n`);
    for (const r of results) {
      const icon = r.ok ? '✅' : '❌';
      console.log(`${icon} Step ${r.id} ${r.name} (${r.table}) — ${r.elapsed}ms`);
      console.log(`   SQL: ${r.sql}`);
      if (r.error) console.log(`   错误: ${r.error}`);
    }
  }
}

main();