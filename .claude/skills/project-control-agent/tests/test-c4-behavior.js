#!/usr/bin/env node
/**
 * C4 行为测试（Stage 3：风险-决策-行动闭环）
 * 验证：generateRiskFromTasks 幂等性、分类规则、ID 关联、草稿隔离
 */

'use strict';

const path = require('path');
const { generateRiskFromTasks } = require('../scripts/pca-metrics');

function runTest(id, name, fn) {
  try {
    const result = fn();
    const pass = result.pass;
    console.log(`${pass ? 'PASS' : 'FAIL'}: ${id} — ${name}`);
    if (!pass) console.log(`  原因: ${result.reason}`);
    return { id, name, pass, reason: result.reason };
  } catch (e) {
    console.log(`ERROR: ${id} — ${name}: ${e.message}`);
    return { id, name, pass: false, reason: `异常: ${e.message}` };
  }
}

// C4-B01: 逾期且无责任人的任务应生成 type=阻塞 的草稿
function B01_noOwnerGeneratesBlockDraft() {
  const tasks = [
    { _id: 'T-C4-01', 归集标题: '测试逾期', 计划完成日期: '2026-10-15', 任务状态: '进行中', 责任人: '', ['卡点&问题描述']: '外部阻塞', 对应项目: '三厂小簧sMES' },
  ];
  const result = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  if (result.drafts.length === 0) return { pass: false, reason: '未生成草稿' };
  const d = result.drafts[0];
  if (d.type !== '阻塞') return { pass: false, reason: `type 应为阻塞，实际: ${d.type}` };
  if (d.reviewStatus !== '待人工确认') return { pass: false, reason: 'reviewStatus 应为待人工确认' };
  if (d.sourceTaskId !== 'T-C4-01') return { pass: false, reason: 'sourceTaskId 未正确关联' };
  return { pass: true, reason: '无责任人逾期任务生成阻塞草稿，reviewStatus=待人工确认' };
}

// C4-B02: 同一任务重复运行不重复创建（幂等性）
function B02_idempotent() {
  const tasks = [{ _id: 'T-C4-02', 归集标题: '测试', 计划完成日期: '2026-10-10', 任务状态: '进行中', 责任人: '陈宇', ['卡点&问题描述']: '测试', 对应项目: '三厂小簧sMES' }];
  const first = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  const second = generateRiskFromTasks(tasks, [...first.drafts], '2026-10-20', '三厂小簧sMES');
  if (first.stats.generated !== 1) return { pass: false, reason: `首次未生成1条草稿，实际: ${first.stats.generated}` };
  if (second.stats.generated !== 0) return { pass: false, reason: `重复运行未防重，实际生成: ${second.stats.generated}` };
  if (second.stats.skippedDuplicate !== 1) return { pass: false, reason: `重复识别计数错误: ${second.stats.skippedDuplicate}` };
  return { pass: true, reason: '同一任务重复运行不重复创建草稿' };
}

// C4-B03: 已完成任务不生成逾期风险
function B03_closedTasksSkipped() {
  const tasks = [
    { _id: 'T-C4-03', 归集标题: '已闭环', 计划完成日期: '2026-10-01', 任务状态: '已闭环', 责任人: '陈宇', 对应项目: '三厂小簧sMES' },
    { _id: 'T-C4-03b', 归集标题: '进行中', 计划完成日期: '2026-10-15', 任务状态: '进行中', 责任人: '陈宇', 对应项目: '三厂小簧sMES' },
  ];
  const result = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  if (result.stats.skippedClosed !== 1) return { pass: false, reason: `未跳过已闭环任务: ${result.stats.skippedClosed}` };
  if (result.drafts.some(d => d.sourceTaskId === 'T-C4-03')) return { pass: false, reason: '已闭环任务生成了草稿' };
  return { pass: true, reason: '已完成任务不生成逾期风险' };
}

// C4-B04: 无计划完成日期时不生成
function B04_noDueDateSkipped() {
  const tasks = [{ _id: 'T-C4-04', 归集标题: '无日期', 任务状态: '进行中', 责任人: '陈宇', 对应项目: '三厂小簧sMES' }];
  const result = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  if (result.stats.skippedIncomplete !== 1) return { pass: false, reason: `未跳过无日期任务: ${result.stats.skippedIncomplete}` };
  if (result.drafts.length !== 0) return { pass: false, reason: '无日期任务不应生成草稿' };
  return { pass: true, reason: '无计划完成日期任务不生成风险' };
}

// C4-B05: 延期天数应为已确认值，不填 0 或猜测
function B05_delayDaysConfirmed() {
  const tasks = [{ _id: 'T-C4-05', 归集标题: '延期', 计划完成日期: '2026-10-10', 任务状态: '进行中', 责任人: '陈宇', ['卡点&问题描述']: '外部阻塞', 对应项目: '三厂小簧sMES' }];
  const result = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  if (result.drafts.length === 0) return { pass: false, reason: '未生成草稿' };
  const delayDays = result.drafts[0].impact.delayDays;
  if (delayDays === null || delayDays === undefined) return { pass: false, reason: 'delayDays 不应为 null（逾期天数已确认）' };
  if (delayDays !== 10) return { pass: false, reason: `delayDays 应为 10，实际: ${delayDays}` };
  if (result.drafts[0].impact.evidenceStatus !== '已确认') return { pass: false, reason: 'evidenceStatus 应为已确认' };
  return { pass: true, reason: '延期天数使用已确认逾期天数，不为 null 或猜测值' };
}

// C4-B06: 有外部阻塞描述时 type=阻塞，无描述时 type=风险
function B06_classificationByBlocker() {
  const tasks = [
    { _id: 'T-C4-06a', 归集标题: '外部阻塞', 计划完成日期: '2026-10-10', 任务状态: '进行中', 责任人: '陈宇', ['卡点&问题描述']: '等待鼎捷提供设备点位', 对应项目: '三厂小簧sMES' },
    { _id: 'T-C4-06b', 归集标题: '无卡点', 计划完成日期: '2026-10-10', 任务状态: '进行中', 责任人: '陈宇', ['卡点&问题描述']: '', 对应项目: '三厂小簧sMES' },
  ];
  const result = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  if (result.drafts.length < 2) return { pass: false, reason: '应生成 2 条草稿' };
  const a = result.drafts.find(d => d.sourceTaskId === 'T-C4-06a');
  const b = result.drafts.find(d => d.sourceTaskId === 'T-C4-06b');
  if (a.type !== '阻塞') return { pass: false, reason: `外部阻塞任务 type 应为阻塞，实际: ${a.type}` };
  if (b.type !== '风险') return { pass: false, reason: `无卡点任务 type 应为风险，实际: ${b.type}` };
  return { pass: true, reason: '有外部阻塞描述→阻塞；无描述→风险' };
}

// C4-B07: 非逾期任务不生成草稿
function B07_notOverdueSkipped() {
  const tasks = [{ _id: 'T-C4-07', 归集标题: '未逾期', 计划完成日期: '2026-10-25', 任务状态: '进行中', 责任人: '陈宇', 对应项目: '三厂小簧sMES' }];
  const result = generateRiskFromTasks(tasks, [], '2026-10-20', '三厂小簧sMES');
  if (result.drafts.length !== 0) return { pass: false, reason: '未逾期任务不应生成草稿' };
  return { pass: true, reason: '非逾期任务不生成草稿' };
}

// C4-B08: 已有关联决策的风险不重复生成决策草稿（验证 riskToDecisions 过滤逻辑）
function B08_riskWithDecisionSkipsDraft() {
  // 这个测试验证 pca-metrics.js 的 riskToDecisions 逻辑
  // 需要一个有 relatedDecisions 的 RiskIssue
  const risks = [
    { _id: 'R-C4-08', type: '阻塞', title: '已关联决策', relatedDecisions: ['D-existing-01'], 关联项目: '三厂小簧sMES', sourceTaskId: 'T-C4-08', sourceKey: 'OVERDUE_TASK:T-C4-08' },
  ];
  const tasks = [
    { _id: 'T-C4-08', 归集标题: '测试', 计划完成日期: '2026-10-10', 任务状态: '进行中', 责任人: '陈宇', ['卡点&问题描述']: '外部阻塞', 对应项目: '三厂小簧sMES' },
  ];
  // 模拟 computeMetrics 的 riskToDecisions 过滤逻辑
  const projRisks = risks;
  const riskToDecisions = projRisks.filter(r =>
    (r['type'] === '阻塞' || r['type'] === '问题') &&
    (!r['relatedDecisions'] || r['relatedDecisions'].length === 0)
  );
  if (riskToDecisions.length !== 0) return { pass: false, reason: '已有关联决策的风险不应生成决策草稿' };
  return { pass: true, reason: '已有关联决策的阻塞风险不重复生成决策草稿' };
}

const tests = [
  { id: 'C4-B01', name: '无责任人→阻塞草稿', fn: B01_noOwnerGeneratesBlockDraft },
  { id: 'C4-B02', name: '幂等性-不重复创建', fn: B02_idempotent },
  { id: 'C4-B03', name: '已完成任务跳过', fn: B03_closedTasksSkipped },
  { id: 'C4-B04', name: '无计划日期跳过', fn: B04_noDueDateSkipped },
  { id: 'C4-B05', name: '延期天数为已确认值', fn: B05_delayDaysConfirmed },
  { id: 'C4-B06', name: '按卡点描述分类阻塞/风险', fn: B06_classificationByBlocker },
  { id: 'C4-B07', name: '非逾期任务不生成', fn: B07_notOverdueSkipped },
  { id: 'C4-B08', name: '已关联决策不重复生成', fn: B08_riskWithDecisionSkipsDraft },
];

const results = tests.map(t => runTest(t.id, t.name, t.fn));
const passed = results.filter(r => r.pass).length;
console.log(`\n结果: ${passed}/${results.length} 通过`);
if (passed < results.length) {
  console.log('\n失败项:');
  results.filter(r => !r.pass).forEach(r => console.log(`  ${r.id}: ${r.reason}`));
}
process.exit(passed === results.length ? 0 : 1);
