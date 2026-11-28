#!/usr/bin/env node
/**
 * project-control-agent.js
 * Generates a Project Control Card (六段式) based on live worklog/task-pool/decision-pool.
 * Follows three-stage write protocol: draft -> user confirmation -> write.
 * Respects input-tiering and object-boundary rules from PCA spec.
 */

const fs = require('fs');
const path = require('path');

// Use absolute base from the environment (we know the workspace)
const BASE_PATH = 'D:/AI_WAREHOUSE';
// 共享指标引擎（Stage 2.1/2.2/3 计算逻辑唯一真源，避免与 dashboard.js 各写一套）
const { computeMetrics, generateRiskFromTasks } = require(path.join(__dirname, 'pca-metrics.js'));
// ---------- Config ----------
// PROJECT 从 CLI 参数读取，支持多项目复用：
//   node project-control-agent.js 三厂小簧sMES
//   node project-control-agent.js 一厂大簧sMES
const PROJECT = process.argv[2] || '三厂小簧sMES';
const CONFIG_PATH = path.join(BASE_PATH, '.claude', 'skills', 'project-control-agent', 'scripts', 'project-config.json');
const WORKLOG_DIR = path.join(BASE_PATH, 'agent', 'mes-report-agent', 'data', 'worklog');
const TASK_FILE = path.join(WORKLOG_DIR, 'task-pool.json');
const DECISION_FILE = path.join(WORKLOG_DIR, 'decision-pool.json');
const LOGS_DIR = path.join(WORKLOG_DIR, 'logs');
const KNOWLEDGE_DIR = path.join(BASE_PATH, 'delivery', 'projects', 'hw-spring-mes', 'knowledge');
// cardPath 写盘路径由 project-config.json 的 cfg.cardPath 决定，此处不硬编码
const TMP_DRAFT_DIR = path.join(BASE_PATH, 'tmp', 'pca_draft');
const PANDOC_PATH = '/c/Users/Administrator/AppData/Local/Pandoc/pandoc';

// ---------- Helpers ----------
const { assertSafeWrite } = require(path.join(__dirname, 'pca-guard.js'));
function loadJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`无法读取文件 ${file}: ${e.message}`); }
}
function saveJson(file, data) {
  assertSafeWrite(file, 'saveJson', '受控台账写入');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
function loadText(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { throw new Error(`无法读取文件 ${file}: ${e.message}`); }
}
function saveText(file, data) {
  assertSafeWrite(file, 'saveText', '草稿/产出写入');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data, 'utf8');
}
function ensureDir(dir) { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); }
function isoDate() { const d=new Date(); return d.toISOString().slice(0,10); }
function loadAllLogs() {
  // 读取全部月度日志文件并按记录日期过滤/合并（月度文件名 = YYYY-MM，非 YYYY-MM-01）
  // 同时返回最新月度文件名，供 generateCard 取当月日志
  if (!fs.existsSync(LOGS_DIR)) return { logs: [], latest: undefined };
  const files = fs.readdirSync(LOGS_DIR).filter(f=>/^\d{4}-\d{2}\.json$/.test(f)).sort();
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
function readConfig() {
  return loadJson(CONFIG_PATH)[PROJECT] || {};
}

// ---------- Core Generation ----------
function generateCard() {
  const cfg = readConfig();
  const { logs: allLogs, latest } = loadAllLogs();
  // 当月日志（最新月度文件）用于进度结论；全量日志用于统计
  const logs = latest ? (loadJson(path.join(LOGS_DIR, latest + '.json')) || []) : [];
  const tasks = loadJson(TASK_FILE) || [];
  const decisions = loadJson(DECISION_FILE) || [];
  // ---- Determine latest data cutoff ----
  const logDates = allLogs.map(l=>l['记录日期']).filter(Boolean).sort();
  const taskDates = tasks.map(t=>t['发现日期']).filter(Boolean).sort();
  const decisionDates = decisions.map(d=>d['数据截止时间']).filter(Boolean).sort();
  const allDates = [...logDates, ...taskDates, ...decisionDates].filter(Boolean);
  const dataCutoff = allDates.length ? allDates.sort().pop() : isoDate();
  // ---- Build sections ----
  // 轨迹文件路径（Stage 2.1/2.2 需在 IIFE 内提前使用，故此处定义）
  const trackFile = cfg.trackFile ? path.join(BASE_PATH, cfg.trackFile) : null;
  // 1. 版本与数据一致性说明
  // 动态标题：从 cfg.cardTitle 读（若未配置，用 PROJECT 名兜底）
  const cardTitle = cfg.cardTitle || `${PROJECT} 项目管控卡`;
  // 规则与参数治理状态声明（读 cfg，不依赖 M；未批准的规则/无来源的参数在本卡中只作试算）
  const gov = [];
  gov.push(`- 设备总量 totalDevices：${cfg.totalDevices != null ? `${cfg.totalDevices} 台（证据：${cfg.totalDevicesEvidence || '未注明'}；来源：${cfg.totalDevicesSource || '未注明'}）` : '未配置（依赖它的指标不计算）'}`);
  gov.push(`- 风险分级规则：${cfg.riskRules?.status === 'approved' ? '已批准' : '未经批准 → 本卡风险等级仅为试算'}`);
  gov.push(`- 逾期升级规则：${cfg.escalationRules?.status === 'approved' ? `已批准（升级对象：${cfg.escalationRules.escalateTo}）` : '未经批准 → 本卡升级提示仅为试算观察，不构成正式升级动作'}`);
  const pld = cfg.predictLeadDays || {};
  const pldMissing = ['ioLeadDays','contractSignDays','debugLeadDays','acceptDays'].filter(k => !pld[k] || pld[k].value == null || !pld[k].source || !pld[k].evidence);
  gov.push(`- 预测工期参数：${pldMissing.length === 0 ? '已配置（见各参数 source/evidence）' : `缺失或缺来源（${pldMissing.length} 项）→ 不输出正式预测日期`}`);
  const versionBlock = [
    `# ${cardTitle}`,
    '',
    '## 版本与数据一致性说明',
    `- 材料生成时间：${new Date().toLocaleString('zh-CN', {year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}`,
    `- 数据截止时间：${dataCutoff}`,
    `- 数据来源：工作日志(${logs.length} 条)、任务池(${tasks.length} 条)、决策池(${decisions.length} 条)`,
    '',
    '### 规则与参数治理状态',
    ...gov.map(g => `  ${g}`),
    '',
    '> 注：数据截止时间距今超过2个自然日，所有进度结论均标注「截至数据截止时间的状态」，避免使用过期数据生成看似精确的偏差预测。',
    ''
  ].join('\n');

  // 2. 目标章程 (goal block)
  const goalBlock = [
    '## ① 目标章程',
    `**目标**：${cfg.goal || '（待配置）'}`,
    `**截止日**：${cfg.deadline || '（待配置）'}`,
    `**验收口径**：${cfg.acceptance || '（待配置）'}`,
    `**目标负责人**：${cfg.goalOwner || '（待配置）'}`,
    `**汇报对象**：${cfg.reportTo || '（待配置）'}`,
    '',
    `**倒计时**：${cfg.deadline ? Math.ceil((new Date(cfg.deadline) - new Date(dataCutoff))/(1000*60*60*24)) + ' 天（基于数据截止时间' + dataCutoff + '至目标截止日' + cfg.deadline + '）' : '（待配置 deadline，暂不计算）'}`,
    ''
  ].join('\n');

  // 3. 任务分解 WBS (simplified: list of open tasks with target in coming month)
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth()+1, 0);
  const octTasks = tasks.filter(t=> {
    const dp = t['发现日期'];
    const cp = t['计划完成日期'];
    return dp && cp && new Date(dp) <= endOfMonth && new Date(cp) >= startOfMonth && t['对应项目']===PROJECT && t['任务状态']!=='已闭环';
  }).map(t=> {
    return {
      编号: t['_id']?.slice(-6) || '??',
      任务描述: t['归集标题'],
      责任人: t['责任人'] || '(待定)',
      计划完成日: t['计划完成日期'],
      前置依赖: t['前置依赖'] || '-',
      状态: t['任务状态'],
      最新进展: t['卡点&问题描述']?.split('\n')[0] || ''
    };
  });
  const wbsRows = octTasks.map(r=> `| ${r.编号} | ${r.任务描述} | ${r.责任人} | ${r.计划完成日} | ${r.前置依赖} | ${r.状态} | ${r.最新进展} |`).join('\n');
  const wbsBlock = [
    '## ② 任务分解（WBS）',
    '| 编号 | 任务描述 | 责任人 | 计划完成日 | 前置依赖 | 状态 | 最新进展 |',
    '|------|----------|--------|------------|----------|------|----------|',
    wbsRows || '| — | 暂无符合条件的任务 | — | — | — | — | — |',
    '',
    '> 状态说明：`进行中`、`未开始`、`已完成`、`阻塞`、`待决策`（可在 worklog-schema.js 中补充）',
    '> 前置依赖：待规格落地后补齐（阶段1任务）。',
    ''
  ].join('\n');

  // 7. 里程碑与缺口分析（Stage 2.1）
  // 7.1 数据准备 —— 指标由共享引擎 computeMetrics 计算（唯一真源）
  const M = computeMetrics(PROJECT, cfg);
  const { projTasks, deadline, today, daysToDeadline, totalTasks, doneTasks, doneCount,
    overdueTasks, overdueP1, overdueP2, overdueNoOwner, milestoneTask, expectedProgress,
    progressGap, riskLevel, riskLevelNote, riskRuleStatus, riskRules, criticalBlockers,
    predictReady, predictStatus, leadValues, trialCount, escalationRules,
    riskDrafts, riskDraftStats } = M;
  // 7.2 构建输出
  const milestoneSection = [
    '## ⑦ 里程碑与缺口分析（Stage 2.1）',
    `> 截止日期：**${cfg.deadline || '（未配置）'}** ｜ 剩余天数：**${daysToDeadline} 天** ｜ 数据截止时间：${dataCutoff}`,
    '',
    '### 进度态势',
    `| 指标 | 数值 | 判定 |`,
    `|------|------|------|`,
    `| 目标截止日 | ${cfg.deadline || '—'} | — |`,
    `| 剩余天数 | **${daysToDeadline} 天** | ${daysToDeadline <= 7 ? '⚠️ 紧急' : daysToDeadline <= 14 ? '🟡 需关注' : '🟢 正常'} |`,
    `| 已闭环任务 | ${doneCount} / ${totalTasks} | ${Math.round(doneCount / totalTasks * 100)}% |`,
    `| 预估完成率 | ${expectedProgress}% | 目标 100%，缺口 ${progressGap}% |`,
    `| 风险等级 | **${riskLevel}** | ${M.riskRuleStatus === 'unapproved' ? '（试算：风险分级规则未经批准）' : riskLevel === '不可达' ? `逾期 P1 ≥ ${M.riskRules?.criticalP1Count ?? 3} 且 ≤${M.riskRules?.criticalDays ?? 7} 天` : riskLevel === '高风险' ? `逾期 P1 ≥ 1 且 ≤${M.riskRules?.atRiskDays ?? 14} 天` : '当前可控，需持续追踪'} |`,
    '',
  ];
  if (milestoneTask) {
    milestoneSection.push(
      `### 最新里程碑`,
      `| 任务 | 编号 | 实际完成日 | 优先级 | 责任人 |`,
      `|------|------|-----------|--------|--------|`,
      `| ${milestoneTask['归集标题']} | ${milestoneTask['_id']} | ${milestoneTask['实际闭环日期'] || '—'} | ${milestoneTask['优先级'] || '—'} | ${milestoneTask['责任人'] || '（待定）'} |`,
      `> 判定：此为当前项目最新完成节点。后续里程碑需在截止前完成剩余 ${totalTasks - doneCount} 项任务。`,
      ''
    );
  } else {
    milestoneSection.push(
      '> ⚠️ 当前无已完成任务，项目尚未进入可确认的里程碑节点。',
      ''
    );
  }

  // 缺口分析
  const gapRows = [
    `| 类别 | 数量 | 说明 |`,
    `|------|------|------|`,
    `| 全部逾期任务 | **${overdueTasks.length} 条** | 计划完成日 < ${today.toISOString().slice(0,10)} 且未闭环 |`,
    `| 逾期 P1 任务 | **${overdueP1.length} 条** | 高优先级，直接影响交付 |`,
    `| 逾期 P2 任务 | **${overdueP2.length} 条** | 中优先级，需关注 |`,
    `| 逾期且无责任人 | **${overdueNoOwner.length} 条** | 责任缺失，无法追踪 |`,
    `| 剩余未完成任务 | **${totalTasks - doneCount} 条** | 含进行中/待启动 |`,
  ];
  milestoneSection.push(
    '### 缺口分析',
    ...gapRows,
    ''
  );

  // 关键阻塞
  if (criticalBlockers.length > 0) {
    milestoneSection.push(
      '### 关键阻塞（逾期 P1/P2 + 无责任人）',
      '| 编号 | 任务描述 | 优先级 | 计划完成日 | 卡点描述 |',
      '|------|---------|--------|-----------|---------|',
      ...criticalBlockers.map(t =>
        `| ${t['_id']} | ${t['归集标题']} | ${t['优先级'] || '—'} | ${t['计划完成日'] || '—'} | ${(t['卡点&问题描述'] || '无').split('\\n')[0]} |`
      ),
      '',
      '> ⚠️ 以上阻塞点均无明确责任人，需立即指定负责人并设定补全截止日期。',
      ''
    );
  }

  // 结论与建议（硬编码 10/30 替换为动态 deadline 显示）
  const deadlineStr = cfg.deadline ? String(cfg.deadline).slice(5) : ' ｢目标日（未配置）」';
  const conclusionLines = [];
  if (daysToDeadline <= 7 && overdueP1.length > 0) {
    conclusionLines.push(`**结论：${deadlineStr} 交付目标高风险。** ${overdueP1.length} 项 P1 逾期，${daysToDeadline} 天内完成概率极低。建议管理层介入协调资源，启动应急方案。`);
  } else if (daysToDeadline <= 14 && overdueP1.length > 0) {
    conclusionLines.push(`**结论：交付目标需关注。** ${overdueP1.length} 项 P1 逾期，${daysToDeadline} 天内推进压力大。建议加速关键路径任务，协调厂商资源。`);
  } else if (overdueNoOwner.length > 0) {
    conclusionLines.push(`**结论：责任缺失是主要瓶颈。** ${overdueNoOwner.length} 条逾期任务无责任人，需立即指派。进度本身尚可，但责任不清将导致失控。`);
  } else {
    conclusionLines.push(`**结论：当前进度 ${progressGap <= 15 ? '符合预期' : '存在缺口'}，${daysToDeadline} 天内剩余 ${totalTasks - doneCount} 项任务待推进。重点关注逾期任务的责任指派与闭环。`);
  }
  milestoneSection.push(
    '### 结论与建议',
    ...conclusionLines,
    '',
    '> 本段由 Stage 2.1 规则引擎自动计算，非人工判断。',
    ''
  );
  const milestoneBlock = milestoneSection.join('\n');

  // 决策按项目过滤（Stage 2.2/2.3/④⑤⑥ 均需使用）
  const projDecisions = M.projDecisions;

  // ========== Stage 2.2: 预测引擎（指标取自 M） ==========
  const stage22Section = (() => {
    const { deviceData, totalDevices, completedDevices, decisionStatus, decisionDeadline,
      baseContractSign, baseDeliveryDate, baseCompletionDate, baseReachable,
      optContractSign, optDeliveryDate, optCompletionDate, optReachable,
      conContractSign, conDeliveryDate, conCompletionDate, conReachable,
      bestDateStr, daysFromTodayToBest, ioLeadDays, debugLeadDays, acceptDays } = M;

    const predictionLimitations = [];
    if (!deviceData.completed) predictionLimitations.push('⚠️ 设备级数据来自轨迹文件，若文件缺失则回退任务数估算');
    if (!deviceData.overdueDays) predictionLimitations.push('⚠️ 逾期天数未从轨迹文件读取');
    if (decisionStatus === '待决') predictionLimitations.push('⚠️ 预测基于待决决策，实际结果取决于决策内容');
    if (decisionStatus === '无') predictionLimitations.push('⚠️ 无决策数据，预测基于默认假设');
    if (!M.predictReady) predictionLimitations.push('⚠️ 工期变量（ioLeadDays/contractSignDays/debugLeadDays/acceptDays）缺来源，正式预测不可计算');
    if (M.predictStatus === 'trial') predictionLimitations.push('⚠️ 预测参数证据等级为 trial，预测结果仅供试算，不作为正式结论');
    const hasLimitations = predictionLimitations.length > 0;

    const recoverySuggestions = [];
    if (decisionStatus === '待决' && decisionDeadline) {
      const daysToDecision = Math.ceil((new Date(decisionDeadline) - today) / (1000 * 60 * 60 * 24));
      if (daysToDecision <= 3) {
        recoverySuggestions.push(`🔴 **紧急**：决策窗口仅剩 ${daysToDecision} 天，必须立即推动总监审批，否则整条供应链延后。`);
      } else if (daysToDecision <= 7) {
        recoverySuggestions.push(`🟡 **关注**：决策窗口 ${daysToDecision} 天，建议提前与决策人沟通方案A优势，确保按时签批。`);
      } else {
        recoverySuggestions.push(`🟢 决策窗口充裕（${daysToDeadline} 天），但仍建议尽快推进以避免后续连锁延误。`);
      }
    }
    if (!doneTasks.some(t => t['责任人'])) {
      recoverySuggestions.push('⚠️ 已闭环任务均无责任人，建议复盘近期完成项目并补录责任人，便于后续追溯。');
    }
    recoverySuggestions.push('💡 建议将益图合同签署与IO采购合并为同一审批流，减少等待时间。');

    // 治理硬规则：工期变量缺来源时，本节阻断正式预测，不生成日期
    if (!M.predictReady) {
      return [
        '## ⑧ 预测引擎（Stage 2.2）',
        '> **暂无法计算正式预测日期**',
        '',
        '预测依赖四个工期参数（IO到货 / 合同签署 / 安装调试 / 业务验收），当前均无来源与确认记录。',
        '按「来源不明的数值不进入正式计算」治理规则，本节不输出任何预测日期。',
        '',
        '### 待补参数（补齐后即可出预测）',
        '| 参数 | 说明 | 需要提供 |',
        '|------|------|---------|',
        '| ioLeadDays | 合同签订 → IO 到货天数 | 采购/厂商书面确认的到货周期 |',
        '| contractSignDays | 决策批准 → 合同签署天数 | 历史签批用时或管理层承诺 |',
        '| debugLeadDays | IO 到货 → 调试完成天数 | 厂商调试方案（分批并行口径） |',
        '| acceptDays | 调试完成 → 验收通过天数 | 验收流程用时 |',
        '',
        '> 补齐方式：写入 `project-config.json` 对应任务的 `predictLeadDays` 字段，每个参数须附 `value` / `source` / `evidence`。',
        '',
      ].join('\n');
    }

    const lines = [
      '## ⑧ 预测引擎（Stage 2.2）',
      `> 数据截止时间：${dataCutoff} ｜ 预测基于当前设备状态与决策状态推导 ｜ \` 预测状态：${M.predictStatus === 'approved' ? '参数已核实' : '试算（参数证据待核实）'}\``,
      '',
    ];
    lines.push(
      '### 情景分析（基于决策状态）',
      '| 情景 | 合同签批 | IO到货 | 调试完成 | 业务验收 | 能否按期完成 | 前提条件 |',
      '|------|---------|--------|---------|---------|--------------|---------|',
    );
    const formatDate = d => d instanceof Date && !isNaN(d) ? d.toISOString().slice(0, 10) : '—';
    const reachable = (r) => r == null ? '—' : r ? '✅ 可达' : '❌ 不可达';
    lines.push(
      `| 基准（推荐方案A） | ${formatDate(baseContractSign)} | ${formatDate(baseDeliveryDate)} | ${formatDate(new Date(baseDeliveryDate.getTime() + debugLeadDays*86400000))} | ${formatDate(baseCompletionDate)} | ${reachable(baseReachable)} | 合同约定的到货与调试周期 |`,
      `| 乐观（加速执行） | ${formatDate(optContractSign)} | ${formatDate(optDeliveryDate)} | ${formatDate(new Date(optDeliveryDate.getTime() + (debugLeadDays-4)*86400000))} | ${formatDate(optCompletionDate)} | ${reachable(optReachable)} | 合同速签+IO加急+调试并行 |`,
      `| 保守（延迟执行） | ${formatDate(conContractSign)} | ${formatDate(conDeliveryDate)} | ${formatDate(new Date(conDeliveryDate.getTime() + (debugLeadDays+7)*86400000))} | ${formatDate(conCompletionDate)} | ${reachable(conReachable)} | 合同延迟+IO正常+调试延期 |`,
      '',
    );
    lines.push(
      '### 预测结论',
      `| 指标 | 数值 | 说明 |`,
      `|------|------|------|`,
      `| 最可能完成日期 | **${bestDateStr || '—'}** | ${daysFromTodayToBest != null ? daysFromTodayToBest + ' 天后' : '—'}（基准情景） |`,
      `| 目标日可达？ | **${reachable(baseReachable)}** | 基准情景：合同签批后 ${ioLeadDays} 天到货 + ${debugLeadDays} 天调试 + ${acceptDays} 天验收 |`,
      `| 乐观情景最早 | ${formatDate(optCompletionDate)} | 需决策加速+IO加急+调试并行 |`,
      `| 保守情景最晚 | ${formatDate(conCompletionDate)} | 合同延迟+调试延期 |`,
      '',
    );
    const decisionDaysNote = decisionDeadline
      ? `（距今天 ${Math.ceil((new Date(decisionDeadline) - today) / (1000 * 60 * 60 * 24))} 天）`
      : '';
    const decisionStatusText = decisionStatus === '待决'
      ? `待决，决策截止 ${decisionDeadline}${decisionDaysNote}`
      : decisionStatus === '已批准'
        ? '已批准，按方案执行'
        : '无决策数据，使用默认假设';
    lines.push(
      '### 预测前提条件',
      `1. **决策状态**：${decisionStatusText} |`,
      `2. **合同签署**：益图合同需方签署（供方已盖章，合同已具备签署条件） |`,
      `3. **IO采购**：47台IO采集确认，申购下单后 ${ioLeadDays} 天到货 |`,
      `4. **安装调试**：厂商进场调试，${debugLeadDays} 天/批次，可并行 |`,
      `5. **业务验收**：数据写入sMES后抽样检验，${acceptDays} 天 |`,
      '',
    );
    if (hasLimitations) {
      lines.push('### ⚠️ 预测限制（以下条件不满足时预测失效）', ...predictionLimitations, '');
    }
    lines.push('### 💡 恢复计划草案（若基准情景不可达）', ...recoverySuggestions.slice(0, 3), '');
    lines.push('> **声明**：本预测基于当前决策状态与设备数据自动推导，非承诺日期。实际完成日期取决于决策审批结果、采购到货周期、厂商调试效率。预测限制条件见上表。', '');
    return lines.join('\n');
  })();

  // ========== Stage 3: 风险-决策-行动闭环校验（指标取自 M） ==========
  const stage3Section = (() => {
    const checks = M.checks.map(c => {
      if (c.level === 'escalation') return c.text.replace(/：P1逾期/, ' **升级**') && `🔴 **升级** ${c.text}`;
      return c.text;
    });
    // 重新按 level 组装（保持原语义）
    const checksText = [];
    M.checks.forEach(c => {
      if (c.level === 'escalation') checksText.push(c.text.includes('>' + M.escalationRules?.escalateDays) ? `🔴 ${c.text}` : `🟠 ${c.text}`);
      else if (c.level === 'error') checksText.push(`❌ **${c.text}**`);
      else if (c.level === 'trial') checksText.push(`🟡 ${c.text}`);
      else checksText.push(`⚠️ **${c.text}**`);
    });
    const summaryLines = [];
    if (M.errorCount > 0) summaryLines.push(`**数据一致性问题：${M.errorCount} 项** — 必须修复后方可正式汇报`);
    if (M.warnCount > 0) summaryLines.push(`**待补全项：${M.warnCount} 项** — 建议补充责任人/日期/标准后再次生成`);
    if (M.escalationCount > 0) summaryLines.push(`**逾期升级：${M.escalationCount} 项** — 需立即处理`);
    if (M.trialCount > 0) summaryLines.push(`**试算观察：${M.trialCount} 项** — 升级规则未经批准，仅观察不执行`);
    if (checksText.length === 0) summaryLines.push('✅ 所有数据一致性检查通过，报告可用于正式汇报。');
    const lines = ['## ⑩ 风险-决策-行动闭环校验（Stage 3）', '', ...summaryLines, ''];
    if (checksText.length > 0) lines.push('### 详细检查结果', ...checksText, '');
    if (M.riskDraftStats?.generated > 0) {
      lines.push('', '### 🆕 逾期任务自动识别草稿（需人工确认后方可入档）', `*本次生成 ${M.riskDraftStats.generated} 条，跳过重复 ${M.riskDraftStats.skippedDuplicate} 条*`);
      lines.push('| 类型 | 任务 ID | 逾期天数 | 责任人 | 卡点描述 | 判定依据 |', '|------|---------|----------|--------|----------|----------|');
      M.riskDrafts.forEach(d => {
        lines.push(`| ${d.type} | ${d.sourceTaskId} | ${d.impact.delayDays} 天 | ${d.owner || '（未指定）'} | ${d.reason.slice(0, 40)}${d.reason.length > 40 ? '…' : ''} | ${d.impact.evidenceStatus} |`);
      });
    }
    lines.push('> 本段由 Stage 3 规则引擎自动校验，发现问题可直接用于会议提问。', '');
    return lines.join('\n');
  })();
  let trackBlock = '';
  if (trackFile && fs.existsSync(trackFile)) {
    const trackTxt = loadText(trackFile);
    const tableIdx = trackTxt.indexOf('## 📊');
    const tablePart = tableIdx >= 0 ? trackTxt.slice(tableIdx) : trackTxt;
    trackBlock = [
      '## ③ 追踪轨迹（时间序列表，每次加一列）',
      `> 数据来源：${trackFile.split('/').pop()}`,
      '',
      tablePart.trim(),
      ''
    ].join('\n');
  } else {
    trackBlock = '## ③ 追踪轨迹（时间序列表，每次加一列）\n\n> 数据来源：未找到轨迹文件。\n\n';
  }

  // 5. 风险登记册（C4：RiskIssue 独立台账，type 三分：风险/问题/阻塞）
  const riskBlock = [
    '## ④ 风险登记册（RiskIssue 独立台账，type 三分：风险/问题/阻塞）',
    '| 风险 ID | 类型 | 描述 | 触发条件 | 影响（对目标） | 等级 | 应对措施 | 责任人 | 截止日 | 状态 | 关联决策 |',
    '|---------|------|------|----------|----------------|------|----------|--------|--------|------|----------|'
  ];
  const riskItems = M.riskIssues.concat(M.riskProblems, M.riskBlocks);
  if (riskItems.length === 0) {
    riskBlock.push('| — | — | 当前无登记的风险/问题/阻塞项 | — | — | — | — | — | — | — |');
  } else {
    riskItems.forEach(r => {
      const impact = r['impact'] ? (r['impact'].deliverable || r['impact'].notes || JSON.stringify(r['impact'])) : '未定义';
      riskBlock.push(`| ${r['_id']} | ${r['type']} | ${r['title']||''} | ${r['triggerCondition']||'—'} | ${impact} | ${r['level']||'—'} | ${r['countermeasures']||'—'} | ${r['owner']||'未指定'} | ${r['deadline']||'—'} | ${r['status']||'—'} | ${(r['relatedDecisions']||[]).join('、')||'—'} |`);
    });
  }
  // riskBlock 保持数组，不 push 空行

  // 6. 决策请求单（从决策池动态读所有待决决策，不再硬编码）
  const pendingDecisions = projDecisions.filter(d => d['状态'] === '待决');
  const decisionSection = pendingDecisions.length === 0
    ? '> 当前无待决策事项。'
    : pendingDecisions.map(d => {
        const factLevel = d['事实等级'] || '未标注';
        const decPerson = d['决策人'] || '（待定）';
        const latestDate = d['最晚决策日期'] || '（未设）';
        const decResult = d['决策结果'];
        const options = (d['备选方案'] || []).map(opt =>
          `| ${opt['方案']} | ${opt['描述']} | ${opt['成本']} | ${opt['工期']} | ${opt['主要风险']} | ${opt['不决策的代价']} | ${d['推荐意见'] || ''} |`
        ).join('\n');
        return `**${d['_id']}**：${d['待决事项'] || '（无描述）'}\n> 事实等级：${factLevel} | 决策人：${decPerson} | 最晚决策日期：${latestDate}${decResult ? `\n> 决策结果：${JSON.stringify(decResult)}` : ''}\n| 方案 | 描述 | 成本 | 预计工期 | 主要风险 | 不决策的代价 | 推荐及理由 |\n|------|------|------|----------|----------|--------------|------------|\n${options}`;
      }).join('\n\n---\n\n');
  const decisionBlock = [
    '## ⑤ 决策请求单（只列出目前需要总监拍板的事项）',
    decisionSection,
  ];
  // decisionBlock 保持数组，不 push 空行

  // 7. 决策落实追踪（从决策池动态读，已批准的才展示；未决/空 actions 显示占位）
  // C6 四态状态机（修订 4.4）：「状态」与「verificationStatus」是两个独立维度，
  // 不得合并。红线 TC-C6-02：仅有实际完成日而无完成证据/验证人 → 强制待验证，不得标已验证。
  const trackBlock2 = [
    '## ⑥ 决策落实追踪（待决策后自动填充）',
    '| 决策 ID | 行动 ID | 决策事项 | 决策方案 | 决策人 | 决策日期 | 执行责任人 | 承诺完成日 | 实际完成日 | 完成证据 | 验证人 | 验证状态 | 对目标的影响 |',
    '|---------|---------|----------|----------|--------|----------|------------|------------|------------|----------|--------|----------|--------------|'
  ];
  const c6Warns = []; // 红线校验记录（warn 级，不阻塞写入但必须可见）
  function resolveC6Status(a) {
    // 执行维度：由「实际完成日」是否填写驱动，脚本不从承诺日期反推
    const execStatus = a['状态'] || (a['实际完成日'] ? '已完成' : '进行中');
    // 验证维度：红线校验
    const hasEvidence = !!(a['完成证据'] && String(a['完成证据']).trim());
    const hasVerifier = !!(a['验证人'] && String(a['验证人']).trim());
    const declared = a['verificationStatus'];
    let vs;
    if (declared === '验证不通过') {
      vs = '验证不通过';
    } else if (declared === '已验证') {
      // 声称已验证但缺证据或验证人 → 强制降级并记红线
      if (!hasEvidence || !hasVerifier) {
        vs = '待验证';
        c6Warns.push(`红线降级：${a['_id'] || '（未编号行动）'} 声称 verificationStatus=已验证，但缺${!hasEvidence ? '完成证据' : ''}${(!hasEvidence && !hasVerifier) ? '与' : (!hasVerifier ? '验证人' : '')}，已强制降级为「待验证」。`);
      } else {
        vs = '已验证';
      }
    } else {
      // 未声明：有证据+验证人则已验证，否则待验证（脚本不推断"已验证"）
      vs = (hasEvidence && hasVerifier) ? '已验证' : '待验证';
    }
    return { execStatus, vs, hasEvidence, hasVerifier };
  }
  function c6Badge(vs) {
    return { '待验证': '⏳ 待验证', '已验证': '✅ 已验证', '验证不通过': '❌ 验证不通过' }[vs] || vs;
  }
  projDecisions.forEach(dec => {
    const status = dec['状态'] || '待决';
    const result = dec['决策结果'];
    const actions = Array.isArray(dec['actions']) ? dec['actions'] : [];
    if (status === '已批准' && actions.length > 0) {
      // 已批准决策，展示行动追踪（C6 两维度独立展示）
      actions.forEach(a => {
        const { execStatus, vs } = resolveC6Status(a);
        const evidenceTxt = a['完成证据'] ? String(a['完成证据']).slice(0, 50) : '（无证据）';
        const verifier = a['验证人'] || '（未指定）';
        trackBlock2.push(`| ${dec['_id']} | ${a['_id'] || '—'} | ${dec['待决事项'] || ''} | ${result?.方案 || '—'} | ${dec['决策人'] || '—'} | ${dec['决策日期'] || '—'} | ${a['责任人'] || '—'} | ${a['承诺完成日'] || '—'} | ${a['实际完成日'] || '（待填）'} | ${evidenceTxt} | ${verifier} | ${c6Badge(vs)} | ${a['对目标的影响'] || '—'} |`);
      });
    } else if (status === '已批准') {
      // 已批准但无行动记录
      trackBlock2.push(`| ${dec['_id']} | — | ${dec['待决事项'] || ''} | ${result?.方案 || '—'} | ${dec['决策人'] || '—'} | ${dec['决策日期'] || '—'} | （暂无行动记录） | — | （待填） | （无证据） | （未指定） | — | — |`);
    } else {
      // 待决/已拒绝，展示占位
      trackBlock2.push(`| ${dec['_id']} | — | ${dec['待决事项'] || ''} | （待决策） | ${dec['决策人'] || '—'} | — | （待定） | （待定） | （待填） | （无证据） | （未指定） | — | — |`);
    }
  });
  if (projDecisions.length === 0) {
    trackBlock2.push('| — | （无决策记录） | — | — | — | — | — | — | — | — | — | — |');
  }
  // 红线校验汇总（warn 级，不阻塞写入但必须可见）
  const c6WarnBlock = c6Warns.length
    ? `\n> ⚠️ **C6 红线校验（${c6Warns.length} 条 warn）**：\n${c6Warns.map(w => `> - ${w}`).join('\n')}`
    : '';
  // trackBlock2 保持数组，不 join

  // 8. C7 交付、验收与复盘（Phase 3）
  // 四个层次严格区分，不得混用：任务完成 / 交付完成 / 业务验证通过 / 项目正式关闭。
  // 项目关闭判定：四个层次全部满足才可宣布关闭；任一层次不满足即不可关闭。
  const c7Block = [
    '## ⑦ 交付、验收与复盘（C7）',
    '### 交付物清单',
    '| 交付物 ID | 描述 | 交付日期 | 交付地点 | 接受方 | 状态 |',
    '|-----------|------|----------|----------|--------|------|',
  ];
  M.deliverables.forEach(d => {
    const st = d['deliverableDate'] && d['acceptor'] ? '已交付' : (d['deliverableDate'] ? '已交付·待补接受方' : '待交付');
    c7Block.push(`| ${d['_id']} | ${d['title']||''} | ${d['deliverableDate']||'（待填）'} | ${d['location']||'—'} | ${d['acceptor']||'（待指定）'} | ${st} |`);
  });
  if (!M.deliverables.length) c7Block.push('| — | 当前无登记的交付物 | — | — | — | — |');

  c7Block.push('');
  c7Block.push('### 验证记录');
  c7Block.push('| 验证 ID | 验证标准 | 验证日期 | 验证人 | 结果 | 证据 |');
  c7Block.push('|---------|----------|----------|--------|------|------|');
  M.verifications.forEach(v => {
    c7Block.push(`| ${v['_id']} | ${v['verificationStandard']||'—'} | ${v['verificationDate']||'（待填）'} | ${v['verifier']||'（待指定）'} | ${v['result']||'待验证'} | ${(v['evidence']||[]).join('、')||'—'} |`);
  });
  if (!M.verifications.length) c7Block.push('| — | 当前无登记的验证记录 | — | — | — | — |');

  c7Block.push('');
  c7Block.push('### 遗留问题清单');
  c7Block.push('| 问题 ID | 描述 | 影响 | 责任人 | 解决计划 | 状态 |');
  c7Block.push('|---------|------|------|--------|----------|------|');
  M.legacyIssues.forEach(i => {
    c7Block.push(`| ${i['_id']} | ${i['title']||''} | ${i['impact']||'—'} | ${i['owner']||'未指定'} | ${i['resolutionPlan']||'待定'} | ${i['status']||'未解决'} |`);
  });
  if (!M.legacyIssues.length) c7Block.push('| — | 当前无遗留问题 | — | — | — | — |');

  c7Block.push('');
  c7Block.push('### 项目关闭判定（四层次，任一不满足即不可关闭）');
  c7Block.push('');
  c7Block.push(`- **层次1 · 任务完成**：${M.layer1TaskDone ? '✅ 全部任务已闭环' : `❌ 未全部闭环（${M.doneCount}/${M.totalTasks}）`}`);
  const delDone = M.deliverables.filter(d => d['deliverableDate'] && d['acceptor']).length;
  const verDone = M.verifications.filter(v => v['result'] === '已通过').length;
  c7Block.push(`- **层次2 · 交付完成**：${M.layer2Delivered ? '✅ 全部交付物已交付并移交' : `❌ 未全部完成移交（${delDone}/${M.deliverables.length}）`}`);
  c7Block.push(`- **层次3 · 业务验证通过**：${M.layer3Verified ? '✅ 全部验证已通过' : `❌ 未全部通过（${verDone}/${M.verifications.length}）`}`);
  c7Block.push(`- **层次4 · 项目正式关闭**：${M.layer4Closed ? '✅ 可宣布关闭' : '❌ 不可关闭'}`);
  c7Block.push('');
  if (M.closeBlockers.length) {
    c7Block.push(`> ⚠️ **关闭阻塞项（${M.closeBlockers.length} 项）**：`);
    M.closeBlockers.forEach(b => c7Block.push(`> - ${b}`));
  } else {
    c7Block.push('> ✅ 无关闭阻塞项，可宣布项目正式关闭。');
  }

  // ── C9：逾期根因判定与处理建议（从"展示逾期"到"判断为什么+怎么办"） ──
  const c9Block = [
    '## ⑧ 逾期任务根因分析与行动建议（C9 · 管控引擎）',
    '',
    '> 本段为主动管控判定，非简单罗列逾期清单。一级分类（cause）为可直接从字段判定的事实类别；',
    '> 二级归因（attribution）为基于字段组合的合理推断；证据状态（evidenceStatus）标注每条判定的可靠程度：',
    '> ✅ confirmed（字段直接可判） / ⚠️ inferred（合理推断） / ❓ unconfirmed（信息不足，待补充）。',
    ''
  ];
  if (M.causeSummary && Object.keys(M.causeSummary).length > 0) {
    c9Block.push('### 根因分布总览（一级分类）');
    c9Block.push('');
    c9Block.push('| 根因类别 | 数量 | 占比 |');
    c9Block.push('|----------|------|------|');
    const totalOverdue = M.overdueWithCause.length;
    Object.entries(M.causeSummary)
      .sort((a, b) => b[1] - a[1])
      .forEach(([cause, count]) => {
        const pct = totalOverdue > 0 ? Math.round(count / totalOverdue * 100) : 0;
        c9Block.push(`| ${cause} | ${count} | ${pct}% |`);
      });
    c9Block.push('');
  }
  if (M.actionableItems && M.actionableItems.length > 0) {
    c9Block.push('### 优先处理清单（按严重程度排序，前 8 项）');
    c9Block.push('');
    c9Block.push('| # | 任务 ID | 优先级 | 逾期天数 | 一级分类 | 二级归因 | 证据状态 | 责任人 | 处理建议 |');
    c9Block.push('|---|---------|--------|----------|----------|----------|----------|--------|----------|');
    M.actionableItems.forEach((item, i) => {
      const rec = item.recommendation.length > 40 ? item.recommendation.slice(0, 40) + '…' : item.recommendation;
      const esBadge = item.evidenceStatus === 'confirmed' ? '✅' : item.evidenceStatus === 'inferred' ? '⚠️' : '❓';
      c9Block.push(`| ${i + 1} | ${item._id} | ${item.priority} | ${item.daysOverdue} | ${item.cause} | ${item.attribution} | ${esBadge} ${item.evidenceStatus} | ${item.owner || '—'} | ${rec} |`);
    });
    c9Block.push('');
    c9Block.push('> **判定规则**：P1 > P2 > P3；同优先级无责任人排前面；同条件逾期天数多的排前面。');
    c9Block.push('> **证据来源**：task-pool.json 的「责任人」「任务状态」「卡点&问题描述」「计划完成日期」字段，脚本不编造信息。');
    c9Block.push('> **证据状态说明**：confirmed = 字段直接可判；inferred = 合理推断，需人工确认；unconfirmed = 信息不足，需补充后重新评估。');
  } else {
    c9Block.push('> ✅ 当前无逾期任务，无需根因分析。');
  }

  // Assemble
  // versionBlock/goalBlock/wbsBlock/trackBlock 已经是字符串（已 join）
  // riskBlock/decisionBlock/trackBlock2/c7Block/c9Block 是数组，必须先 join
  const full = [
    versionBlock,
    goalBlock,
    wbsBlock,
    trackBlock,
    milestoneBlock,
    stage22Section,
    // Stage 2.3：依赖型进度预测（基于 predecessor_ids + 关键路径，8 项行为测试通过）
    (() => {
      const dp = M.dependencyPredict;
      const dpNote = M.dependencyPredictNote;
      if (!dp) {
        return '## ⑨ 依赖型进度预测（Stage 2.3）\n> 预测引擎模块未加载，跳过。\n';
      }
      if (!dp.valid) {
        return [
          '## ⑨ 依赖型进度预测（Stage 2.3）',
          `> **⚠️ 预测不可计算：${dpNote || '依赖图校验失败'}`,
          '',
          '> 原因：检测到循环依赖，关键路径及依赖型预测已阻止输出。',
        ].join('\n');
      }
      const cp = dp.criticalPath;
      const sc = dp.scenarios;
      const dq = dp.dataQuality;
      const lines = [
        '## ⑨ 依赖型进度预测（Stage 2.3）',
        `> 数据截止时间：${M.dataCutoff} ｜ 置信度：**${dq.confidence}** ｜ 数据缺陷：${dq.defects.length} 条`,
        '',
      ];
      // 数据质量摘要
      if (dq.defects.length > 0) {
        lines.push('### 📋 数据质量');
        for (const d of dq.defects) lines.push(`- ${d}`);
        lines.push('');
      }
      // 关键路径
      if (cp && cp.critical) {
        lines.push('### 🔗 关键路径');
        lines.push(`**项目最早完成日：${cp.projectFinishDate}（${cp.projectFinishDaysFromCutoff} 天后）**`);
        lines.push(`关键任务链：${cp.critical.join(' → ')}`);
        if (cp.partialScope) {
          lines.push('', '> ⚠️ 关键路径仅覆盖部分任务：');
          if (cp.partialScope.unconfirmed.length > 0)
            lines.push(`- ${cp.partialScope.unconfirmed.length} 条任务依赖未确认：${cp.partialScope.unconfirmed.join('、')}`);
          if (cp.partialScope.invalidRefs)
            for (const ir of cp.partialScope.invalidRefs)
              lines.push(`- 任务 ${ir.id} 引用了不存在的 ID：${ir.badRefs.join('、')}`);
        }
        lines.push('');
      } else {
        lines.push('### 🔗 关键路径');
        lines.push(`> ${cp?.note || '无可确认依赖关系，关键路径不可计算'}`);
        lines.push('');
      }
      // 三情景
      if (sc && sc.baseDate) {
        lines.push('### 📊 三情景预测');
        lines.push('| 情景 | 预测完成日 | 距截止日 | 假设 |');
        lines.push('|------|-----------|---------|------|');
        for (const [key, s] of Object.entries(sc.scenarios)) {
          const label = {optimistic:'乐观（0.7×）', mostLikely:'最可能（1.0×）', pessimistic:'悲观（1.5×）'}[key] || key;
          lines.push(`| ${label} | **${s.date}** | ${sc.confidence === 'low' ? '（置信度低）' : (s.assumption ? '' : '—')} | ${s.assumption || '—'} |`);
        }
        if (sc.reachable !== null) {
          lines.push('', `**目标可达性**：${sc.reachable ? '✅ 乐观情景可达' : '❌ 所有情景均不可达'}（截止日：${M.deadline.toISOString().slice(0,10)}）`);
        }
        lines.push('');
      } else if (sc) {
        lines.push('### 📊 三情景预测');
        lines.push('> ⚠️ 基线缺失或依赖未确认，不输出确定性预测日期。数据缺陷见上表。');
        lines.push('');
      }
      // 延期传导
      if (dp.delayPropagation && dp.delayPropagation.propagatedDelays.length > 0) {
        lines.push('### ⏰ 逾期传导');
        for (const d of dp.delayPropagation.propagatedDelays) {
          lines.push(`- **${d.taskId}** 逾期 ${d.delayDays} 天 → 影响 ${d.affects.join('、')}`);
        }
        lines.push(`> ${dp.delayPropagation.note}`);
        lines.push('');
      }
      return lines.join('\n');
    })(),
    stage3Section,
    riskBlock.join('\n'),
    decisionBlock.join('\n'),
    trackBlock2.join('\n') + c6WarnBlock,
    c7Block.join('\n'),
    c9Block.join('\n'),
    '*数据截止'+dataCutoff+'；以上为项目管控卡自动生成草稿，请审阅后确认。*'
  ].join('\n\n');

  return {full, dataCutoff, cfg};
}

// ---------- Main ----------
(async () => {
  try {
    ensureDir(TMP_DRAFT_DIR);
    const {full, dataCutoff, cfg: genCfg} = generateCard();
    const projName = genCfg?.projectName || PROJECT.replace(/sMES$/,'').trim();
    const draftFile = path.join(TMP_DRAFT_DIR, `${projName}项目管控卡_草稿_${dataCutoff}.md`);
    saveText(draftFile, full);
    console.log(`草稿已生成：${draftFile}`);
    console.log('---草稿内容开始---');
    console.log(full);
    console.log('---草稿内容结束---');
    console.log('请审阅以上草稿。如果内容无误，请回复 “确认”。如需修改，请提出具体修改意见。');
    // We do NOT auto-write; wait for user confirmation in next turn.
  } catch (err) {
    console.error('错误:', err.message);
    process.exit(1);
  }
})();