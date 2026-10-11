const fs = require('fs');
const path = require('path');

const analysisPath = path.join(__dirname, 'analysis.json');
const outDir = path.join(__dirname, '../../delivery/projects/hw-spring-mes/ops-knowledge');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

console.log('Reading analysis.json...');
const raw = fs.readFileSync(analysisPath, 'utf8');
const analysis = JSON.parse(raw);
console.log(`Loaded ${analysis.total_event_count} events, ${analysis.clusters.length} clusters.`);

const clusters = analysis.clusters;

// Helper to extract MO and SID from evidence or members
function extractBusinessIds(cluster) {
  const moSet = new Set();
  const sidSet = new Set();
  // Prefer members for accuracy
  for (const m of cluster.members) {
    // We don't have full message in member; we can use key_evidence or we could re-extract from original logs but skip for now.
    // We'll use key_evidence and maybe message if available in cluster (not stored). We'll skip for simplicity.
    // Instead we can compute from analysis.by_pattern? Not per cluster.
    // For now we leave empty; we can compute distinct counts from analysis statistics (global). Not per cluster.
  }
  // Fallback: use global distinct counts (not per cluster). We'll compute later.
  return { mo: moSet.size, sid: sidSet.size };
}

// For each error pattern, we'll generate a card
const patternCards = [
  {
    id: 'ESB_RESTFUL_EMPTY',
    name: 'ESB/ERP 接口配置疑似缺失',
    description: '日志中大量出现 RESTful URL 1/2/3 为空，或伴随查询 tblsyserpsetting A where EAI_TYPE=1 的 SQL。',
    validationAction: '连库查询 tblsyserpsetting 表，确认 EAI_TYPE=1 的三个 URL 字段是否为空或默认值。若为空，需进一步确认哪些功能依赖此配置（如流程卡查询、出站确认）。',
    impactArea: '待连库确认哪些功能依赖 ESB 配置（如流程卡查询、出站确认、物料领料等）。'
  },
  {
    id: 'LOAD_LOT_INFO_FAIL',
    name: '工单批次信息查询异常(prod)',
    description: '日志出现 [plot_info_get.plot_info_get_utility.load_lot_info]prod:N，表示查询工单批次信息返回异常或空结果。',
    validationAction: '检查调用上下文与对应工单是否存在，是否为临时网络抖动或真数据缺失。可查询工单表是否存在对应批次。',
    impactArea: '可能导致工单信息无法展示、报工时提示“无批次”。'
  },
  {
    id: 'SUBOP_INFO_MISSING',
    name: '子作业/作业站基础资料查询异常',
    description: '日志出现 sub_op_info_get 相关错误，提示找不到子作业相关资料。',
    validationAction: '核对对应作业站与工单（MO 号）是否有子作业定义、绑定关系或查询路径是否正确。',
    impactArea: '可能导致子作业报工失败或流程卡阻塞。'
  },
  {
    id: 'PRIMARY_KEY_CONFLICT',
    name: '打卡主键冲突',
    description: '日志出现 PRIMARY KEY 约束冲突，重复键值为 (USERNO, SHIFTNO, WORKDATE, OPNO, SUBOPNO)。',
    validationAction: '连库查询 TBLWIPOPERATORSTATE 主键定义与冲突记录，确认是重复提交、缺少 UPSERT 判断，还是业务本就允许重复。',
    impactArea: '可能导致打卡失败、员工无法正常上下班打卡。'
  }
];

// Generate markdown cards
for (const card of patternCards) {
  const md = `# 排障卡草稿：${card.name}\n\n` +
    `> **系统**：sMES ｜ **类别**：${card.id} ｜ **生成时间**：${new Date().toISOString().slice(0,19)}\n\n` +
    `---\n\n` +
    `## 症状\n\n` +
    `${card.description}\n\n` +
    `---\n\n` +
    `## 分析判断（基于日志）\n\n` +
    `- 错误模式：${card.id}\n` +
    `- 可疑程度：中（需人工/连库验证）\n` +
    `- 影响范围：${card.impactArea}\n\n` +
    `---\n\n` +
    `## 建议动作\n\n` +
    `${card.validationAction}\n\n` +
    `---\n\n` +
    `## 根因状态\n\n` +
    `- 当前状态：UNVERIFIED（仅基于日志观测，未确认根因）\n` +
    `- 需要验证：是\n\n` +
    `---\n\n` +
    `> 注意：此卡片由日志分析 V1 自动生成，仅作为排障起点。实际根因需结合数据库查询、业务确认或现场测试方可得出。\n`;
  const outPath = path.join(outDir, `TROUBLESHOOTING_${card.id}.md`);
  fs.writeFileSync(outPath, md, 'utf8');
  console.log(`Generated ${outPath}`);
}

// Generate verification tasks CSV
const csvHeaders = [
  'cluster_id',
  'error_pattern',
  'occurrence_count',
  'observation_span_hours',
  'cluster_confidence',
  'cluster_type',
  'distinct_event_count',
  'root_cause_status',
  'first_seen',
  'last_seen',
  'evidence_file',
  'evidence_line',
  'validation_action'
];

const rows = [];
for (const c of clusters) {
  // Determine validation action based on rule_id
  let validationAction = '请参考对应排障卡进行核查';
  const rule = analysis.by_pattern.find(p => p.pattern_id === c.rule_id);
  if (rule) {
    validationAction = rule.validationAction || validationAction;
  }
  const obsHours = c.observation_span_ms !== null ? (c.observation_span_ms / 3600000).toFixed(2) : '';
  rows.push([
    c.cluster_key,
    c.rule_id || '',
    c.occurrence_count,
    obsHours,
    c.cluster_confidence,
    c.cluster_type,
    c.distinct_event_count === null ? '' : c.distinct_event_count,
    c.root_cause_status,
    c.first_seen || '',
    c.last_seen || '',
    (c.members[0] && c.members[0].source_file) || '',
    (c.members[0] && c.members[0].source_line) || '',
    validationAction
  ]);
}

const csvContent = [csvHeaders, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
const csvPath = path.join(outDir, 'verification_tasks.csv');
fs.writeFileSync(csvPath, csvContent, 'utf8');
console.log(`Exported ${rows.length} verification tasks to ${csvPath}`);

console.log('Done.');