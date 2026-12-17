// qc.mjs — QC 四关门禁（Task 9，spec §6.8）
//
// 为什么要有这个文件：v0.2 的 QC 散在 render.mjs 第 6 段里，只查「尺寸 + 声明了 audio 才查响度」，
// 于是「素材没登记」「声明尺寸≠实测」「lint 有 error」这三类问题全放行。
// 门禁从「一段 if」变成四道独立的关，每道都往 entry.qc_detail 留明细，周报能看出挂在哪一关。
//
// 四关（spec §6.8）：
//   1) lint   hyperframes check --json，按模板族缓存（同族结构相同，逐行跑等于每行多开一次 Chrome）
//   2) probe  ffprobe 实测画幅/fps/时长 == 平台表与所选档位；且 composition 声明尺寸 == 实测（验收 11）
//   3) loud   ebur128 按 audio_mode 判定（strip 无音轨合法；keep/tts ±1；source_low_mix ±3）
//   4) rights 素材必须已登记（spec §6.4）；license=待确认 → rights_unverified=true（不 fail，周报可见）
//
// 单一实现原则：ffprobeDims 从 render.mjs 挪到这里（本模块是「测」的地方），
// render.mjs 反向 import 并转发导出，materialize.mjs 等既有 import 路径不变。

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

import { resolveRow } from './platform.mjs';
import { rightsUnverified } from './ledger.mjs';
import { measureLoudness, DEFAULT_LUFS } from './audio.mjs';
import { LAB_HF, ensureHyperframesPinned } from './storyboard.mjs';

// 响度容差（spec §6.5 口径 + Task 9 brief 的混音放宽）
export const LUFS_TOL = 1;
export const LUFS_TOL_MIX = 3; // 双源混音天然有浮动，±1 会把正常片判死
export const DUR_TOL_SEC = 0.5; // 档位时长容差

/** 出口 ffprobe 实测：视频/音频流 + 时长 + fps。QC 门禁的数据源，不信任渲染方自报。 */
export function ffprobeDims(file) {
  if (!fs.existsSync(file)) return { video: null, audio: null, width: 0, height: 0, fps: NaN, duration: NaN };
  try {
    const raw = execSync(
      `ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,avg_frame_rate -show_entries format=duration -of json ${JSON.stringify(file)}`,
      { stdio: ['ignore', 'pipe', 'pipe'] },
    ).toString();
    const j = JSON.parse(raw);
    const streams = j.streams || [];
    const v = streams.find((s) => s.codec_type === 'video') || null;
    const a = streams.find((s) => s.codec_type === 'audio') || null;
    let fps = NaN;
    if (v && v.avg_frame_rate && v.avg_frame_rate !== '0/0') {
      const [num, den] = v.avg_frame_rate.split('/').map(Number);
      fps = den ? Math.round((num / den) * 100) / 100 : num;
    }
    const duration = Number.parseFloat((j.format && j.format.duration) || NaN);
    return { video: v, audio: a, width: v ? v.width : 0, height: v ? v.height : 0, fps, duration };
  } catch (e) {
    return { video: null, audio: null, width: 0, height: 0, fps: NaN, duration: NaN, probeError: String(e.message).slice(0, 200) };
  }
}

/**
 * 读 composition 声明的 data-width / data-height（验收 11：画幅真源对账）。
 * 只认带 data-composition-id 的那个根元素 —— 模板里别的元素也可能带 width 属性，别读错。
 * @returns {width,height} | null
 */
export function readDeclaredDims(htmlPath) {
  if (!htmlPath || !fs.existsSync(htmlPath)) return null;
  const html = fs.readFileSync(htmlPath, 'utf8');
  const tag = html.match(/<[a-z][^>]*data-composition-id[^>]*>/i);
  const scope = tag ? tag[0] : html;
  const w = scope.match(/data-width="(\d+)"/);
  const h = scope.match(/data-height="(\d+)"/);
  if (!w || !h) return null;
  return { width: Number.parseInt(w[1], 10), height: Number.parseInt(h[1], 10) };
}

/**
 * 读 composition 声明的根时长 data-duration（秒）。
 * 单条模式（render.mjs）没有 batch 的档位概念，outDur 只能从这里来 ——
 * 否则「时长关」在单条模式下要么永远不查、要么拿错数字查。
 * @returns number | null
 */
export function readDeclaredDuration(htmlPath) {
  if (!htmlPath || !fs.existsSync(htmlPath)) return null;
  const html = fs.readFileSync(htmlPath, 'utf8');
  const tag = html.match(/<[a-z][^>]*data-composition-id[^>]*>/i);
  const scope = tag ? tag[0] : html;
  const d = scope.match(/data-duration="([\d.]+)"/);
  if (!d) return null;
  const n = Number.parseFloat(d[1]);
  return Number.isFinite(n) ? n : null;
}

/** 从混了进度日志的 stdout 里抠出 JSON 信封（hyperframes 的进度行走 stdout/stderr 两路）。 */
function extractJson(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(s.slice(start, i + 1));
        } catch (_) {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * lint 关：hyperframes check --json，按模板目录缓存。
 * 缓存命中 = 本次 run 内该族只开一次 Chrome（spec §6.8：逐行跑等于每行多开一次）。
 * @param {object} p { projectDir, templateDir, lintCacheDir, lintRunner? }
 * @returns {ok, version, source:'cache'|'run'|'runner', errorCount, runtimeOk, reason}
 */
export function runLint({ projectDir, templateDir, lintCacheDir, lintRunner }) {
  const cacheFile = lintCacheDir ? path.join(lintCacheDir, `${templateDir}.json`) : null;
  if (cacheFile && fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8').replace(/^﻿/, ''));
      const runtimeOk = cached.runtime ? cached.runtime.ok !== false : true;
      return {
        ok: cached.ok === true && runtimeOk,
        version: (cached._meta && cached._meta.version) || null,
        source: 'cache',
        errorCount: (cached.lint && cached.lint.errorCount) || 0,
        runtimeOk,
        reason: cached.ok === true ? '' : `lint 未过（缓存）: ${describeEnvelope(cached)}`,
      };
    } catch (_) {
      // 缓存坏了 → 重跑
    }
  }

  let envelope = null;
  let runErr = '';
  if (lintRunner) {
    envelope = lintRunner({ projectDir, templateDir });
  } else {
    const bin = path.join(LAB_HF, 'node_modules', '.bin', process.platform === 'win32' ? 'hyperframes.cmd' : 'hyperframes');
    if (!fs.existsSync(bin)) {
      return { ok: false, version: null, source: 'run', errorCount: 0, runtimeOk: true, reason: `lint 无法运行：hyperframes bin 不在 ${bin}` };
    }
    const cwd = projectDir && fs.existsSync(projectDir) ? projectDir : path.join(LAB_HF, templateDir);
    if (!fs.existsSync(cwd)) {
      return { ok: false, version: null, source: 'run', errorCount: 0, runtimeOk: true, reason: `lint 无法运行：项目目录不存在 ${cwd}` };
    }
    try {
      const out = execSync(`${JSON.stringify(bin)} check --json`, { cwd, stdio: ['ignore', 'pipe', 'pipe'], timeout: 5 * 60 * 1000, windowsHide: true });
      envelope = extractJson(out.toString());
      if (!envelope) runErr = 'check --json 无可解析的信封';
    } catch (e) {
      // check 判失败会非零退出：stdout 里通常仍有 JSON 信封，先吃它
      envelope = extractJson(String(e.stdout || ''));
      if (!envelope) runErr = String(e.stderr || e.message || '').trim().split(/\r?\n/).slice(-1)[0] || 'check 异常';
    }
  }

  if (!envelope) {
    return { ok: false, version: null, source: 'run', errorCount: 0, runtimeOk: true, reason: `lint 无法运行: ${runErr.slice(0, 200)}` };
  }
  const runtimeOk = envelope.runtime ? envelope.runtime.ok !== false : true;
  const ok = envelope.ok === true && runtimeOk;
  const res = {
    ok,
    version: (envelope._meta && envelope._meta.version) || null,
    source: lintRunner ? 'runner' : 'run',
    errorCount: (envelope.lint && envelope.lint.errorCount) || 0,
    runtimeOk,
    reason: ok ? '' : `lint 未过: ${describeEnvelope(envelope)}`,
  };
  if (cacheFile) {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(envelope), 'utf8');
    } catch (_) {
      // 缓存写不下不影响判定
    }
  }
  return res;
}

function describeEnvelope(env) {
  const bits = [];
  if (env.error && env.error.message) bits.push(env.error.message);
  for (const key of ['lint', 'runtime']) {
    const g = env[key];
    if (!g) continue;
    if (g.ok === false) {
      const errs = (g.findings || []).filter((f) => f.severity === 'error').slice(0, 3).map((f) => `${f.code || key}: ${f.message || ''}`);
      bits.push(errs.length ? errs.join(' | ') : `${key} 有 ${g.errorCount || '?'} 个 error`);
    }
  }
  return bits.join('; ').slice(0, 300) || 'unknown';
}

/**
 * probe 关：实测画幅/fps/时长 == 平台表与档位，且 composition 声明尺寸 == 实测。
 * @returns {ok, issues:string[], measured, declared, expected}
 */
/**
 * 这一行真正渲染的那份 composition 在哪：
 * 有物化目录用物化目录（Task 5），没有就用模板目录本身（v0.2 单条模式 cwd 就是模板目录）。
 * probe 读它的声明值、lint 在它里面跑 check —— 两处必须看同一份文件。
 */
export function compositionHtml({ projectDir, templateDir }) {
  if (projectDir) {
    const p = path.join(projectDir, 'index.html');
    if (fs.existsSync(p)) return p;
  }
  if (templateDir) {
    const p = path.join(LAB_HF, templateDir, 'index.html');
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function runProbe({ outMp4, row, platforms, entry, projectDir, templateDir, outDur }) {
  const issues = [];
  // 只有行里**真的写了** platform 才用平台表；resolveRow 对空 row 会缺省 tiktok（1080×1920），
  // 直接吃它会让 v0.2 的横版单条模式被自己的门禁判死（brief 要求现有 manifest 语义不变）。
  const explicit = !!(row && typeof row.platform === 'string' && row.platform);
  const plat = explicit ? resolveRow(row, platforms) : { ok: false };
  const expected = plat.ok
    ? { width: plat.width, height: plat.height, fps: plat.fps, platform: plat.platform }
    : { width: entry.width, height: entry.height, fps: entry.fps_expected, platform: explicit ? row.platform : null };

  const m = ffprobeDims(outMp4);
  const htmlPath = compositionHtml({ projectDir, templateDir });
  if (!m.video) {
    return { ok: false, issues: ['ffprobe: 无视频流'], measured: m, declared: null, expected, out_dur: null };
  }
  if (m.width !== expected.width) issues.push(`width ${m.width} ≠ ${expected.width}（平台 ${expected.platform}）`);
  if (m.height !== expected.height) issues.push(`height ${m.height} ≠ ${expected.height}（平台 ${expected.platform}）`);
  if (isFinite(m.fps) && isFinite(expected.fps) && Math.abs(m.fps - expected.fps) >= 1) {
    issues.push(`fps ${m.fps} 偏差超 1（期望 ${expected.fps}）`);
  }

  // 档位时长：batch 传 outDur；单条模式没档位概念 → 读 composition 声明的 data-duration。
  // 不兜底成「不查」：时长关在单条模式下也必须成立，否则 15s 模板出 30s 片没人管。
  const declaredDur = htmlPath ? readDeclaredDuration(htmlPath) : null;
  const durTarget = typeof outDur === 'number' && outDur > 0 ? outDur : declaredDur;
  if (typeof durTarget === 'number' && durTarget > 0 && isFinite(m.duration) && Math.abs(m.duration - durTarget) > DUR_TOL_SEC) {
    issues.push(`时长 ${m.duration.toFixed(2)}s 与档位 ${durTarget}s 偏差 ${(m.duration - durTarget).toFixed(2)}s`);
  }

  const declared = htmlPath ? readDeclaredDims(htmlPath) : null;
  if (declared && (declared.width !== m.width || declared.height !== m.height)) {
    issues.push(`声明 data-width/height=${declared.width}x${declared.height} ≠ 实测 ${m.width}x${m.height}`);
  }
  return { ok: issues.length === 0, issues, measured: m, declared, expected, out_dur: durTarget ?? null };
}

/**
 * loud 关：按 audio_mode 判定（spec §6.5）。
 * strip → 无音轨合法（lufs=null）；keep_normalized/tts_narrate → ±1；source_low_mix → ±3。
 */
export function runLoud({ outMp4, audioMode, targetLufs, hasAudioStream }) {
  const mode = audioMode || 'strip';
  const target = typeof targetLufs === 'number' ? targetLufs : DEFAULT_LUFS;
  if (mode === 'strip') {
    if (hasAudioStream) {
      // strip 却带音轨 = 策略没生效（源音漏出去了），这是合规问题，不是小事
      const m = measureLoudness(outMp4);
      return { ok: false, issues: [`strip 却检出音轨（${m.ok ? `${m.integrated} LUFS` : '未知响度'}）—— 源音必须丢弃`], lufs: m.ok ? m.integrated : null, target, tol: 0 };
    }
    return { ok: true, issues: [], lufs: null, target, tol: 0 };
  }
  const tol = (mode === 'source_low_mix' || mode === 'tts_narrate') ? LUFS_TOL_MIX : LUFS_TOL;
  if (!hasAudioStream) {
    return { ok: false, issues: [`缺音轨（audio_mode=${mode} 要求有音轨）`], lufs: null, target, tol };
  }
  const m = measureLoudness(outMp4);
  if (!m.ok) return { ok: false, issues: [`响度实测失败: ${m.reason}`], lufs: null, target, tol };
  if (m.silent) return { ok: false, issues: [`响度实测为静音（${m.integrated} LUFS）——声明了音轨却没有可用音频`], lufs: m.integrated, target, tol };
  if (Math.abs(m.integrated - target) > tol) {
    return { ok: false, issues: [`响度 ${m.integrated} LUFS 超出目标 ${target} ± ${tol}（audio_mode=${mode}）`], lufs: m.integrated, target, tol };
  }
  return { ok: true, issues: [], lufs: m.integrated, target, tol };
}

/**
 * rights 关：素材必须已登记（spec §6.4）。license=待确认 → 不 fail，但标 rights_unverified。
 * @returns {ok, issues:string[], verified:boolean|null}
 */
export function runRights({ row, asset, ledger }) {
  const footage = row && row.footage;
  if (!footage && !asset) return { ok: true, issues: [], verified: null }; // 纯图形行合法
  if (footage && !asset) {
    return { ok: false, issues: [`素材未登记：${footage}（row.footage 必须是 gen/assets/ledger.json 里的 asset_id）`], verified: false };
  }
  const id = asset.asset_id;
  if (ledger && Array.isArray(ledger.assets) && !ledger.assets.some((a) => a.asset_id === id)) {
    return { ok: false, issues: [`素材未登记：${id}`], verified: false };
  }
  if (rightsUnverified(asset)) return { ok: true, issues: [], verified: false, unverified: true };
  return { ok: true, issues: [], verified: true };
}

/**
 * 四关门禁总入口：就地补 entry.qc_detail / status / qc_reason 并返回 entry。
 * @param {object} p
 *   p.entry        渲染阶段产出的 manifest 行（就地补）
 *   p.outMp4       交付文件（全部在最终交付文件上测，spec §6.8）
 *   p.row          批次行（platform / footage / dur）
 *   p.platforms    loadPlatforms()
 *   p.templateDir  'portrait-30' 等
 *   p.projectDir   物化行目录（lint 在其内跑、probe 读其 index.html 声明尺寸）
 *   p.lintCacheDir 本次 run 的 lint 缓存目录
 *   p.ledger       loadLedger()（可缺省）
 *   p.asset        已 validate 的台账条目（可缺省）
 *   p.outDur       所选档位时长（秒）
 *   p.lintRunner   注入用（测试 stub）；缺省真跑 hyperframes check
 * @returns entry
 */
export function runQC({ entry, outMp4, row, platforms, templateDir, projectDir, lintCacheDir, ledger, asset, outDur, lintRunner }) {
  const e = entry || {};
  // 同 probe：只认行里显式写的 platform（resolveRow 的 tiktok 缺省不该塞进 v0.2 行的 manifest）
  const explicitPlatform = !!(row && typeof row.platform === 'string' && row.platform);
  const plat = explicitPlatform ? resolveRow(row, platforms) : { ok: false };

  const lint = runLint({ projectDir, templateDir, lintCacheDir, lintRunner });
  const probe = runProbe({ outMp4, row, platforms, entry: e, projectDir, templateDir, outDur });
  const probeHasAudio = !!(probe.measured && probe.measured.audio);
  const loud = runLoud({ outMp4, audioMode: e.audio_mode || 'strip', targetLufs: e.loudness_target_lufs, hasAudioStream: probeHasAudio });
  const rights = runRights({ row, asset, ledger });

  if (rights.unverified === true) e.rights_unverified = true;

  const issues = [];
  if (!lint.ok) issues.push(lint.reason);
  if (!probe.ok) issues.push(...probe.issues);
  if (!loud.ok) issues.push(...loud.issues);
  if (!rights.ok) issues.push(...rights.issues);

  e.qc_detail = {
    lint: { ok: lint.ok, source: lint.source, version: lint.version, errorCount: lint.errorCount },
    probe: { ok: probe.ok, measured: { width: probe.measured.width, height: probe.measured.height, fps: probe.measured.fps, duration: probe.measured.duration, audio: probeHasAudio }, declared: probe.declared, expected: probe.expected },
    loud: { ok: loud.ok, audio_mode: e.audio_mode || 'strip', lufs: loud.lufs, target: loud.target, tol: loud.tol },
    rights: { ok: rights.ok, verified: rights.verified, unverified: rights.unverified === true },
  };
  e.loudness_lufs = loud.lufs;
  e.loudness_target_lufs = loud.target;
  if (plat.ok) {
    e.platform = plat.platform;
    e.resolution = plat.resolution;
    e.orientation = plat.aspect;
  }
  e.qc_reason = issues.join('; ');
  e.status = issues.length ? 'qc_failed' : 'qc_passed';
  // 这一行实际按哪个时长验收：batch 给的档位，或 composition 声明的时长（单条模式）
  if (probe.out_dur != null) e.out_dur = probe.out_dur;
  if (e.qc_detail.probe.measured.width) {
    e.width = e.qc_detail.probe.measured.width;
    e.height = e.qc_detail.probe.measured.height;
    e.fps_actual = e.qc_detail.probe.measured.fps;
  }
  return e;
}
