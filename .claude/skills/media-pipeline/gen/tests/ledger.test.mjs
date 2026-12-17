// ledger.mjs 契约测试（Task 3：素材授权登记台账，spec §6.4）
// 运行：node --test gen/tests/ledger.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadLedger, validateAsset, rightsUnverified, upsertAsset } from '../lib/ledger.mjs';

// 临时台账，不污染仓库真台账
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-test-'));
const file = (assets) => {
  const p = path.join(tmp, `ledger-${assets.length}-${Date.now()}.json`);
  fs.writeFileSync(p, JSON.stringify({ assets }, null, 2));
  return p;
};

test('未登记的 asset_id → 报错并列出已登记 id（结构卡控）', () => {
  const real = path.join(tmp, 'real.mp4');
  fs.writeFileSync(real, 'x');
  const led = loadLedger(file([{ asset_id: 'A-001', path: real, license: 'CC0' }]));
  const r = validateAsset(led, 'A-999');
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /未在 ledger\.json 登记/);
  assert.match(r.error, /A-001/); // 告诉调用者有什么可用
});

test('登记的素材路径盘上不存在 → 报错点名文件（review focus 5）', () => {
  const led = loadLedger(file([{ asset_id: 'A-002', path: path.join(tmp, 'gone.mp4'), license: '自有' }]));
  const r = validateAsset(led, 'A-002');
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /盘上不存在/);
  assert.match(r.error, /A-002/);
  assert.match(r.error, /gone\.mp4/);
});

test('合法素材 → ok，返回带 resolvedPath', () => {
  const real = path.join(tmp, 'ok.mp4');
  fs.writeFileSync(real, 'x');
  const led = loadLedger(file([{ asset_id: 'A-003', path: real, license: 'Pixabay', dur: 31.6 }]));
  const r = validateAsset(led, 'A-003');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.asset.asset_id, 'A-003');
  assert.strictEqual(r.asset.resolvedPath, real);
  assert.strictEqual(r.asset.dur, 31.6);
});

test('相对 path 按 gen/ 解析', async () => {
  const { GEN_DIR } = await import('../lib/platform.mjs');
  // 造一个真在 gen/ 下的文件来验相对解析
  const probe = path.join(GEN_DIR, 'tests', '.ledger-probe.mp4');
  fs.writeFileSync(probe, 'x');
  const led = { assets: [{ asset_id: 'A-004', path: 'tests/.ledger-probe.mp4', license: 'CC0' }] };
  const r = validateAsset(led, 'A-004');
  fs.unlinkSync(probe);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(r.asset.resolvedPath, probe);
});

test('license 待确认 → rightsUnverified=true（可渲染但必须标记）', () => {
  assert.strictEqual(rightsUnverified({ license: '待确认' }), true);
  assert.strictEqual(rightsUnverified({}), true);
  assert.strictEqual(rightsUnverified({ license: 'CC0' }), false);
});

test('upsertAsset 同 id 覆盖不重复', () => {
  let led = { assets: [{ asset_id: 'A-005', license: '待确认' }] };
  led = upsertAsset(led, { asset_id: 'A-005', license: 'CC0' });
  assert.strictEqual(led.assets.length, 1);
  assert.strictEqual(led.assets[0].license, 'CC0');
});

test('真实台账文件存在且含 A-001（验收用的真素材）', () => {
  const led = loadLedger(); // 默认读 gen/assets/ledger.json
  const a = led.assets.find((x) => x.asset_id === 'A-001');
  assert.ok(a, 'A-001 应在真实台账里');
  assert.ok(fs.existsSync(path.isAbsolute(a.path) ? a.path : path.join(process.cwd(), a.path)));
});
