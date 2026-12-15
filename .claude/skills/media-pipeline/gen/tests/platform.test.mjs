// platform.mjs 契约测试（Task 1：平台画幅矩阵）
// 运行：node --test gen/tests/platform.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { loadPlatforms, resolveRow, pickGrade, templateDirFor } from '../lib/platform.mjs';

const P = loadPlatforms();

test('platform 未命中 → 硬报错并列出可用 key（不静默降级）', () => {
  const r = resolveRow({ platform: 'douyin' }, P);
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /tiktok/);
  assert.match(r.error, /xhs/);
});

test('row.platform 缺省 → tiktok', () => {
  const r = resolveRow({}, P);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.platform, 'tiktok');
  assert.strictEqual(r.aspect, 'portrait');
});

test('xhs → 方形 1080×1080', () => {
  const r = resolveRow({ platform: 'xhs' }, P);
  assert.deepStrictEqual({ res: r.resolution, w: r.width, h: r.height }, { res: 'square', w: 1080, h: 1080 });
  assert.strictEqual(r.lufs, -16);
});

test('bilibili → 横版 1920×1080, lufs -14', () => {
  const r = resolveRow({ platform: 'bilibili' }, P);
  assert.strictEqual(r.resolution, 'landscape');
  assert.strictEqual(r.lufs, -14);
});

// ── pickGrade（档位选择）──────────────────────────────────────────
// hyperframes 不能改根 data-duration（spec §6.2 / spike S2），成片长度只能取 30 或 60 档。
// 三个独立事实必须分开记，否则「静默裁掉」藏得住（见 ledger Task 1 Ruling）：
//   out_dur      成片长度（= 档位）
//   hold         素材比成片短 → 尾部 hold 末帧的秒数（0 = 无 hold）
//   dropped      素材比成片长 → 被裁掉的秒数（0 = 无裁切）
//   snap_diff    档位相对目标的差（A2 触发信号：目标超出 30/60 档位覆盖）
test('31.6s 素材 + 60s 目标 → 取 30s 档，裁 1.6s，无 hold', () => {
  const r = pickGrade(60, 31.6);
  assert.strictEqual(r.grade, 30);
  assert.strictEqual(r.out_dur, 30);
  assert.strictEqual(r.dropped, 1.6);
  assert.strictEqual(r.hold, 0);
  assert.strictEqual(r.footage_holds, false);
});

test('10s 素材 → 30s 档必然 hold 20s，记 footage_holds', () => {
  const r = pickGrade(60, 10);
  assert.strictEqual(r.grade, 30);
  assert.strictEqual(r.hold, 20);
  assert.strictEqual(r.dropped, 0);
  assert.strictEqual(r.footage_holds, true);
});

test('素材远超档位（120s，目标 60s）→ dropped 必须非 0（不许静默丢 60s）', () => {
  const r = pickGrade(60, 120);
  assert.strictEqual(r.grade, 60);
  assert.strictEqual(r.dropped, 60);
  assert.strictEqual(r.hold, 0);
});

test('durTarget=0（youtube 长视频）→ 素材全长，超 60s 记 capped（A2 触发信号）', () => {
  assert.strictEqual(pickGrade(0, 120).capped, true);
  assert.strictEqual(pickGrade(0, 31.6).capped, false);
});

test('档位映射：eff>45 → 60 档，eff≤45 → 30 档', () => {
  assert.strictEqual(pickGrade(60, 60).grade, 60);
  assert.strictEqual(pickGrade(30, 45).grade, 30);
  assert.strictEqual(pickGrade(120, 90).grade, 60); // bilibili 120s 目标受 A1 档位约束 → snap_diff 记落差
  assert.strictEqual(pickGrade(0, 31.6).grade, 30);
});

test('目标超出档位覆盖 → snap_diff 记落差（A2 触发）', () => {
  // bilibili 目标 120s，A1 档位最高 60s → 落差 -60s
  assert.strictEqual(pickGrade(120, 90).snap_diff, -60);
  assert.strictEqual(pickGrade(60, 60).snap_diff, 0);
});

test('无素材（纯图形行）→ 按目标选档，hold/dropped 均为 0', () => {
  const r = pickGrade(30, null);
  assert.strictEqual(r.grade, 30);
  assert.strictEqual(r.hold, 0);
  assert.strictEqual(r.dropped, 0);
});

test('模板目录映射', () => {
  assert.strictEqual(templateDirFor('square', 60), 'square-60');
  assert.strictEqual(templateDirFor('portrait', 30), 'portrait-30');
  assert.strictEqual(templateDirFor('landscape', 60), 'landscape-60');
});
