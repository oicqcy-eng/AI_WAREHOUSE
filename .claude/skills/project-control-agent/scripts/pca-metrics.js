#!/usr/bin/env node
/**
 * pca-metrics.js
 * 项目管控卡共享指标引擎（Stage 2.1/2.2/3 计算逻辑唯一真源）。
 * project-control-agent.js（MD 管控卡）与 dashboard.js（HTML 仪表盘）共同引用，
 * 保证两份产出数字一致，避免各写一套计算逻辑。
 */

const BASE_PATH = 'D:/AI_WAREHOUSE';
const fs = require('fs');
const path = require('path');
// Stage 2 依赖型进度预测引擎（C3-B01~B08 行为测试通过，tests/test-c3-behavior.js）
const PREDICTOR_PATH = path.join(__dirname, 'predictor.js');
let predictModule;
try { predictModule = require(PREDICTOR_PATH); } catch (e) { predictModule = null; }
const WORKLOG_DIR = path.join(BASE_PATH, 'agent', 'mes-report-agent', 'data', 'worklog');
const TASK_FILE = path.join(WORKLOG_DIR, 'task-pool.json');
const DECISION_FILE = path.join(WORKLOG_DIR, 'decision-pool.json');
const RISK_FILE = path.join(WORKLOG_DIR, 'risk-issue-pool.json');
const DELIVERY_FILE = path.join(WORKLOG_DIR, 'delivery-pool.json');
const LOGS_DIR = path.join(WORKLOG_DIR, 'logs');

function loadJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`无法读取文件 ${file}: ${e.message}`); }
}
function loadText(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { throw new Error(`无法读取文件 ${file}: ${e.message}`); }
}
function isoDate() { const d = new Date(); return d.toISOString().slice(0, 10); }

function loadAllLogs() {
  if (!fs.existsSync(LOGS_DIR)) return { logs: [], latest: undefined };
  const files = fs.readdirSync(LOGS_DIR).filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort();
  let all = [];
  let latest = undefined;
  for (const f of files) {
    try {
      const arr = loadJson(path.join(LOGS_DIR, f)) || [];
      all = all.concat(arr);
      const m = f.match(/^(\d{4}-\d{2})\.json$/);
      if (m) latest = m[1];
    } catch (e) { /* 单月损坏不阻塞 */ }
  }
  return { logs: all, latest };
}

/**
 * 计算某项目的全部管控指标。
 * @param {string} PROJECT 项目名（如 '三厂小簧sMES'）
 * @param {object} cfg project-config.json 中该项目条目
 * @returns {object} 指标集合
 */
function computeMetrics(PROJECT, cfg) {
  const { logs: allLogs, latest } = loadAllLogs();
  const logs = latest ? (loadJson(path.join(LOGS_DIR, latest + '.json')) || []) : [];
  const tasks = loadJson(TASK_FILE) || [];
  const decisions = loadJson(DECISION_FILE) || [];
  const risks = loadJson(RISK_FILE) || [];

  // 数据截止时间
  const logDates = allLogs.map(l => l['记录日期']).filter(Boolean).sort();
  const taskDates = tasks.map(t => t['发现日期']).filter(Boolean).sort();
  const decisionDates = decisions.map(d => d['数据截止时间']).filter(Boolean).sort();
  const allDates = [...logDates, ...taskDates, ...decisionDates].filter(Boolean);
  const dataCutoff = allDates.length ? allDates.sort().pop() : isoDate();

  const projTasks = tasks.filter(t => t['对应项目'] === PROJECT);
  const today = new Date();
  // deadline 缺省：不使用 2099（会让预测完全失真），改用当前+90天作为合理兜底，并在返回值里标 missingDeadline
  const deadline = cfg.deadline ? new Date(cfg.deadline) : new Date(today.getTime() + 90 * 86400000);
  const missingDeadline = !cfg.deadline;
  const daysToDeadline = Math.ceil((deadline - today) / (1000 * 60 * 60 * 24));
  const totalTasks = projTasks.length;
  const doneTasks = projTasks.filter(t => t['任务状态'] === '已闭环');
  const doneCount = doneTasks.length;
  const overdueTasks = projTasks.filter(t =>
    t['计划完成日期'] &&
    t['任务状态'] !== '已闭环' &&
    new Date(t['计划完成日期']) < today
  );
  const overdueP1 = overdueTasks.filter(t => t['优先级'] === 'P1');
  const overdueP2 = overdueTasks.filter(t => t['优先级'] === 'P2');
  const overdueNoOwner = overdueTasks.filter(t => !t['责任人']);

  const milestoneTask = doneTasks.length > 0
    ? [...doneTasks].sort((a, b) => (b['实际闭环日期'] || '').localeCompare(a['实际闭环日期'] || ''))[0]
    : null;

  // 双维进度（短板原则）
  const earliestDate = projTasks.map(t => t['发现日期']).filter(Boolean).sort()[0];
  const totalWindowDays = earliestDate
    ? Math.max(1, Math.ceil((deadline - new Date(earliestDate)) / (1000 * 60 * 60 * 24)))
    : 1;
  const daysPassedFromStart = earliestDate
    ? Math.max(0, Math.ceil((today - new Date(earliestDate)) / (1000 * 60 * 60 * 24)))
    : 0;
  const timeProgress = Math.min(100, Math.round(daysPassedFromStart / totalWindowDays * 100));
  const taskProgress = Math.round(doneCount / totalTasks * 100);
  const expectedProgress = Math.min(taskProgress, timeProgress);
  const progressGap = Math.max(0, 100 - expectedProgress);

  const criticalBlockers = overdueTasks
    .filter(t => (t['优先级'] === 'P1' || t['优先级'] === 'P2') && !t['责任人'])
    .slice(0, 5);

  // 风险分级规则：阈值从 cfg.riskRules 读，规则状态由 ruleStatus 携带
  // 未批准的规则（unapproved）只能用于试算，不得宣称正式风险等级
  const riskRules = cfg.riskRules || {};
  const riskRuleStatus = riskRules.status || 'unapproved';
  // riskRuleValid 在此处提前计算，供 riskLevelNote 使用（sourceValidation 在 return 前才构建）
  const riskRuleValid = riskRules && (riskRules.status === 'approved' || riskRules.status === 'unapproved');
  const onTrackFactor = riskRules.onTrackFactor != null ? riskRules.onTrackFactor : 0.9;
  const atRiskDays = riskRules.atRiskDays != null ? riskRules.atRiskDays : 14;
  const criticalP1Count = riskRules.criticalP1Count != null ? riskRules.criticalP1Count : 3;
  const criticalDays = riskRules.criticalDays != null ? riskRules.criticalDays : 7;
  const onTrack = expectedProgress >= timeProgress * onTrackFactor && overdueP1.length === 0;
  const atRisk = overdueP1.length > 0 && daysToDeadline <= atRiskDays;
  const critical = overdueP1.length > criticalP1Count && daysToDeadline <= criticalDays;
  const riskLevel = critical ? '不可达' : atRisk ? '高风险' : onTrack ? '可控' : '观察';
  const riskLevelNote = riskRuleStatus === 'unapproved' || !riskRuleValid
    ? '（试算：风险分级规则未经批准或校验失败，不作为正式判定）'
    : riskRuleStatus === 'approved' ? '（已批准规则）' : '';

  // 决策（按项目过滤）
  const projDecisions = decisions.filter(d => d['所属项目'] === PROJECT || (!d['所属项目'] && PROJECT === '三厂小簧sMES'));
  const pendingDecisions = projDecisions.filter(d => d['状态'] === '待决');
  const approvedDecisions = projDecisions.filter(d => d['状态'] === '已批准');

  // 轨迹文件（缺省时设备台数回退到任务池闭环数，由 trackFileMissing 标记）
  const trackFile = cfg.trackFile ? path.join(BASE_PATH, cfg.trackFile) : null;
  const trackFileMissing = !cfg.trackFile || !fs.existsSync(trackFile);

  // 设备数据（从轨迹文件提取）
  let deviceData = { completed: null, powered: null, uninstalled: null, overdueDays: null };
  if (trackFile && fs.existsSync(trackFile)) {
    const trackTxt = loadText(trackFile);
    const rows = trackTxt.split('\n').filter(l => l.startsWith('|') && l.includes('台'));
    rows.forEach(row => {
      const cols = row.split('|').map(c => c.trim()).filter(Boolean);
      if (cols.length < 6) return;
      const metric = cols[0];
      const latest = cols[4] || cols[5] || '';
      // 只取「数字+台」的台数，避免把百分比 22.9% 的数字一并吞入（旧 replace(/[^0-9]/g,'') 会把 24台(22.9%) 变成 24229）
      const numMatch = latest.match(/(\d+)\s*台/);
      const num = numMatch ? numMatch[1] : latest.replace(/[^0-9]/g, '') || null;
      if (metric.includes('已完成') || metric.includes('✅')) deviceData.completed = num;
      else if (metric.includes('通电') || metric.includes('⚡')) deviceData.powered = num;
      else if (metric.includes('未安装') || metric.includes('📦')) deviceData.uninstalled = num;
      else if (metric.includes('逾期') || metric.includes('⏰')) deviceData.overdueDays = num;
    });
  }

  // Stage 2.2 预测引擎
  // 四个工期变量原为硬编码（25/3/14/3），无任何来源，已按治理规则移除。
  // 现在从 cfg.predictLeadDays 读，且每个变量必须带 source + evidence；缺则 predictReady=false，
  // 正式预测日期全部置 null，禁止生成无依据的"最可能完成日期"。
  const pld = cfg.predictLeadDays || {};
  const leadVars = ['ioLeadDays', 'contractSignDays', 'debugLeadDays', 'acceptDays'];
  const leadValues = {};
  let predictReady = true;
  let predictStatus = 'unapproved';
  for (const k of leadVars) {
    const entry = pld[k];
    if (!entry || entry.value == null || !entry.source || !entry.evidence) {
      predictReady = false;
      leadValues[k] = null;
    } else {
      leadValues[k] = entry.value;
      if (entry.evidence !== '已核实' && predictStatus !== 'approved') predictStatus = 'trial';
      if (entry.evidence === '已核实' && entry.ruleStatus === 'approved') predictStatus = 'approved';
    }
  }
  const { ioLeadDays, contractSignDays, debugLeadDays, acceptDays } = leadValues;
  // totalDevices 从 cfg 读；缺则 null（阻断相关计算，不兜底）
  // 三厂小簧的 105 来自客户汇报表 2026-10-16 定版，已确认
  const totalDevices = cfg.totalDevices != null ? cfg.totalDevices : null;
  // completedDevices 只能从轨迹文件取；缺文件时置 null，不拿任务闭环数冒充设备台数（两者量纲不同，会误导）
  const completedDevices = trackFileMissing ? null : (parseInt(deviceData.completed) || null);
  const remainingDevices = (totalDevices == null || completedDevices == null) ? null : totalDevices - completedDevices;

  const decisionStatus = projDecisions.length > 0 ? (projDecisions[0]['状态'] || '待决') : '无';
  const decisionDeadline = projDecisions.length > 0 ? (projDecisions[0]['最晚决策日期'] || null) : null;

  // ── C6：行动执行与验证状态（两维度独立，红线 TC-C6-02） ─────────────────
  // 从已批准决策的 actions[] 收集，逐条解析 verificationStatus。
  // 与 project-control-agent.js 的 resolveC6Status 保持同一套规则（唯一真源原则）。
  const projActions = [];
  const c6Warns = [];
  projDecisions.forEach(dec => {
    if (dec['状态'] !== '已批准') return;
    const actions = Array.isArray(dec['actions']) ? dec['actions'] : [];
    actions.forEach(a => {
      const hasEvidence = !!(a['完成证据'] && String(a['完成证据']).trim());
      const hasVerifier = !!(a['验证人'] && String(a['验证人']).trim());
      const declared = a['verificationStatus'];
      let vs;
      if (declared === '验证不通过') {
        vs = '验证不通过';
      } else if (declared === '已验证') {
        if (!hasEvidence || !hasVerifier) {
          vs = '待验证';
          c6Warns.push(`红线降级：${a['_id'] || '（未编号行动）'} 声称 verificationStatus=已验证，但缺${!hasEvidence ? '完成证据' : ''}${(!hasEvidence && !hasVerifier) ? '与' : (!hasVerifier ? '验证人' : '')}，已强制降级为「待验证」。`);
        } else {
          vs = '已验证';
        }
      } else {
        vs = (hasEvidence && hasVerifier) ? '已验证' : '待验证';
      }
      projActions.push({
        _id: a['_id'] || (dec['_id'] + '-A' + (projActions.length + 1)),
        decisionId: dec['_id'],
        owner: a['责任人'] || '未指定',
        due: a['承诺完成日'] || null,
        done: a['实际完成日'] || null,
        evidence: a['完成证据'] || null,
        verifier: a['验证人'] || null,
        execStatus: a['状态'] || (a['实际完成日'] ? '已完成' : '进行中'),
        verificationStatus: vs,
        impact: a['对目标的影响'] || '',
      });
    });
  });
  const c6Executed = projActions.filter(a => a.execStatus === '已完成').length;
  const c6Verified = projActions.filter(a => a.verificationStatus === '已验证').length;
  const c6PendingVerify = projActions.filter(a => a.verificationStatus === '待验证').length;
  const c6Failed = projActions.filter(a => a.verificationStatus === '验证不通过').length;
  const c6Overdue = projActions.filter(a =>
    a.due && a.execStatus !== '已完成' && new Date(a.due) < today
  ).length;

  // ── C7：交付、验收与复盘 ───────────────────────────────────────────────
  // 四个层次严格区分，不得混用：任务完成 / 交付完成 / 业务验证通过 / 项目正式关闭。
  // 项目关闭判定：四个层次全部满足才可宣布关闭；任一层次不满足即不可关闭。
  const deliveries = loadJson(DELIVERY_FILE) || [];
  const projDeliveries = deliveries.filter(d => !d['所属项目'] || d['所属项目'] === PROJECT);
  const deliverables = projDeliveries.filter(d => d['type'] === '交付物');
  const verifications = projDeliveries.filter(d => d['type'] === '验证记录');
  const legacyIssues = projDeliveries.filter(d => d['type'] === '遗留问题');

  // 层次1：任务完成 —— 所有任务已闭环
  const layer1TaskDone = totalTasks > 0 && doneCount === totalTasks;
  // 层次2：交付完成 —— 所有交付物已交付（有交付日期 + 移交记录）
  const layer2Delivered = deliverables.length > 0 && deliverables.every(d => d['deliverableDate'] && d['acceptor']);
  // 层次3：业务验证通过 —— 所有验证记录 result=已通过
  const layer3Verified = verifications.length > 0 && verifications.every(v => v['result'] === '已通过');
  // 层次4：项目正式关闭 —— 前三层次全部满足 + 遗留问题全部解决
  const layer4Closed = layer1TaskDone && layer2Delivered && layer3Verified && legacyIssues.every(i => i['status'] === '已解决');
  const projectCloseable = layer4Closed;
  const closeBlockers = [];
  if (!layer1TaskDone) closeBlockers.push(`任务未全部闭环（${doneCount}/${totalTasks}）`);
  if (!layer2Delivered) closeBlockers.push(`交付物未全部完成移交（${deliverables.filter(d => d['deliverableDate'] && d['acceptor']).length}/${deliverables.length}）`);
  if (!layer3Verified) closeBlockers.push(`业务验证未全部通过（${verifications.filter(v => v['result'] === '已通过').length}/${verifications.length}）`);
  if (!legacyIssues.every(i => i['status'] === '已解决')) closeBlockers.push(`遗留问题未清（${legacyIssues.filter(i => i['status'] !== '已解决').length} 项未解决）`);

  // 正式预测：仅当 predictReady 且所有工期变量齐全时计算；否则全部置 null
  let baseContractSign = null, baseDeliveryDate = null, baseCompletionDate = null;
  let optContractSign = null, optDeliveryDate = null, optCompletionDate = null;
  let conContractSign = null, conDeliveryDate = null, conCompletionDate = null;
  let baseReachable = null, optReachable = null, conReachable = null;
  let bestDateStr = null, daysFromTodayToBest = null;

  if (predictReady && ioLeadDays != null && contractSignDays != null && debugLeadDays != null && acceptDays != null) {
    baseContractSign = decisionDeadline ? new Date(decisionDeadline) : new Date(today.getTime() + contractSignDays * 86400000);
    baseDeliveryDate = new Date(baseContractSign.getTime() + ioLeadDays * 86400000);
    baseCompletionDate = new Date(baseDeliveryDate.getTime() + debugLeadDays * 86400000 + acceptDays * 86400000);
    optContractSign = new Date(today.getTime() + contractSignDays * 86400000);
    optDeliveryDate = new Date(optContractSign.getTime() + (ioLeadDays - 5) * 86400000);
    optCompletionDate = new Date(optDeliveryDate.getTime() + (debugLeadDays - 4) * 86400000 + acceptDays * 86400000);
    conContractSign = new Date(today.getTime() + (contractSignDays + 5) * 86400000);
    conDeliveryDate = new Date(conContractSign.getTime() + ioLeadDays * 86400000);
    conCompletionDate = new Date(conDeliveryDate.getTime() + (debugLeadDays + 7) * 86400000 + acceptDays * 86400000);

    baseReachable = baseCompletionDate <= deadline;
    optReachable = optCompletionDate <= deadline;
    conReachable = conCompletionDate <= deadline;
    const bestDate = optReachable ? optCompletionDate : baseReachable ? baseCompletionDate : conCompletionDate;
    bestDateStr = bestDate.toISOString().slice(0, 10);
    daysFromTodayToBest = Math.ceil((bestDate - today) / (1000 * 60 * 60 * 24));
  }

  // Stage 3 闭环校验（checks[].text 为纯文本，渲染层自行加前缀）
  const checks = [];
  projDecisions.forEach(dec => {
    const status = dec['状态'] || '待决';
    const actions = Array.isArray(dec['actions']) ? dec['actions'] : [];
    const decResult = dec['决策结果'];
    if (status === '待决') {
      if (actions.length > 0) checks.push({ level: 'error', text: `${dec['_id']}：状态=待决但存在 ${actions.length} 条action记录，状态矛盾` });
      if (dec['决策日期'] || decResult) checks.push({ level: 'error', text: `${dec['_id']}：状态=待决但有决策日期/结果，数据不一致` });
    } else if (status === '已批准') {
      if (actions.length === 0) checks.push({ level: 'warn', text: `${dec['_id']}：已批准但无action记录，需补充执行计划` });
      actions.forEach((a, i) => {
        if (!a['责任人']) checks.push({ level: 'error', text: `${dec['_id']} action[${i}]无责任人` });
        if (!a['承诺完成日']) checks.push({ level: 'error', text: `${dec['_id']} action[${i}]无承诺完成日` });
      });
    }
  });
  // 升级规则涉及管理层动作（通知IT总监），未获授权不得作为正式升级要求输出
  // 未批准时降级为 trial 级别（仅试算观察），不占用 escalation 语义
  const escRules = cfg.escalationRules || {};
  const escStatus = escRules.status || 'unapproved';
  const escTo = escRules.escalateTo || '（未指定升级对象）';
  const escDays = escRules.escalateDays != null ? escRules.escalateDays : 7;
  const escWarnDays = escRules.warnDays != null ? escRules.warnDays : 3;
  const escLevel = escStatus === 'approved' ? 'escalation' : 'trial';
  const escSuffix = escStatus === 'approved' ? '' : '【试算，规则未经批准】';
  overdueP1.forEach(t => {
    const daysOverdue = Math.ceil((today - new Date(t['计划完成日期'])) / (1000 * 60 * 60 * 24));
    if (daysOverdue > escDays) checks.push({ level: escLevel, text: `${t['_id']}：P1逾期 ${daysOverdue} 天（>${escDays}天），建议通知${escTo}介入${escSuffix}` });
    else if (daysOverdue > escWarnDays) checks.push({ level: escLevel, text: `${t['_id']}：P1逾期 ${daysOverdue} 天（>${escWarnDays}天），建议本周内闭环${escSuffix}` });
  });
  doneTasks.forEach(t => {
    if (!t['闭环判定标准'] || t['闭环判定标准'].length < 5) checks.push({ level: 'warn', text: `${t['_id']}：状态=已闭环但无闭环判定标准，不符合验收要求` });
    if (!t['实际闭环日期']) checks.push({ level: 'warn', text: `${t['_id']}：状态=已闭环但无实际闭环日期` });
  });
  const errorCount = checks.filter(c => c.level === 'error').length;
  const warnCount = checks.filter(c => c.level === 'warn').length;
  const escalationCount = checks.filter(c => c.level === 'escalation').length;

  const trialCount = checks.filter(c => c.level === 'trial').length;

  // ── C9：逾期根因判定与处理建议（管控核心：从"展示逾期"到"判断为什么逾期+该怎么办"） ──
  // 设计原则：事实与推断必须分开。
  //   一级分类（cause）= 可直接从字段判定的事实类别：责任人缺失 / 外部阻塞 / 执行停滞 / 证据不足
  //   二级归因（attribution）= 基于字段组合的合理推断，必须标注证据状态
  //   证据状态（evidenceStatus）= confirmed（字段直接可判）/ inferred（合理推断）/ unconfirmed（信息不足）
  // 证据来源：责任人字段 / 任务状态 / 卡点&问题描述 / 逾期天数 / 优先级。
  const overdueWithCause = overdueTasks.map(t => {
    const daysOverdue = Math.ceil((today - new Date(t['计划完成日期'])) / (1000 * 60 * 60 * 24));
    const hasOwner = !!(t['责任人'] && String(t['责任人']).trim());
    const isStalled = t['任务状态'] === '待启动';
    const isStuck = t['任务状态'] === '进行中';
    const blockerTxt = (t['卡点&问题描述'] || '');
    // 外部阻塞关键词匹配，但需排除「待补充」「待确认」「待审核」「待验证」等非阻塞性描述
    const nonBlockingPattern = /待补充|待确认|待审核|待验证|待评估|待定|待办|待处理|待回复|待观察/;
    const hasExternalBlocker = !nonBlockingPattern.test(blockerTxt) && /等待|待.*?外部|协调|外部|依赖|第三方|客户|鼎捷|实施方|供应商|无法|没有|缺|阻塞|卡住|受阻/.test(blockerTxt);
    const hasProgress = blockerTxt.length > 20;

    let cause, attribution, evidenceStatus, evidence, recommendation, suggestedOwner = null;
    if (!hasOwner) {
      // ── 一级：责任人缺失（事实，confirmed） ──
      cause = '责任人缺失';
      attribution = isStalled ? '从未启动' : isStuck ? '推进中断' : '停滞';
      evidenceStatus = 'confirmed';
      evidence = `责任人字段为空 + 状态=${t['任务状态']} + 逾期${daysOverdue}天`;
      recommendation = '需立即指派责任人；建议从项目目标负责人或其他同模块有责任人的任务中选派';
    } else if (hasOwner && isStalled) {
      // ── 一级：执行停滞（事实：有责任人但从未启动） ──
      cause = '执行停滞';
      attribution = '从未启动';
      evidenceStatus = 'confirmed';
      evidence = `责任人=${t['责任人']} + 状态=待启动 + 逾期${daysOverdue}天`;
      recommendation = `向 ${t['责任人']} 催办，明确启动时间和交付要求`;
    } else if (hasOwner && isStuck && nonBlockingPattern.test(blockerTxt)) {
      // ── 一级：证据不足（卡点描述含「待补充/待确认」等非阻塞性描述，无法判定明确根因） ──
      cause = '证据不足';
      attribution = '待确认';
      evidenceStatus = 'unconfirmed';
      evidence = `责任人=${t['责任人']} + 状态=进行中 + 卡点描述含非阻塞性描述（${blockerTxt.slice(0, 30)}…），缺少明确的根因证据`;
      recommendation = '需补充任务最新进展和卡点描述后重新评估';
    } else if (hasOwner && isStuck && hasExternalBlocker && hasProgress) {
      // ── 一级：外部阻塞（事实：有卡点描述且含外部依赖关键词） ──
      cause = '外部阻塞';
      attribution = '外部依赖未解除';
      evidenceStatus = 'confirmed';
      evidence = `责任人=${t['责任人']} + 状态=进行中 + 卡点描述含外部依赖关键词 + 逾期${daysOverdue}天`;
      recommendation = '需升级协调外部依赖方，评估是否影响里程碑';
    } else if (hasOwner && isStuck) {
      // ── 一级：执行停滞（推断：有责任人、在推进中，但长期无闭环） ──
      cause = '执行停滞';
      attribution = '推进中断';
      evidenceStatus = 'inferred';
      evidence = `责任人=${t['责任人']} + 状态=进行中 + 逾期${daysOverdue}天，曾有推进但未闭环（推断）`;
      recommendation = `评估 ${t['责任人']} 是否需要资源支持或换人；建议补充最新进展后再判断`;
    } else {
      // ── 一级：证据不足（无法从现有字段判定明确根因） ──
      cause = '证据不足';
      attribution = '待确认';
      evidenceStatus = 'unconfirmed';
      evidence = `责任人=${t['责任人']||'（无）'} + 状态=${t['任务状态']} + 逾期${daysOverdue}天，缺少卡点描述或状态信息不足以判定根因`;
      recommendation = '需补充任务最新进展和卡点描述后重新评估';
    }

    // 候选责任人推断（仅建议，不写入任务池）：
    // 从同模块已有责任人的任务中找，或从项目配置 goalOwner 中找
    if (!hasOwner) {
      const title = t['归集标题'] || '';
      const mod = title.replace(/^【?三厂小簧[-—]?/,'').replace(/】$/,'').split('-')[0].trim();
      const modOwners = [...new Set(projTasks.filter(pt => pt['责任人'] && (pt['归集标题']||'').replace(/^【?三厂小簧[-—]?/,'').replace(/】$/,'').split('-')[0].trim() === mod).map(pt => pt['责任人']))];
      if (modOwners.length > 0) suggestedOwner = modOwners.join('/');
      else if (cfg.goalOwner) suggestedOwner = cfg.goalOwner;
    }

    return {
      _id: t['_id'],
      title: t['归集标题'] || t['描述'] || '',
      priority: t['优先级'],
      status: t['任务状态'],
      owner: t['责任人'] || null,
      due: t['计划完成日期'],
      daysOverdue,
      cause,          // 一级分类（事实层）
      attribution,    // 二级归因（推断层）
      evidenceStatus, // 证据状态：confirmed / inferred / unconfirmed
      evidence,
      recommendation,
      suggestedOwner,
      module: (t['归集标题'] || '').replace(/^【?三厂小簧[-—]?/,'').replace(/】$/,'').split('-')[0].trim() || '未分类',
    };
  });

  // 按根因分组统计
  const causeGroups = {};
  overdueWithCause.forEach(t => {
    if (!causeGroups[t.cause]) causeGroups[t.cause] = { count: 0, tasks: [], topSev: 0 };
    causeGroups[t.cause].count++;
    causeGroups[t.cause].tasks.push(t);
    const sev = t.priority === 'P1' ? 3 : t.priority === 'P2' ? 2 : 1;
    if (sev > causeGroups[t.cause].topSev) causeGroups[t.cause].topSev = sev;
  });
  const causeSummary = Object.entries(causeGroups)
    .map(([cause, g]) => ({ cause, count: g.count, topSev: g.topSev, tasks: g.tasks }))
    .sort((a, b) => b.count - a.count || b.topSev - a.topSev);
  // 渲染层需要的简化 map（根因→数量），避免遍历数组对象
  const causeSummaryMap = {};
  causeSummary.forEach(cs => { causeSummaryMap[cs.cause] = cs.count; });

  // 可执行处理项（按严重度排序：P1无责任人 > P1 > P2无责任人 > P2 > P3）
  const actionableItems = [...overdueWithCause]
    .sort((a, b) => {
      const sevA = a.priority === 'P1' ? 1 : a.priority === 'P2' ? 2 : 3;
      const sevB = b.priority === 'P1' ? 1 : b.priority === 'P2' ? 2 : 3;
      if (sevA !== sevB) return sevA - sevB;
      const noA = a.owner ? 0 : 1;
      const noB = b.owner ? 0 : 1;
      if (noA !== noB) return noA - noB;
      return b.daysOverdue - a.daysOverdue;
    })
    .slice(0, 8);

  // ── C4：风险/问题/阻塞台账（RiskIssue 独立对象，type 三分） ─────────────────
  // 风险/问题/阻塞在数据层是同一个 RiskIssue 对象，通过 type 字段区分；
  // 下列三个产出是同一对象的不同过滤视图，不重复存储。
  const projRisks = risks.filter(r => !r['关联项目'] || r['关联项目'] === PROJECT || (r['relatedTasks'] || []).some(t => projTasks.some(pt => pt._id === t)));
  const riskIssues = projRisks.filter(r => r['type'] === '风险');
  const riskProblems = projRisks.filter(r => r['type'] === '问题');
  const riskBlocks = projRisks.filter(r => r['type'] === '阻塞');
  // 从风险生成待确认的决策请求（C4→C5 链路）：阻塞/问题且无关联决策的风险，生成待决决策草稿
  const riskToDecisions = projRisks
    .filter(r => (r['type'] === '阻塞' || r['type'] === '问题') && (!r['relatedDecisions'] || r['relatedDecisions'].length === 0))
    .map(r => ({
      _id: 'D-RISK-' + r['_id'],
      待决事项: `【风险转决策】${r['title']}`,
      备选方案: [{ 方案: 'A', 描述: r['countermeasures'] || '（待补充应对措施）', 不决策的代价: `风险持续影响：${r['impact']?.deliverable || '未量化'}` }],
      推荐意见: '（待人工确认，脚本不推断）',
      决策人: r['owner'] || '待指定',
      最晚决策日期: r['deadline'] || null,
      状态: '待决',
      来源: 'risk-issue-pool:' + r['_id'],
    }));

  // ── B0：来源与证据轻量自校验 ───────────────────────────────────────────────
  // 校验结果不触发数据篡改，仅作为渲染层决策依据；任何失败均阻断下游正式输出。
  const trackFileValid = cfg.trackFile && fs.existsSync(trackFile) ? 'valid' : 'invalid';
  const totalDevicesValid = (cfg.totalDevices != null && Number(cfg.totalDevices) > 0) ? 'valid' : 'invalid';
  const sourceValidation = {
    trackFile:     trackFileValid,
    totalDevices:  totalDevicesValid,
    riskRules:     riskRuleValid ? 'valid' : 'invalid',
  };

  // ── Stage 2 依赖型进度预测（基于 predecessor_ids + 关键路径） ──────────
  // 独立于 predictLeadDays 四个工期变量的第二套预测引擎：
  //   predictLeadDays → 基于决策链的工期加法预测（旧引擎，保留）
  //   dependencyPredict → 基于任务依赖图 + 关键路径的预测（Stage 2 新增）
  // 两者互不覆盖，渲染层分别展示；任一引擎数据不足时输出明确降级说明。
  let dependencyPredict = null;
  let dependencyPredictNote = null;
  if (predictModule) {
    const depResult = predictModule.predict(projTasks, cfg.deadline || null, dataCutoff);
    dependencyPredict = depResult;
    if (!depResult.valid) {
      dependencyPredictNote = depResult.note || '依赖图校验失败，预测不可计算';
    } else if (!depResult.criticalPath || !depResult.criticalPath.critical) {
      dependencyPredictNote = depResult.criticalPath?.note || '无可确认依赖关系，关键路径不可计算';
    } else if (!depResult.scenarios || !depResult.scenarios.baseDate) {
      dependencyPredictNote = '数据不足（基线缺失或依赖未确认），不输出确定性预测日期';
    }
  } else {
    dependencyPredictNote = '预测引擎模块未加载';
  }

  // Stage 3：逾期任务自动生成 RiskIssue 草稿（幂等）
  const riskDraftResult = generateRiskFromTasks(projTasks, projRisks, dataCutoff, PROJECT);

  return {
    dataCutoff, deadline, today, daysToDeadline, missingDeadline, trackFileMissing,
    totalTasks, doneTasks, doneCount, overdueTasks, overdueP1, overdueP2, overdueNoOwner,
    milestoneTask, expectedProgress, progressGap, timeProgress, taskProgress, riskLevel, riskLevelNote, riskRuleStatus,
    criticalBlockers,
    projDecisions, pendingDecisions, approvedDecisions, trackFile, deviceData,
    totalDevices, completedDevices, remainingDevices,
    totalDevicesSource: cfg.totalDevicesSource || null,
    totalDevicesEvidence: cfg.totalDevicesEvidence || null,
    decisionStatus, decisionDeadline,
    baseContractSign, baseDeliveryDate, baseCompletionDate, baseReachable,
    optContractSign, optDeliveryDate, optCompletionDate, optReachable,
    conContractSign, conDeliveryDate, conCompletionDate, conReachable,
    bestDateStr, daysFromTodayToBest,
    predictReady, predictStatus, leadValues,
    checks, errorCount, warnCount, escalationCount, trialCount,
    riskIssues, riskProblems, riskBlocks, riskToDecisions,
    sourceValidation,
    // C9 逾期根因与处理建议（causeSummaryMap 为 map 形式供渲染层遍历）
    overdueWithCause, causeSummary: causeSummaryMap, actionableItems,
    ioLeadDays, contractSignDays, debugLeadDays, acceptDays,
    riskRules, escalationRules: { status: escStatus, escalateTo: escTo, escalateDays: escDays, warnDays: escWarnDays },
    dependencyPredict, dependencyPredictNote,
    riskDrafts: riskDraftResult.drafts,
    riskDraftStats: riskDraftResult.stats,
    projActions, c6Executed, c6Verified, c6PendingVerify, c6Failed, c6Overdue, c6Warns,
    deliverables, verifications, legacyIssues,
    layer1TaskDone, layer2Delivered, layer3Verified, layer4Closed,
    projectCloseable, closeBlockers,
  };
}

// ── Stage 3：逾期任务自动生成 RiskIssue 草稿（幂等、可重跑） ─────────────────────
// 契约：只生成草稿，不写入正式风险台账。人工确认后由 worklog-append.js 落库。
// 幂等键：sourceKey = sourceRule + PROJECT + _id，同一任务重复运行不重复创建草稿。
function generateRiskFromTasks(projTasks, existingRisks, dataCutoff, PROJECT) {
  const today = new Date(dataCutoff || isoDate());
  const drafts = [];
  const stats = { generated: 0, skippedDuplicate: 0, skippedIncomplete: 0, skippedClosed: 0 };
  const sourceKeys = new Set();
  // 已有关联任务的风险 sourceKey 集合（防重复）
  for (const r of existingRisks) {
    if (r['sourceTaskId'] && r['sourceRule']) {
      sourceKeys.add(r['sourceRule'] + ':' + r['sourceTaskId']);
    }
  }
  for (const t of projTasks) {
    // 跳过已完成任务
    if (t['任务状态'] === '已闭环') { stats.skippedClosed++; continue; }
    // 跳过无计划完成日期的任务（无法判定逾期）
    if (!t['计划完成日期']) { stats.skippedIncomplete++; continue; }
    const dueDate = new Date(t['计划完成日期']);
    if (isNaN(dueDate.getTime())) { stats.skippedIncomplete++; continue; } // 非标准日期格式，无法判定逾期
    if (dueDate >= today) continue; // 未逾期
    const daysOverdue = Math.ceil((today - dueDate) / 86400000);
    const sourceKey = 'OVERDUE_TASK:' + t._id;
    if (sourceKeys.has(sourceKey)) { stats.skippedDuplicate++; continue; }
    // 分类：有卡点描述且含外部关键词 → 阻塞；无卡点 → 待核实；有责任人 → 内部；无责任人 → 外部阻塞建议
    const blockerTxt = t['卡点&问题描述'] || '';
    const hasOwner = !!(t['责任人'] && String(t['责任人']).trim());
    const nonBlockingPattern = /待补充|待确认|待审核|待验证|待评估|待定|待办|待处理|待回复|待观察/;
    const hasExternalBlocker = !nonBlockingPattern.test(blockerTxt) && /等待|待.*?外部|协调|外部|依赖|第三方|客户|鼎捷|实施方|供应商|无法|没有|缺|阻塞|卡住|受阻/.test(blockerTxt);
    let type, attribution, reason;
    if (!hasOwner) {
      type = '阻塞'; attribution = '从未启动'; reason = '责任人缺失 + 已逾期' + daysOverdue + '天';
    } else if (hasExternalBlocker && blockerTxt.length > 0) {
      type = '阻塞'; attribution = '外部依赖未解除'; reason = blockerTxt.slice(0, 50) + (blockerTxt.length > 50 ? '…' : '');
    } else if (t['任务状态'] === '待启动') {
      type = '风险'; attribution = '从未启动'; reason = '逾期' + daysOverdue + '天但原因未知';
    } else {
      type = '风险'; attribution = '推进中断'; reason = '逾期' + daysOverdue + '天，持续无闭环';
    }
    // impact.delayDays：优先用逾期天数（已确认），无法计算时 null
    const delayDays = daysOverdue;
    const impactEvidence = hasOwner ? '已确认' : '待确认';
    drafts.push({
      _id: null, // 待人工确认后由写入接口分配正式 ID
      type, attribution, reason,
      title: `[草稿] ${type} — ${t['归集标题'] || ''}（逾期${daysOverdue}天）`,
      impact: { deliverable: '项目进度', delayDays, evidenceStatus: impactEvidence },
      trigger: `任务 ${t['_id']} 计划完成日 ${t['计划完成日期']} 已过期，当前逾期 ${daysOverdue} 天`,
      owner: t['责任人'] || null,
      deadline: null,
      countermeasures: hasOwner
        ? `向 ${t['责任人']} 催办，明确启动时间和交付要求`
        : '需立即指派责任人；建议从同模块已有责任人的任务中选派',
      status: '识别',
      relatedTasks: [t._id],
      relatedDecisions: [],
      sourceTaskId: t._id,
      sourceRule: 'OVERDUE_TASK',
      sourceKey,
      reviewStatus: '待人工确认',
      evidenceRefs: [`task-pool:${t._id}`],
      createdAt: isoDate(),
      updatedAt: isoDate(),
      closedAt: null,
      closureEvidenceRefs: [],
    });
    sourceKeys.add(sourceKey);
    stats.generated++;
  }
  return { drafts, stats };
}

module.exports = { computeMetrics, loadJson, loadText, BASE_PATH, isoDate, generateRiskFromTasks };
