// render.mjs — 单条 storyboards → MP4 + manifest 行的唯一管线实现
//
// 为什么要有这个文件：此前「形态解析 → 模板选择 → 素材瀑布 → TTS → hyperframes render →
// 出口 ffprobe QC → manifest」整条链在 gen-video.mjs 与 batch-gen.mjs 各写了一份。
// 两份立刻分叉：batch 那份没有 TTS、没有响度归一，于是批量出片带的是模板静音占位
// （实测 -70 LUFS）却照样标 qc_passed。分叉的修复方式不是改两份，是只留一份。
//
// 返回约定：{ ok, entry }。entry 就是 manifest 的那一行，字段与 SKILL.md「产出契约」一致。
// 不在这里 process.exit —— batch 需要知道单行失败但继续跑（或按 fail-fast 决定是否继续）。

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

import { LAB_HF, ensureHyperframesPinned } from './storyboard.mjs';
import { synthesizeTTS, DEFAULT_LUFS } from './audio.mjs';
import { planAudioMode, applyAudioMode } from './audio-mode.mjs';
import { resolveRow, loadPlatforms, pickGrade } from './platform.mjs';
import { runQC } from './qc.mjs';
import { resolveFormat, BELOW_SPEC } from '../validate-storyboard.mjs';

/** 形态 + 档位 → 模板目录名（对应 labs/hyperframes/<dir>/，Task 4 建） */
export function pickTemplate(fmt, grade = 30) {
  if (fmt.orientation === 'landscape') return `landscape-${grade}`;
  if (fmt.orientation === 'portrait') return `portrait-${grade}`;
  if (fmt.orientation === 'square') return `square-${grade}`;
  return null; // 形态尚无模板
}

/** 出口 ffprobe 实测的唯一实现已挪到 qc.mjs（Task 9「收编散落逻辑」），这里转发导出，
 *  让 materialize.mjs / verify-audio-modes.mjs 的既有 import 路径不变。 */
export { ffprobeDims } from './qc.mjs';

function failEntry(row, reason) {
  return {
    row,
    status: 'qc_failed',
    video_path: null,
    qc_reason: reason,
    render_time_sec: 0,
    generated_at: new Date().toISOString(),
  };
}

/**
 * 渲染一条 storyboard。
 * opts: { storyboard, outDir, row=1, outName, resolution='auto', media='auto', genConfig={},
 *         sourceAudioFile?, lufsOverride?,
 *         rowSpec?, projectDir?, lintCacheDir?, ledger?, asset?, outDur? }
 * outName 缺省用 `row${rowPad}_${fmt.resolution}.mp4`（单条传 srcMode 会得到 output_manual_portrait.mp4，见下）。
 * sourceAudioFile：素材源音轨（keep_normalized / source_low_mix 用；直接传素材 mp4 也行，audio-mode 内部抽音轨）。
 * lufsOverride：调用方指定目标响度（覆盖平台表，验证脚本用）。
 * rowSpec：批次行的「意图」字段（platform / footage / dur），QC 四关按它验收；
 *          单条模式不传 → QC 按 storyboard 自己声明的画幅与时长验收（v0.2 语义不变）。
 * projectDir / lintCacheDir / ledger / asset / outDur：透传给 runQC（batch 走物化目录时才有）。
 * 返回 { ok, entry }，任何阶段失败都归为 entry.status='qc_failed'，绝不抛（除依赖缺失）。
 */
export async function renderStoryboard(opts) {
  const {
    storyboard,
    outDir,
    row = 1,
    outName = null,
    srcMode = null, // 单条模式传入 ('preset'|'llm'|'manual')，得到 output_${srcMode}_${fmt.resolution}.mp4
    resolution = 'auto',
    media = 'auto',
    genConfig = {},
    sourceAudioFile = null,
    lufsOverride = null,
    rowSpec = null,
    projectDir = null,
    lintCacheDir = null,
    ledger = null,
    asset = null,
    log = console,
  } = opts;

  fs.mkdirSync(outDir, { recursive: true });

  // ── 1) 形态解析：CLI --resolution > storyboard.format > 默认 portrait
  const fmt = resolveFormat(storyboard.format, resolution !== 'auto' && resolution ? resolution : null);
  if (fmt.error) return { ok: false, entry: failEntry(row, fmt.error) };
  if (BELOW_SPEC.includes(fmt.resolution)) {
    log.warn(`行 ${row}: --resolution ${fmt.resolution} 低于生成层目标规格（设计文档 G1），QC 按实际尺寸验收。`);
  }

  // 先算档位 grade（需要用到平台 durTarget 和素材时长）
  const platforms = loadPlatforms();
  const platRow = resolveRow({ platform: storyboard.platform }, platforms);
  const targetLufs =
    (typeof lufsOverride === 'number' && lufsOverride) ||
    (platRow.ok ? platRow.lufs : null) ||
    (storyboard.audio && typeof storyboard.audio.loudness_lufs === 'number' ? storyboard.audio.loudness_lufs : DEFAULT_LUFS);

  // 源音可用时的来源（优先级）：调用方显式传 > storyboard 自带的本地视频段。
  const srcAudio =
    sourceAudioFile ||
    (storyboard.segments || [])
      .map((s) => s.media && typeof s.media.src === 'string' && !s.media.src.startsWith('auto:') ? s.media.src : null)
      .filter(Boolean)[0] || null;

  // 模式先定（显式 > audio 声明推断 > strip），再决定要不要合成 TTS，最后用 planAudioMode 统一验收。
  const modeGuess = planAudioMode({ storyboard, lufs: targetLufs, sourceAudioFile: srcAudio, footageAvailable: !!srcAudio });
  const audioMode = modeGuess.mode;

  // 档位计算：用 pickGrade 得到 outDur 和 grade
  const assetDur = asset?.dur ?? 0;
  const durTarget = platRow.ok ? platRow.durTarget : (storyboard.segments || []).reduce((a, s) => a + (s.duration || 0), 0);
  const gradeInfo = pickGrade(durTarget > 0 ? durTarget : 0, assetDur);
  const grade = gradeInfo.grade;
  const outDur = gradeInfo.out_dur;

  // ── 2) 模板选择（带档位）
  const templateDir = pickTemplate(fmt, grade);
  if (!templateDir) {
    return { ok: false, entry: failEntry(row, `形态 ${fmt.orientation}（${fmt.resolution}）尚无对应模板：现有 portrait-template（9:16）与 landscape-template（16:9）`) };
  }
  const templatePath = path.join(LAB_HF, templateDir);
  if (!fs.existsSync(path.join(templatePath, 'index.html'))) {
    return { ok: false, entry: failEntry(row, `模板目录缺失：${templatePath}。双形态依赖两个模板同时在场。`) };
  }

  // ── 3) 素材瀑布（自带 footage → Pexels → Pixabay → 纯图形；任一环失败自动降级，绝不硬失败）
  // seg.media.src = 'auto:<keyword>' 走在线取料；其余视为自带 footage。
  const autoMode = storyboard.media_source || media;
  if (autoMode !== 'none' && autoMode !== 'local') {
    const mediaDir = path.join(outDir, 'media');
    const { resolveMedia } = await import('./fetch-media.mjs');
    for (const seg of storyboard.segments || []) {
      if (!seg.media || typeof seg.media.src !== 'string' || !seg.media.src.startsWith('auto:')) continue;
      let keyword = seg.media.src.slice(5).trim();
      // 竖版靠关键词加 vertical 提命中率（实测 Pixabay orientation 参数无效）；横版天然命中率高。
      if (fmt.orientation === 'portrait') keyword += ' vertical';
      const kind = seg.media.kind === 'image' ? 'image' : 'video';
      const r = await resolveMedia(keyword, kind, mediaDir);
      if (r.ok) {
        log.log(`行 ${row} 素材 ${seg.id}: ${r.source} → ${r.path}${r.vertical === false && fmt.orientation === 'portrait' ? '（横版素材，渲染层需裁切/模糊填充）' : ''}`);
        seg.media.src = r.path;
      } else {
        log.warn(`行 ${row} 素材 ${seg.id} 取料失败（keyword="${keyword}"），降级纯图形合成: ${r.fallbacks.map((f) => f.src + ': ' + f.reason).join('; ')}`);
      }
    }
  }

  const hfVersion = ensureHyperframesPinned();
  const audioTmp = path.join(outDir, 'audio', `row${String(row).padStart(3, '0')}-vo-tts.mp3`);

  // 只有「需要旁白」的模式才跑 TTS（strip 不合成，省一次网络往返，也避免「有配音却没用」）
  const needsTts = audioMode === 'tts_narrate' || audioMode === 'source_low_mix';
  let ttsUsed = false;
  let ttsReason = '';
  if (needsTts) {
    const ttsCfg = (storyboard.audio && Array.isArray(storyboard.audio.tts) && storyboard.audio.tts[0]) || {};
    const r = synthesizeTTS(storyboard, audioTmp, {
      voice: ttsCfg.voice || (storyboard.audio && storyboard.audio.voice) || genConfig.edge_tts_voice,
      binPath: genConfig.edge_tts_path,
    });
    if (r.ok) ttsUsed = true;
    else ttsReason = r.reason;
  }

  // 合成完再正式定一次：缺 TTS / 缺源音在这里变成明确 reason，而不是出个「该有的没有」的片子
  const plan = planAudioMode({
    storyboard,
    lufs: targetLufs,
    sourceAudioFile: srcAudio,
    ttsAudioFile: ttsUsed ? audioTmp : null,
    footageAvailable: !!srcAudio,
  });

  // ── 5) 视觉层：hyperframes render（只出画面）。
  // v0.2 在这里把 TTS 塞进模板 assets/vo.mp3（共享物理目录），为此打了备份/还原硬补丁 ——
  // 那是跨行串台的根源。Task 7 起：**音轨一律在导出时由 audio-mode 套上**，
  // 模板配音位不再被写入（Task 4 Ruling 同口径：生产模板族 0 音频），渲染产物自带什么都不要紧，
  // applyAudioMode 用 -map 只取视频流，音轨从 plan 指定的文件重新上。
  const outMp4 = path.join(
    outDir,
    `.render-${row}${String(row).padStart(3, '0')}_${fmt.resolution}.mp4`,
  );
  const varsObj = storyboard.variables && Object.keys(storyboard.variables).length ? storyboard.variables : null;

  const renderArgs = ['render', '--resolution', fmt.resolution, '--fps', String(fmt.fps), '--output', outMp4, '--json'];
  if (varsObj) renderArgs.push('--variables', JSON.stringify(varsObj));
  // 直接调 pin 的本地 bin，不用 npx：模板目录没有自己的 node_modules，npx 会去 registry 拉包
  // （无代理时静默失败），且可能装到与 pin 不同的版本。本地 bin 恒为 pin 版本，行为可复现。
  const hfBin = path.join(LAB_HF, 'node_modules', '.bin', process.platform === 'win32' ? 'hyperframes.cmd' : 'hyperframes');
  if (!fs.existsSync(hfBin)) {
    throw new Error(`hyperframes pin 的 bin 不在：${hfBin}（Runtime Deps 锁定在 labs/hyperframes/node_modules，不可删）`);
  }
  const renderCmd = [JSON.stringify(hfBin), ...renderArgs.map((a) => JSON.stringify(a))].join(' ');

  const t0 = Date.now();
  let renderOk = false;
  let renderErr = '';
  try {
    execSync(renderCmd, { cwd: templatePath, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15 * 60 * 1000 });
    // --json 语义：成功时 stdout 为空（日志走 stderr），退出码 0 即成功；失败才打 JSON 错误信封。
    renderOk = fs.existsSync(outMp4) && fs.statSync(outMp4).size > 0;
    if (!renderOk) renderErr = `退出码 0 但产物未生成（${outMp4}）`;
  } catch (e) {
    let envelope = '';
    try { envelope = String(e.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || ''; } catch (_) {}
    renderErr = envelope ? `hyperframes JSON 信封: ${envelope.slice(0, 400)}` : `hyperframes render 异常: ${String(e.message).slice(0, 300)}`;
  }
  const renderTime = Math.round((Date.now() - t0) / 100) / 10;

  // ── 6) 出口套音轨（audio_mode 四模式）+ QC 门禁（出口实测）
  // 归一/混音都发生在渲染之后、交付之前：模板 audio 带 data-volume=0.95，且容器时长与语音时长不等，
  // 尾部静音会拉低整体响度 —— 只有在最终容器上归一 + 实测，数字才对得上投放平台要求。
  //
  // 四种模式**全部**走 applyAudioMode，包括 strip：
  // v0.2 的「-70 LUFS 静音占位却标 qc_passed」正出自模板 vo.mp3 被原样带进交付文件。
  // strip 走一遍 = 明确 -an 把模板占位音轨删掉，交付文件的音轨状态由策略决定，不由模板残留决定。
  const deliveryMp4 = path.join(
    outDir,
    outName || (srcMode ? `output_${srcMode}_${fmt.resolution}.mp4` : `row${String(row).padStart(3, '0')}_${fmt.resolution}.mp4`),
  );
  let finalMp4 = deliveryMp4;
  let audioResult = null;
  if (renderOk && !plan.ok) {
    // 模式本身不成立（缺源音 / 缺 TTS）：不硬凑音轨，直接判失败，reason 说清缺什么
    ttsReason = ttsReason || plan.reason;
    finalMp4 = null;
  } else if (renderOk) {
    try {
      audioResult = applyAudioMode({
        videoFile: outMp4,
        out: deliveryMp4,
        mode: audioMode,
        targetLufs,
        sourceAudioFile: plan.sourceAudioFile,
        ttsAudioFile: plan.ttsAudioFile,
      });
    } catch (e) {
      audioResult = { ok: false, reason: `套音轨异常: ${String(e.message).slice(0, 200)}` };
    }
    if (!audioResult.ok) finalMp4 = null; // 交付未成立，QC 报 reason
  }
  if (renderOk && outMp4 !== finalMp4) {
    try { fs.unlinkSync(outMp4); } catch (_) {} // 渲染中间产物不留（tmp 铁律）
  }

  // ── 6) QC 四关（Task 9：qc.mjs 是唯一门禁实现，这里不再自己写一遍）
  // 全部在最终交付文件上测（spec §6.8）。渲染没成 / 音轨策略不成立 → 没有可测的交付文件，
  // 直接判失败并说清缺什么，不去开 Chrome 跑 lint（那是白等一次）。
  if (!renderOk) {
    const entry = failEntry(row, `render failed: ${renderErr}`);
    entry.template = templateDir;
    entry.resolution = fmt.resolution;
    entry.orientation = fmt.orientation;
    entry.audio_mode = audioMode;
    entry.render_time_sec = renderTime;
    entry.hyperframes_version = hfVersion || null;
    entry.variables = varsObj || {};
    return { ok: false, entry };
  }
  if (!finalMp4) {
    const entry = failEntry(row, ttsReason || (audioResult && audioResult.reason) || plan.reason || '交付文件未产出');
    entry.template = templateDir;
    entry.resolution = fmt.resolution;
    entry.orientation = fmt.orientation;
    entry.audio_mode = audioMode;
    entry.audio_mode_inferred = plan.inferred === true;
    entry.render_time_sec = renderTime;
    entry.hyperframes_version = hfVersion || null;
    entry.variables = varsObj || {};
    return { ok: false, entry };
  }

  const entry = runQC({
    entry: {
      row,
      video_path: finalMp4,
      resolution: fmt.resolution,
      orientation: fmt.orientation,
      width: fmt.width,
      height: fmt.height,
      fps_expected: fmt.fps,
      template: templateDir,
      audio_mode: audioMode,
      audio_mode_inferred: plan.inferred === true,
      audio_track: audioResult ? audioResult.audio : (audioMode === 'strip' ? 'none' : null),
      loudness_target_lufs: targetLufs,
      tts_used: ttsUsed,
      render_time_sec: renderTime,
      hyperframes_version: hfVersion || null,
      variables: varsObj || {},
      generated_at: new Date().toISOString(),
    },
    outMp4: finalMp4,
    // QC 看的是「行」的意图（platform / footage），不是序号；单条模式没有这些 → 传空对象，
    // probe 于是按上面 entry 声明的画幅验收（v0.2 单条语义不变，不被 tiktok 缺省判死）。
    row: rowSpec || {},
    platforms,
    templateDir,
    projectDir: projectDir || null,
    lintCacheDir: lintCacheDir || path.join(outDir, 'lint-cache'),
    ledger: ledger || null,
    asset: asset || null,
    outDur: outDur ?? null,
  });
  return { ok: entry.status === 'qc_passed', entry };
}
