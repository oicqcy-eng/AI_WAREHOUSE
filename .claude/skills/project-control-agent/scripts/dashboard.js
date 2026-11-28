#!/usr/bin/env node
/**
 * dashboard.js — Project Control Dashboard Generator（Stage 4.1）
 * 基于共享指标引擎 pca-metrics.js，生成 report-board 风格的单页项目管控仪表盘。
 * 数据读取 / 指标计算 / 页面渲染三层分离：
 *   - 数据读取 + 指标计算 → pca-metrics.js（唯一真源，与管控卡 MD 共用）
 *   - 页面渲染 → 本脚本（只负责把 M 里的数字排成 HTML，不做任何项目判断）
 * 换项目时只需传入不同 CLI 参数，不复制 HTML、不硬编码。
 *
 * 用法：
 *   node dashboard.js 三厂小簧sMES
 *   node dashboard.js 一厂大簧sMES
 *   node dashboard.js 重庆sMES项目
 * 产出：tmp/pca_dashboard/<项目名>_仪表盘_<数据截止>.html
 */
const fs = require('fs');
const path = require('path');
const { computeMetrics, loadJson, BASE_PATH } = require(path.join(__dirname, 'pca-metrics.js'));
const { assertSafeWrite } = require(path.join(__dirname, 'pca-guard.js'));

const PROJECT = process.argv[2] || '三厂小簧sMES';
// PCA_CONFIG 环境变量可覆盖配置路径（验收测试/换环境用，不动生产配置）
const CONFIG_PATH = process.env.PCA_CONFIG ? path.resolve(process.env.PCA_CONFIG) : path.join(__dirname, 'project-config.json');
const OUT_DIR = path.join(BASE_PATH, 'tmp', 'pca_dashboard');

// ---------- 渲染辅助 ----------
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dstr = (d) => d instanceof Date && !isNaN(d) ? d.toISOString().slice(0, 10) : (d || '—');
const mmdd = (s) => { const m = String(s || '').match(/(\d{2})-(\d{2})$/); return m ? `${m[1]}-${m[2]}` : String(s || '—'); };
// Date → MM-DD，用于展示截止日
const mmddDate = (d) => d instanceof Date && !isNaN(d) ? `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '—';
// null / undefined → 显示为 —，避免渲染成 "null 台"
const disp = (v) => (v == null ? '—' : v);

// ---------- C6：行动执行与验证面板（Phase 2，四态状态机） ----------
// 「状态」（执行维度）与「verificationStatus」（验证维度）是两个独立字段，
// 不得合并展示。红线 TC-C6-02：仅有实际完成日而无完成证据/验证人 → 强制待验证，不得标已验证。
function renderC6Panel(M) {
  const actions = M.projActions || [];
  if (!actions.length) {
    return `  <section class="sec">
    <div class="sec-head"><span class="sec-index">04d</span><span class="sec-title">行动执行与验证（C6）</span><span class="hint">已批准决策的行动项追踪</span></div>
    <div class="p1"><span class="p1-badge">无数据</span><h3>当前无已批准决策的行动项</h3><p>决策池中尚无「已批准」且带 actions[] 的记录。决策一旦批准并录入行动，本面板自动填充。</p></div>
  </section>`;
  }
  const verCls = { '已验证': 'ok', '待验证': 'warn', '验证不通过': 'bad' };
  const execCls = { '已完成': 'ok', '进行中': 'muted', '未开始': 'muted', '逾期': 'bad' };
  const rows = actions.map(a => {
    const vCls = verCls[a.verificationStatus] || 'muted';
    const eCls = execCls[a.execStatus] || 'muted';
    const evTxt = a.evidence ? String(a.evidence).slice(0, 38) + (String(a.evidence).length > 38 ? '…' : '') : '（无证据）';
    const vBadge = { '已验证': '✅ 已验证', '待验证': '⏳ 待验证', '验证不通过': '❌ 验证不通过' }[a.verificationStatus] || a.verificationStatus;
    return `          <tr>
            <td class="who">${esc(a.decisionId || '—')}</td>
            <td>${esc(a.owner || '未指定')}</td>
            <td class="when">${esc(a.due || '—')}</td>
            <td class="when ${eCls}">${esc(a.done || '（待填）')}</td>
            <td class="c6-ev">${esc(evTxt)}</td>
            <td class="c6-ver ${vCls}">${esc(vBadge)}</td>
            <td>${esc(a.impact || '—')}</td>
          </tr>`;
  }).join('\n');
  const warnBlock = (M.c6Warns || []).length
    ? `      <p class="c6-note">⚠️ <b>红线校验 ${M.c6Warns.length} 条</b>：${M.c6Warns.map(w => esc(w)).join('；')}</p>`
    : '';
  const noteBlock = `      <p class="c6-note">说明：「执行状态」由实际完成日驱动；「验证状态」由完成证据+验证人共同驱动。红线：无证据或无验证人的行动不得标「已验证」，脚本强制降级为「待验证」并记红线校验。</p>`;
  return `  <section class="sec">
    <div class="sec-head"><span class="sec-index">04d</span><span class="sec-title">行动执行与验证（C6）</span><span class="hint">两维度独立，不可合并</span></div>
    <div class="c6-grid">
      <div class="c6-stat exec"><div class="lbl">行动总数</div><div class="val">${actions.length}</div></div>
      <div class="c6-stat exec"><div class="lbl">已执行</div><div class="val">${M.c6Executed}</div></div>
      <div class="c6-stat verify"><div class="lbl">已验证</div><div class="val">${M.c6Verified}</div></div>
      <div class="c6-stat pending"><div class="lbl">待验证</div><div class="val">${M.c6PendingVerify}</div></div>
      <div class="c6-stat overdue"><div class="lbl">逾期</div><div class="val">${M.c6Overdue}</div></div>
      <div class="c6-stat failed"><div class="lbl">验证不通过</div><div class="val">${M.c6Failed}</div></div>
    </div>
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>决策 ID</th><th>责任人</th><th>承诺完成日</th><th>实际完成日</th><th>完成证据</th><th>验证状态</th><th>对目标的影响</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
    </div>
    ${warnBlock}
    ${noteBlock}
  </section>`;
}

// ---------- C7：交付、验收与复盘面板（Phase 3，四层次严格区分） ----------
// 四个层次：任务完成 / 交付完成 / 业务验证通过 / 项目正式关闭。
// 任一层次不满足即不可宣布关闭，关闭阻塞项必须显式列出。
function renderC7Panel(M) {
  if (!M.deliverables && !M.verifications && !M.legacyIssues) return '';
  const layers = [
    { n: 1, label: '任务完成', ok: M.layer1TaskDone, detail: M.layer1TaskDone ? '全部已闭环' : `仅 ${M.doneCount}/${M.totalTasks} 已闭环` },
    { n: 2, label: '交付完成', ok: M.layer2Delivered, detail: M.layer2Delivered ? '全部已交付并移交' : `${M.deliverables.filter(d => d['deliverableDate'] && d['acceptor']).length}/${M.deliverables.length} 已交付` },
    { n: 3, label: '业务验证通过', ok: M.layer3Verified, detail: M.layer3Verified ? '全部已通过' : `${M.verifications.filter(v => v['result'] === '已通过').length}/${M.verifications.length} 已通过` },
    { n: 4, label: '项目正式关闭', ok: M.projectCloseable, detail: M.projectCloseable ? '可宣布关闭' : '不可关闭' },
  ].map(l => `      <div class="c7-layer ${l.ok ? 'done' : 'notdone'}"><div class="lbl">层次${l.n} · ${esc(l.label)}</div><div class="val">${l.ok ? '✅ ' : '❌ '}${esc(l.detail)}</div></div>`).join('\n');

  const blockRows = (M.closeBlockers || []).map(b => `        <li>${esc(b)}</li>`).join('\n');
  const blockerNote = blockRows
    ? `      <div class="c7-blocker"><b>关闭阻塞项（${M.closeBlockers.length} 项）</b><ul>${blockRows}</ul></div>`
    : '';

  const delRows = (M.deliverables || []).map(d => {
    const st = (d['deliverableDate'] && d['acceptor']) ? '✅ 已交付' : '⏳ 待交付';
    return `          <tr><td class="when">${esc(d['_id'])}</td><td>${esc(d['title']||'—')}</td><td class="when">${esc(d['deliverableDate']||'（待填）')}</td><td>${esc(d['acceptor']||'（待指定）')}</td><td>${st}</td></tr>`;
  }).join('\n');
  const delEmpty = delRows ? '' : '          <tr><td class="when">—</td><td>当前无登记的交付物</td><td class="when">—</td><td>—</td><td>—</td></tr>';

  const verRows = (M.verifications || []).map(v => {
    const cls = v['result'] === '已通过' ? 'ok' : (v['result'] === '未通过' ? 'bad' : 'muted');
    return `          <tr><td class="when">${esc(v['_id'])}</td><td>${esc(v['verificationStandard']||'—')}</td><td class="when">${esc(v['verificationDate']||'（待填）')}</td><td>${esc(v['verifier']||'（待指定）')}</td><td class="c6-ver ${cls}">${esc(v['result']||'待验证')}</td></tr>`;
  }).join('\n');
  const verEmpty = verRows ? '' : '          <tr><td class="when">—</td><td>当前无登记的验证记录</td><td class="when">—</td><td>—</td><td>—</td></tr>';

  const legRows = (M.legacyIssues || []).map(i => {
    const cls = i['status'] === '已解决' ? 'ok' : 'bad';
    return `          <tr><td class="when">${esc(i['_id'])}</td><td>${esc(i['title']||i['description']||'—')}</td><td>${esc(i['impact']||'—')}</td><td>${esc(i['owner']||'未指定')}</td><td class="c6-ver ${cls}">${esc(i['status']||'未解决')}</td></tr>`;
  }).join('\n');
  const legEmpty = legRows ? '' : '          <tr><td class="when">—</td><td>当前无遗留问题</td><td class="when">—</td><td>—</td><td>—</td></tr>';

  return `  <section class="sec">
    <div class="sec-head"><span class="sec-index">04e</span><span class="sec-title">交付、验收与复盘（C7）</span><span class="hint">四层次严格区分，任一不满足即不可关闭</span></div>
    <div class="c7-grid">
${layers}
    </div>
    ${blockerNote}
    <div class="tbl-wrap" style="margin-top:16px">
      <table>
        <thead><tr><th>交付物 ID</th><th>描述</th><th>交付日期</th><th>接受方</th><th>状态</th></tr></thead>
        <tbody>
${delEmpty}${delRows}
        </tbody>
      </table>
    </div>
    <div class="tbl-wrap" style="margin-top:12px">
      <table>
        <thead><tr><th>验证 ID</th><th>验证标准</th><th>验证日期</th><th>验证人</th><th>结果</th></tr></thead>
        <tbody>
${verEmpty}${verRows}
        </tbody>
      </table>
    </div>
    <div class="tbl-wrap" style="margin-top:12px">
      <table>
        <thead><tr><th>问题 ID</th><th>描述</th><th>影响</th><th>责任人</th><th>状态</th></tr></thead>
        <tbody>
${legEmpty}${legRows}
        </tbody>
      </table>
    </div>
  </section>`;
}

// ---------- 核心生成 ----------
function renderDashboard(cfg, M, crossProjectHtml = '') {
  const title = cfg.cardTitle || `${PROJECT} 项目管控卡`;
  const projName = cfg.projectName || PROJECT;
  const cutoff = M.dataCutoff;
  const nowStr = new Date().toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

  // KPI 数字（缺数据源时显式标注，不静默填假值）
  // 改动7：每个 chip 统一携带 src（来源 + 证据状态），渲染时放在 chip 下方一行小字，
  // 不给正文每段文字贴标签（避免信息噪声），也不假装没有来源的数字是可靠的。
  const kpi = [
    { k: '交付目标', v: disp(M.totalDevices), unit: '台', cls: M.sourceValidation.totalDevices === 'invalid' ? 'warn' : (M.totalDevices == null ? 'warn' : ''), note: M.sourceValidation.totalDevices === 'invalid' ? 'totalDevices 校验失败（非数字/≤0/类型错误），待人工确认' : (M.totalDevices == null ? '未配置 totalDevices' : `来源：${M.totalDevicesEvidence || '已核实'}`), src: M.sourceValidation.totalDevices === 'invalid' ? null : (M.totalDevices == null ? null : { text: M.totalDevicesSource || '已核实', ev: M.totalDevicesEvidence || '已核实' }) },
    { k: '已记录完成', v: disp(M.completedDevices), unit: '台', cls: M.sourceValidation.trackFile === 'invalid' ? '' : (M.trackFileMissing ? '' : 'signal'), note: M.sourceValidation.trackFile === 'invalid' ? 'trackFile 路径无效，设备台数无法读取' : (M.trackFileMissing ? '无轨迹文件，设备台数未定义' : '需核实完成证据口径'), src: M.sourceValidation.trackFile === 'invalid' ? null : (M.trackFileMissing ? null : { text: '数采轨迹文件', ev: '待核实' }) },
    { k: '逾期任务', v: M.overdueTasks.length, unit: '项', cls: 'warn', note: '按有效截止时间计算', src: { text: '任务池', ev: '已核实' } },
    { k: 'P1 逾期', v: M.overdueP1.length, unit: '项', cls: 'warn', note: M.sourceValidation.riskRules === 'invalid' ? '风险分级规则校验失败，请检查 status 字段' : (M.riskRuleStatus === 'unapproved' ? '风险分级规则未经批准（试算）' : '需核实交付影响'), src: { text: '任务池', ev: M.sourceValidation.riskRules === 'invalid' ? '校验失败' : (M.riskRuleStatus === 'unapproved' ? '试算' : '已核实') } },
  ];
  // 项目级数据缺口提示（缺 deadline / 缺轨迹文件 / 缺预测参数）
  const dataGaps = [];
  if (M.missingDeadline) dataGaps.push('未配置交付截止日 deadline，已按当前+90天兜底，预测不可作为承诺');
  if (M.sourceValidation.trackFile === 'invalid') dataGaps.push('trackFile 路径无效（文件或配置缺失），设备台数无法读取，完成率指标不可计算');
  if (M.sourceValidation.totalDevices === 'invalid') dataGaps.push('totalDevices 校验失败（非数字/≤0），完成率/剩余设备数指标不可计算');
  if (M.sourceValidation.riskRules === 'invalid') dataGaps.push('riskRules.status 值不在 [approved/unapproved] 范围内，风险分级规则校验失败');
  if (!M.predictReady) dataGaps.push('预测参数缺来源（predictReady=false），正式预测日期暂无法计算');

  // 改动2：设备级三段进度条（已完成 / 已通电 / 未安装）。
  // 只有三个分类齐全且合计等于 totalDevices 时才输出看似完整的分布比例；
  // 任一缺失或合计对不上时，输出明确的不完整提示，不假装分布完整。
  let devBarHtml = '';
  const dev = M.deviceData || {};
  const devDone = dev.completed != null ? parseInt(dev.completed) : null;
  const devPower = dev.powered != null ? parseInt(dev.powered) : null;
  const devUninst = dev.uninstalled != null ? parseInt(dev.uninstalled) : null;
  const devTotal = M.totalDevices;
  const devSum = (devDone || 0) + (devPower || 0) + (devUninst || 0);
  const devComplete = devDone != null && devPower != null && devUninst != null && devTotal != null && devSum === devTotal;
  if (devComplete) {
    const pct = (n, total) => total > 0 ? Math.round(n / total * 100) : 0;
    devBarHtml = `    <div class="dev-bar-wrap">
      <div class="dev-bar">
        <div class="dev-seg done" style="flex: ${devDone}">${devDone} 台 已完成</div>
        <div class="dev-seg powered" style="flex: ${devPower}">${devPower} 台 已通电</div>
        <div class="dev-seg uninstalled" style="flex: ${devUninst}">${devUninst} 台 未安装</div>
      </div>
      <div class="dev-bar-foot">
        <span>合计 ${devSum} 台 = 总量 ${devTotal} 台（${pct(devDone, devTotal)}% / ${pct(devPower, devTotal)}% / ${pct(devUninst, devTotal)}%）</span>
        <span class="src">来源：${esc(M.trackFile ? '数采轨迹文件' : '未配置轨迹文件')} · 证据状态：待核实</span>
      </div>
    </div>`;
  } else {
    const missParts = [];
    if (devDone == null) missParts.push('已完成');
    if (devPower == null) missParts.push('已通电');
    if (devUninst == null) missParts.push('未安装');
    if (devTotal == null) missParts.push('总量');
    const sumNote = (devDone != null || devPower != null || devUninst != null) && devTotal != null && devSum !== devTotal
      ? `（三段合计 ${devSum} 台 ≠ 总量 ${devTotal} 台，分类不闭合）` : '';
    devBarHtml = `    <div class="dev-incomplete">⚠️ 设备分布不完整：缺 ${missParts.join(' / ')}${sumNote}。不输出看似完整的分布比例。</div>`;
  }

  // 核心结论卡片
  const riskTxt = { '不可达': '目标不可达，需管理层介入', '高风险': '交付目标高风险，需加速关键路径', '可控': '当前可控，需持续追踪', '观察': '进度存在缺口，需关注' }[M.riskLevel] || '—';
  // 风险分级规则未经批准时，结论卡标题不宣称正式等级，改用试算口径
  const concl1Title = M.riskRuleStatus === 'unapproved' || M.sourceValidation?.riskRules === 'invalid'
    ? `进度态势（试算）：${M.riskLevel}`
    : `进度态势：${M.riskLevel}`;
  // 改动6：结论卡第一段只放硬数字（任务完成率 vs 设备完成率分别列出，不合并），
  // 第二段解读瓶颈性质（是责任缺失还是工作量本身），不把两个数字混成一个"完成率"。
  const taskRate = M.totalTasks > 0 ? Math.round(M.doneCount / M.totalTasks * 100) : 0;
  const devRate = (M.sourceValidation.totalDevices === 'valid' && M.completedDevices != null && M.totalDevices > 0)
    ? Math.round(M.completedDevices / M.totalDevices * 100) : null;
  const devRateTxt = devRate == null ? '缺数据' : `${devRate}%`;
  const bottleneckTxt = M.overdueNoOwner.length > 0
    ? `瓶颈是责任缺失：${M.overdueNoOwner.length} 项逾期任务无责任人，补责任人比推工作量更紧急。`
    : (M.overdueTasks.length > 0
      ? `瓶颈是工作量本身：${M.overdueTasks.length} 项逾期，但均有责任人，需评估是否延期。`
      : '当前无明显瓶颈。');
  const concl1P = `任务完成率 <b>${taskRate}%</b>（${M.doneCount}/${M.totalTasks}），设备完成率 <b>${devRateTxt}</b>，时间进度 ${M.timeProgress}%。${bottleneckTxt}${M.riskLevelNote || ''}`;
  // 预测日期：predictReady=false 时禁止显示正式日期，改用不可计算口径
  const predictTxt = M.predictReady
    ? `最可能完成日期 <b>${M.bestDateStr}</b>（${M.daysFromTodayToBest} 天后），目标日 ${mmdd(dstr(M.deadline))} <b>${M.baseReachable ? '可达' : '不可达'}</b>${M.predictStatus === 'trial' ? '（试算口径）' : ''}`
    : '正式预测日期暂无法计算（工期变量缺来源）';
  const conclCards = [
    { n: 1, h: concl1Title, p: concl1P },
    { n: 2, h: `责任缺口 ${M.overdueNoOwner.length} 项`, p: `逾期且无责任人的任务 <b>${M.overdueNoOwner.length}</b> 条，需立即指派负责人，否则无法追踪闭环。` },
    { n: 3, h: `决策窗口：${M.decisionStatus === '待决' && M.decisionDeadline ? mmdd(M.decisionDeadline) : '无待决'}`, p: `当前 ${M.pendingDecisions.length} 项待决。${predictTxt}。`, wide: true },
  ];

  // 时间线（关键阻塞）—— 里程碑已从独立区块移至下方，此处只列阻塞项
  const tlRows = [];
  if (M.criticalBlockers.length === 0) {
    tlRows.push('      <div class="tl-row"><div class="tl-date">—</div><div class="tl-card"><span class="t">当前无关键阻塞项</span><span class="o"></span></div></div>');
  } else {
    M.criticalBlockers.forEach(t => {
      tlRows.push(`      <div class="tl-row hot"><div class="tl-date">${mmdd(t['计划完成日期'])}</div><div class="tl-card"><span class="t">${esc(t['归集标题'])}</span><span class="o">${esc(t['优先级'] || '—')} · 无责任人</span></div></div>`);
    });
  }

  // 改动1：决策契约卡（六字段 + 交付影响三等级）
  // 六字段来自决策池原文，脚本不做推断：决策请求 / 决策责任 / 最晚决策时间 / 备选方案 / 推荐与依据 / 不决策后果。
  // 交付影响等级必须显式填写在决策记录（`交付影响等级` 字段）；缺则「影响未知」，脚本不猜等级。
  // 三等级语义：可量化影响=代价已绑定具体交付量纲；待验证影响=有量纲但口径未确认；影响未知=未登记。
  const IMPACT_CLS = { '可量化影响': 'imp-q', '待验证影响': 'imp-v', '影响未知': 'imp-u' };
  let p1Cards = M.pendingDecisions.slice(0, 3).map(d => {
    const opts = Array.isArray(d['备选方案']) ? d['备选方案'] : [];
    const deadline = d['最晚决策日期'] || '未设';
    const impRaw = d['交付影响等级'];
    const impact = (impRaw === '可量化影响' || impRaw === '待验证影响') ? impRaw : '影响未知';
    const impCls = IMPACT_CLS[impact];
    const impNote = impRaw ? '' : '（决策记录未登记「交付影响等级」，脚本不推断）';
    // 备选方案全量列出——只展示第一个会隐藏决策者真正需要的对比
    const optRows = opts.map(o => {
      const name = o['方案'] || '未命名';
      const parts = [];
      if (o['描述']) parts.push(esc(o['描述']));
      if (o['工期']) parts.push(`工期：${esc(o['工期'])}`);
      if (o['成本']) parts.push(`成本：${esc(o['成本'])}`);
      if (o['主要风险']) parts.push(`风险：${esc(o['主要风险'])}`);
      const cost = o['不决策的代价'] ? `<span class="opt-cost">不决策代价：${esc(o['不决策的代价'])}</span>` : '';
      return `<li><b>方案 ${esc(name)}</b>　${parts.join('　·　')}${cost}</li>`;
    }).join('\n');
    const consequences = opts.filter(o => o['不决策的代价'])
      .map(o => `方案${o['方案'] || '?'}：${o['不决策的代价']}`).join('；');
    const srcs = Array.isArray(d['来源溯源']) ? d['来源溯源'] : [];
    return `      <div class="p1 contract">
        <div class="p1-top">
          <span class="p1-badge">待决 · ${esc(d['_id'] || '')} · ${mmdd(deadline)} 前拍板</span>
          <span class="imp ${impCls}">交付影响：${impact}${impNote ? `<i>${esc(impNote)}</i>` : ''}</span>
        </div>
        <h3>${esc(d['待决事项'] || '（无描述）')}</h3>
        <dl>
          <dt>决策请求</dt><dd>${esc(d['待决事项'] || '未定义')}</dd>
          <dt>决策责任</dt><dd>${esc(d['决策人'] || '（未指定）')}${d['决策超时规则'] ? `　·　超时规则：${esc(d['决策超时规则'])}` : ''}</dd>
          <dt>最晚时间</dt><dd class="hl">${dstr(d['最晚决策日期'])}${M.daysToDeadline != null && d['最晚决策日期'] ? `（距今 ${Math.ceil((new Date(d['最晚决策日期']) - new Date()) / 86400000)} 天）` : ''}</dd>
          <dt>备选方案</dt><dd><ul class="opts">${optRows || '<li>未登记备选方案</li>'}</ul></dd>
          <dt>推荐依据</dt><dd>${esc(d['推荐意见'] || '（未给出推荐意见，需决策人自行判断）')}</dd>
          <dt>不决策后果</dt><dd class="hl">${esc(consequences || '未登记——无量化后果的决策无法评估拖延代价')}</dd>
          <dt>事实等级</dt><dd>${esc(d['事实等级'] || '未标注')}</dd>
          ${srcs.length ? `<dt>来源</dt><dd class="srcs">${srcs.map(s => esc(String(s).split('/').pop())).join('、')}</dd>` : ''}
        </dl>
      </div>`;
  }).join('\n');
  if (!M.pendingDecisions.length) {
    p1Cards = '      <div class="p1"><span class="p1-badge">无待决</span><h3>当前无待决策事项</h3><dl><dt>说明</dt><dd>所有决策已闭环或尚未录入决策池。</dd></dl></div>';
  }

  // 行动清单（逾期 P1 前 8 条，空数据分支会重新赋值，须用 let）
  let actionRows = M.overdueP1.slice(0, 8).map(t => {
    const who = t['责任人'] || '（无责任人）';
    const when = t['计划完成日期'] ? mmdd(t['计划完成日期']) : '—';
    return `          <tr><td class="who">${esc(who)}</td><td>${esc(t['归集标题'])}</td><td class="when hot">${when}</td></tr>`;
  }).join('\n');
  if (!actionRows) {
    actionRows = '          <tr><td class="who">—</td><td>无逾期 P1 任务</td><td class="when">—</td></tr>';
  }

  // 改动3：项目级里程碑区块
  // 从已闭环任务中取最新完成节点（按实际闭环日期倒序），展示里程碑状态。
  // 缺数据时不显示区块，避免伪造历史。
  const milestoneBlock = M.milestoneTask
    ? `  <section class="sec">
    <div class="sec-head"><span class="sec-index">02b</span><span class="sec-title">最近里程碑</span><span class="hint">已闭环任务中最晚的完成节点</span></div>
    <div class="tl-row milestone"><div class="tl-date">${mmdd(M.milestoneTask['实际闭环日期'])}</div><div class="tl-card"><span class="t">${esc(M.milestoneTask['归集标题'])}</span><span class="o">${esc(M.milestoneTask['责任人'] || '待定')} · ${esc(M.milestoneTask['闭环判定标准'] || '—')}</span></div></div>
  </section>

`
    : '';

  // 改动4：P1 逾期交付影响分析
  // 从决策池的「备选方案 → 不决策的代价」提取影响信息；未填则显示「未登记」。
  let impactRows = '';
  if (M.pendingDecisions.length > 0) {
    M.pendingDecisions.forEach(d => {
      const opts = Array.isArray(d['备选方案']) ? d['备选方案'] : [];
      opts.forEach(o => {
        const impact = o['不决策的代价'] || '未登记';
        const impType = o['不决策的代价'] ? '可量化影响（待验证口径）' : '影响未知';
        const impCls = o['不决策的代价'] ? 'imp-v' : 'imp-u';
        impactRows += `          <tr><td>${esc(d['_id'] || '')}</td><td class="${impCls}">${esc(impType)}</td><td>${esc(impact)}</td></tr>\n`;
      });
    });
  }
  if (!impactRows) {
    impactRows = '          <tr><td>—</td><td>—</td><td>当前无待决事项，无 P1 逾期交付影响可供分析</td></tr>\n';
  }

  // C4：风险/问题/阻塞台账表格
  let riskRows = (M.riskIssues.concat(M.riskProblems, M.riskBlocks)).map(r => {
    const imp = r['impact'] ? (r['impact'].deliverable || r['impact'].notes || '') : '—';
    const rel = (r['relatedDecisions'] || []).join('、') || '—';
    return `          <tr><td class="when">${esc(r['_id'])}</td><td>${esc(r['type']||'—')}</td><td>${esc(r['title']||'—')}</td><td>${esc(imp)}</td><td>${esc(r['level']||'—')}</td><td>${esc(r['owner']||'未指定')}</td><td>${esc(r['status']||'—')}</td><td>${esc(rel)}</td></tr>`;
  }).join('\n');
  if (!riskRows) {
    riskRows = '          <tr><td class="when">—</td><td>—</td><td>当前无登记的风险/问题/阻塞项</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>\n';
  }

  // 就绪度一页纸
  // 改动6：不使用单一"预估完成率"（它把任务完成率和设备完成率合并成一个数字，掩盖了两者的差异）。
  // 任务完成率和设备完成率分别列出，让读者自己比较。
  const rdy = [
    { dot: 'ok', lab: '已闭环任务', val: `${M.doneCount} / ${M.totalTasks}`, cls: 'okv' },
    { dot: 'run', lab: '任务完成率', val: `${taskRate}%`, cls: 'wv' },
    { dot: devRate == null ? 'plan' : (devRate >= taskRate ? 'ok' : 'run'), lab: '设备完成率', val: devRate == null ? '缺数据' : `${devRate}%`, cls: devRate == null ? '' : (devRate >= taskRate ? 'okv' : 'wv') },
    { dot: 'hot', lab: '逾期 P1', val: `${M.overdueP1.length} 项`, cls: 'hot' },
    { dot: M.daysToDeadline <= 7 ? 'hot' : 'plan', lab: '距截止日', val: `${M.daysToDeadline} 天`, cls: M.daysToDeadline <= 7 ? 'hot' : '' },
    { dot: M.predictReady ? 'plan' : 'warn', lab: '预测状态', val: M.predictReady ? (M.predictStatus === 'approved' ? '已批准' : '试算') : '暂无法计算', cls: M.predictReady ? '' : 'hot' },
  ].map(r => `      <div class="rdy"><span class="dot ${r.dot}"></span><span class="lab">${r.lab}</span><span class="val ${r.cls}">${r.val}</span></div>`).join('\n');

  // 收尾三句话
  const predictSummary = M.predictReady
    ? `最可能完成日期 ${disp(M.bestDateStr)}（${disp(M.daysFromTodayToBest)} 天后）`
    : '正式预测日期暂无法计算（工期变量缺来源）';
  const closer = [
    { b: '目标', s: `${cfg.goal || '—'}（截止 ${dstr(M.deadline)}，剩余 ${M.daysToDeadline} 天）` },
    { b: '现状', s: `任务完成率 ${taskRate}%（${M.doneCount}/${M.totalTasks}），设备完成率 ${devRateTxt}，逾期 ${M.overdueTasks.length} 项（P1 ${M.overdueP1.length}），时间进度 ${M.timeProgress}%` },
    { b: '行动', s: `${M.pendingDecisions.length} 项待决需 ${M.pendingDecisions.length ? '总监于 ' + mmdd(M.pendingDecisions[0]['最晚决策日期'] || '') + ' 前拍板' : '无待决'}；${M.overdueNoOwner.length} 项逾期任务需补责任人。${predictSummary}` },
  ].map((c, i) => `      <li><b>${esc(c.b)}</b><span> —— ${esc(c.s)}</span></li>`).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(projName)} 项目管控仪表盘</title>
<meta name="description" content="${esc(projName)} 项目管控一页纸 · 数据截止 ${cutoff}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700;900&family=IBM+Plex+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>
:root {
  --bg: #0d1624; --bg-rail: #0a111c; --surface: #152238; --surface-2: #1b2e47;
  --raised: #1f3352; --ink: #eaf0f8; --ink-dim: #93a7c4; --ink-faint: #5f7696;
  --line: rgba(127, 163, 208, 0.18); --line-strong: rgba(127, 163, 208, 0.34);
  --signal: #4fd1c5; --signal-soft: rgba(79, 209, 197, 0.12);
  --warn: #ffb454; --warn-soft: rgba(255, 180, 84, 0.12);
  --danger: #ff6b5e; --danger-soft: rgba(255, 107, 94, 0.12);
  --ok: #5acb7c; --ok-soft: rgba(90, 203, 124, 0.12);
  --ghost: #3c5678; --shadow: 0 18px 40px rgba(3, 8, 16, 0.5); --shadow-sm: 0 8px 22px rgba(3, 8, 16, 0.35);
  --mono: 'IBM Plex Mono', 'Cascadia Mono', 'Consolas', monospace;
  --sans: 'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', sans-serif;
}
@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) {
    --bg: #f2f6fb; --bg-rail: #e9eff7; --surface: #ffffff; --surface-2: #eef3fa;
    --raised: #ffffff; --ink: #14202e; --ink-dim: #52667f; --ink-faint: #8496af;
    --line: rgba(24, 55, 90, 0.14); --line-strong: rgba(24, 55, 90, 0.26);
    --signal: #0d7a82; --signal-soft: rgba(13, 122, 130, 0.10);
    --warn: #a46500; --warn-soft: rgba(164, 101, 0, 0.10);
    --danger: #c0392b; --danger-soft: rgba(192, 57, 43, 0.10);
    --ok: #1e7a40; --ok-soft: rgba(30, 122, 64, 0.10);
    --ghost: #a8bdd6; --shadow: 0 16px 34px rgba(20, 50, 84, 0.14); --shadow-sm: 0 8px 20px rgba(20, 50, 84, 0.10);
  }
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html { scroll-behavior: smooth; }
body { background: var(--bg); color: var(--ink); font-family: var(--sans); line-height: 1.6; -webkit-font-smoothing: antialiased; }
.wrap { max-width: 1080px; margin: 0 auto; padding: 0 28px 96px; }
.mono, .num { font-family: var(--mono); font-variant-numeric: tabular-nums; letter-spacing: 0.01em; }
.eyebrow { display: inline-flex; align-items: center; gap: 10px; font-size: 12px; letter-spacing: 0.22em; text-transform: uppercase; color: var(--ink-dim); font-weight: 700; padding-top: 46px; }
.eyebrow .tick { width: 26px; height: 2px; background: var(--signal); border-radius: 2px; }
.hero { padding: 26px 0 34px; border-bottom: 1px solid var(--line); }
.hero h1 { font-size: clamp(34px, 5.2vw, 52px); font-weight: 900; line-height: 1.12; letter-spacing: -0.01em; text-wrap: balance; margin-top: 14px; }
.hero h1 .accent { color: var(--signal); }
.hero .sub { margin-top: 14px; font-size: clamp(14px, 1.6vw, 17px); color: var(--ink-dim); max-width: 62ch; text-wrap: balance; }
.hero .sub b { color: var(--ink); font-weight: 700; }
.chips { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 24px; }
.chip { display: inline-flex; align-items: center; gap: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: 999px; padding: 9px 16px; font-size: 13.5px; color: var(--ink-dim); }
.chip .k { color: var(--ink-faint); }
.chip .v { color: var(--ink); font-weight: 700; }
.chip .v.mono { font-size: 13px; letter-spacing: 0.02em; }
.chip.warn { border-color: color-mix(in srgb, var(--warn) 45%, transparent); background: var(--warn-soft); }
.chip.warn .v { color: var(--warn); }
.chip.signal { border-color: color-mix(in srgb, var(--signal) 45%, transparent); background: var(--signal-soft); }
.chip.signal .v { color: var(--signal); }
.chip .src { display: block; font-size: 11px; color: var(--ink-faint); margin-top: 4px; font-weight: 500; }
.gap-strip { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.gap-tag { font-size: 12.5px; color: var(--warn); background: var(--warn-soft); border: 1px solid color-mix(in srgb, var(--warn) 38%, transparent); border-radius: 6px; padding: 5px 11px; line-height: 1.5; }
.dev-bar-wrap { margin-top: 18px; }
.dev-bar { display: flex; height: 32px; border-radius: 6px; overflow: hidden; border: 1px solid var(--line); }
.dev-seg { display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: #fff; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 8px; }
.dev-seg.done { background: var(--ok); }
.dev-seg.powered { background: var(--warn); }
.dev-seg.uninstalled { background: var(--danger); }
.dev-bar-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; font-size: 12px; color: var(--ink-faint); }
.dev-bar-foot .src { color: var(--ink-faint); }
.dev-bar-foot .src b { color: var(--ink-dim); }
.dev-incomplete { font-size: 13px; color: var(--warn); background: var(--warn-soft); border: 1px solid color-mix(in srgb, var(--warn) 38%, transparent); border-radius: 8px; padding: 12px 16px; }
.imp { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 4px; white-space: nowrap; }
.imp-q { background: var(--danger-soft); color: var(--danger); border: 1px solid color-mix(in srgb, var(--danger) 40%, transparent); }
.imp-v { background: var(--warn-soft); color: var(--warn); border: 1px solid color-mix(in srgb, var(--warn) 40%, transparent); }
.imp-u { background: var(--ghost-soft); color: var(--ghost); border: 1px solid color-mix(in srgb, var(--ghost) 40%, transparent); }
.imp i { font-style: normal; font-weight: 400; opacity: 0.7; font-size: 10px; margin-left: 4px; }
.p1.contract { border: 1px solid var(--line-strong); background: var(--surface); border-radius: 12px; padding: 20px; }
.p1-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
.p1.contract h3 { margin-bottom: 14px; font-size: 16px; }
.p1.contract dl { display: grid; grid-template-columns: 88px 1fr; row-gap: 10px; font-size: 13px; }
.p1.contract dt { color: var(--ink-faint); font-weight: 700; font-size: 12.5px; }
.p1.contract dd { color: var(--ink-dim); line-height: 1.6; }
.p1.contract dd.hl { color: var(--ink); font-weight: 700; }
.p1.contract dd i { font-style: normal; color: var(--ink-faint); font-weight: 400; }
.p1.contract dd .srcs { font-size: 11.5px; color: var(--ink-faint); }
.opts { margin: 0; padding-left: 18px; list-style: disc; }
.opts li { margin-bottom: 8px; font-size: 12.5px; line-height: 1.55; }
.opts li b { color: var(--ink); }
.opts .opt-cost { display: block; margin-top: 4px; color: var(--warn); font-weight: 700; font-size: 12px; }
.sec { margin-top: 46px; }
.sec-head { display: flex; align-items: baseline; gap: 14px; margin-bottom: 18px; }
.sec-index { font-family: var(--mono); font-size: 13px; font-weight: 700; color: var(--signal); letter-spacing: 0.06em; }
.sec-title { font-size: 21px; font-weight: 900; letter-spacing: -0.005em; }
.sec-head .hint { font-size: 12.5px; color: var(--ink-faint); margin-left: auto; text-align: right; }
.concl { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.concl-card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 18px 18px 16px; display: flex; gap: 14px; box-shadow: var(--shadow-sm); transition: transform .15s ease, border-color .15s ease; }
.concl-card:hover { transform: translateY(-2px); border-color: var(--line-strong); }
.concl-card.wide { grid-column: 1 / -1; }
.concl-num { font-family: var(--mono); font-size: 12px; font-weight: 700; color: var(--signal); background: var(--signal-soft); border: 1px solid color-mix(in srgb, var(--signal) 30%, transparent); border-radius: 8px; min-width: 34px; height: 26px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: 2px; }
.concl-card h3 { font-size: 15.5px; font-weight: 700; margin-bottom: 5px; }
.concl-card p { font-size: 13px; color: var(--ink-dim); line-height: 1.55; }
.concl-card p b { color: var(--ink); font-weight: 700; }
.timeline { position: relative; }
.tl-row { display: grid; grid-template-columns: 150px 1fr; gap: 18px; position: relative; padding-bottom: 4px; }
.tl-date { font-family: var(--mono); font-weight: 700; font-size: 14px; color: var(--signal); text-align: right; padding-top: 10px; white-space: nowrap; }
.tl-card { background: var(--surface); border: 1px solid var(--line); border-left: 3px solid var(--ghost); border-radius: 0 10px 10px 0; padding: 10px 14px 9px; display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.tl-card .t { font-size: 14.5px; font-weight: 700; color: var(--ink); }
.tl-card .o { font-size: 12.5px; color: var(--ink-dim); margin-left: auto; text-align: right; }
.tl-row.hot .tl-date { color: var(--warn); }
.tl-row.hot .tl-card { border-left-color: var(--warn); background: var(--warn-soft); }
.tl-row.milestone .tl-card { border-left-width: 4px; border-left-color: var(--signal); }
.tl-row.milestone .t { color: var(--signal); font-size: 15.5px; }
.p1-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.p1 { background: var(--surface); border: 1px solid color-mix(in srgb, var(--warn) 40%, transparent); border-radius: 12px; padding: 20px; box-shadow: var(--shadow-sm); }
.p1-badge { display: inline-flex; align-items: center; gap: 7px; background: var(--warn-soft); color: var(--warn); border: 1px solid color-mix(in srgb, var(--warn) 38%, transparent); font-size: 12px; font-weight: 700; letter-spacing: 0.04em; border-radius: 6px; padding: 4px 10px; margin-bottom: 12px; }
.p1-badge::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--warn); }
.p1 h3 { font-size: 16.5px; font-weight: 900; margin-bottom: 12px; }
.p1 dl { display: grid; grid-template-columns: 74px 1fr; row-gap: 8px; font-size: 13px; }
.p1 dt { color: var(--ink-faint); font-weight: 700; font-size: 12.5px; padding-top: 1px; }
.p1 dd { color: var(--ink-dim); line-height: 1.55; }
.p1 dd b { color: var(--ink); font-weight: 700; }
.p1 dd.hl { color: var(--warn); font-weight: 700; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.tbl-wrap { overflow-x: auto; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow-sm); }
thead th { text-align: left; font-size: 12px; letter-spacing: 0.05em; color: var(--ink-dim); background: var(--surface-2); padding: 11px 16px; border-bottom: 1px solid var(--line-strong); font-weight: 700; white-space: nowrap; }
tbody td { padding: 11px 16px; border-bottom: 1px solid var(--line); vertical-align: top; }
tbody tr:last-child td { border-bottom: none; }
tbody tr:hover { background: var(--signal-soft); }
td.who { font-weight: 700; white-space: nowrap; }
td.when { font-family: var(--mono); color: var(--signal); white-space: nowrap; font-size: 12.5px; }
td.when.hot { color: var(--warn); font-weight: 700; }
.readiness { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rdy { display: flex; align-items: center; gap: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 13px 16px; box-shadow: var(--shadow-sm); }
.dot { width: 11px; height: 11px; border-radius: 50%; flex-shrink: 0; }
.dot.ok { background: var(--ok); box-shadow: 0 0 0 4px var(--ok-soft); }
.dot.hot { background: var(--danger); box-shadow: 0 0 0 4px var(--danger-soft); }
.dot.run { background: var(--warn); box-shadow: 0 0 0 4px var(--warn-soft); }
.dot.plan { background: var(--ghost); box-shadow: 0 0 0 4px color-mix(in srgb, var(--ghost) 30%, transparent); }
.rdy .lab { flex: 1; font-size: 13.5px; font-weight: 700; }
.rdy .val { font-size: 12.5px; color: var(--ink-faint); text-align: right; }
.rdy .val.hot { color: var(--danger); font-weight: 700; }
.rdy .val.okv { color: var(--ok); font-weight: 700; }
.rdy .val.wv { color: var(--warn); font-weight: 700; }
.closer { margin-top: 48px; background: var(--signal-soft); border: 1px solid color-mix(in srgb, var(--signal) 32%, transparent); border-radius: 14px; padding: 24px 26px; }
.closer .lbl { font-size: 12px; letter-spacing: 0.14em; font-weight: 700; color: var(--signal); margin-bottom: 10px; }
.closer ol { list-style: none; counter-reset: c; }
.closer li { counter-increment: c; display: flex; gap: 14px; font-size: 15px; line-height: 1.6; padding: 7px 0; }
.closer li::before { content: counter(c); font-family: var(--mono); font-weight: 700; color: var(--signal); background: var(--signal-soft); border: 1px solid color-mix(in srgb, var(--signal) 30%, transparent); border-radius: 7px; min-width: 26px; height: 24px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; margin-top: 3px; flex-shrink: 0; }
.closer li b { font-weight: 900; }
.closer li span { color: var(--ink-dim); }
/* Stage 2.3: 依赖型进度预测样式 */
.dep-predict { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 16px; }
.dep-predict.blocked { background: var(--danger-soft); border-color: var(--danger); }
.dep-status-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; margin-right: 8px; }
.dep-status-text { font-size: 14px; font-weight: 700; color: var(--ink); }
.dep-hint { font-size: 12px; color: var(--ink-faint); margin-left: 12px; }
.dep-quality-line { display: flex; align-items: center; gap: 16px; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.dep-confidence { font-size: 13px; color: var(--ink); }
.dep-defects { font-size: 13px; color: var(--ink-faint); }
.dep-defects-list { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.dep-defect-tag { font-size: 11px; background: var(--warn-soft); color: var(--warn); padding: 3px 8px; border-radius: 4px; }
.dep-cp-block { background: var(--surface-2); border-radius: 8px; padding: 12px; margin-bottom: 12px; }
.dep-cp-header { font-size: 13px; font-weight: 700; color: var(--signal); margin-bottom: 8px; }
.dep-cp-finish { font-size: 14px; color: var(--ink); margin-bottom: 6px; }
.dep-cp-chain { font-size: 12px; color: var(--ink-dim); font-family: var(--mono); }
.dep-cp-nope { font-size: 12px; color: var(--ink-faint); font-style: italic; }
.dep-partial-note { font-size: 11px; color: var(--warn); margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--line); }
.dep-scenarios-block { margin-bottom: 12px; }
.dep-scenarios-header { font-size: 13px; font-weight: 700; color: var(--signal); margin-bottom: 8px; }
.dep-scen-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.dep-scen-table th { text-align: left; padding: 6px 8px; background: var(--surface-2); color: var(--ink-dim); font-weight: 600; }
.dep-scen-table td { padding: 6px 8px; border-bottom: 1px solid var(--line); }
.dep-date { font-family: var(--mono); color: var(--signal); font-weight: 700; }
.dep-days { color: var(--ink-faint); }
.dep-assumption { color: var(--ink-dim); font-size: 11px; }
.dep-reachability { font-size: 12px; margin-top: 8px; color: var(--ink); }
.dep-no-pred { font-size: 12px; color: var(--warn); font-style: italic; padding: 8px; background: var(--warn-soft); border-radius: 6px; }
.dep-delay-block { background: var(--surface-2); border-radius: 8px; padding: 12px; }
.dep-delay-header { font-size: 13px; font-weight: 700; color: var(--signal); margin-bottom: 8px; }
.dep-delay-item { font-size: 12px; color: var(--ink); padding: 4px 0; }
.dep-delay-note { font-size: 11px; color: var(--ink-faint); margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }

.stage3-risk-panel { margin-top: 16px; }

.risk-draft-table th { background: var(--surface-2); }
.risk-draft-table td { font-size: 12px; }
.risk-draft-table tr[data-type="阻塞"] td:first-child { color: var(--danger); font-weight: 700; }
.risk-draft-table tr[data-type="风险"] td:first-child { color: var(--warn); font-weight: 700; }
.cross-section { margin-top: 46px; }
.cross-table { display: flex; flex-direction: column; gap: 6px; }
.cross-header, .cross-row { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 12px 16px; }
.cross-header { background: var(--surface-2); font-weight: 700; font-size: 12.5px; color: var(--ink-dim); letter-spacing: 0.04em; }
.cross-proj { font-weight: 700; min-width: 70px; color: var(--ink); }
.cross-metric { font-size: 13px; color: var(--ink-dim); min-width: 58px; }
.cross-metric.risk-不可达 { color: var(--danger); font-weight: 700; }
.cross-metric.risk-高风险 { color: var(--warn); font-weight: 700; }
.cross-metric.risk-可控 { color: var(--ok); font-weight: 700; }
.cross-metric.risk-观察 { color: var(--signal); font-weight: 700; }
.cross-row .inc { color: var(--ink-faint); font-size: 11.5px; font-style: italic; }
/* C6 行动执行与验证面板（两维度独立：执行状态 / 验证状态） */
.c6-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
.c6-stat { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
.c6-stat .lbl { font-size: 11.5px; color: var(--ink-faint); letter-spacing: 0.04em; font-weight: 700; }
.c6-stat .val { font-size: 22px; font-weight: 900; font-family: var(--mono); margin-top: 2px; }
.c6-stat.verify .val { color: var(--signal); }
.c6-stat.exec .val { color: var(--ink); }
.c6-stat.pending .val { color: var(--warn); }
.c6-stat.overdue .val { color: var(--danger); }
.c6-stat.failed .val { color: var(--danger); }
.c6-table td.c6-ver { font-weight: 700; white-space: nowrap; }
.c6-table td.c6-ver.ok { color: var(--ok); }
.c6-table td.c6-ver.warn { color: var(--warn); }
.c6-table td.c6-ver.bad { color: var(--danger); }
.c6-table td.c6-ver.muted { color: var(--ink-faint); }
.c6-table td.c6-ev { font-size: 12px; color: var(--ink-faint); max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.c6-note { font-size: 12px; color: var(--ink-faint); margin-top: 12px; line-height: 1.6; }
.c6-note b { color: var(--warn); }
@media (max-width: 860px) { .c6-grid { grid-template-columns: repeat(2, 1fr); } }
/* C7 交付/验收/复盘面板（四层次严格区分） */
.c7-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
.c7-layer { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
.c7-layer .lbl { font-size: 11.5px; color: var(--ink-faint); letter-spacing: 0.04em; font-weight: 700; }
.c7-layer .val { font-size: 15px; font-weight: 900; margin-top: 4px; line-height: 1.4; }
.c7-layer.done .val { color: var(--ok); }
.c7-layer.notdone .val { color: var(--danger); }
.c7-blocker { font-size: 12px; color: var(--danger); background: var(--danger-soft); border: 1px solid color-mix(in srgb, var(--danger) 38%, transparent); border-radius: 8px; padding: 10px 14px; margin-top: 14px; line-height: 1.6; }
.c7-blocker b { color: var(--danger); }
@media (max-width: 860px) { .c7-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 860px) {
  .cross-header, .cross-row { gap: 8px; padding: 10px 14px; }
  .cross-metric { font-size: 12px; }
}
.foot { margin-top: 34px; font-size: 12px; color: var(--ink-faint); border-top: 1px solid var(--line); padding-top: 16px; line-height: 1.7; }
@media (max-width: 860px) {
  .wrap { padding: 0 18px 80px; }
  .concl, .p1-grid, .readiness { grid-template-columns: 1fr; }
  .tl-row { grid-template-columns: 1fr; gap: 2px; }
  .tl-date { text-align: left; padding-top: 2px; }
  .sec-head .hint { display: none; }
}
</style>
</head>
<body>
<div class="wrap">
  <div class="eyebrow"><span class="tick"></span>华纬科技 · ${esc(projName)} · 项目管控</div>
  <header class="hero">
    <h1>${esc(projName)}<br><span class="accent">项目管控仪表盘</span></h1>
    <p class="sub">${esc(cfg.goal || '')} · 数据截止 <b>${cutoff}</b>，生成于 ${nowStr}</p>
    <div class="chips">
${kpi.map(c => {
      const srcHtml = c.src ? `<span class="src">来源：${esc(c.src.text)} · 证据状态：${esc(c.src.ev)}</span>` : '';
      return `      <span class="chip ${c.cls}"><span class="k">${c.k}</span><span class="v mono">${c.v} ${c.unit}</span><span class="k">${esc(c.note)}</span>${srcHtml}</span>`;
    }).join('\n')}
    </div>
    ${devBarHtml}
${dataGaps.length ? `    <div class="gap-strip">
${dataGaps.map(g => `      <span class="gap-tag">⚠️ ${esc(g)}</span>`).join('')}
    </div>` : ''}
  </header>

  <section class="sec">
    <div class="sec-head"><span class="sec-index">01</span><span class="sec-title">核心结论</span><span class="hint">数据截止 ${cutoff}</span></div>
    <div class="concl">
${conclCards.map(c => `      <div class="concl-card${c.wide ? ' wide' : ''}"><span class="concl-num">${c.n}</span><div><h3>${c.h}</h3><p>${c.p}</p></div></div>`).join('\n')}
    </div>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="sec-index">02</span><span class="sec-title">里程碑与卡点</span><span class="hint">每个节点都是前置依赖</span></div>
    <div class="timeline">
${tlRows.join('\n')}
    </div>
  </section>

${milestoneBlock}  <section class="sec">
    <div class="sec-head"><span class="sec-index">03</span><span class="sec-title">待决事项</span><span class="hint">当场认领，定死闭环</span></div>
    <div class="p1-grid">
${p1Cards}
    </div>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="sec-index">04</span><span class="sec-title">逾期 P1 行动清单</span><span class="hint">谁 / 交什么 / 何时</span></div>
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>责任方</th><th>要交付</th><th>时间</th></tr></thead>
        <tbody>
${actionRows}
        </tbody>
      </table>
    </div>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="sec-index">04b</span><span class="sec-title">P1 逾期交付影响分析</span><span class="hint">基于决策池「不决策的代价」提炼</span></div>
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>影响来源</th><th>影响类型</th><th>影响描述</th></tr></thead>
        <tbody>
${impactRows}
        </tbody>
      </table>
    </div>
    <p class="impact-note">说明：脚本从决策池「备选方案 → 不决策的代价」提取影响信息；若决策记录未填写该字段，则显示「未登记，影响未知」。</p>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="sec-index">04c</span><span class="sec-title">风险登记册（RiskIssue）</span><span class="hint">风险/问题/阻塞，type 三分</span></div>
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>风险 ID</th><th>类型</th><th>描述</th><th>影响（对目标）</th><th>等级</th><th>责任人</th><th>状态</th><th>关联决策</th></tr></thead>
        <tbody>
${riskRows}
        </tbody>
      </table>
    </div>
    <p class="impact-note">说明：C4 台账独立于任务池；状态=待决策时风险不自动推进决策。关联决策来自 R-xxx 的 relatedDecisions 字段。</p>
  </section>

  ${renderC6Panel(M)}

  <section class="sec">
    <div class="sec-head"><span class="sec-index">05</span><span class="sec-title">就绪度一页纸</span><span class="hint">给领导</span></div>
    <div class="readiness">
${rdy}
    </div>
  </section>

  ${buildDepPredictHtml(M)}

  ${buildStage3RiskPanel(M)}

  ${renderC7Panel(M)}

  ${crossProjectHtml}

  <div class="foot">
    数据源：本地化工作日志 + 任务池 + 决策池 · 配套：${esc(cfg.cardPath || '项目管控卡')}<br>
    数据截止 ${cutoff}，生成时间 ${nowStr}。本页仅供投影展示，只读不修改项目基线/决策/风险。
  </div>
</div>
</body>
</html>
`;
}

// ========== Stage 3: 风险-决策-行动闭环仪表盘面板 ==========
function buildStage3RiskPanel(M) {
  const { riskDrafts, riskDraftStats } = M;
  let lines = [];
  lines.push('<div class="panel stage3-risk-panel">');
  lines.push('  <div class="panel-header">⑧ 风险-决策-行动闭环</div>');
  lines.push('  <div class="panel-content">');

  if (riskDrafts && riskDrafts.length > 0) {
    lines.push('    <div class="subsection">自动识别的逾期任务草稿</div>');
    lines.push('    <div class="stat-grid">');
    lines.push(`      <div class="stat-item">${riskDraftStats.generated} <span class="stat-label">生成</span></div>`);
    lines.push(`      <div class="stat-item">${riskDraftStats.skippedDuplicate} <span class="stat-label">跳过重复</span></div>`);
    lines.push(`      <div class="stat-item">${riskDraftStats.skippedClosed} <span class="stat-label">已闭环</span></div>`);
    lines.push('    </div>');
    lines.push('    <div class="table-wrapper">');
    lines.push('      <table class="risk-draft-table">');
    lines.push('        <thead><tr>');
    lines.push('          <th>类型</th><th>任务ID</th><th>逾期</th><th>责任人</th><th>判定依据</th>');
    lines.push('        </tr></thead>');
    lines.push('        <tbody>');
    riskDrafts.forEach(d => {
      const owner = d.owner || '-';
      const reason = d.reason.slice(0, 30) + (d.reason.length > 30 ? '…' : '');
      const evidenceStatus = d.impact?.evidenceStatus || '待确认';
      lines.push('        <tr data-type="' + d.type.toLowerCase() + '">');
      lines.push('          <td>' + d.type + '</td>');
      lines.push('          <td class="task-id">' + d.sourceTaskId + '</td>');
      lines.push('          <td>' + d.impact.delayDays + '天</td>');
      lines.push('          <td>' + owner + '</td>');
      lines.push('          <td>' + evidenceStatus + '：' + reason + '</td>');
      lines.push('        </tr>');
    });
    lines.push('        </tbody>');
    lines.push('      </table>');
    lines.push('    </div>');
    lines.push('    <div class="panel-hint">* 逾期草稿需人工确认后方可写入正式风险台账（RiskIssue）</div>');
  } else {
    lines.push('    <div class="stat-placeholder">✅ 无逾期任务需识别</div>');
  }

  lines.push('  </div></div>');
  return lines.join('\n');
}

// Stage 2.3：依赖型进度预测面板（使用字符串拼接避免模板冲突）
function buildDepPredictHtml(M) {
  const dp = M.dependencyPredict;
  let html = '';
  if (dp) {
    const dpNote = M.dependencyPredictNote || '';
    if (!dp.valid) {
      html = '  <section class="sec">\n' +
        '    <div class="sec-head"><span class="sec-index">06</span><span class="sec-title">依赖型进度预测（Stage 2.3）</span><span class="hint">基于任务依赖关系与关键路径分析</span></div>\n' +
        '    <div class="dep-predict blocked">\n' +
        '      <span class="dep-status-dot" style="background:var(--danger)"></span>\n' +
        '      <span class="dep-status-text">⚠️ 预测不可计算：' + esc(dpNote || '依赖图校验失败') + '</span>\n' +
        '      <span class="dep-hint">原因：' + esc(dp.cyclePath ? '检测到循环依赖，已阻止输出' : '数据异常') + '</span>\n' +
        '    </div>\n' +
        '  </section>';
    } else {
      const cp = dp.criticalPath;
      const sc = dp.scenarios;
      const dq = dp.dataQuality;
      const lines = [];
      lines.push('  <section class="sec">');
      lines.push('    <div class="sec-head"><span class="sec-index">06</span><span class="sec-title">依赖型进度预测（Stage 2.3）</span><span class="hint">基于任务依赖关系与关键路径分析</span></div>');
      lines.push('    <div class="dep-predict">');
      const dotColor = dq.confidence === 'high' ? 'var(--ok)' : dq.confidence === 'medium' ? 'var(--warn)' : 'var(--danger)';
      const confText = dq.confidence === 'high' ? '高' : dq.confidence === 'medium' ? '中' : '低';
      lines.push('      <div class="dep-quality-line">');
      lines.push('        <span class="dep-status-dot" style="background:' + dotColor + '"></span>');
      lines.push('        <span class="dep-confidence">置信度：<b>' + confText + '</b></span>');
      lines.push('        <span class="dep-defects">数据缺陷：' + dq.defects.length + ' 条</span>');
      lines.push('      </div>');
      if (dq.defects.length > 0) {
        lines.push('      <div class="dep-defects-list">');
        for (const d of dq.defects) lines.push('        <span class="dep-defect-tag">⚠️ ' + esc(d) + '</span>');
        lines.push('      </div>');
      }
      if (cp && cp.critical) {
        lines.push('      <div class="dep-cp-block">');
        lines.push('        <div class="dep-cp-header">🔗 关键路径</div>');
        lines.push('        <div class="dep-cp-finish">项目最早完成日：<b>' + esc(cp.projectFinishDate) + '</b>（' + cp.projectFinishDaysFromCutoff + ' 天后）</div>');
        lines.push('        <div class="dep-cp-chain">关键任务链：' + esc(cp.critical.join(' → ')) + '</div>');
        if (cp.partialScope) {
          lines.push('        <div class="dep-partial-note">⚠️ 关键路径仅覆盖部分任务：' + esc(cp.partialScope.note) + '</div>');
        }
        lines.push('      </div>');
      } else {
        lines.push('      <div class="dep-cp-block">');
        lines.push('        <div class="dep-cp-header">🔗 关键路径</div>');
        lines.push('        <div class="dep-cp-nope">> ' + esc(cp ? cp.note : '无可确认依赖关系') + '</div>');
        lines.push('      </div>');
      }
      if (sc && sc.baseDate) {
        lines.push('      <div class="dep-scenarios-block">');
        lines.push('        <div class="dep-scenarios-header">📊 三情景预测（基于关键路径）</div>');
        lines.push('        <table class="dep-scen-table">');
        lines.push('          <thead><tr><th>情景</th><th>预测完成日</th><th>距截止日</th><th>假设</th></tr></thead>');
        lines.push('          <tbody>');
        const labels = { optimistic: '乐观（0.7×）', mostLikely: '最可能（1.0×）', pessimistic: '悲观（1.5×）' };
        for (const [key, s] of Object.entries(sc.scenarios)) {
          const label = labels[key] || key;
          const daysDiff = sc.reachable === null ? '—' : (M.deadline ? Math.ceil((new Date(s.date) - new Date(M.deadline)) / 86400000) + ' 天' : '—');
          lines.push('            <tr>');
          lines.push('              <td>' + esc(label) + '</td>');
          lines.push('              <td class="dep-date">' + esc(s.date) + '</td>');
          lines.push('              <td class="dep-days">' + daysDiff + '</td>');
          lines.push('              <td class="dep-assumption">' + esc(s.assumption) + '</td>');
          lines.push('            </tr>');
        }
        lines.push('          </tbody>');
        lines.push('        </table>');
        if (sc.reachable !== null) {
          const deadlineStr = M.deadline ? M.deadline.toISOString().slice(0, 10) : '未配置';
          lines.push('        <div class="dep-reachability">目标可达性：<b>' + (sc.reachable ? '✅ 可达' : '❌ 不可达') + '</b>（截止日：' + deadlineStr + '）</div>');
        }
        lines.push('      </div>');
      } else if (sc) {
        lines.push('      <div class="dep-scenarios-block">');
        lines.push('        <div class="dep-scenarios-header">📊 三情景预测</div>');
        lines.push('        <div class="dep-no-pred">> ⚠️ 基线缺失或依赖未确认，不输出确定性预测日期。数据缺陷见上表。</div>');
        lines.push('      </div>');
      }
      if (dp.delayPropagation && dp.delayPropagation.propagatedDelays.length > 0) {
        lines.push('      <div class="dep-delay-block">');
        lines.push('        <div class="dep-delay-header">⏰ 逾期传导</div>');
        for (const d of dp.delayPropagation.propagatedDelays) {
          const affectsStr = d.affects.map(function(a) { return esc(a); }).join('、');
          lines.push('        <div class="dep-delay-item">- <b>' + esc(d.taskId) + '</b> 逾期 ' + d.delayDays + ' 天 → 影响 ' + affectsStr + '</div>');
        }
        lines.push('        <div class="dep-delay-note">> ' + esc(dp.delayPropagation.note) + '</div>');
        lines.push('      </div>');
      }
      lines.push('    </div>');
      lines.push('  </section>');
      html = lines.join('\n');
    }
  } else {
    html = '  <section class="sec">\n' +
      '    <div class="sec-head"><span class="sec-index">06</span><span class="sec-title">依赖型进度预测（Stage 2.3）</span><span class="hint">基于任务依赖关系与关键路径分析</span></div>\n' +
      '    <div class="dep-predict blocked">\n' +
      '      <span class="dep-status-dot" style="background:var(--danger)"></span>\n' +
      '      <span class="dep-status-text">预测引擎模块未加载</span>\n' +
      '    </div>\n' +
      '  </section>';
  }
  return html;
}

// 跨项目概览行（改动 5）
// 仅当至少两个项目都提供可比较的指标时才渲染。
// 口径差异显式标注，不假装可比。
function renderCrossProjectRow(projs) {
  const rows = projs.filter(p => p.cfg && p.M).map(p => {
    const M = p.M;
    const taskRate = M.totalTasks > 0 ? Math.round(M.doneCount / M.totalTasks * 100) : null;
    const devRate = (M.sourceValidation.totalDevices === 'valid' && M.completedDevices != null)
      ? Math.round(M.completedDevices / M.totalDevices * 100) : null;
    const deadline = dstr(M.deadline);
    const days = M.daysToDeadline;
    const risk = M.riskLevel;
    const riskNote = M.riskRuleStatus === 'unapproved' ? '（试算）' : '';
    const incomparability = [];
    if (M.sourceValidation.trackFile === 'invalid' || M.sourceValidation.totalDevices === 'invalid') incomparability.push('设备台数');
    if (M.missingDeadline) incomparability.push('截止日');
    const incomparabilityNote = incomparability.length
      ? `<i class="inc">不可比较：${incomparability.join('、')}</i>` : '';
    return {
      proj: p.projName,
      taskRate, devRate, deadline, days, risk, riskNote, incomparabilityNote,
    };
  });
  if (rows.length < 2) return '';
  const rowHtml = rows.map(r => `
    <div class="cross-row">
      <span class="cross-proj">${esc(r.proj)}</span>
      <span class="cross-metric">任务 ${r.taskRate != null ? r.taskRate + '%' : '—'}</span>
      <span class="cross-metric">设备 ${r.devRate != null ? r.devRate + '%' : '—'}</span>
      <span class="cross-metric">截止 ${esc(r.deadline)}</span>
      <span class="cross-metric">剩 ${r.days}天</span>
      <span class="cross-metric risk-${r.risk}">${esc(r.risk)}${esc(r.riskNote)}</span>
      ${r.incomparabilityNote}
    </div>`).join('');
  return `
  <section class="sec cross-section">
    <div class="sec-head"><span class="sec-index">07</span><span class="sec-title">跨项目对比</span><span class="hint">口径差异已标注，仅同口径指标可比</span></div>
    <div class="cross-table">
      <div class="cross-header">
        <span class="cross-proj">项目</span>
        <span class="cross-metric">任务完成率</span>
        <span class="cross-metric">设备完成率</span>
        <span class="cross-metric">截止日</span>
        <span class="cross-metric">剩余天数</span>
        <span class="cross-metric">风险等级</span>
        <span class="cross-metric">不可比较项</span>
      </div>
      ${rowHtml}
    </div>
  </section>`;
}

// ---------- Main ----------
try {
  const cfg = loadJson(CONFIG_PATH)[PROJECT] || {};
  const M = computeMetrics(PROJECT, cfg);
  // 跨项目概览：收集所有有配置的项目数据，本项目的概览行作为参数传入
  const allProjects = Object.keys(loadJson(CONFIG_PATH) || {});
  const crossProjs = allProjects.map(p => {
    const c = loadJson(CONFIG_PATH)[p];
    if (!c || c.projectName === (cfg.projectName || PROJECT.replace(/sMES$/, '').trim())) return null;
    try {
      const m = computeMetrics(p, c);
      return { projName: c.projectName || p.replace(/sMES$/, '').trim(), cfg: c, M: m };
    } catch (_) { return null; }
  }).filter(Boolean);
  const crossProjectHtml = renderCrossProjectRow(crossProjs);
  const html = renderDashboard(cfg, M, crossProjectHtml);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const projName = cfg.projectName || PROJECT.replace(/sMES$/, '').trim();
  const outFile = path.join(OUT_DIR, `${projName}_仪表盘_${M.dataCutoff}.html`);
  assertSafeWrite(outFile, 'writeFile', '仪表盘产出写入');
  fs.writeFileSync(outFile, html, 'utf8');
  console.log(`仪表盘已生成：${outFile}`);
  console.log(`KPI：目标 ${M.totalDevices} 台 / 完成 ${M.completedDevices} 台 / 逾期 ${M.overdueTasks.length} 项 / P1逾期 ${M.overdueP1.length} 项`);
} catch (err) {
  console.error('错误:', err.message);
  console.error('堆栈:', err.stack);
  process.exit(1);
}
