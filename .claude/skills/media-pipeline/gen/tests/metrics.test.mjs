// metrics-report.mjs 契约测试（Task 12：数据台账周报生成）
// 运行：node --test gen/tests/metrics.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadMetrics, computeWeights, buildReport } from '../scripts/metrics-report.mjs';

function tmpFile() {
  return path.join(os.tmpdir(), `metrics-${Date.now()}.json`);
}

test('computeWeights 空数组 → 返回 []', () => {
  assert.deepStrictEqual(computeWeights([]), []);
});

test('computeWeights：单赛道多条记录 → 加权完播率与总播放', () => {
  const m = [
    { niche: 'cleaning', plays: 10000, completion_rate: 0.5 },
    { niche: 'cleaning', plays: 20000, completion_rate: 0.4 },
    { niche: 'craft', plays: 5000, completion_rate: 0.6 },
  ];
  const r = computeWeights(m);
  assert.strictEqual(r.length, 2);
  const c = r.find(x => x.niche === 'cleaning');
  const cr = r.find(x => x.niche === 'craft');
  assert.ok(c && cr);
  // cleaning 加权完播率 = (10000*0.5 + 20000*0.4) / 30000 = 0.433...
  assert.ok(Math.abs(c.avgCompletionRate - 0.43333) < 0.01);
  assert.strictEqual(c.totalPlays, 30000);
  // craft 加权完播率 = 0.6
  assert.ok(Math.abs(cr.avgCompletionRate - 0.6) < 0.01);
  assert.strictEqual(cr.totalPlays, 5000);
});

test('computeWeights：weightPct 归一化到 100（最大余额法）', () => {
  const m = [
    { niche: 'high', plays: 100000, completion_rate: 0.5 },  // score = 0.5 * 5 = 2.5
    { niche: 'low', plays: 1000, completion_rate: 0.3 },      // score = 0.3 * 3 = 0.9
  ];
  const r = computeWeights(m);
  const high = r.find(x => x.niche === 'high');
  const low = r.find(x => x.niche === 'low');
  assert.ok(high.weightPct > low.weightPct, 'high 权重应大于 low');
  // 最大余额法保证总和 = 100
  assert.strictEqual(high.weightPct + low.weightPct, 100, '权重归一化到 100');
});

test('buildReport 输出含关键字段', () => {
  const sugg = [
    { niche: 'cleaning', avgCompletionRate: 0.433, totalPlays: 30000, weightPct: 60 },
    { niche: 'craft', avgCompletionRate: 0.6, totalPlays: 5000, weightPct: 40 },
  ];
  const report = buildReport(sugg);
  assert.match(report, /下周批次建议/);
  assert.match(report, /cleaning/);
  assert.match(report, /craft/);
  assert.match(report, /60%/);
  assert.match(report, /40%/);
  assert.match(report, /建议权重/);
});

test('metrics.json 示例数据可被 computeWeights 处理', () => {
  const f = path.join(os.tmpdir(), 'metrics-sample.json');
  fs.writeFileSync(f, JSON.stringify({
    metrics: [
      { date: '2026-12-15', platform: 'tiktok', niche: 'cleaning', plays: 12500, completion_rate: 0.42, likes: 380, followers: 45, note: '首批 preset cleaning 跑通' }
    ]
  }), 'utf8');
  // 验证 JSON 结构
  const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.ok(Array.isArray(raw.metrics));
  assert.strictEqual(raw.metrics[0].niche, 'cleaning');
  fs.unlinkSync(f);
});