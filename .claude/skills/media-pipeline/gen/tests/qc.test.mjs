// qc.mjs 契约测试（Task 9：QC 四关门禁 lint / probe / loud / rights）
// 运行：node --test gen/tests/qc.test.mjs
//
// 设计：坏 case 用「造的坏 mp4 + stub lint」断言 fail 原因文案；
// 好 case 至少有一条跑真 hyperframes check，证明信封解析不是凭空写的。
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runQC, readDeclaredDims, readDeclaredDuration } from '../lib/qc.mjs';
import { loadPlatforms } from '../lib/platform.mjs';
import { loadLedger, validateAsset } from '../lib/ledger.mjs';
import { normalizeAudio } from '../lib/audio.mjs';
import { LAB_HF } from '../lib/storyboard.mjs';

const LAB_HF_DIR = LAB_HF;

const P = loadPlatforms();

function tmp() {
  const d = path.join(os.tmpdir(), `qc-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/**
 * 造一条 mp4：指定画幅/帧率/时长/是否带音轨（带音时归一到 targetLufs）。
 * ⚠️ fps 必须显式给：libx264 默认 25，平台表要 30 —— 早期版本没给 fps，
 *    「好 case」全被 fps 关判死，那是 fixture 错、不是门禁错。
 */
function makeMp4(dir, { w, h, dur = 30, fps = 30, audio = false, lufs = -16, name = 'v.mp4' }) {
  const out = path.join(dir, name);
  const av = audio
    ? `-f lavfi -i "sine=frequency=440:duration=${dur},volume=0.12"`
    : '';
  execSync(
    `ffmpeg -y -v error -f lavfi -i "color=c=navy:s=${w}x${h}:d=${dur}:r=${fps}" ${av} -shortest ` +
      `-c:v libx264 -pix_fmt yuv420p -r ${fps} ${audio ? '-c:a aac -b:a 192k' : '-an'} ${JSON.stringify(out)}`,
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  if (audio) {
    // 两遍 loudnorm 到目标，否则「响度超差」用例测的是造素材而不是门禁
    normalizeAudio(out, lufs);
  }
  return out;
}

/** 一个假 projectDir：index.html 带声明尺寸（probe 关要读它） */
function makeProject(dir, { w, h, audioMode = 'strip' }) {
  const p = path.join(dir, `proj-${w}x${h}-${audioMode}`);
  fs.mkdirSync(p, { recursive: true });
  fs.writeFileSync(
    path.join(p, 'index.html'),
    `<!doctype html><html><body><div id="root" data-composition-id="main" data-start="0" data-duration="30" ` +
      `data-width="${w}" data-height="${h}" data-fps="30"></div></body></html>`,
    'utf8',
  );
  return p;
}

const stubLint = (ok, extra = {}) => () => ({
  ok,
  lint: { ok, errorCount: ok ? 0 : 1, warningCount: 0, findings: ok ? [] : [{ code: 'fake_lint_error', severity: 'error', message: 'stub lint error' }] },
  runtime: { ok: true, errorCount: 0, warningCount: 0, findings: [] },
  _meta: { version: '0.10.36' },
  ...extra,
});

const baseEntry = (over = {}) => ({
  row: 1,
  status: 'qc_failed',
  video_path: null,
  resolution: 'portrait',
  orientation: 'portrait',
  width: 1080,
  height: 1920,
  fps_expected: 30,
  fps_actual: null,
  template: 'portrait-30',
  audio_mode: 'strip',
  loudness_target_lufs: -16,
  loudness_lufs: null,
  qc_reason: '',
  render_time_sec: 1,
  variables: {},
  ...over,
});

// ── 1) lint 关 ────────────────────────────────────────────────────────────
test('lint 失败 → 该行 qc_failed，reason 点名 lint', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920 });
  const entry = baseEntry({ audio_mode: 'strip' });
  const r = runQC({
    entry, outMp4: mp4, row: { row: 1, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30,
    lintRunner: stubLint(false),
  });
  assert.strictEqual(r.status, 'qc_failed', JSON.stringify(r.qc_detail));
  assert.match(r.qc_reason, /lint/);
  assert.strictEqual(r.qc_detail.lint.ok, false);
  fs.rmSync(d, { recursive: true, force: true });
});

test('lint 按模板族缓存：同族第二行不再跑 check（review focus 2 的耗时关）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920 });
  let calls = 0;
  const runner = () => { calls++; return stubLint(true)(); };
  const cache = path.join(d, 'lint-cache');
  const projectDir = makeProject(d, { w: 1080, h: 1920 });
  const opts = { outMp4: mp4, row: { row: 1, platform: 'tiktok' }, platforms: P, templateDir: 'portrait-30', projectDir, lintCacheDir: cache, asset: null, outDur: 30, lintRunner: runner };
  runQC({ entry: baseEntry(), ...opts });
  runQC({ entry: baseEntry(), ...opts });
  assert.strictEqual(calls, 1, `同族应只跑一次 check，实际 ${calls}`);
  assert.ok(fs.existsSync(path.join(cache, 'portrait-30.json')), '缓存文件应落在 lint-cache/<templateDir>.json');
  fs.rmSync(d, { recursive: true, force: true });
});

test('lint 信封 runtime 有 error → 也 fail（不只是 lint.ok）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920 });
  const r = runQC({
    entry: baseEntry(), outMp4: mp4, row: { row: 1, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30,
    lintRunner: stubLint(true, { runtime: { ok: false, errorCount: 2, warningCount: 0, findings: [{ severity: 'error', message: 'runtime exploded' }] } }),
  });
  assert.strictEqual(r.status, 'qc_failed', JSON.stringify(r.qc_detail.lint));
  assert.match(r.qc_reason, /runtime/);
  fs.rmSync(d, { recursive: true, force: true });
});

// ── 2) probe 关 ───────────────────────────────────────────────────────────
test('画幅与平台表不符 → fail，reason 写清期望与实际', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1280, h: 720 }); // 平台要 1080×1920
  const r = runQC({
    entry: baseEntry(), outMp4: mp4, row: { row: 2, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed');
  assert.match(r.qc_reason, /1080/);
  assert.match(r.qc_reason, /1920/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('声明 data-width/height ≠ 实测 → fail（验收 11：画幅真源对账）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1080 }); // 与 xhs 平台表一致
  const r = runQC({
    entry: baseEntry({ width: 1080, height: 1080 }), outMp4: mp4, row: { row: 3, platform: 'xhs' }, platforms: P,
    templateDir: 'square-30', projectDir: makeProject(d, { w: 1080, h: 1920 }), // 声明写错成竖版
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed', JSON.stringify(r.qc_detail.probe));
  assert.match(r.qc_reason, /声明/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('readDeclaredDims：从 index.html 读出 data-width/data-height', () => {
  const d = tmp();
  const p = makeProject(d, { w: 1920, h: 1080 });
  assert.deepStrictEqual(readDeclaredDims(path.join(p, 'index.html')), { width: 1920, height: 1080 });
  assert.strictEqual(readDeclaredDims(path.join(d, 'nope.html')), null);
  fs.rmSync(d, { recursive: true, force: true });
});

test('时长与 outDur 偏差 >0.5s → fail（档位不符不许静默放行）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, dur: 6 }); // outDur 期望 30
  const r = runQC({
    entry: baseEntry(), outMp4: mp4, row: { row: 4, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed');
  assert.match(r.qc_reason, /时长/);
  fs.rmSync(d, { recursive: true, force: true });
});

// ── 3) loud 关（按 audio_mode 判，spec §6.5）──────────────────────────────
test('strip → 无音轨 lufs=null 不算失败（搬运默认合法）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, audio: false });
  const r = runQC({
    entry: baseEntry({ audio_mode: 'strip' }), outMp4: mp4, row: { row: 5, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_passed', r.qc_reason);
  assert.strictEqual(r.qc_detail.loud.ok, true);
  assert.strictEqual(r.loudness_lufs, null);
  fs.rmSync(d, { recursive: true, force: true });
});

test('keep_normalized 响度超差 → fail（-16±1 门禁真咬人）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, audio: true, lufs: -16 });
  const r = runQC({
    entry: baseEntry({ audio_mode: 'keep_normalized', loudness_target_lufs: -30 }), // 目标写歪
    outMp4: mp4, row: { row: 6, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed', JSON.stringify(r.qc_detail.loud));
  assert.match(r.qc_reason, /响度/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('keep_normalized 但成片无音轨 → fail（不许「保留原声」的静音片）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, audio: false });
  const r = runQC({
    entry: baseEntry({ audio_mode: 'keep_normalized' }), outMp4: mp4, row: { row: 7, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed');
  assert.match(r.qc_reason, /音轨|响度/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('source_low_mix 容差 ±3（混音天然浮动）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, audio: true, lufs: -14 }); // 距 -16 有 2 LU
  const r = runQC({
    entry: baseEntry({ audio_mode: 'source_low_mix', loudness_target_lufs: -16 }),
    outMp4: mp4, row: { row: 8, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_passed', r.qc_reason);
  fs.rmSync(d, { recursive: true, force: true });
});

// ── 4) rights 关（spec §6.4）──────────────────────────────────────────────
test('未登记素材 → fail，reason 点名 asset_id（review focus 5 的姊妹关）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, audio: false });
  const r = runQC({
    entry: baseEntry(), outMp4: mp4, row: { row: 9, platform: 'tiktok', footage: 'A-999' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), ledger: loadLedger(), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed', JSON.stringify(r.qc_detail.rights));
  assert.match(r.qc_reason, /A-999/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('license=待确认 → 不 fail，但 entry.rights_unverified=true（周报可见）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1920, h: 1080, audio: false });
  const ledger = loadLedger();
  const v = validateAsset(ledger, 'A-001');
  assert.strictEqual(v.ok, true, v.error);
  const r = runQC({
    entry: baseEntry({ width: 1920, height: 1080, resolution: 'landscape', orientation: 'landscape', template: 'landscape-30' }),
    outMp4: mp4, row: { row: 10, platform: 'bilibili', footage: 'A-001' }, platforms: P,
    templateDir: 'landscape-30', projectDir: makeProject(d, { w: 1920, h: 1080 }),
    lintCacheDir: path.join(d, 'lint-cache'), ledger, asset: v.asset, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_passed', r.qc_reason);
  assert.strictEqual(r.rights_unverified, true, '待确认素材必须标出来');
  fs.rmSync(d, { recursive: true, force: true });
});

test('纯图形行（无 footage、无 asset）→ rights 关合法通过', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, audio: false });
  const r = runQC({
    entry: baseEntry(), outMp4: mp4, row: { row: 11, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: makeProject(d, { w: 1080, h: 1920 }),
    lintCacheDir: path.join(d, 'lint-cache'), ledger: loadLedger(), asset: null, outDur: 30, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_passed', r.qc_reason);
  assert.strictEqual(r.rights_unverified, undefined, '没素材不该冒出 rights_unverified');
  fs.rmSync(d, { recursive: true, force: true });
});

// ── 5) 好 case 全过（含一次真 hyperframes check，证明信封解析不是凭空写的）──
// projectDir 直接指真模板族目录（Task 4 已验 check 0 error），比自造假 HTML 更能证明解析正确。
test('好 case：真 hyperframes check + 真 mp4 → 四关全过，qc_detail 四项齐全', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1080, h: 1920, dur: 30, fps: 30, audio: false });
  const entry = baseEntry({ audio_mode: 'strip' });
  const r = runQC({
    entry, outMp4: mp4, row: { row: 12, platform: 'tiktok' }, platforms: P,
    templateDir: 'portrait-30', projectDir: path.join(LAB_HF_DIR, 'portrait-30'),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 30,
    // 不注入 lintRunner → 真跑 hyperframes check（labs 的 pin 版本）
  });
  assert.strictEqual(r.status, 'qc_passed', r.qc_reason);
  assert.ok(r.qc_detail.lint, 'lint 明细要在');
  assert.ok(r.qc_detail.probe, 'probe 明细要在');
  assert.ok(r.qc_detail.loud, 'loud 明细要在');
  assert.ok(r.qc_detail.rights, 'rights 明细要在');
  assert.ok(r.qc_detail.lint.version, '应记下 hyperframes 版本（可追溯）');
  assert.strictEqual(r.qc_detail.lint.source, 'run', '首次应真跑，不是缓存');
  fs.rmSync(d, { recursive: true, force: true });
});

// ── 6) v0.2 兼容：单条模式没有 row.platform，只有 --resolution（brief 要求「现有 manifest 语义不变」）
// 坑：resolveRow({}) 会缺省 tiktok（1080×1920），横版单条会被自己的门禁判死。
test('row 无 platform（v0.2 单条模式）→ 按 entry 声明的画幅验收，不强套 tiktok', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1920, h: 1080, dur: 15, fps: 30, audio: false });
  const r = runQC({
    entry: baseEntry({ width: 1920, height: 1080, resolution: 'landscape', orientation: 'landscape', template: 'landscape-template' }),
    outMp4: mp4, row: { row: 13 }, platforms: P, // 没有 platform 字段
    templateDir: 'landscape-template', projectDir: path.join(LAB_HF_DIR, 'landscape-template'),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 15, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_passed', r.qc_reason);
  assert.strictEqual(r.qc_detail.probe.expected.width, 1920, '期望宽应跟 entry，不是 tiktok 的 1080');
  assert.strictEqual(r.platform, undefined, '没写 platform 不该冒出 platform 字段');
  fs.rmSync(d, { recursive: true, force: true });
});

test('row 无 platform 且画幅与 entry 不符 → 仍 fail（兼容不等于放水）', () => {
  const d = tmp();
  const mp4 = makeMp4(d, { w: 1280, h: 720, dur: 15, fps: 30, audio: false });
  const r = runQC({
    entry: baseEntry({ width: 1920, height: 1080, resolution: 'landscape', orientation: 'landscape' }),
    outMp4: mp4, row: { row: 14 }, platforms: P,
    templateDir: 'landscape-template', projectDir: path.join(LAB_HF_DIR, 'landscape-template'),
    lintCacheDir: path.join(d, 'lint-cache'), asset: null, outDur: 15, lintRunner: stubLint(true),
  });
  assert.strictEqual(r.status, 'qc_failed');
  assert.match(r.qc_reason, /1920|1080/);
  fs.rmSync(d, { recursive: true, force: true });
});

// 单条模式（render.mjs）不知道档位时长：outDur 缺省应读模板声明的 data-duration，
// 否则「时长关」在单条模式下要么永远不查、要么拿错数字查。
test('outDur 缺省 → 读模板声明 data-duration（15s v0.2 模板 / 30s v0.3 模板）', () => {
  assert.strictEqual(readDeclaredDuration(path.join(LAB_HF_DIR, 'portrait-template', 'index.html')), 15);
  assert.strictEqual(readDeclaredDuration(path.join(LAB_HF_DIR, 'portrait-30', 'index.html')), 30);
  assert.strictEqual(readDeclaredDuration(path.join(LAB_HF_DIR, 'portrait-60', 'index.html')), 60);
  assert.strictEqual(readDeclaredDuration('/nope/index.html'), null);
});

test('outDur 未传 → 用声明时长判：15s 模板配 15s 片通过，配 30s 片 fail', () => {
  const d = tmp();
  const good = makeMp4(d, { w: 1080, h: 1920, dur: 15, fps: 30, audio: false, name: 'g.mp4' });
  const bad = makeMp4(d, { w: 1080, h: 1920, dur: 30, fps: 30, audio: false, name: 'b.mp4' });
  const common = { row: { row: 15 }, platforms: P, templateDir: 'portrait-template', projectDir: path.join(LAB_HF_DIR, 'portrait-template'), lintCacheDir: path.join(d, 'lint-cache'), asset: null, lintRunner: stubLint(true) };
  const r1 = runQC({ entry: baseEntry(), outMp4: good, ...common });
  assert.strictEqual(r1.status, 'qc_passed', r1.qc_reason);
  assert.strictEqual(r1.out_dur, 15, '应把用的档位时长记进 manifest');
  const r2 = runQC({ entry: baseEntry(), outMp4: bad, ...common });
  assert.strictEqual(r2.status, 'qc_failed');
  assert.match(r2.qc_reason, /时长/);
  fs.rmSync(d, { recursive: true, force: true });
});

// ── 7) render.mjs 已路由到 qc.mjs（Task 9 brief 第二半：把散落的 QC 段换掉）────────────
// renderStoryboard 产出的 entry 必须带 qc_detail 四关明细，不再只是裸 width/height/qc_reason。
import { renderStoryboard } from '../lib/render.mjs';
test('renderStoryboard 走 qc.mjs：strip 纯图形行 → qc_passed 且 qc_detail 四项齐全、out_dur=模板声明', async () => {
  const d = tmp();
  const r = await renderStoryboard({
    storyboard: { format: { width: 1080, height: 1920, fps: 30 } },
    outDir: d,
    row: 1,
    media: 'none',
  });
  assert.strictEqual(r.ok, true, r.entry && r.entry.qc_reason);
  assert.ok(r.entry.qc_detail, '必须走 runQC（有 qc_detail）');
  assert.ok(r.entry.qc_detail.lint && r.entry.qc_detail.probe && r.entry.qc_detail.loud && r.entry.qc_detail.rights, '四关明细都在');
  assert.strictEqual(r.entry.audio_mode, 'strip');
  assert.strictEqual(r.entry.out_dur, 15, '单条模式应落到 portrait-template 的 15s');
  fs.rmSync(d, { recursive: true, force: true });
});
