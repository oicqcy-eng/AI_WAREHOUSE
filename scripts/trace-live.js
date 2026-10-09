#!/usr/bin/env node
/** trace-live.js — 实时查询 SQL Server 最近执行的 SQL（sys.dm_exec_query_stats）
 *
 * 用法:
 *   node scripts/trace-live.js          # 单次查询，打印最近20条
 *   node scripts/trace-live.js --watch  # 持续监控，每3秒刷新
 *   node scripts/trace-live.js --json   # 输出 JSON（配合 trace-live.html）
 */

'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

const QUERY_TOOL = path.join(__dirname, '..', 'agent', 'mes-implement-expert', 'tools', 'query-mes.js');
const DEFAULT_PROFILE = 'home';

const SQL_QUERY = `
SELECT TOP @limit
    qs.execution_count      AS exec_count,
    qs.total_elapsed_time / 1000 AS total_ms,
    qs.min_elapsed_time / 1000 AS min_ms,
    qs.max_elapsed_time / 1000 AS max_ms,
    qs.last_elapsed_time / 1000 AS last_ms,
    SUBSTRING(
        qt.text,
        (qs.statement_start_offset / 2) + 1,
        (CASE qs.statement_end_offset WHEN -1 THEN DATALENGTH(qt.text) ELSE qs.statement_end_offset END - qs.statement_start_offset) / 2 + 1
    ) AS statement_text,
    qt.text AS full_sql,
    qs.creation_time,
    qs.last_execution_time
FROM sys.dm_exec_query_stats qs
CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) qt
ORDER BY qs.last_execution_time DESC
`;

function runSQL(sql, limit) {
  const sqlWithLimit = sql.replace('@limit', String(limit));
  try {
    const stdout = execFileSync('node', [QUERY_TOOL, '--profile', DEFAULT_PROFILE, '-q', sqlWithLimit], {
      encoding: 'utf8',
      timeout: 15000,
      cwd: path.join(__dirname, '..')
    });
    return { ok: true, raw: stdout };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function main() {
  const args = process.argv.slice(2);
  const watch = args.includes('--watch');
  const jsonMode = args.includes('--json');
  const limit = parseInt(args[args.indexOf('--limit') + 1]) || 20;

  if (watch) {
    console.log(`📡 实时监控中（每 3 秒刷新，Ctrl+C 退出）\n`);
    let lastCount = 0;
    const interval = setInterval(() => {
      const result = runSQL(SQL_QUERY, limit);
      if (result.ok) {
        if (jsonMode) {
          process.stdout.write(JSON.stringify({ time: new Date().toISOString(), ...result }) + '\n');
        } else {
          const count = (result.raw.match(/✅ 返回 (\d+) 行/g) || []).length;
          if (count > 0 || lastCount === 0) {
            console.log(`[${new Date().toLocaleTimeString()}] ${result.raw.split('\n').slice(0, 20).join('\n')}\n`);
            lastCount = count;
          }
        }
      } else {
        console.error(`  错误: ${result.error}`);
      }
    }, 3000);

    process.on('SIGINT', () => {
      clearInterval(interval);
      console.log('\n🛑 监控已停止');
      process.exit(0);
    });
  } else {
    const result = runSQL(SQL_QUERY, limit);
    if (result.ok) {
      if (jsonMode) {
        console.log(JSON.stringify({ time: new Date().toISOString(), ...result }, null, 2));
      } else {
        console.log(result.raw);
      }
    } else {
      console.error(`查询失败: ${result.error}`);
      process.exit(1);
    }
  }
}

main();