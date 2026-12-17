// audio-mode.mjs — 音轨策略四模式（Task 7，spec §6.5）
//
// 设计（ledger Task 7 Ruling）：hyperframes 渲染时 footage 一律 muted，
// 四条策略全部在**导出时**从源文件套音轨：
//   - hyperframes 不会替我做 ducking / 精确配比，渲染内混音拿不到 -27/-16 这种数；
//   - 从源文件套 = 每次结果可复现、可 QC（measureLoudness 实测），且输出是独立文件。
// 复用 audio.mjs 已验证的两遍 loudnorm。

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { normalizeAudio, measureLoudness, DEFAULT_LUFS } from './audio.mjs';

// spec §6.5 写死初值：源音压到 -27 当床，TTS 在上（目标 -16）
export const BED_LUFS = -27;

// 合法模式（与 validate-storyboard.mjs 的 AUDIO_MODE 一致）
export const AUDIO_MODES = ['strip', 'keep_normalized', 'tts_narrate', 'source_low_mix'];

const sh = (args, timeoutMs = 10 * 60 * 1000) =>
  execSync(`ffmpeg ${args.map((a) => JSON.stringify(a)).join(' ')}`, { stdio: ['ignore', 'pipe', 'pipe'], timeout: timeoutMs });

/**
 * 把 storyboard 翻成「这一行套哪条音轨」。render.mjs 与 verify 脚本共用这一份判据，
 * 免得两条入口各自推断一遍（v0.2 的分叉就是这么长出来的）。
 *
 * 判据（按优先级）：
 *   1) storyboard.audio_mode 显式 → 用它，永远赢。
 *   2) 没写 audio_mode 但声明了 audio（v0.2 老写法）→ 推断 tts_narrate。
 *      这条推断是为了不静默丢配音：老 storyboard 期望「有 audio 就有声」，
 *      若一律退 strip，升级后所有 v0.2 用例会静默变无声片（spec §3 反目标）。
 *   3) 都没有 → strip（spec §6.5 默认，搬运合规）。
 *
 * @returns {ok, mode, targetLufs, sourceAudioFile, ttsAudioFile, inferred, reason?}
 */
export function planAudioMode({ storyboard = {}, lufs, sourceAudioFile, ttsAudioFile, footageAvailable = true }) {
  const explicit = typeof storyboard.audio_mode === 'string' && storyboard.audio_mode;
  let mode;
  let inferred = false;
  if (explicit) {
    mode = storyboard.audio_mode;
  } else if (storyboard.audio) {
    mode = 'tts_narrate'; // v0.2 兼容：声明了 audio 就是要配音
    inferred = true;
  } else {
    mode = 'strip';
  }
  if (!AUDIO_MODES.includes(mode)) {
    return { ok: false, mode, reason: `audio_mode "${mode}" 不合法。可用：${AUDIO_MODES.join(' / ')}（缺省 strip）` };
  }
  const targetLufs = typeof lufs === 'number' ? lufs : DEFAULT_LUFS;

  // strip 明确丢源音与 TTS：传了也不用，避免「默认模式却把原声带出去」
  if (mode === 'strip') {
    return { ok: true, mode, targetLufs, sourceAudioFile: null, ttsAudioFile: null, inferred };
  }

  const hasSrc = sourceAudioFile && fs.existsSync(sourceAudioFile);
  const hasTts = ttsAudioFile && fs.existsSync(ttsAudioFile);

  if (mode === 'keep_normalized' && !hasSrc) {
    return {
      ok: false, mode, targetLufs, sourceAudioFile: null, ttsAudioFile: null, inferred,
      reason: footageAvailable
        ? 'keep_normalized 但拿不到源音轨（素材无音轨或未被抽取）—— 保留原声必须显式且素材真有音轨'
        : 'keep_normalized 但这一行没有素材（纯图形行无源音可保留）',
    };
  }
  if (mode === 'tts_narrate' && !hasTts) {
    return {
      ok: false, mode, targetLufs, sourceAudioFile: null, ttsAudioFile: null, inferred,
      reason: 'tts_narrate 但 TTS 产物缺失（edge-tts 合成失败或 storyboard 无可配音文本）',
    };
  }
  return {
    ok: true, mode, targetLufs,
    sourceAudioFile: hasSrc ? sourceAudioFile : null,
    ttsAudioFile: hasTts ? ttsAudioFile : null,
    inferred,
  };
}

/**
 * 抽纯音轨（bed 必须是「只有音频」的文件）。
 * 坑：管道里源往往是带画面的 mp4（物化后的 fit-rowXXX-src.mp4）。直接把它喂给
 * loudnorm 不报错，但后续 -map 0:a 时容易夹带出第二条视频流 —— 交付文件变双视频流。
 * 这里统一先抽成 mp3，loudnorm 也只在纯音频上做（两遍法更快）。
 */
function toAudioOnly(src, workDir, tag) {
  if (/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(src)) return src; // 已是纯音频，原样用
  const out = path.join(workDir, `${tag}-${process.pid}-extract.mp3`);
  sh(['-y', '-v', 'error', '-i', src, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', out]);
  return out;
}

/** 把音频文件响度归一到 targetLufs（两遍法）。失败抛。 */
function normalizeTo(file, targetLufs) {
  const r = normalizeAudio(file, targetLufs);
  if (!r.ok) throw new Error(`响度归一失败: ${r.reason}`);
}

/** 复制音轨文件到工作区、抽成纯音频并归一。返回新路径（归一后的 mp3）。 */
function prepBed(srcAudio, targetLufs, tag, workDir) {
  const extracted = toAudioOnly(srcAudio, workDir, `${tag}-x`);
  const bed = extracted === srcAudio
    ? path.join(workDir, `${tag}-${process.pid}.mp3`)
    : extracted;
  if (bed !== extracted) fs.copyFileSync(extracted, bed);
  normalizeTo(bed, targetLufs);
  if (extracted !== srcAudio && fs.existsSync(extracted) && extracted !== bed) {
    try { fs.unlinkSync(extracted); } catch (_) {}
  }
  return bed;
}

/**
 * 按 audio_mode 给渲染完成的视频套音轨，写到 out（不覆盖输入）。
 * @param {object} p
 *   p.videoFile        渲染完成的 mp4（footage muted，可能无音轨）
 *   p.out              交付文件路径
 *   p.mode             'strip' | 'keep_normalized' | 'tts_narrate' | 'source_low_mix'
 *   p.targetLufs       目标响度（Task 1 resolveRow().lufs；缺省 -16）
 *   p.sourceAudioFile  素材源音轨（keep/mix 用；可直接传素材 mp4，内部抽音轨）
 *   p.ttsAudioFile     edge-tts 产物 mp3（tts_narrate/mix 用；可缺省）
 * @returns {ok, out, audio, lufs, reason?}
 */
export function applyAudioMode({ videoFile, out, mode, targetLufs = -16, sourceAudioFile, ttsAudioFile }) {
  const workDir = path.dirname(out);
  fs.mkdirSync(workDir, { recursive: true });
  const hasSrc = sourceAudioFile && fs.existsSync(sourceAudioFile);
  const hasTts = ttsAudioFile && fs.existsSync(ttsAudioFile);

  if (mode === 'strip') {
    // 交付文件不带音轨（lufs=null，QC 不算失败）
    sh(['-y', '-v', 'error', '-i', videoFile, '-an', '-c:v', 'copy', out]);
    return { ok: true, out, audio: 'none', lufs: null };
  }

  if (mode === 'keep_normalized') {
    if (!hasSrc) return { ok: false, out, audio: 'none', reason: 'keep_normalized 但源音轨缺失' };
    const bed = prepBed(sourceAudioFile, targetLufs, 'bed', workDir);
    sh(['-y', '-v', 'error', '-i', bed, '-i', videoFile, '-map', '0:a', '-map', '1:v', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', out]);
    fs.unlinkSync(bed);
    const m = measureLoudness(out);
    return { ok: true, out, audio: 'kept', lufs: m.ok ? m.integrated : null };
  }

  if (mode === 'tts_narrate') {
    if (!hasTts) return { ok: false, out, audio: 'none', reason: 'tts_narrate 但 TTS 产物缺失' };
    const bed = prepBed(ttsAudioFile, targetLufs, 'tts', workDir);
    sh(['-y', '-v', 'error', '-i', bed, '-i', videoFile, '-map', '0:a', '-map', '1:v', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', out]);
    fs.unlinkSync(bed);
    const m = measureLoudness(out);
    return { ok: true, out, audio: 'tts', lufs: m.ok ? m.integrated : null };
  }

  if (mode === 'source_low_mix') {
    // 源音压到 BED_LUFS 当床 + TTS 归一到 targetLufs 在上；缺 TTS 退化为只上源音床（不硬失败）
    const parts = [];
    const cleaned = [];
    if (hasSrc) {
      const bed = prepBed(sourceAudioFile, BED_LUFS, 'src', workDir);
      parts.push(bed);
      cleaned.push(bed);
    }
    if (hasTts) {
      const bed = prepBed(ttsAudioFile, targetLufs, 'ttsb', workDir);
      parts.push(bed);
      cleaned.push(bed);
    }
    if (parts.length === 0) return { ok: false, out, audio: 'none', reason: 'source_low_mix 但源音与 TTS 都缺' };

    if (parts.length === 1) {
      sh(['-y', '-v', 'error', '-i', parts[0], '-i', videoFile, '-map', '0:a', '-map', '1:v', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', out]);
    } else {
      // 两轨 amix（床在下、TTS 在上）。
      // ⚠️ normalize=0 不是可调偏好，是配比生效的前提：实测（ffmpeg 9.0.2）
      //    床 -27 + TTS -16 走 amix 默认（normalize=1）→ 成片 I = -21.7（配比被抹平）；
      //    加 normalize=0 → I = -15.7，TTS 在上、床在下才是真的。
      sh(['-y', '-v', 'error', '-i', parts[0], '-i', parts[1], '-i', videoFile,
        '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0[m]',
        '-map', '[m]', '-map', '2:v', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', out]);
    }
    for (const p of cleaned) if (fs.existsSync(p)) fs.unlinkSync(p);
    const m = measureLoudness(out);
    return { ok: true, out, audio: 'mix', lufs: m.ok ? m.integrated : null };
  }

  return { ok: false, out, audio: 'none', reason: `未知 audio_mode "${mode}"。可用：${AUDIO_MODES.join(' / ')}（缺省 strip）` };
}
