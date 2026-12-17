// validate-storyboard.mjs 契约测试（Task 2：v0.3 schema 扩展）
// 运行：node --test gen/tests/validate-storyboard.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { validateStoryboard } from '../validate-storyboard.mjs';

// 最小合法 storyboard（v0.2 既有字段）
const base = () => ({
  brief: '测试主题',
  mode: 'manual',
  format: 'portrait',
  segments: [
    { id: 's1', start: 0, duration: 5, content: { type: 'headline' } },
    { id: 's2', start: 5, duration: 7, content: { type: 'steps' } },
  ],
});

// ── audio_mode ──
test('audio_mode 缺省不报错（缺省即 strip）', () => {
  const r = validateStoryboard(base());
  assert.strictEqual(r.ok, true);
});

test('audio_mode 四个合法值通过', () => {
  for (const m of ['strip', 'keep_normalized', 'tts_narrate', 'source_low_mix']) {
    const s = base();
    s.audio_mode = m;
    assert.strictEqual(validateStoryboard(s).ok, true, `audio_mode=${m} 应合法`);
  }
});

test('audio_mode 未知值报错', () => {
  const s = base();
  s.audio_mode = 'keep_loud';
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('audio_mode')), r.errors.join('; '));
});

// ── captions（顶层模式配置）──
// 模式名回答「时序从哪来」（ledger Task 2 Ruling）：tts=TTS 边界（句级，spike S1 证明无词级）
// / segment=storyboard 段落时序 / none。plan 原写的 "word" 已被 spike 证伪，故不采用。
test('captions 三模式合法', () => {
  for (const m of ['tts', 'segment', 'none']) {
    const s = base();
    s.captions = { mode: m };
    // 各模式的最低配套：tts 要有 audio.tts，segment 要有文案（另有专测钉这两条）
    if (m === 'tts') s.audio = { tts: [{ segment: 's1', text: '第一步' }] };
    if (m === 'segment') s.segments[0].captions = ['先把表面清理干净'];
    assert.strictEqual(validateStoryboard(s).ok, true, `captions.mode=${m} 应合法: ` + validateStoryboard(s).errors.join('; '));
  }
});

test('captions.mode 未知值报错并列出可用模式', () => {
  const s = base();
  s.captions = { mode: 'karaoke' };
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('captions.mode')), r.errors.join('; '));
  assert.ok(r.errors.some((e) => e.includes('tts')), r.errors.join('; '));
});

test('captions.mode=word 被拒（spike S1 证伪：edge-tts 无词级时序），错误指向 tts', () => {
  const s = base();
  s.captions = { mode: 'word' };
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('tts')), r.errors.join('; '));
});

test('captions.mode=tts 但没有 audio.tts → 报错（TTS 时序只能来自 TTS）', () => {
  const s = base();
  s.captions = { mode: 'tts' };
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('audio.tts')), r.errors.join('; '));
});

test('captions.mode=tts 且有 audio.tts → 合法', () => {
  const s = base();
  s.captions = { mode: 'tts' };
  s.audio = { tts: [{ segment: 's1', text: '第一步' }] };
  assert.strictEqual(validateStoryboard(s).ok, true);
});

test('captions.mode=segment 但没有任何文案 → 报错（不许静默出无字幕片）', () => {
  const s = base();
  s.captions = { mode: 'segment' };
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('captions')), r.errors.join('; '));
});

test('captions.mode=segment 且 segments 带 captions 文案 → 合法', () => {
  const s = base();
  s.captions = { mode: 'segment' };
  s.segments[0].captions = ['先把表面清理干净'];
  assert.strictEqual(validateStoryboard(s).ok, true);
});

test('captions.lang 必须是字符串', () => {
  const s = base();
  s.captions = { mode: 'segment', lang: 123 };
  s.segments[0].captions = ['中文文案'];
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('captions.lang')), r.errors.join('; '));
});

// ── fit ──
test('fit 枚举 crop/pad 合法，其他报错', () => {
  const ok = base();
  ok.fit = 'pad';
  assert.strictEqual(validateStoryboard(ok).ok, true);
  const bad = base();
  bad.fit = 'stretch';
  const r = validateStoryboard(bad);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('fit')), r.errors.join('; '));
});

// ── footage（asset_id 引用；存在性归 ledger 层）──
test('footage 接受字符串（存在性由 ledger 层管，此层只管类型）', () => {
  const s = base();
  s.footage = 'A-001';
  assert.strictEqual(validateStoryboard(s).ok, true);
});

test('footage 非字符串报错', () => {
  const s = base();
  s.footage = { path: 'D:/x.mp4' };
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('footage')), r.errors.join('; '));
});

// ── platform（只校类型；成员性归 batch/平台层，Task 1 已钉）──
test('platform 必须是字符串', () => {
  const ok = base();
  ok.platform = 'xhs';
  assert.strictEqual(validateStoryboard(ok).ok, true);
  const bad = base();
  bad.platform = 7;
  const r = validateStoryboard(bad);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('platform')), r.errors.join('; '));
});

// ── 死旋钮清除 ──
test('variables 里写 duration 现在报错（无模板消费，spec §6.2 已删）', () => {
  const s = base();
  s.variables = { headline: '标题', duration: '60' };
  const r = validateStoryboard(s);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('duration')), r.errors.join('; '));
});

// ── v0.2 既有契约不坏（回归） ──
test('v0.2 既有合法 storyboard 仍合法', () => {
  const s = base();
  s.variables = { headline: '三个清洁技巧', cta: '关注看更多' };
  s.audio = { loudness_lufs: -16 };
  s.segments[2] = { id: 's3', start: 12, duration: 3, content: { type: 'caption' } };
  assert.strictEqual(validateStoryboard(s).ok, true, validateStoryboard(s).errors.join('; '));
});

test('v0.2 既有坏例仍被拒：mode 非法 + 未知变量键', () => {
  const r = validateStoryboard({ brief: 'x', mode: 'telepathy', segments: [{ id: 's1', start: 0, duration: 5 }], variables: { notAVariable: 'Y' } });
  assert.strictEqual(r.ok, false);
});
