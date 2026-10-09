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

const QUERY_TOOL = path.join(__dirname, '..', 'agent', 'mes-implement-expert', 'tools', 'query-mes.js');

// ── 排查步骤定义 ──
const STEPS = [
  {
    id: 1,
    name: '工单主表查询',
    table: 'TBLOEMOBASIS',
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
    name: 'ESB 同步查询',
    table: 'esb_iqc_receipt_outbox',
    sql: (mono) => `SELECT TOP 5 sync_status, last_error, created_time FROM esb_iqc_receipt_outbox WHERE item_code IN (SELECT PRODUCTNO FROM TBLOEMOBASIS WHERE MONO LIKE '%${mono}%') ORDER BY created_time DESC`,
    interpret: (rows) => {
      if (rows.length === 0) return { ok: false, msg: 'ESB 无同步记录（可能走直接同步链路）' };
      return { ok: true, msg: `sync_status=${rows[0].sync_status}，时间=${rows[0].created_time}` };
    }
  }
];

// ── 执行单个步骤 ──
function runStep(step, mono, profile) {
  const sql = step.sql(mono);
  const start = Date.now();
  try {
    const stdout = execFileSync('node', [QUERY_TOOL, '--profile', profile, '-q', sql], {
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
  for (const step of STEPS) {
    const r = runStep(step, mono, profile);
    results.push(r);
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