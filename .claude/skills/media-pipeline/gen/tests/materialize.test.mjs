// materialize.mjs 契约测试（Task 5：每行一次性项目物化 + 画幅适配）
// 运行：node --test gen/tests/materialize.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { materializeRow, adaptAspect } from '../lib/materialize.mjs';

// 仓库里已存在的真素材（横版 1920×1080 带 aac，ffprobe 实测）
const REAL_SRC = 'D:/副业/成片/山水_香榧林.mp4';

function runDir() {
  const d = path.join(os.tmpdir(), `mat-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function ffprobe(file) {
  const raw = execSync(
    `ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of json ${JSON.stringify(file)}`
  ).toString();
  const v = JSON.parse(raw).streams[0];
  return { width: v.width, height: v.height };
}

test('物化产出独立项目目录：模板文件在、运行时状态与 WebGPU 层被排除', () => {
  const rd = runDir();
  const a = materializeRow({ row: { row: 1, width: 1080, height: 1920 }, asset: null, templateDir: 'portrait-30', runDir: rd });
  assert.strictEqual(a.ok, true);
  assert.ok(fs.existsSync(path.join(a.projectDir, 'index.html')), '模板 index.html 在');
  assert.ok(fs.existsSync(path.join(a.projectDir, 'local-fonts', 'msyh.ttc')), '字体在');
  assert.ok(!fs.existsSync(path.join(a.projectDir, '.hyperframes')), '运行时状态 .hyperframes/ 不该被物化');
  a.cleanup();
  assert.ok(!fs.existsSync(a.projectDir), 'cleanup 后目录消失');
  fs.rmSync(rd, { recursive: true, force: true });
});

test('同一 asset_id 物化两行 → 两个独立目录，互不串台（review focus 2）', () => {
  const rd = runDir();
  const asset = { asset_id: 'A-001', resolvedPath: REAL_SRC, license: '待确认' };
  const a = materializeRow({ row: { row: 1, width: 1920, height: 1080 }, asset, templateDir: 'landscape-30', runDir: rd });
  const b = materializeRow({ row: { row: 2, width: 1920, height: 1080 }, asset, templateDir: 'landscape-30', runDir: rd });
  assert.strictEqual(a.ok, true);
  assert.strictEqual(b.ok, true);
  assert.notStrictEqual(a.projectDir, b.projectDir, '两行必须是不同目录');
  fs.writeFileSync(path.join(a.projectDir, 'marker.txt'), 'A');
  assert.ok(!fs.existsSync(path.join(b.projectDir, 'marker.txt')), 'B 行未被 A 行污染');
  a.cleanup();
  b.cleanup();
  fs.rmSync(rd, { recursive: true, force: true });
});

test('素材画幅与目标一致（1920×1080 → 1920×1080）→ copy 归一', () => {
  const rd = runDir();
  const asset = { asset_id: 'A-001', resolvedPath: REAL_SRC, license: '待确认' };
  const r = materializeRow({ row: { row: 3, width: 1920, height: 1080 }, asset, templateDir: 'landscape-30', runDir: rd });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.match(r.mediaPlan[0].fitCmd, /copy 1920x1080/);
  r.cleanup();
  fs.rmSync(rd, { recursive: true, force: true });
});

test('素材横版 → 竖版 + fit=crop → 产物 1080×1920（ffprobe 核）', () => {
  const rd = runDir();
  const asset = { asset_id: 'A-001', resolvedPath: REAL_SRC, license: '待确认' };
  const r = materializeRow({ row: { row: 4, width: 1080, height: 1920, fit: 'crop' }, asset, templateDir: 'portrait-30', runDir: rd });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.match(r.mediaPlan[0].fitCmd, /crop/);
  assert.deepStrictEqual(ffprobe(r.mediaPlan[0].mediaSrc), { width: 1080, height: 1920 });
  r.cleanup();
  fs.rmSync(rd, { recursive: true, force: true });
});

test('素材横版 → 竖版 + fit=pad → 产物 1080×1920（模糊补边）', () => {
  const rd = runDir();
  const asset = { asset_id: 'A-001', resolvedPath: REAL_SRC, license: '待确认' };
  const r = materializeRow({ row: { row: 5, width: 1080, height: 1920, fit: 'pad' }, asset, templateDir: 'portrait-30', runDir: rd });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.match(r.mediaPlan[0].fitCmd, /pad/);
  assert.deepStrictEqual(ffprobe(r.mediaPlan[0].mediaSrc), { width: 1080, height: 1920 });
  r.cleanup();
  fs.rmSync(rd, { recursive: true, force: true });
});

test('adaptAspect：1:1 素材 → 1080×1080 crop 不变形', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mat-adv-'));
  const src = path.join(tmp, 'sq.mp4');
  execSync(
    `ffmpeg -y -v error -f lavfi -i "color=c=teal:s=512x512:d=3" -c:v libx264 -pix_fmt yuv420p ${JSON.stringify(src)}`,
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  const out = path.join(tmp, 'sq-fit.mp4');
  const r = adaptAspect(src, 1080, 1080, 'crop', out);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(ffprobe(out), { width: 1080, height: 1080 });
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('素材盘上不存在 → 返回 {ok:false, error}（不抛）', () => {
  const rd = runDir();
  const asset = { asset_id: 'GHOST', resolvedPath: path.join(rd, 'nope.mp4'), license: '待确认' };
  const r = materializeRow({ row: { row: 9, width: 1920, height: 1080 }, asset, templateDir: 'landscape-30', runDir: rd });
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /不存在|nope|素材/);
  fs.rmSync(rd, { recursive: true, force: true });
});
