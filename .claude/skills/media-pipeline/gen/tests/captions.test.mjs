// captions.mjs 契约测试（Task 6：composition 内字幕，tts/segment/none 三模式）
// 运行：node --test gen/tests/captions.test.mjs
// spike S1：edge-tts 7.4.2 只有句级 SentenceBoundary（无词级），故模式名是 tts 而非 word，
// 时序来源是「句」。函数名按真实行为叫 ...WithSentences，不再叫 ...WithWords（ledger Task 2 Ruling）。
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { injectCaptions } from '../lib/captions.mjs';
import { synthesizeTTSWithSentences } from '../lib/audio.mjs';

// 造一个最小 composition（含 #caption-lane 槽，与 Task 4 模板同构）
function makeProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-test-'));
  fs.writeFileSync(
    path.join(dir, 'index.html'),
    `<div id="caption-lane" data-start="0" data-duration="30" data-track-index="2"></div>`
  );
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

// ── tts 模式：注入句子时序（spike S1 的 SentenceBoundary 形状）──
test('tts 模式：句子按时序注入字幕槽，data-start/duration 单调递增无重叠', () => {
  const { dir, cleanup } = makeProject();
  const sentences = [
    { start: 0, dur: 2.8, text: '第一步，先把表面清理干净。' },
    { start: 2.8, dur: 2.5, text: '第二步，静置三十分钟。' },
  ];
  const r = injectCaptions({ projectDir: dir, mode: 'tts', sentences });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(r.count, 2);
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const caps = [...html.matchAll(/class="cap"[^>]*data-start="([\d.]+)"[^>]*data-duration="([\d.]+)"/g)];
  assert.strictEqual(caps.length, 2);
  const t0 = Number(caps[0][1]);
  const t1 = Number(caps[1][1]);
  assert.ok(t1 >= t0 + Number(caps[0][2]) - 0.01, '字幕条不许重叠');
  assert.ok(html.includes('第一步'));
  cleanup();
});

test('tts 模式：超长子句按标点分片，每条 ≤ 24 字', () => {
  const { dir, cleanup } = makeProject();
  // 33 字无标点的连续长段 → 必被切成多条
  const sentences = [{ start: 0, dur: 8, text: '第一步先把表面擦干净第二步静置等待第三步水渍一刮即第四步油污一喷即化' }];
  const r = injectCaptions({ projectDir: dir, mode: 'tts', sentences });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.ok(r.count >= 2, `超长子句应切成 ≥2 条，实际 ${r.count}`);
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const texts = [...html.matchAll(/class="cap"[^>]*>([^<]*)</g)].map((m) => m[1]);
  for (const t of texts) assert.ok(t.length <= 24, `字幕条超 24 字: "${t}"`);
  cleanup();
});

test('tts 模式：短句（≤24 字）整句保留不拆（避免同一句内闪跳）', () => {
  const { dir, cleanup } = makeProject();
  const sentences = [{ start: 0, dur: 4, text: '第一步，擦干净。' }];
  const r = injectCaptions({ projectDir: dir, mode: 'tts', sentences });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.count, 1, `9 字句应整条，实际 ${r.count}`);
  cleanup();
});

// ── segment 模式：按 segments 出整段字幕 ──
test('segment 模式：segments[].captions 按 start/duration 烧段', () => {
  const { dir, cleanup } = makeProject();
  const storyboard = {
    segments: [
      { id: 's1', start: 0, duration: 5, captions: ['先把表面清理干净'] },
      { id: 's2', start: 5, duration: 7, captions: ['水渍一刮即干'] },
    ],
  };
  const r = injectCaptions({ projectDir: dir, mode: 'segment', storyboard });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(r.count, 2);
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(html.includes('水渍一刮即干'));
  const starts = [...html.matchAll(/class="cap"[^>]*data-start="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.deepStrictEqual(starts.sort((a, b) => a - b), [0, 5]);
  cleanup();
});

test('segment 模式但 storyboard 无文案 → ok:false（Task 2 已挡，这里防绕过）', () => {
  const { dir, cleanup } = makeProject();
  const r = injectCaptions({ projectDir: dir, mode: 'segment', storyboard: { segments: [] } });
  assert.strictEqual(r.ok, false);
  cleanup();
});

// ── none 模式：幂等清空 ──
test('none 模式幂等：清掉旧字幕，再注入一次文件不变', () => {
  const { dir, cleanup } = makeProject();
  injectCaptions({ projectDir: dir, mode: 'tts', sentences: [{ start: 0, dur: 2, text: '旧字幕' }] });
  const r1 = injectCaptions({ projectDir: dir, mode: 'none' });
  assert.strictEqual(r1.ok, true);
  const after1 = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const r2 = injectCaptions({ projectDir: dir, mode: 'none' });
  const after2 = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.strictEqual(r1.count, 0);
  assert.ok(!after1.includes('旧字幕'), 'none 必须清掉旧字幕');
  assert.strictEqual(after1, after2, '二次 none 幂等');
  cleanup();
});

// ── review focus 3：TTS 失败 → 不许静默出无声无字幕片 ──
test('synthesizeTTSWithSentences 失败（py 指向不存在）→ ok:false + reason，不给时序', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-tts-'));
  const storyboard = { audio: { tts: [{ segment: 's1', text: '第一步' }] } };
  const r = synthesizeTTSWithSentences(storyboard, path.join(tmp, 'vo.mp3'), { pyBin: '/nonexistent/py-nope' });
  assert.strictEqual(r.ok, false);
  assert.ok(r.reason, '必须带 reason');
  assert.ok(!Array.isArray(r.sentences), '失败时不给句时序');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('tts 模式收到 sentences 缺失 → ok:false（review focus 3：无时序来源时拒绝注入）', () => {
  const { dir, cleanup } = makeProject();
  const r = injectCaptions({ projectDir: dir, mode: 'tts' });
  assert.strictEqual(r.ok, false);
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(!/class="cap"/.test(html), '失败不得写入字幕');
  cleanup();
});

// ── 真机验收（plan Step 3）：edge-tts 在线时跑一次，句级时序与听感一致 ──
test('真机：synthesizeTTSWithSentences 出 ≥1 句且时间轴单调（离线则 skip）', { timeout: 60_000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-live-'));
  // collectTtsText 读 segments/variables，不读 audio.tts，故文本放这里
  const storyboard = {
    brief: '真机 TTS 时序',
    mode: 'manual',
    variables: { headline: '第一步，擦干净。' , sub: '第二步，晾干。' },
  };
  const r = synthesizeTTSWithSentences(storyboard, path.join(tmp, 'vo.mp3'));
  if (!r.ok) {
    console.log('edge-tts/py 不可用（离线？）:', r.reason, '— 跳过真机验收');
    fs.rmSync(tmp, { recursive: true, force: true });
    return;
  }
  assert.ok(fs.existsSync(r.outPath), 'mp3 产出');
  const s = r.sentences;
  assert.ok(Array.isArray(s) && s.length >= 1, `至少一句，实际 ${JSON.stringify(s)}`);
  for (let i = 1; i < s.length; i++) assert.ok(s[i].start >= s[i - 1].start, '时间轴单调');
  fs.rmSync(tmp, { recursive: true, force: true });
});
