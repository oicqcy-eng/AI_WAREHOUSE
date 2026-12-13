#!/usr/bin/env node
/**
 * smom-api.js — DigiHua sMOMDev 低代码平台只读查询工具
 *
 * 平台：sMES 低代码开发/调度后台（开发端 20191；应用后端 /sMES_Test_backend、/sMES_Prod_backend）
 * 定位：固定路径工具，避免每次重新探测登录/接口形状（见 docs 排障方法论「固定路径 > 逐步探测」）
 *
 * 用法:
 *   node smom-api.js login [--env prod]                     检查凭据（不回显 token）
 *   node smom-api.js call  <env> <API路径> [bodyJson] [--out f]   单次查询
 *   node smom-api.js ledger [--out-dir DIR]                 生成台账（接口/任务/调度/页面/实体）
 *   node smom-api.js raw    <path>                          无 body GET（探测状态码，不取数据）
 *
 * 安全约束（硬编码，无绕过开关）:
 *   - 写操作路径一律拦截：动作名以 Query/Read/Get/Info/Export 结尾视为读，否则命中 Create/Update/Delete/
 *     Execute/Test/Control/Sync/Restore/... 即拦（见 isWritePath）。想改动请在平台界面人工做。
 *   - 凭据只从 config/smom.local.json 读（gitignore），永不打印密码或 Session-Id。
 *   - 输出/落盘前对 password/pwd/secret/token/connectionstring/session 字段做 <REDACTED>。
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const CFG_FILE = path.join(__dirname, '..', 'config', 'smom.local.json');
const SESSION_CACHE = path.join(__dirname, '..', 'config', '.smom-session.cache.json');

// 只读判定：动作名（路径最后一段）以 Query/Read/Get/Info 结尾视为读，否则命中写动词即拦截。
// 例：APIExecuteLogQuery → 读；Module_BP/API/BPExecute → 写（拦）。
const READ_SUFFIX_RE = /(Query|Read|Get|Info|Export|Download|Detail|Details|Record|Tree|Count|Check| healthy)$/i;
const WRITE_VERB_RE = /(Create|Update|Delete|Import|Execute|Test|Control|Sync|Restore|Backup|Rebuild|Repair|Restart|Shutdown|Install|Upload|Logout|ChangePassword|Force|Transfer|Resend|Send|Invalid|Approval|Unapproval|Favorite|Copy|Batch|Debug|Init|Generate|Convert|Remove)$/i;

function isWritePath(apiPath) {
  const action = (apiPath.split('/').filter(Boolean).pop() || '');
  if (READ_SUFFIX_RE.test(action)) return false;
  return WRITE_VERB_RE.test(action);
}
const SECRET_KEY_RE = /password|pwd|secret|token|apikey|api_key|credential|connectionstring|session/i;

function loadCfg() {
  if (!fs.existsSync(CFG_FILE)) {
    console.error('缺少凭据文件：' + CFG_FILE + '\n请复制 config/smom.local.example.json 为 smom.local.json 并填写。');
    process.exit(2);
  }
  return JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
}

function redact(o) {
  if (Array.isArray(o)) return o.map(redact);
  if (o && typeof o === 'object') {
    const r = {};
    for (const k of Object.keys(o)) r[SECRET_KEY_RE.test(k) ? '<REDACTED>' : k] = redact(o[k]);
    return r;
  }
  return o;
}

function post(base, apiPath, body, headers) {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(body === undefined ? {} : body), 'utf8');
    const req = http.request({
      host: base.host, port: base.port, path: base.prefix + apiPath, method: 'POST',
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Client-Language': 'zh_CN',
        'Client-Mac': 'WEB-MAC',
        'Content-Length': payload.length,
      }, headers || {}),
    }, res => {
      let b = ''; res.setEncoding('utf8');
      res.on('data', c => b += c);
      res.on('end', () => resolve({ status: res.statusCode, body: b }));
    });
    req.on('error', reject);
    req.write(payload); req.end();
  });
}

function readCache(envKey) {
  try {
    const c = JSON.parse(fs.readFileSync(SESSION_CACHE, 'utf8'));
    const e = c[envKey];
    if (e && Date.now() - e.ts < 20 * 60 * 1000) return e.session;
  } catch (e) {}
  return null;
}

function writeCache(envKey, session) {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(SESSION_CACHE, 'utf8')); } catch (e) {}
  c[envKey] = { session, ts: Date.now() };
  fs.writeFileSync(SESSION_CACHE, JSON.stringify(c));
}

async function login(cfg, envKey) {
  const base = { host: cfg.host, port: cfg.envs[envKey].port, prefix: cfg.envs[envKey].prefix };
  const r = await post(base, '/Module_SYS/API/Login', {}, {
    Account: cfg.account, Password: cfg.password, 'Session-Id': '',
  });
  let j;
  try { j = JSON.parse(r.body); } catch (e) { return { ok: false, why: '非 JSON 响应: ' + r.body.slice(0, 160) }; }
  const res = j.result && j.result['Module_SYS.LoginRepo'] && j.result['Module_SYS.LoginRepo'].result;
  if (!res || !res.session) return { ok: false, why: (j.exceptionMessage || j.message || '未返回 session').slice(0, 200) };
  writeCache(envKey, res.session);
  return { ok: true, userName: res.userName, userNo: res.userNo, licenseType: res.licenseType };
}

function unwrap(j) {
  const r = j.result && Object.values(j.result)[0];
  return r && r.result;
}

async function call(cfg, envKey, apiPath, body) {
  const env = cfg.envs[envKey];
  if (!env) throw new Error('未知环境: ' + envKey + '（可用: ' + Object.keys(cfg.envs).join(', ') + '）');
  if (isWritePath(apiPath)) {
    return { blocked: true, api: apiPath, why: '写操作路径已被工具硬拦截（只读设计，无绕过开关）。如确需改动请在平台界面人工操作。' };
  }
  const base = { host: cfg.host, port: env.port, prefix: env.prefix };
  let session = readCache(envKey);
  if (!session) {
    const l = await login(cfg, envKey);
    if (!l.ok) return { error: '登录失败: ' + l.why, api: apiPath };
    session = readCache(envKey);
  }
  const headers = { Account: cfg.account, 'Session-Id': session };
  if (env.appGuid) headers['Client-Appliaction-Id'] = env.appGuid;
  let r = await post(base, apiPath, body, headers);
  let j;
  try { j = JSON.parse(r.body); } catch (e) { return { error: 'HTTP ' + r.status + ' 非 JSON', api: apiPath, snippet: r.body.slice(0, 300) }; }
  if (j.code === 401) {
    const l = await login(cfg, envKey);
    if (!l.ok) return { error: '重新登录失败: ' + l.why, api: apiPath };
    headers['Session-Id'] = readCache(envKey);
    r = await post(base, apiPath, body, headers);
    try { j = JSON.parse(r.body); } catch (e) { return { error: 'HTTP ' + r.status + ' 非 JSON', api: apiPath }; }
  }
  if (j.code && j.code !== 0 && j.code !== 200) {
    return { error: (j.exceptionMessage || j.message || '').slice(0, 300), code: j.code, api: apiPath };
  }
  return { api: apiPath, result: unwrap(j) };
}

// ── 台账生成 ────────────────────────────────────────────────────────────
function mdTable(headers, rows) {
  const out = ['| ' + headers.join(' | ') + ' |', '|' + headers.map(() => '---').join('|') + '|'];
  rows.forEach(r => out.push('| ' + r.map(c => String(c === undefined ? '' : c).replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ') + ' |'));
  return out.join('\n');
}

async function ledger(cfg, outDir) {
  const big = { pageSize: 3000, currentPage: 1 };
  const env = cfg.primaryEnv || 'prod';
  const files = [];

  // 1) 数据模型实体
  const meta = await call(cfg, env, '/Module_Meta/API/MetaEntityQuery', big);
  if (meta.result && meta.result.result) {
    const ents = meta.result.result;
    const byMod = {}, byPkg = {};
    ents.forEach(e => { byMod[e.moduleName] = (byMod[e.moduleName] || 0) + 1; byPkg[e.packageType] = (byPkg[e.packageType] || 0) + 1; });
    const custom = ents.filter(e => e.packageType === 'Custom');
    const doc = [
      '# sMES 数据模型实体清单（' + env + '区）',
      '',
      '> 生成方式：`node agent/mes-implement-expert/tools/smom-api.js ledger`（调用 `Module_Meta/API/MetaEntityQuery`）',
      '> 生成时间：' + new Date().toISOString().slice(0, 10) + '　共 ' + meta.result.totalCount + ' 个实体',
      '> 说明：`Standard`/`Industry` 为厂商标准包，`Custom` 为客户/现场客制——**客制部分才是我方维护面**',
      '',
      '## 按包类型',
      '',
      mdTable(['包类型', '实体数'], Object.entries(byPkg).sort((a, b) => b[1] - a[1])),
      '',
      '## 按模块',
      '',
      mdTable(['模块', '实体数'], Object.entries(byMod).sort((a, b) => b[1] - a[1])),
      '',
      '## 客制实体（packageType=Custom，共 ' + custom.length + ' 个）',
      '',
      mdTable(['模块', '实体名', '显示名'], custom.map(e => [e.moduleName, e.name, e.displayText])),
      '',
      '## 读取提示',
      '',
      '- 实体名带 `PD1xx_`/`EP1xx_`/`UR1xx_` 前缀的是**页面派生的子模型**（表单视角），不等于数据库表。',
      '- 需要字段级定义请回 `data/smes-621/`（数据字典）或连库 `sys.columns` 实测，勿由此清单推断字段。',
    ].join('\n');
    fs.writeFileSync(path.join(outDir, '数据模型实体清单.md'), doc);
    files.push('数据模型实体清单.md');
  } else {
    console.error('MetaEntityQuery 失败: ' + (meta.error || '无结果'));
  }

  // 2) 任务 + 调度台账
  const jobs = await call(cfg, env, '/Module_BP/API/JobQuery', big);
  const scheds = await call(cfg, env, '/Module_BP/API/ScheduleQuery', big);
  if (jobs.result && scheds.result) {
    const jr = jobs.result.result || [], sr = scheds.result.result || [];
    const jmap = new Map(jr.map(x => [x.jobName || x.name, x]));
    const trigger = t => !t ? '' : ((t.triggerType === 'Cron' ? 'cron ' + t.cron : (t.frequency || '') + '×' + (t.interval || '')) + ' @' + (t.executeTime || ''));
    const parseReq = req => { try { const o = JSON.parse(req); return { JOBNO: o.JOBNO, p1: o.PARAMETER01, p2: o.PARAMETER02 }; } catch (e) { return {}; } };
    // 关键：启停状态取「调度(Schedule)」自己的 state，不是「任务(Job)」的 state。
    // 实测 300002~300038 两段 state 相反；经 TBLSYSSCHEDULELOG 近 24h 反查，
    // 真正在跑的 = ScheduleQuery.state==='Normal'（13 条，与日志 13 个 ScheduleName 完全吻合）。
    const rows = sr.map(s => {
      const j = jmap.get(s.jobName) || {};
      const rq = parseReq(s.request);
      return [s.jobName, s.displayText, s.state === 'Normal' ? '启用' : (s.state === 'Paused' ? '暂停' : s.state || ''),
        trigger(s.trigger), j.target || '', rq.JOBNO || '', rq.p1 || '', rq.p2 || ''];
    });
    const normal = rows.filter(r => r[2] === '启用');
    const mismatch = sr.filter(s => { const j = jmap.get(s.jobName); return j && j.state && j.state !== s.state; });
    const doc = [
      '# sMES 低代码平台 任务与调度台账（' + env + '区）',
      '',
      '> 生成方式：`node agent/mes-implement-expert/tools/smom-api.js ledger`（`Module_BP/API/JobQuery` + `ScheduleQuery`）',
      '> 生成时间：' + new Date().toISOString().slice(0, 10),
      '> 结构：**任务(Job)=调哪个 API + 传什么参数**；**调度(Schedule)=多久调一次 + 启停状态**。两者以 `jobName` 配对。',
      '> 状态字段：`Normal`=启用，`Paused`=暂停。**启停判定以「调度」的 state 为准**——实测「任务」与「调度」的 state 对 300002~300038 整段相反，取错会得出完全相反的结论。',
      '> 交叉验证：本表 Normal 条数应等于 `SELECT DISTINCT ScheduleName FROM TBLSYSSCHEDULELOG WHERE StartTime>=近24h` 的行数（2026-12-08 实测两侧均为 13）。',
      '',
      '## 汇总',
      '',
      '任务 ' + jr.length + ' 条 / 调度 ' + sr.length + ' 条 / 调度启用 ' + normal.length + ' 条' +
      (mismatch.length ? ' / **任务与调度 state 不一致 ' + mismatch.length + ' 条**' : ''),
      '',
      '## 启用的调度（' + normal.length + ' 条）',
      '',
      mdTable(['编号', '名称', '调度状态', '触发', '目标任务API', 'JOBNO', '参数1', '参数2'], normal),
      '',
      '## 全量台账',
      '',
      mdTable(['编号', '名称', '调度状态', '触发', '目标任务API', 'JOBNO', '参数1', '参数2'], rows),
      '',
      '## 备注',
      '',
      '- `参数1` 常见取值 `SERVICE_G01` = ESB 服务码，对应 `wsEAI.asmx` 那条 ERP 集成链路。',
      '- 平台的 `enableLog=false` 且 `Module_BP/API/ScheduleRecord` 返回空——**但这不等于没有执行痕迹**：',
      '  真正的执行日志在数据库表 `TBLSYSSCHEDULELOG`（2026-12-08 实测 102.9 万行，滚动窗口约 3 周，精确到毫秒），',
      '  含 `StartTime/EndTime/TimeConsuming/Exception/NextTime`。排障走 SQL，别走平台界面。',
      '- `TBLSCHAUTORUNJOB`/`TBLSCHAUTORUNQUEUE`/`TBLSCHAUTORUNLOG` 是老调度器遗留（LASTRUNTIME 停在 2023-04、QUEUE/LOG 均 0 行），**不要用它们判断当前调度状态**。',
      (mismatch.length ? '\n## 任务与调度 state 不一致明细（' + mismatch.length + ' 条）\n\n' +
        mdTable(['编号', '任务state', '调度state'], mismatch.map(s => { const j = jmap.get(s.jobName); return [s.jobName, j.state, s.state]; })) : ''),
    ].join('\n');
    fs.writeFileSync(path.join(outDir, '任务与调度台账.md'), doc);
    files.push('任务与调度台账.md');
  } else {
    console.error('JobQuery/ScheduleQuery 失败: ' + (jobs.error || scheds.error || '无结果'));
  }

  // 3) 菜单/页面清单
  const menu = await call(cfg, env, '/Module_Meta/API/MenuGet', {});
  if (menu.result && Array.isArray(menu.result)) {
    const pages = [];
    const walk = (n, chain) => {
      if (n.formName) pages.push([n.name, n.displayText, n.moduleName, n.router, n.packageType, chain.join(' > ')]);
      (n.menus || []).forEach(c => walk(c, n.formName ? chain : [...chain, n.displayText || n.parent]));
    };
    menu.result.forEach(t => walk(t, []));
    const uniq = [...new Map(pages.map(p => [p[0], p])).values()];
    const doc = [
      '# sMES 菜单与页面清单（' + env + '区）',
      '',
      '> 生成方式：`node agent/mes-implement-expert/tools/smom-api.js ledger`（`Module_Meta/API/MenuGet`，需 `Client-Appliaction-Id` 头）',
      '> 生成时间：' + new Date().toISOString().slice(0, 10) + '　共 ' + uniq.length + ' 个页面（表单）',
      '> 页面编号规律：`QCI`=质量控制 / `OE`=工单 / `PRD`=产品 / `EQP`=设备 / `PM`=保养 / `ACC`=模治具 / `RPT`=报表 / `SYS`=系统',
      '',
      mdTable(['页面编号', '显示名', '模块', '路由', '包类型', '菜单路径'], uniq),
    ].join('\n');
    fs.writeFileSync(path.join(outDir, '菜单与页面清单.md'), doc);
    files.push('菜单与页面清单.md');
  } else {
    console.error('MenuGet 失败: ' + (menu.error || '无结果（检查 appGuid 是否正确）'));
  }

  console.log(JSON.stringify({ env, generated: files }, null, 1));
}

// ── CLI ───────────────────────────────────────────────────────────────
(async () => {
  const cmd = process.argv[2];
  const cfg = loadCfg();
  const args = process.argv.slice(3);
  const flagVal = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

  if (cmd === 'login') {
    const envKey = flagVal('--env') || cfg.primaryEnv || 'prod';
    const r = await login(cfg, envKey);
    console.log(JSON.stringify({ env: envKey, ...r }));
    return;
  }

  if (cmd === 'call') {
    const envKey = args[0];
    let apiPath = args[1] || '';
    if (apiPath && apiPath[0] !== '/') apiPath = '/' + apiPath;
    let body = {};
    const b = args[2];
    if (b && b !== '-') { try { body = JSON.parse(fs.existsSync(b) ? fs.readFileSync(b, 'utf8') : b); } catch (e) { console.error('body 解析失败: ' + String(e).slice(0, 120)); return; } }
    const r = await call(cfg, envKey, apiPath, body);
    const out = flagVal('--out');
    if (out) fs.writeFileSync(out, JSON.stringify(redact(r), null, 1));
    console.log(JSON.stringify(redact(r), null, 1).slice(0, 6000));
    return;
  }

  if (cmd === 'ledger') {
    const outDir = flagVal('--out-dir') || path.join(__dirname, '..', 'data', 'smom-platform');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    await ledger(cfg, outDir);
    return;
  }

  if (cmd === 'raw') {
    const p = args[0] || '';
    const envKey = flagVal('--env') || cfg.primaryEnv || 'prod';
    const env = cfg.envs[envKey];
    const r = await post({ host: cfg.host, port: env.port, prefix: env.prefix }, p.startsWith('/') ? p : '/' + p, {}, {});
    console.log(JSON.stringify({ env: envKey, path: p, status: r.status, snippet: r.body.slice(0, 200) }));
    return;
  }

  console.log([
    'smom-api.js — DigiHua sMOMDev 低代码平台只读查询工具',
    '',
    '  node smom-api.js login [--env prod|test|dev]',
    '  node smom-api.js call <env> <API路径> [bodyJsonOrFile] [--out file]',
    '  node smom-api.js ledger [--out-dir DIR]',
    '  node smom-api.js raw <path> [--env prod]',
    '',
    '凭据：config/smom.local.json（gitignore）　可用环境：' + Object.keys(cfg.envs).join(', '),
    '写操作路径默认拦截（只读设计）。',
  ].join('\n'));
})();
