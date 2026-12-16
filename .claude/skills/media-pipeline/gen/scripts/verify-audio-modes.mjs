// Task 7 Step 3 真机验收：A-001 素材跑 4 个 audio_mode，draft 渲染 + 导出套音轨 + ffprobe
// 用法：node gen/scripts/verify-audio-modes.mjs
// 输出：tmp/gen/amode-verify/ 下 4 条成片，脚本打印每条的 {mode, 有音轨?, 实测 LUFS}
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { LAB_HF, ensureHyperframesPinned } from '../lib/storyboard.mjs';
import { validateAsset, loadLedger } from '../lib/ledger.mjs';
import { materializeRow, injectFootage } from '../lib/materialize.mjs';
import { ffprobeDims } from '../lib/render.mjs';
import { measureLoudness } from '../lib/audio.mjs';
import { applyAudioMode } from '../lib/audio-mode.mjs';

const SRC = 'D:/副业/成片/山水_香榧林.mp4';
const RUN = path.resolve(LAB_HF, '..', '..', '..', 'tmp', 'gen', 'amode-verify');
fs.rmSync(RUN, { recursive: true, force: true });
fs.mkdirSync(RUN, { recursive: true });

const ledger = loadLedger();
const v = validateAsset(ledger, 'A-001');
if (!v.ok) throw new Error(v.error);
const asset = v.asset;

const HF_BIN = path.join(LAB_HF, 'node_modules', '.bin', process.platform === 'win32' ? 'hyperframes.cmd' : 'hyperframes');
ensureHyperframesPinned();

// 源音轨：从原素材单独抽一份供 keep_normalized / source_low_mix
// 坑：输出文件扩展名决定 muxer（.mp3 = MP3 muxer），此时 -c:a aac 会被拒
// （"Exactly one MP3 audio stream is required"）。同名就配 libmp3lame，别混。
const srcAudio = path.join(RUN, 'source-audio.mp3');
execSync(
  `ffmpeg -y -v error -i ${JSON.stringify(SRC)} -t 30 -vn -c:a libmp3lame -b:a 192k ${JSON.stringify(srcAudio)}`,
  { stdio: ['ignore', 'pipe', 'pipe'] }
);

const MODES = [
  { mode: 'strip', targetLufs: -16, note: '无音轨' },
  { mode: 'keep_normalized', targetLufs: -16, note: '源音归一' },
  { mode: 'tts_narrate', targetLufs: -16, note: '仅 TTS（此例无 TTS 文本，退化为无音轨→验证缺 TTS 不硬失败）' },
  { mode: 'source_low_mix', targetLufs: -16, note: '源音床 -27 + TTS（无 TTS → 只上源音床）' },
];

let rowNo = 1;
const report = [];
for (const M of MODES) {
  const row = { row: rowNo++, width: 1920, height: 1080 };
  const r = materializeRow({ row, asset, templateDir: 'landscape-30', runDir: RUN });
  if (!r.ok) throw new Error(r.error);
  injectFootage({ projectDir: r.projectDir, mediaPlan: r.mediaPlan, dur: 30, clipFrom: 0 });

  // 渲染（footage muted；--output 直接出 draft）
  const out = path.join(RUN, `amode-${M.mode}.mp4`);
  const args = ['render', '--quality', 'draft', '--output', out, '--json'];
  const cmd = [JSON.stringify(HF_BIN), ...args.map((a) => JSON.stringify(a))].join(' ');
  try {
    execSync(cmd, { cwd: r.projectDir, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15 * 60 * 1000 });
  } catch (e) {
    report.push({ mode: M.mode, ok: false, reason: String(e.message).slice(0, 200) });
    r.cleanup();
    continue;
  }

  // 导出套音轨（strip/keep/mix 用源音；tts_narrate 本例无 TTS 文本 → 预期 ok:false 不硬失败）
  const finalOut = path.join(RUN, `final-${M.mode}.mp4`);
  const ap = applyAudioMode({
    videoFile: out,
    out: finalOut,
    mode: M.mode,
    targetLufs: M.targetLufs,
    sourceAudioFile: M.mode === 'keep_normalized' || M.mode === 'source_low_mix' ? srcAudio : null,
    ttsAudioFile: null,
  });
  const m = measureLoudness(finalOut);
  report.push({
    mode: M.mode,
    ok: ap.ok,
    audio: ap.audio,
    hasTrack: fs.existsSync(finalOut) && ffprobeDims(finalOut).audio !== null,
    lufs: ap.ok ? m.ok ? m.integrated : null : null,
    note: M.note,
    apReason: ap.reason || '',
  });
  fs.rmSync(out, { force: true });
  r.cleanup();
}

console.log(JSON.stringify(report, null, 2));
fs.rmSync(RUN, { recursive: true, force: true }); // 真机验收后清理（tmp/ 铁律）
const fails = report.filter((x) => x.ok === false && !/TTS 产物缺失/.test(x.apReason));
if (fails.length) {
  console.error('FAIL:', JSON.stringify(fails));
  process.exit(1);
}
console.log('AMODE-VERIFY OK（tts_narrate 缺 TTS 的受控失败不计）');
