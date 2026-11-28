#!/usr/bin/env node
/**
 * C3 行为测试运行器（P0：冻结 8 项行为测试）
 *
 * 原则：
 * 1. 构造输入 → 运行真实函数 → 验证结果
 * 2. 测试必须能识别错误实现（FAIL 才可接受，PASS 说明代码正确）
 * 3. 不为全绿改预期；现有代码不通过就记录失败+修复范围
 */

'use strict';

const path = require('path');
const fs = require('fs');

const FIXTURES = path.join(__dirname, 'fixtures');
const { predict, detectCycle, computeCriticalPath, checkDataQuality } = require('../scripts/predictor');

// ── 工具函数 ───────────────────────────────────────────────────

function loadFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
}

function runTest(id, name, fn) {
  try {
    const result = fn();
    const status = result.pass ? 'PASS' : 'FAIL';
    console.log(`${status}: ${id} — ${name}`);
    if (!result.pass) {
      console.log(`  断言失败: ${result.reason}`);
    }
    return { id, name, pass: result.pass, reason: result.reason };
  } catch (e) {
    console.log(`ERROR: ${id} — ${name}: ${e.message}`);
    return { id, name, pass: false, reason: `异常: ${e.message}` };
  }
}

// ── C3-B01: 前置依赖缺失 ──────────────────────────────────────
// 任务 B 的 predecessor_ids 为 null（未确认），不能解释为"无依赖"
// 关键路径输出必须明确标注依赖未确认的任务范围

function B01_predecessorMissing() {
  const tasks = loadFixture('B01-predecessor-missing');
  const result = predict(tasks, '2026-11-20', '2026-10-20');

  // 断言 1: criticalPath.critical 不能是完整的 [T-B01-01, T-B01-02]
  // T-B01-02 的依赖未确认，不应出现在关键路径中
  if (result.criticalPath && result.criticalPath.critical) {
    const hasUnconfirmed = result.criticalPath.critical.includes('T-B01-02');
    if (hasUnconfirmed) {
      return { pass: false, reason: '关键路径包含依赖未确认的任务 T-B01-02' };
    }
  }

  // 断言 2: partialScope 必须标注依赖未确认的任务
  if (!result.criticalPath || !result.criticalPath.partialScope) {
    return { pass: false, reason: '缺少 partialScope 标注，未告知哪些任务依赖未确认' };
  }

  // 断言 3: partialScope.unconfirmed 必须包含 T-B01-02
  if (!result.criticalPath.partialScope.unconfirmed.includes('T-B01-02')) {
    return { pass: false, reason: 'partialScope.unconfirmed 未包含 T-B01-02' };
  }

  return { pass: true, reason: '依赖未确认任务被正确排除，partialScope 已标注' };
}

// ── C3-B02: 循环依赖 ──────────────────────────────────────────
// A→C→B→A 形成循环，关键路径必须被阻止，不能输出有效预测

function B02_circularDependency() {
  const tasks = loadFixture('B02-circular');
  const cycle = detectCycle(tasks);

  // 断言 1: detectCycle 必须检测到循环
  if (!cycle || cycle.length === 0) {
    return { pass: false, reason: '未检测到循环依赖 A→C→B→A' };
  }

  const result = predict(tasks, '2026-11-20', '2026-10-20');

  // 断言 2: predict 返回 valid=false
  if (result.valid !== false) {
    return { pass: false, reason: '循环依赖时 predict 应返回 valid=false' };
  }

  // 断言 3: criticalPath 必须为 null（禁止输出）
  if (result.criticalPath !== null) {
    return { pass: false, reason: '循环依赖时 criticalPath 必须为 null，不得输出' };
  }

  // 断言 4: 错误信息必须说明循环路径
  if (!result.note || result.note.indexOf('循环') < 0) {
    return { pass: false, reason: '错误信息未说明循环依赖' };
  }

  return { pass: true, reason: '循环依赖被检测，关键路径已阻止输出' };
}

// ── C3-B03: 任务延期传导 ──────────────────────────────────────
// 任务 A 已逾期 3 天且是 B 的前置，B 的预测必须体现传导影响

function B03_delayPropagation() {
  const tasks = loadFixture('B03-delay-chain');
  const result = predict(tasks, '2026-11-25', '2026-10-20');

  // 断言 1: delayPropagation 必须非空
  if (!result.delayPropagation || !result.delayPropagation.propagatedDelays) {
    return { pass: false, reason: 'delayPropagation 为空或缺失' };
  }

  // 断言 2: T-B03-01（任务A）必须在 propagatedDelays 中
  const hasA = result.delayPropagation.propagatedDelays.some(d => d.taskId === 'T-B03-01');
  if (!hasA) {
    return { pass: false, reason: '逾期任务 T-B03-01 未在 propagatedDelays 中' };
  }

  // 断言 3: propagatedDelays[0].affects 必须包含 T-B03-02
  const delayA = result.delayPropagation.propagatedDelays.find(d => d.taskId === 'T-B03-01');
  if (!delayA || !delayA.affects.includes('T-B03-02')) {
    return { pass: false, reason: '延期未传导到受影响的后续任务 T-B03-02' };
  }

  // 断言 4: scenarios.baseDaysFromCutoff 必须大于 T-B03-03 的原始估算（7+5+3=15）
  // 因为 A 逾期 3 天，B 和 C 的最早开始时间被推后
  if (result.scenarios && result.scenarios.baseDaysFromCutoff < 15) {
    return { pass: false, reason: `延期传导后 baseDays=${result.scenarios.baseDaysFromCutoff}，应 >= 15（A逾期3天+任务B5天+任务C7天）` };
  }

  return { pass: true, reason: '延期沿依赖链传导，后续任务预测日期已推后' };
}

// ── C3-B04: 任务提前完成 ──────────────────────────────────────
// 任务 A 提前完成，只影响有依赖关系的路径，不影响独立任务 C

function B04_earlyCompletion() {
  const tasks = loadFixture('B04-early');
  const result = predict(tasks, '2026-12-01', '2026-10-20');

  // 断言 1: 关键路径不能包含 T-B04-03（独立任务，不受 A 提前影响）
  // T-B04-03 的剩余工期 15 天，从 cutoff 起 15 天后完成 = 11/04
  // T-B04-02 依赖 A（已完成），剩余 10 天，完成 = 10/20+10 = 11/03
  // 关键路径应为 T-B04-03，不是 T-B04-01→T-B04-02
  if (result.criticalPath && result.criticalPath.critical) {
    const cp = result.criticalPath.critical;
    if (cp.includes('T-B04-03') === false) {
      return { pass: false, reason: `关键路径未包含 T-B04-03（独立任务，剩余15天应为关键）` };
    }
    if (cp.includes('T-B04-01')) {
      // T-B04-01 已完成，不应再出现在关键路径（其剩余工期=0）
      // 但如果它作为前置，可能出现在路径中，检查是否合理
    }
  }

  // 断言 2: scenarios.baseDaysFromCutoff 不应等于 25（10+15 机械相加）
  // A 已完成（剩余=0），B 剩余 10 天，C 剩余 15 天，关键路径=max(10,15)=15 天
  if (result.scenarios && result.scenarios.baseDaysFromCutoff > 16) {
    return { pass: false, reason: `baseDays=${result.scenarios.baseDaysFromCutoff}，不应机械相加（应为 ≈15 天）` };
  }

  return { pass: true, reason: '提前完成仅影响依赖路径，独立任务预测未受机械比例影响' };
}

// ── C3-B05: 数据截止不一致 ────────────────────────────────────
// T-B05-02 的发现日期是 2026-10-25，晚于数据截止 2026-10-20，
// 不应参与当期预测

function B05_cutoffMismatch() {
  const tasks = loadFixture('B05-cutoff-mismatch');
  const result = predict(tasks, '2026-11-20', '2026-10-20');

  // 断言 1: dataQuality.defects 必须指出截止不一致
  const hasCutoffWarning = result.dataQuality && result.dataQuality.defects.some(d =>
    d.indexOf('截止') >= 0 || d.indexOf('之后') >= 0
  );
  if (!hasCutoffWarning) {
    return { pass: false, reason: 'dataQuality 未报告截止不一致警告' };
  }

  // 断言 2: criticalPath 中不能包含 T-B05-02（发现日期在 cutoff 之后）
  if (result.criticalPath && result.criticalPath.critical && result.criticalPath.critical.includes('T-B05-02')) {
    return { pass: false, reason: 'T-B05-02（发现日期 2026-10-25 > cutoff 2026-10-20）不应进入关键路径' };
  }

  // 断言 3: scenarios.baseDaysFromCutoff 不应被 T-B05-02（剩余5天）拉低
  // T-B05-01 剩余 10 天，T-B05-02 应被排除
  if (result.scenarios && result.scenarios.baseDaysFromCutoff < 10) {
    return { pass: false, reason: `baseDays=${result.scenarios.baseDaysFromCutoff}，应 >= 10（T-B05-02 已被排除）` };
  }

  return { pass: true, reason: '截止之后的任务已排除，当期预测未受影响' };
}

// ── C3-B06: 基线缺失 ──────────────────────────────────────────
// 所有任务计划完成日期为 null，不能自造基准日期，不得输出确定性偏差结论

function B06_noBaseline() {
  const tasks = loadFixture('B06-no-baseline');
  const result = predict(tasks, '2026-11-20', '2026-10-20');

  // 断言 1: dataQuality.defects 必须指出基线缺失
  const hasBaselineWarning = result.dataQuality && result.dataQuality.defects.some(d =>
    d.indexOf('基准') >= 0 || d.indexOf('计划完成日期') >= 0
  );
  if (!hasBaselineWarning) {
    return { pass: false, reason: 'dataQuality 未报告基线缺失' };
  }

  // 断言 2: scenarios 不能有 baseDate（没有基准就不能有确定预测）
  // 允许有 scenarios 但必须有明确的条件限制说明
  if (result.scenarios && result.scenarios.baseDate && result.dataQuality.confidence !== 'low') {
    return { pass: false, reason: '基线缺失时不能输出确定性 baseDate（置信度应标 low）' };
  }

  // 断言 3: confidence 必须为 'low'
  if (result.dataQuality.confidence !== 'low') {
    return { pass: false, reason: `基线缺失时 confidence 应为 'low'，实际: ${result.dataQuality.confidence}` };
  }

  return { pass: true, reason: '基线缺失时不输出确定性基准，置信度正确标为 low' };
}

// ── C3-B07: 三情景假设完整性 ──────────────────────────────────
// 乐观/最可能/悲观三种情景必须各自有明确、可追溯的假设文本

function B07_scenarioAssumptions() {
  const tasks = loadFixture('B01-predecessor-missing'); // 有依赖确认的任务，能算出关键路径
  // 补一条有剩余工期的任务让预测能跑
  const validTasks = tasks.filter(t => t.predecessor_ids !== null && t.predecessor_ids !== undefined);
  if (validTasks.length === 0) {
    return { pass: false, reason: '测试夹具无有效依赖任务，无法验证情景假设' };
  }

  // 用 B01 中只有 T-B01-01（无依赖）的场景来测，需要构造有预测数据的场景
  // 改用更合适的夹具：B03 有完整依赖链
  const tasks3 = loadFixture('B03-delay-chain');
  const result = predict(tasks3, '2026-11-25', '2026-10-20');

  if (!result.scenarios) {
    return { pass: false, reason: 'scenarios 为 null，无法验证假设完整性' };
  }

  const scenarios = result.scenarios.scenarios;
  const requiredKeys = ['optimistic', 'mostLikely', 'pessimistic'];
  for (const key of requiredKeys) {
    if (!scenarios[key]) {
      return { pass: false, reason: `缺少情景: ${key}` };
    }
    if (!scenarios[key].assumption || scenarios[key].assumption.trim().length === 0) {
      return { pass: false, reason: `情景 ${key} 缺少 assumption 文本` };
    }
    // 假设必须可追溯（提到数字或比例）
    if (!scenarios[key].assumption.match(/\d/) && !scenarios[key].assumption.match(/[百分比倍]/)) {
      return { pass: false, reason: `情景 ${key} 的 assumption 未包含可追溯的数字依据` };
    }
  }

  return { pass: true, reason: '三种情景均有明确、可追溯的假设文本' };
}

// ── C3-B08: 预测依据与置信限制 ────────────────────────────────
// 输出预测日期时必须同步给出数据完整性、关键依据和限制

function B08_predictionTraceability() {
  const tasks = loadFixture('B03-delay-chain');
  const result = predict(tasks, '2026-11-25', '2026-10-20');

  // 断言 1: 若有 baseDate，必须有 confidence 字段
  if (result.scenarios && result.scenarios.baseDate) {
    if (!result.scenarios.confidence) {
      return { pass: false, reason: '有 baseDate 但缺 confidence 字段' };
    }
  }

  // 断言 2: dataQuality 必须存在
  if (!result.dataQuality) {
    return { pass: false, reason: '缺少 dataQuality 对象' };
  }

  // 断言 3: quality.defects 必须存在（即使为空数组）
  if (!result.dataQuality.defects || result.dataQuality.defects === undefined) {
    return { pass: false, reason: 'dataQuality.defects 缺失' };
  }

  // 断言 4: scenarios 必须有 quality 字段引用 dataQuality
  if (!result.scenarios || !result.scenarios.quality) {
    return { pass: false, reason: 'scenarios 缺少 quality 引用' };
  }

  return { pass: true, reason: '预测输出包含数据完整性报告、置信度和缺陷清单' };
}

// ── 运行全部测试 ──────────────────────────────────────────────

const tests = [
  { id: 'C3-B01', name: '前置依赖缺失', fn: B01_predecessorMissing },
  { id: 'C3-B02', name: '循环依赖', fn: B02_circularDependency },
  { id: 'C3-B03', name: '任务延期传导', fn: B03_delayPropagation },
  { id: 'C3-B04', name: '任务提前完成', fn: B04_earlyCompletion },
  { id: 'C3-B05', name: '数据截止不一致', fn: B05_cutoffMismatch },
  { id: 'C3-B06', name: '基线缺失', fn: B06_noBaseline },
  { id: 'C3-B07', name: '三情景假设完整性', fn: B07_scenarioAssumptions },
  { id: 'C3-B08', name: '预测依据与置信限制', fn: B08_predictionTraceability },
];

const results = tests.map(t => runTest(t.id, t.name, t.fn));
const passed = results.filter(r => r.pass).length;
console.log(`\n结果: ${passed}/${results.length} 通过`);
if (passed < results.length) {
  console.log('\n失败项:');
  results.filter(r => !r.pass).forEach(r => console.log(`  ${r.id}: ${r.reason}`));
}
process.exit(passed === results.length ? 0 : 1);
