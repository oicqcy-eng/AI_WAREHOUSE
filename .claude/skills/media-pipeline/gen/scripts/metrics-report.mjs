// metrics-report.mjs — 数据台账周报生成（Task 12，spec §7）
//
// 为什么要有这个文件：生成层出片后需要「下一周批次建议」——
// 哪个赛道完播率高？哪个平台涨粉快？权重怎么给？
// 纯本地无 API，读 gen/data/metrics.json → 控制台打印建议 + 落盘 gen/data/next-week-suggestion.json

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GEN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const METRICS_FILE = path.join(GEN_DIR, 'data', 'metrics.json');
const OUT_FILE = path.join(GEN_DIR, 'data', 'next-week-suggestion.json');

function loadMetrics() {
  if (!fs.existsSync(METRICS_FILE)) return [];
  try {
    const txt = fs.readFileSync(METRICS_FILE, 'utf8').replace(/^﻿/, '');
    return JSON.parse(txt).metrics || [];
  } catch (_) {
    return [];
  }
}

function saveSuggestion(obj) {
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(obj, null, 2), 'utf8');
}

/**
 * 计算各赛道加权完播率（plays 做权重），按降序给权重建议。
 * 返回 { niche, avgCompletionRate, totalPlays, weightPct } 数组，weightPct 归一化到 100。
 */
function computeWeights(metrics) {
  if (!metrics.length) return [];
  // 聚合 per niche
  const agg = {};
  for (const m of metrics) {
    const n = m.niche || 'unknown';
    if (!agg[n]) agg[n] = { plays: 0, weightedSum: 0, entries: 0 };
    const w = m.plays || 0;
    agg[n].plays += w;
    agg[n].weightedSum += (m.completion_rate || 0) * w;
    agg[n].entries += 1;
  }
  const res = Object.entries(agg).map(([niche, v]) => ({
    niche,
    avgCompletionRate: v.plays > 0 ? v.weightedSum / v.plays : 0,
    totalPlays: v.plays,
    entries: v.entries,
  }));
  // 归一化 weight：用 score = completion_rate * log10(plays) 做分数
  // 先归一化 scores 到 sum=1，再乘 100 并用最大余额法取整
  const scores = res.map(r => ({ niche: r.niche, score: r.avgCompletionRate * Math.log10(Math.max(1, r.totalPlays)) }));
  const sumScore = scores.reduce((a, s) => a + s.score, 0);
  if (sumScore === 0) {
    // 全 0 分 → 均分
    return res.map(r => ({ ...r, weightPct: Math.round(100 / res.length) }));
  }
  const floatWeights = scores.map(s => (s.score / sumScore) * 100);
  const intWeights = floatWeights.map(w => Math.floor(w));
  let remainder = 100 - intWeights.reduce((a, b) => a + b, 0);
  const fracs = floatWeights.map((w, i) => ({ i, frac: w - intWeights[i] }));
  fracs.sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainder; i++) {
    intWeights[fracs[i].i]++;
  }
  const normalized = scores.map((s, i) => ({ niche: s.niche, weightPct: intWeights[i] }));
  // 合并
  return res.map(r => {
    const w = normalized.find(n => n.niche === r.niche);
    return { ...r, weightPct: w ? w.weightPct : 0 };
  });
}

/**
 * 生成下周建议文本（供控制台/日志用）。
 */
function buildReport(suggestions) {
  const lines = [
    '=== 下周批次建议 ===',
    `生成时间: ${new Date().toISOString()}`,
    '',
    '赛道完播率排名（加权）：',
  ];
  for (const s of suggestions) {
    lines.push(`  ${s.niche}: 完播率 ${(s.avgCompletionRate * 100).toFixed(1)}% | 总播放 ${s.totalPlays} | 建议权重 ${s.weightPct}%`);
  }
  lines.push('');
  lines.push('建议：');
  lines.push('  - 优先安排高完播率赛道的出片量（权重前 2）');
  lines.push('  - 低完播率赛道若连续 3 周 < 30%，考虑换 preset 或调素材源');
  lines.push('  - 新赛道（entries < 3）给 10% 探索预算，不占主力');
  return lines.join('\n');
}

function main() {
  const metrics = loadMetrics();
  const suggestions = computeWeights(metrics);
  const report = buildReport(suggestions);
  console.log(report);
  saveSuggestion({
    generatedAt: new Date().toISOString(),
    baseMetricsCount: metrics.length,
    suggestions: suggestions.map(s => ({
      niche: s.niche,
      avgCompletionRate: s.avgCompletionRate,
      totalPlays: s.totalPlays,
      weightPct: s.weightPct,
    })),
  });
  console.log(`\n已落盘: ${path.relative(process.cwd(), OUT_FILE)}`);
}

main();

export { loadMetrics, computeWeights, buildReport };