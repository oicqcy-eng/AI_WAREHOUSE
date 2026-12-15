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
import { synthesizeTTS, normalizeAudio, measureLoudness, DEFAULT_LUFS, LUFS_TOLERANCE } from './audio.mjs';
import { resolveFormat, BELOW_SPEC } from '../validate-storyboard.mjs';

/** 形态 → 模板目录。composition 的宽高比写死在 HTML 里，hyperframes --resolution 只缩放不换画幅，
 *  所以形态必须选模板，不能靠渲染参数（实测竖版 composition 传 landscape 直接拒渲染）。 */
export function pickTemplate(fmt) {
  if (fmt.orientation === 'landscape') return 'landscape-template';
  if (fmt.orientation === 'portrait') return 'portrait-template';
  return null; // square 等形态尚无模板
}

/** 出口 ffprobe 实测：取视频/音频流真实值。QC 门禁的数据源，不信任渲染方自报。 */
export function ffprobeDims(file) {
  if (!fs.existsSync(file)) return { video: null, audio: null, width: 0, height: 0, fps: NaN };
  try {
    const raw = execSync(
      `ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,avg_frame_rate -of json ${JSON.stringify(file)}`,
      { stdio: ['ignore', 'pipe', 'pipe'] }
    ).toString();
    const streams = (JSON.parse(raw).streams) || [];
    const v = streams.find((s) => s.codec_type === 'video') || null;
    const a = streams.find((s) => s.codec_type === 'audio') || null;
    let fps = NaN;
    if (v && v.avg_frame_rate && v.avg_frame_rate !== '0/0') {
      const [num, den] = v.avg_frame_rate.split('/').map(Number);
      fps = den ? Math.round((num / den) * 100) / 100 : num;
    }
    return { video: v, audio: a, width: v ? v.width : 0, height: v ? v.height : 0, fps };
  } catch (e) {
    return { video: null, audio: null, width: 0, height: 0, fps: NaN, probeError: String(e.message).slice(0, 200) };
  }
}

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
 * opts: { storyboard, outDir, row=1, outName, resolution='auto', media='auto', genConfig={} }
 * outName 缺省用 `row${rowPad}_${fmt.resolution}.mp4`（单条传 srcMode 会得到 output_manual_portrait.mp4，见下）。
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
    log = console,
  } = opts;

  fs.mkdirSync(outDir, { recursive: true });

  // ── 1) 形态解析：CLI --resolution > storyboard.format > 默认 portrait
  const fmt = resolveFormat(storyboard.format, resolution !== 'auto' && resolution ? resolution : null);
  if (fmt.error) return { ok: false, entry: failEntry(row, fmt.error) };
  if (BELOW_SPEC.includes(fmt.resolution)) {
    log.warn(`行 ${row}: --resolution ${fmt.resolution} 低于生成层目标规格（设计文档 G1），QC 按实际尺寸验收。`);
  }

  // ── 2) 模板选择
  const templateDir = pickTemplate(fmt);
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

  // ── 4) 配音判据：storyboard.audio 存在即需要配音。
  // 此前判据是「segments 里有没有 title」，文字全在 variables 里的 storyboard 会静默出静音片。
  const wantsAudio = !!storyboard.audio;
  const hfVersion = ensureHyperframesPinned();
  const audioTmp = path.join(outDir, 'audio', `row${String(row).padStart(3, '0')}-vo-tts.mp3`);

  let ttsUsed = false;
  let ttsReason = '';
  if (wantsAudio) {
    const ttsCfg = (Array.isArray(storyboard.audio.tts) && storyboard.audio.tts[0]) || {};
    const r = synthesizeTTS(storyboard, audioTmp, {
      voice: ttsCfg.voice || storyboard.audio.voice || genConfig.edge_tts_voice,
      binPath: genConfig.edge_tts_path,
    });
    if (r.ok) ttsUsed = true;
    else ttsReason = r.reason;
  }

  // ── 5) 视觉层：hyperframes render。TTS 产物挂进模板配音位（模板 <audio src="assets/vo.mp3">）。
  // 模板 assets/ 是共享物理目录：写进去会让这一条的配音残留给下一条（batch 更会串台），
  // 所以渲染前备份、渲染后还原，模板目录永不被一条成片污染。
  const outMp4 = path.join(
    outDir,
    outName || (srcMode ? `output_${srcMode}_${fmt.resolution}.mp4` : `row${String(row).padStart(3, '0')}_${fmt.resolution}.mp4`)
  );
  const varsObj = storyboard.variables && Object.keys(storyboard.variables).length ? storyboard.variables : null;

  const voPath = path.join(templatePath, 'assets', 'vo.mp3');
  let voBackup = null;
  // 只在「本轮真的产出了 TTS」时挂载。用文件是否存在来判会让上一轮残留的临时配音被挂进这一条。
  if (ttsUsed) {
    try {
      const bakPath = path.join(templatePath, 'assets', `.vo.bak-${process.pid}-${Date.now()}-${row}.mp3`);
      if (fs.existsSync(voPath)) {
        fs.copyFileSync(voPath, bakPath);
        voBackup = bakPath;
      }
      fs.copyFileSync(audioTmp, voPath);
      log.log(`行 ${row}: TTS 已挂配音位（hyperframes ${hfVersion} 模板 vo.mp3，渲染后自动还原）`);
    } catch (e) {
      ttsUsed = false;
      ttsReason = `TTS 产物挂配音位失败: ${e.message}`;
    }
  }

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

  // 还原模板自带 vo.mp3（成功失败都走这里）
  if (voBackup || ttsUsed) {
    try {
      if (voBackup && fs.existsSync(voBackup)) {
        fs.copyFileSync(voBackup, voPath);
        fs.unlinkSync(voBackup);
      } else if (ttsUsed && fs.existsSync(voPath)) {
        fs.unlinkSync(voPath);
      }
    } catch (e) {
      log.warn(`行 ${row}: 模板 vo.mp3 还原失败（下次渲染可能用到残留配音）: ${e.message}`);
    }
  }

  // ── 6) QC 门禁（出口实测）
  const probe = ffprobeDims(outMp4);
  const qc = [];
  let integrated = null;
  if (!renderOk) {
    qc.push(`render failed: ${renderErr}`);
  } else {
    if (!probe.video) qc.push('ffprobe: 无视频流');
    else {
      if (probe.width !== fmt.width) qc.push(`width ${probe.width} ≠ ${fmt.width}（${fmt.resolution}）`);
      if (probe.height !== fmt.height) qc.push(`height ${probe.height} ≠ ${fmt.height}（${fmt.resolution}）`);
      if (isFinite(probe.fps) && Math.abs(probe.fps - fmt.fps) >= 1) qc.push(`fps ${probe.fps} 偏差超 1（期望 ${fmt.fps}）`);
    }

    // 响度门禁只对「声明了配音」的行走：纯图形片（无 audio）是合法产物，不该被判失败。
    if (wantsAudio) {
      if (ttsReason) qc.push(ttsReason);
      if (!probe.audio) qc.push('缺 AAC 音轨（storyboard 声明了 audio）');
      else {
        // 先两遍 loudnorm 归一（画面 -c:v copy 不重编码，只重编音轨），再实测判定。
        // 归一放在出口而非喂模板之前：模板 audio 带 data-volume=0.95，且容器时长与语音时长不等，
        // 尾部静音会拉低整体响度 —— 只有在最终容器上归一+实测，数字才对得上投放平台要求。
        const target = typeof storyboard.audio.loudness_lufs === 'number' ? storyboard.audio.loudness_lufs : DEFAULT_LUFS;
        const norm = normalizeAudio(outMp4, target);
        if (!norm.ok) {
          qc.push(`响度归一失败: ${norm.reason}`);
        } else {
          const m = measureLoudness(outMp4);
          if (!m.ok) qc.push(`响度实测失败: ${m.reason}`);
          else if (m.silent) qc.push(`响度实测为静音（${m.integrated} LUFS）——声明了 audio 却没有可用配音`);
          else {
            integrated = m.integrated;
            if (Math.abs(integrated - target) > LUFS_TOLERANCE) {
              qc.push(`响度 ${integrated} LUFS 超出目标 ${target} ± ${LUFS_TOLERANCE}`);
            }
          }
        }
      }
    }
  }

  const status = qc.length ? 'qc_failed' : 'qc_passed';
  const entry = {
    row,
    status,
    video_path: renderOk ? outMp4 : null,
    resolution: fmt.resolution,
    orientation: fmt.orientation,
    width: fmt.width,
    height: fmt.height,
    fps_expected: fmt.fps,
    fps_actual: probe.video ? probe.fps : null,
    template: templateDir,
    tts_used: ttsUsed,
    loudness_lufs: integrated,
    qc_reason: qc.join('; '),
    render_time_sec: renderTime,
    hyperframes_version: hfVersion || null,
    variables: varsObj || {},
    generated_at: new Date().toISOString(),
  };
  return { ok: status === 'qc_passed', entry };
}
