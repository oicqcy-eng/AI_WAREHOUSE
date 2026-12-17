// audio-mode.mjs 契约测试（Task 7：音轨策略四模式）
// 运行：node --test gen/tests/audio-mode.test.mjs
// 设计（ledger Task 7 Ruling）：hyperframes 渲染时 footage 一律 muted（渲染产物静音），
// 四条音轨策略全部在**导出时**从源文件套上 —— 这样 source_low_mix 的精确配比（-27 bed / -16 TTS）
// 才做得到（hyperframes 不会替我做 ducking）。复用 audio.mjs 已验证的两遍 loudnorm。
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { applyAudioMode, planAudioMode, BED_LUFS } from '../lib/audio-mode.mjs';
import { measureLoudness } from '../lib/audio.mjs';

// 造一个 6s 静音视频 + 一段 6s 源音 + 一段 TTS（用 sine 音代 TTS，隔离 hyperframes）
function makeFixtures() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'amode-'));
  const silentVideo = path.join(tmp, 'silent.mp4');
  const sourceAudio = path.join(tmp, 'source.mp3');
  const ttsAudio = path.join(tmp, 'tts.mp3');
  execSync(
    `ffmpeg -y -v error -f lavfi -i "color=c=navy:s=320x240:d=6" -f lavfi -i "anullsrc=r=44100:cl=stereo:d=6" -shortest -c:v libx264 -pix_fmt yuv420p -an ${JSON.stringify(silentVideo)}`,
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  // 源音：响度偏低的正弦（-30 LUFS 附近），保证 loudnorm 有活可干
  execSync(
    `ffmpeg -y -v error -f lavfi -i "sine=frequency=440:duration=6,volume=0.06" -c:a libmp3lame ${JSON.stringify(sourceAudio)}`,
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  execSync(
    `ffmpeg -y -v error -f lavfi -i "sine=frequency=660:duration=6,volume=0.12" -c:a libmp3lame ${JSON.stringify(ttsAudio)}`,
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return { tmp, silentVideo, sourceAudio, ttsAudio, cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

function outAudioTrack(file) {
  const raw = execSync(`ffprobe -v error -select_streams a -show_entries stream=codec_type -of csv=p=0 ${JSON.stringify(file)}`).toString();
  return raw.trim().length > 0;
}

/** 数容器里的视频/音频流条数（夹带视频流的 bed 会在这里暴露） */
function streamCounts(file) {
  const raw = JSON.parse(
    execSync(`ffprobe -v error -show_entries stream=codec_type -of json ${JSON.stringify(file)}`).toString(),
  );
  const s = raw.streams || [];
  return {
    video: s.filter((x) => x.codec_type === 'video').length,
    audio: s.filter((x) => x.codec_type === 'audio').length,
  };
}

test('strip → 交付文件无音轨', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-strip.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'strip', out });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(outAudioTrack(out), false, 'strip 交付文件不应有音轨');
  fx.cleanup();
});

test('keep_normalized → 源音归一到目标 LUFS（±2 内）', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-keep.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'keep_normalized', targetLufs: -16, sourceAudioFile: fx.sourceAudio, out });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(outAudioTrack(out), true, 'keep 交付文件应有音轨');
  const m = measureLoudness(out);
  assert.strictEqual(m.ok, true, m.reason);
  assert.ok(Math.abs(m.integrated - -16) <= 2, `归一应命中 -16±2，实测 ${m.integrated}`);
  fx.cleanup();
});

test('tts_narrate → 只上 TTS 轨并归一（源音被丢弃）', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-tts.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'tts_narrate', targetLufs: -16, ttsAudioFile: fx.ttsAudio, out });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  const m = measureLoudness(out);
  assert.strictEqual(m.ok, true, m.reason);
  assert.ok(Math.abs(m.integrated - -16) <= 2, `TTS 轨应命中 -16±2，实测 ${m.integrated}`);
  fx.cleanup();
});

test('source_low_mix → 源音降床 + TTS 在上，混合后有声且响度低于单独 TTS', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-mix.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'source_low_mix', targetLufs: -16, sourceAudioFile: fx.sourceAudio, ttsAudioFile: fx.ttsAudio, out });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(outAudioTrack(out), true, 'mix 交付文件应有音轨');
  const m = measureLoudness(out);
  assert.strictEqual(m.ok, true, m.reason);
  // 混音（床 -27 + TTS -16）实测应落在 -16 附近但不会更响
  assert.ok(m.integrated <= -14 && m.integrated >= -30, `混音响度应合理，实测 ${m.integrated}`);
  fx.cleanup();
});

test('缺 TTS 文件时 source_low_mix 退化为源音 bed（不硬失败）', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-mix2.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'source_low_mix', targetLufs: -16, sourceAudioFile: fx.sourceAudio, ttsAudioFile: path.join(fx.tmp, 'nope.mp3'), out });
  // 缺 TTS 时应降级：只用源音归一（而不是失败）
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(outAudioTrack(out), true);
  fx.cleanup();
});

test('BED_LUFS 常量 = -27（spec 写死初值）', () => {
  assert.strictEqual(BED_LUFS, -27);
});

// ── Task 7 真机暴露的缺陷：amix 默认 normalize=1 会把「写死的 -27/-16 配比」重新归一化掉 ──
// 实测（ffmpeg 9.0.2）：床 -27 + TTS -16 经 amix 默认混音后 I = -21.7，配比没了；
// 加 normalize=0 后 I = -15.7，才真的做到「TTS 在上、床在下」。
test('source_low_mix 保住写死配比：床 -27 + TTS -16 → 成片响度接近 TTS（±1.5），不是 -21', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-mix-ratio.mp4');
  const r = applyAudioMode({
    videoFile: fx.silentVideo, mode: 'source_low_mix', targetLufs: -16,
    sourceAudioFile: fx.sourceAudio, ttsAudioFile: fx.ttsAudio, out,
  });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  const m = measureLoudness(out);
  assert.strictEqual(m.ok, true, m.reason);
  assert.ok(
    m.integrated >= -17.5 && m.integrated <= -14.5,
    `混音应保住 TTS 电平（-16±1.5），实测 ${m.integrated}（amix 默认 normalize 会把配比吃掉）`,
  );
  fx.cleanup();
});

// 源「音轨」允许直接传素材视频（管道里素材就是 mp4）：bed 必须是纯音频，交付文件只 1 视频 + 1 音频
test('sourceAudioFile 传素材视频 → 交付文件恰好 1 视频 + 1 音频（bed 不夹带视频流）', () => {
  const fx = makeFixtures();
  const srcMp4 = path.join(fx.tmp, 'src-with-audio.mp4');
  execSync(
    `ffmpeg -y -v error -f lavfi -i "color=c=teal:s=320x240:d=6" -f lavfi -i "sine=frequency=330:duration=6,volume=0.08" -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac ${JSON.stringify(srcMp4)}`,
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const out = path.join(fx.tmp, 'out-keep-from-video.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'keep_normalized', targetLufs: -16, sourceAudioFile: srcMp4, out });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  const counts = streamCounts(out);
  assert.strictEqual(counts.video, 1, `视频流应恰好 1，实际 ${counts.video}`);
  assert.strictEqual(counts.audio, 1, `音频流应恰好 1，实际 ${counts.audio}`);
  const m = measureLoudness(out);
  assert.ok(Math.abs(m.integrated - -16) <= 2, `应命中 -16±2，实测 ${m.integrated}`);
  fx.cleanup();
});

// 未知模式必须硬失败（不静默当 strip 出无音轨片）
test('未知 audio_mode → ok:false 且 reason 点名四个合法值', () => {
  const fx = makeFixtures();
  const out = path.join(fx.tmp, 'out-bad.mp4');
  const r = applyAudioMode({ videoFile: fx.silentVideo, mode: 'keep', out });
  assert.strictEqual(r.ok, false);
  assert.match(r.reason, /strip/);
  assert.match(r.reason, /source_low_mix/);
  fx.cleanup();
});

// planAudioMode：render.mjs 用它把 storyboard 翻成「套哪条轨」。
// 关键契约：显式 audio_mode 永远赢；v0.2 的 audio 声明推断为 tts_narrate（不静默丢配音）。
test('planAudioMode：无 audio 声明 → strip（默认，搬运合规）', () => {
  const p = planAudioMode({ storyboard: {} });
  assert.strictEqual(p.mode, 'strip');
  assert.strictEqual(p.inferred, false);
});
test('planAudioMode：v0.2 声明了 audio 但没写 audio_mode → 推断 tts_narrate（绝不静默丢配音）', () => {
  const p = planAudioMode({ storyboard: { audio: { tts: [{ segment: 's1', text: '测试' }] } } });
  assert.strictEqual(p.mode, 'tts_narrate');
  assert.strictEqual(p.inferred, true);
});
test('planAudioMode：显式 audio_mode 优先于 audio 声明推断', () => {
  const p = planAudioMode({ storyboard: { audio: {}, audio_mode: 'keep_normalized' } });
  assert.strictEqual(p.mode, 'keep_normalized');
  assert.strictEqual(p.inferred, false);
});
test('planAudioMode：keep_normalized 没有素材源音 → 报 reason（不出「保留原声」的静音片）', () => {
  const p = planAudioMode({ storyboard: { audio_mode: 'keep_normalized' }, sourceAudioFile: null });
  assert.strictEqual(p.ok, false);
  assert.match(p.reason, /源音/);
});
test('planAudioMode：tts_narrate 没有 TTS 产物 → 报 reason（review focus 3）', () => {
  const p = planAudioMode({ storyboard: { audio_mode: 'tts_narrate' }, ttsAudioFile: path.join(os.tmpdir(), 'definitely-missing-tts.mp3') });
  assert.strictEqual(p.ok, false);
  assert.match(p.reason, /TTS/);
});
test('planAudioMode：strip 明确丢弃源音与 TTS（传了也不用）', () => {
  const p = planAudioMode({
    storyboard: { audio_mode: 'strip' },
    sourceAudioFile: 'D:/副业/成片/山水_香榧林.mp4',
    ttsAudioFile: 'D:/whatever/vo.mp3',
  });
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.sourceAudioFile, null);
  assert.strictEqual(p.ttsAudioFile, null);
});
test('planAudioMode：targetLufs 取平台表（landscape -14），无平台上下文退 -16', () => {
  assert.strictEqual(planAudioMode({ storyboard: {}, lufs: -14 }).targetLufs, -14);
  assert.strictEqual(planAudioMode({ storyboard: {} }).targetLufs, -16);
});
