#!/usr/bin/env node
/**
 * pca-predictor.js — Stage 2 进度预测引擎（沙箱独立模块）
 *
 * 设计原则：
 * - 数据契约：predecessor_ids 为 null/缺失 = 依赖未确认（降级），[] = 明确无前置
 * - 基线缺失：不自造基准日期，输出"无法与基准比较"
 * - 循环依赖：检测并阻止关键路径输出，禁止包装成有效结论
 * - 三情景：每种必须有明确、可追溯的假设；数据不足时不得伪造工期
 * - 输出必须带置信限制段
 *
 * 第一版限定范围：依赖图 + 关键路径 + 三情景预测（无资源约束、无工作日历）
 */

'use strict';

const BASE = process.env.PCA_SANDBOX ? 'D:/AI_WAREHOUSE/tmp/pca_acceptance/c3-behavior' : 'D:/AI_WAREHOUSE';

// ── 数据质量检查 ───────────────────────────────────────────────

/**
 * 检查任务池数据质量，返回缺陷清单和置信度等级
 * @param {Array} tasks
 * @param {string} dataCutoff - ISO 日期字符串
 * @returns {{ defects: string[], confidence: 'high'|'medium'|'low' }}
 */
function checkDataQuality(tasks, dataCutoff) {
  const defects = [];
  let hasIncompleteDep = false; // predecessor_ids 为 null/缺失的任务数
  let hasUnreferencedId = false;
  const allIds = new Set(tasks.map(t => t._id));

  for (const t of tasks) {
    const pred = t.predecessor_ids;
    if (pred === null || pred === undefined || pred === '') {
      hasIncompleteDep = true;
    } else if (Array.isArray(pred)) {
      for (const pid of pred) {
        if (!allIds.has(pid)) {
          defects.push(`任务 ${t._id} 的 predecessor_ids 包含不存在 ID: ${pid}`);
          hasUnreferencedId = true;
        }
      }
    } else {
      defects.push(`任务 ${t._id} 的 predecessor_ids 类型异常: ${typeof pred}`);
    }
  }

  // 数据截止时间之后的发现日期 → 不参与当期预测
  const afterCutoff = tasks.filter(t => t.发现日期 && new Date(t.发现日期) > new Date(dataCutoff));
  if (afterCutoff.length > 0) {
    defects.push(`有 ${afterCutoff.length} 条任务发现日期在数据截止之后，已排除出当期预测`);
  }

  // 基线缺失：计划完成日期为 null 的任务
  const noBaseline = tasks.filter(t => !t.计划完成日期);
  if (noBaseline.length > 0) {
    defects.push(`${noBaseline.length} 条任务无计划完成日期，无法与基准比较`);
  }

  // 剩余工期估算缺失
  const noEstimate = tasks.filter(t => t.剩余工期估算 == null);
  if (noEstimate.length > 0) {
    defects.push(`${noEstimate.length} 条任务无剩余工期估算，情景预测无法计算`);
  }

  let confidence = 'high';
  if (hasIncompleteDep) confidence = 'low';
  if (noBaseline.length > 0) confidence = 'low';
  else if (noEstimate.length > 0) confidence = 'medium';
  if (hasUnreferencedId) confidence = 'low';

  return { defects, confidence };
}

// ── 循环依赖检测 ───────────────────────────────────────────────

/**
 * 使用 DFS 检测循环依赖
 * @param {Array} tasks
 * @returns {object|null} - 若检测到循环返回循环路径数组，否则 null
 */
function detectCycle(tasks) {
  const adj = {};
  for (const t of tasks) {
    adj[t._id] = Array.isArray(t.predecessor_ids) ? t.predecessor_ids.filter(id => id !== null && id !== undefined) : [];
  }

  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = {};
  const parent = {};
  for (const t of tasks) color[t._id] = WHITE;

  function dfs(u, path) {
    color[u] = GRAY;
    for (const v of (adj[u] || [])) {
      if (color[v] === GRAY) {
        // 找到循环：从 v 到 u 的路径 + v
        const cycleStart = path.indexOf(v);
        return path.slice(cycleStart).concat([v]);
      }
      if (color[v] === WHITE) {
        parent[v] = u;
        const cycle = dfs(v, path.concat([v]));
        if (cycle) return cycle;
      }
    }
    color[u] = BLACK;
    return null;
  }

  for (const t of tasks) {
    if (color[t._id] === WHITE) {
      const cycle = dfs(t._id, [t._id]);
      if (cycle) return cycle;
    }
  }
  return null;
}

// ── 关键路径计算 ───────────────────────────────────────────────

/**
 * 计算关键路径（最长路径 = 最大剩余工期累计）
 * @param {Array} tasks - 已通过数据质量检查和循环检测的任务
 * @param {string} dataCutoff
 * @returns {object|null} - 关键路径信息，或 null（数据不足）
 */
function computeCriticalPath(tasks, dataCutoff) {
  // 排除依赖未确认的任务（predecessor_ids 为 null/缺失）
  const confirmedTasks = tasks.filter(t => t.predecessor_ids !== null && t.predecessor_ids !== undefined && t.predecessor_ids !== '');
  const unconfirmedTasks = tasks.filter(t => t.predecessor_ids === null || t.predecessor_ids === undefined || t.predecessor_ids === '');

  if (confirmedTasks.length === 0) {
    return {
      critical: null,
      note: '无可确认依赖关系，无法计算关键路径',
      partialScope: null,
    };
  }

  // 只取 confirmedTasks 中引用 ID 都在 confirmedTasks 内的子集
  const confirmedIds = new Set(confirmedTasks.map(t => t._id));
  const validTasks = confirmedTasks.filter(t =>
    Array.isArray(t.predecessor_ids) &&
    t.predecessor_ids.every(pid => confirmedIds.has(pid))
  );
  const invalidRefTasks = confirmedTasks.filter(t =>
    !Array.isArray(t.predecessor_ids) ||
    t.predecessor_ids.some(pid => !confirmedIds.has(pid))
  );

  if (validTasks.length === 0) {
    return {
      critical: null,
      note: `所有 ${confirmedTasks.length} 条有依赖的任务均存在无效引用，关键路径不可计算`,
      invalidRefs: invalidRefTasks.map(t => ({ id: t._id, badRefs: t.predecessor_ids })),
      partialScope: null,
    };
  }

  // 构建邻接表（任务 → 后继）
  const successors = {};
  const inDegree = {};
  for (const t of validTasks) {
    successors[t._id] = [];
    inDegree[t._id] = 0;
  }
  for (const t of validTasks) {
    for (const pid of t.predecessor_ids) {
      if (successors[pid]) successors[pid].push(t._id);
      inDegree[t._id]++;
    }
  }

  // 拓扑排序 + 最早完成时间（基于剩余工期估算）
  const earliestStart = {};
  const earliestFinish = {};
  const taskDuration = {};
  const today = new Date(dataCutoff || new Date().toISOString().slice(0, 10));

  for (const t of validTasks) {
    const remaining = t.剩余工期估算 || 0;
    taskDuration[t._id] = remaining;
    earliestStart[t._id] = new Date(today);
    earliestFinish[t._id] = new Date(today.getTime() + remaining * 86400000);
  }

  const queue = [];
  for (const id in inDegree) {
    if (inDegree[id] === 0) queue.push(id);
  }

  const topoOrder = [];
  while (queue.length > 0) {
    const u = queue.shift();
    topoOrder.push(u);
    for (const v of (successors[u] || [])) {
      const finishU = new Date(earliestStart[u].getTime() + taskDuration[u] * 86400000);
      if (finishU > earliestStart[v]) {
        earliestStart[v] = finishU;
      }
      inDegree[v]--;
      if (inDegree[v] === 0) queue.push(v);
    }
  }

  // 计算各任务最早完成时间
  for (const u of topoOrder) {
    earliestFinish[u] = new Date(earliestStart[u].getTime() + taskDuration[u] * 86400000);
  }

  // 找到项目最早完成时间
  let projectFinish = new Date(today);
  let projectFinishId = null;
  for (const id of topoOrder) {
    if (earliestFinish[id] > projectFinish) {
      projectFinish = earliestFinish[id];
      projectFinishId = id;
    }
  }

  // 回溯关键路径
  const criticalPath = [];
  let current = projectFinishId;
  while (current) {
    criticalPath.unshift(current);
    // 找 predecessor 中完成时间最晚的
    const t = validTasks.find(x => x._id === current);
    if (!t || !t.predecessor_ids || t.predecessor_ids.length === 0) break;
    let latestPred = null;
    let latestFinish = today;
    for (const pid of t.predecessor_ids) {
      if (earliestFinish[pid] && earliestFinish[pid] > latestFinish) {
        latestFinish = earliestFinish[pid];
        latestPred = pid;
      }
    }
    current = latestPred;
  }

  return {
    critical: criticalPath,
    projectFinishDate: projectFinish.toISOString().slice(0, 10),
    projectFinishDaysFromCutoff: Math.ceil((projectFinish - today) / 86400000),
    totalDuration: taskDuration[projectFinishId] || 0,
    partialScope: unconfirmedTasks.length > 0 || invalidRefTasks.length > 0
      ? {
          unconfirmed: unconfirmedTasks.map(t => t._id),
          invalidRefs: invalidRefTasks.map(t => ({ id: t._id, refs: t.predecessor_ids })),
          note: `关键路径仅覆盖 ${validTasks.length}/${tasks.length} 条依赖已确认的任务；${unconfirmedTasks.length} 条任务依赖未确认，${invalidRefTasks.length} 条任务引用无效 ID`
        }
      : null,
  };
}

// ── 三情景预测 ───────────────────────────────────────────────

/**
 * 计算乐观/最可能/悲观三种情景的完工日期
 * @param {object} cpResult - computeCriticalPath 返回结果
 * @param {object} dataQuality - checkDataQuality 返回结果
 * @param {string} deadline - 项目截止日
 * @param {string} dataCutoff - 数据截止日
 * @returns {object|null}
 */
function computeScenarios(cpResult, dataQuality, deadline, dataCutoff, hasBaseline) {
  if (!cpResult || !cpResult.projectFinishDate) {
    return {
      reachable: null,
      note: '关键路径不可计算，情景预测不可生成',
      quality: dataQuality,
    };
  }

  const baseDays = cpResult.projectFinishDaysFromCutoff;
  const baseDate = new Date(new Date(dataCutoff).getTime() + baseDays * 86400000);

  // 情景假设（明确标注，不包装成科学预测）
  const assumptions = {
    optimistic: '剩余工期按基准的 0.7 倍估算（效率提升 30%，无额外阻塞）',
    mostLikely: '剩余工期按基准的 1.0 倍估算（无变化，依赖关系完整）',
    pessimistic: '剩余工期按基准的 1.5 倍估算（出现中等阻塞）',
  };

  const multpliers = { optimistic: 0.7, mostLikely: 1.0, pessimistic: 1.5 };
  const scenarios = {};
  for (const [key, mult] of Object.entries(multpliers)) {
    const days = Math.ceil(baseDays * mult);
    const date = new Date(new Date(dataCutoff).getTime() + days * 86400000);
    scenarios[key] = {
      date: date.toISOString().slice(0, 10),
      daysFromCutoff: days,
      assumption: assumptions[key],
    };
  }

  const deadlineDate = deadline ? new Date(deadline) : null;
  const bestScenario = scenarios.optimistic.date <= scenarios.mostLikely.date
    ? scenarios.optimistic
    : scenarios.mostLikely;

  // 基线缺失或依赖未确认时，不输出确定性 baseDate
  const baseDateStr = (hasBaseline && dataQuality.confidence !== 'low')
    ? baseDate.toISOString().slice(0, 10)
    : null;

  return {
    reachable: deadlineDate ? bestScenario.date <= deadlineDate.toISOString().slice(0, 10) : null,
    baseDate: baseDateStr,
    baseDaysFromCutoff: baseDateStr ? baseDays : null,
    scenarios,
    confidence: dataQuality.confidence,
    quality: dataQuality,
  };
}

// ── 延期传导检查 ───────────────────────────────────────────────

/**
 * 检查逾期任务的延期是否沿依赖链传导
 * @param {Array} tasks
 * @param {string} dataCutoff
 * @returns {object}
 */
function checkDelayPropagation(tasks, dataCutoff) {
  const today = new Date(dataCutoff);
  const overdueTasks = tasks.filter(t =>
    t.计划完成日期 && new Date(t.计划完成日期) < today && t.任务状态 !== '已闭环'
  );

  const result = {
    overdueTasks: [],
    propagatedDelays: [],
    note: '',
  };

  for (const t of overdueTasks) {
    const plannedEnd = new Date(t.计划完成日期);
    const delayDays = Math.ceil((today - plannedEnd) / 86400000);
    const dependentTasks = tasks.filter(p =>
      Array.isArray(p.predecessor_ids) && p.predecessor_ids.includes(t._id)
    );
    if (dependentTasks.length > 0) {
      result.propagatedDelays.push({
        taskId: t._id,
        title: t.归集标题,
        delayDays,
        affects: dependentTasks.map(d => d._id),
        description: `逾期 ${delayDays} 天，影响后续 ${dependentTasks.length} 条任务`,
      });
    } else {
      result.overdueTasks.push({
        taskId: t._id,
        title: t.归集标题,
        delayDays,
        independent: true,
      });
    }
  }

  result.note = result.propagatedDelays.length > 0
    ? `${result.propagatedDelays.length} 条逾期任务存在依赖传导，需优先处理以解除连锁延误`
    : result.overdueTasks.length > 0
    ? `${result.overdueTasks.length} 条逾期任务暂无依赖传导（独立影响）`
    : '无逾期任务';

  return result;
}

// ── 主入口 ───────────────────────────────────────────────

/**
 * Stage 2 进度预测入口
 * @param {Array} tasks - 任务池
 * @param {string} deadline - 项目截止日
 * @param {string} dataCutoff - 数据截止日
 * @returns {object} 预测结果
 */
function predict(tasks, deadline, dataCutoff) {
  // Step 1: 数据质量检查
  const quality = checkDataQuality(tasks, dataCutoff);

  // Step 2: 循环依赖检测
  const cycle = detectCycle(tasks);
  if (cycle) {
    return {
      valid: false,
      reason: '循环依赖',
      cyclePath: cycle,
      note: `检测到循环依赖: ${cycle.join(' → ')}，关键路径及预测已阻止输出`,
      dataQuality: quality,
      criticalPath: null,
      scenarios: null,
      delayPropagation: null,
    };
  }

  // Step 3: 关键路径分析
  const cpResult = computeCriticalPath(tasks, dataCutoff);

  // Step 4: 延期传导检查
  const delayProp = checkDelayPropagation(tasks, dataCutoff);

  // Step 5: 三情景预测
  const hasBaseline = !tasks.some(t => !t.计划完成日期);
  const scenarios = computeScenarios(cpResult, quality, deadline, dataCutoff, hasBaseline);

  return {
    valid: true,
    dataQuality: quality,
    criticalPath: cpResult,
    scenarios,
    delayPropagation: delayProp,
  };
}

module.exports = { checkDataQuality, detectCycle, computeCriticalPath, computeScenarios, checkDelayPropagation, predict };

// ── CLI 入口（供测试运行器调用） ──────────────────────────────
if (require.main === module) {
  const fs = require('fs');
  const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const result = predict(input.tasks, input.deadline, input.dataCutoff);
  console.log(JSON.stringify(result, null, 2));
}
