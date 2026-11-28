/**
 * trace-server.js — MES链路追踪面板后端服务
 * 用法: node trace-server.js [--port 9090]
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const QUERY_TOOL = path.join(__dirname, '..', 'agent', 'mes-implement-expert', 'tools', 'query-mes.js');
const PORT = parseInt(process.argv.find(a => a.startsWith('--port='))?.split('=')[1]) || 9090;

const STEPS = [
  { id: 1, name: '工单主表查询', table: 'TBLOEMOBASIS', sql: m => `SELECT MONO, MOSTATE, PRODUCTNO, MOQTY, DESCRIPTION, USER_DEFINED10 AS 炉号 FROM TBLOEMOBASIS WHERE MONO='${m}'` },
  { id: 2, name: '生产批查询', table: 'TBLWIPLOTBASIS', sql: m => `SELECT BASELOTNO, LOTSTATE, INPUTQTY FROM TBLWIPLOTBASIS WHERE MONO='${m}'` },
  { id: 3, name: '产品流程关联', table: 'TBLPRDPRODUCTPROCESS', sql: m => `SELECT PP.PRODUCTNO, PP.PROCESSNO, PP.ISSUESTATE FROM TBLPRDPRODUCTPROCESS PP JOIN TBLOEMOBASIS O ON PP.PRODUCTNO=O.PRODUCTNO WHERE O.MONO='${m}'` },
  { id: 4, name: '工序节点报工明细', table: 'TBLWIPLOTLOG_REPORT', sql: m => `SELECT L.OPNO, E.EQUIPMENTNO, EQP.EQUIPMENTNAME, CONVERT(varchar,L.STARTTIME,120) AS START_TIME, CONVERT(varchar,L.ENDTIME,120) AS END_TIME, L.INPUTQTY, L.GOODQTY, L.COMPLETEFLAG FROM TBLWIPLOTLOG_REPORT L LEFT JOIN TBLWIPCONT_EQUIPMENT E ON L.LOGGROUPSERIAL=E.LOGGROUPSERIAL LEFT JOIN TBLEQPEQUIPMENTBASIS EQP ON E.EQUIPMENTNO=EQP.EQUIPMENTNO WHERE L.MONO='${m}' ORDER BY L.STARTTIME` },
  { id: 5, name: '工艺路线详情', table: 'TBLPRSPROCESSBASIS', sql: m => `SELECT PROCESSNO, PROCESSNAME, CURVERSION FROM TBLPRSPROCESSBASIS WHERE PROCESSNO IN (SELECT PROCESSNO FROM TBLPRDPRODUCTPROCESS WHERE PRODUCTNO=(SELECT PRODUCTNO FROM TBLOEMOBASIS WHERE MONO='${m}'))` },
];

function runQuery(sql) {
  try {
    const out = execSync(`node "${QUERY_TOOL}" -q "${sql.replace(/"/g, '\\"')}" --profile home`, { encoding: 'utf8', timeout: 15000 });
    return { ok: true, raw: out };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function handleApi(req, res) {
  const urlObj = new URL(req.url, 'http://localhost');
  const mono = urlObj.searchParams.get('mono');
  if (!mono) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '缺少 mono 参数' }));
    return;
  }
  const t0 = Date.now();
  const results = STEPS.map(step => {
    const s = Date.now();
    const r = runQuery(step.sql(mono));
    const rowCount = (r.raw || '').match(/✅ 返回 (\d+) 行/);
    return { ...step, elapsed: Date.now() - s, ok: r.ok, raw: r.raw || '', error: r.error, rowCount: rowCount ? +rowCount[1] : 0 };
  });
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ mono, profile: 'home', steps: results, totalMs: Date.now() - t0 }));
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, 'http://localhost');
  if (urlObj.pathname === '/api/trace') { handleApi(req, res); return; }
  let filePath = path.join(__dirname, urlObj.pathname === '/' ? 'trace-mes.html' : urlObj.pathname);
  if (!filePath.startsWith(__dirname)) filePath = path.join(__dirname, 'trace-mes.html');
  const ext = path.extname(filePath);
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`🚀 trace-server → http://localhost:${PORT}/trace-mes.html`);
  console.log(`   API  → http://localhost:${PORT}/api/trace?mono=MO1012611130048`);
});
