#!/usr/bin/env node
// storyboard.json 契约真源 + 校验器（v0.2 生成层唯一接口）
// 用法：node validate-storyboard.mjs <storyboard.json>   → 退出码 0/1，stderr 打印错误
// 作为模块：import { validateStoryboard } from './validate-storyboard.mjs'

export const SCHEMA = {
  brief: 'string: 主题/需求一句话',
  mode: 'enum: preset | llm | manual',
  preset: 'string?: presets/ 下的 preset 名（mode=preset 必填）',
  // 形态真源只有一个：width/height。orientation 是从它们推导出来的，不是第二个可填字段，
  // 否则「format.width=1920 + orientation=portrait」这类自相矛盾的组合进不了校验。
  format: { width: 1080, height: 1920, fps: 30 }, // 默认 1080×1920 竖版；横版写 1920×1080；ASMR 类可改 fps:24
  segments: [
    // 每项：
    {
      id: 'string 唯一',
      start: 'number ≥0 秒',
      duration: 'number >0 秒',
      content: {
        type: 'enum: headline | steps | alerts | chart | caption | media | blank',
        kicker: 'string?',  // 小标签
        title: 'string?',   // 主标题
        text: 'string?',    // 副文案
        items: '[{no?, name?, note?}]?',
      },
      media: { src: 'string 路径（相对项目或绝对）', kind: 'enum: video | image | audio', muted: 'bool?', treatment: 'string?' },
      captions: '[string 逐词显示的短句]?',
    },
  ],
  audio: {
    tts: '[{segment: 必须引用已存在的 segment id, text: string, voice?: "zh-CN-YunxiNeural"}]',
    loudness_lufs: 'number，默认 -16',
  },
  media_source: 'enum: auto | local | coverr | pexels | pixabay | none（缺省 auto）',
  variables: 'object? 模板变量行：kicker/headline/sub/step1/step2/step3/cta/accent，键必须 ∈ 模板声明的 data-composition-variables，值必须是 string',
};

// 形态真值表。形态不是第二个可填字段，而是 format.width/height 推导出的唯一结果——
// 这样「width=1920 却说 portrait」这类自相矛盾的组合在校验层就被拒。
// 键名与尺寸照抄上游真值表 hyperframes CANVAS_DIMENSIONS
// （labs/hyperframes/node_modules/hyperframes/dist/chunk-PSQ5QMI7.js），
// 因为 hyperframes --resolution 只接受这些预设，自定义尺寸（如 1500×2667）映射不到任何预设，
// 故按成员性硬校验，不做兜底。改这张表前先核对上游是否已变。
export const RESOLUTIONS = {
  portrait: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
  square: { width: 1080, height: 1080 },
  'portrait-4k': { width: 2160, height: 3840 },
  'landscape-4k': { width: 3840, height: 2160 },
  'square-4k': { width: 2160, height: 2160 },
  'portrait-1440p': { width: 1440, height: 2560 },
  'landscape-1440p': { width: 2560, height: 1440 },
  'square-1440p': { width: 1440, height: 1440 },
  'portrait-720p': { width: 720, height: 1280 },
  'landscape-720p': { width: 1280, height: 720 },
  'square-720p': { width: 720, height: 720 },
  'portrait-480p': { width: 480, height: 854 },
  'landscape-480p': { width: 854, height: 480 },
  'square-480p': { width: 480, height: 480 },
};
export const DEFAULT_RESOLUTION = 'portrait';
// 720p/480p 档合法但低于生成层目标规格（设计文档 G1）；v0.1 就是栽在「静悄悄出 1280×720」上，
// 所以这几档必须被 QC 标出来，不能当默认路径。
export const BELOW_SPEC = ['portrait-720p', 'landscape-720p', 'square-720p', 'portrait-480p', 'landscape-480p', 'square-480p'];

export function orientationOf(width, height) {
  if (width > height) return 'landscape';
  if (height > width) return 'portrait';
  return 'square';
}

/** 解析目标输出形态：CLI 指定优先，否则读 storyboard.format，再否则默认 portrait。返回 {resolution,width,height,fps,orientation} */
export function resolveFormat(format, cliResolution) {
  const f = format || {};
  if (cliResolution) {
    const r = RESOLUTIONS[cliResolution];
    if (!r) return { error: `resolution "${cliResolution}" 不在预设内。可用：${Object.keys(RESOLUTIONS).join(' / ')}` };
    return {
      resolution: cliResolution,
      width: r.width,
      height: r.height,
      fps: typeof f.fps === 'number' && f.fps > 0 ? f.fps : 30,
      orientation: orientationOf(r.width, r.height),
    };
  }
  // format 写成预设名字符串时（"landscape"），直接按该预设解析——
  // 不这样处理的话字符串取不到 .width，会静悄悄退回默认 portrait，出片形态与声明不符。
  if (typeof f === 'string') {
    const r = RESOLUTIONS[f];
    if (!r) return { error: `format "${f}" 不在预设内。可用：${Object.keys(RESOLUTIONS).join(' / ')}` };
    return { resolution: f, width: r.width, height: r.height, fps: 30, orientation: orientationOf(r.width, r.height) };
  }
  const width = typeof f.width === 'number' && f.width > 0 ? f.width : RESOLUTIONS[DEFAULT_RESOLUTION].width;
  const height = typeof f.height === 'number' && f.height > 0 ? f.height : RESOLUTIONS[DEFAULT_RESOLUTION].height;
  const fps = typeof f.fps === 'number' && f.fps > 0 ? f.fps : 30;
  const key = Object.keys(RESOLUTIONS).find((k) => RESOLUTIONS[k].width === width && RESOLUTIONS[k].height === height);
  if (!key) return { error: `format ${width}×${height} 不在 hyperframes 预设内。可用：${Object.entries(RESOLUTIONS).map(([k, v]) => `${k}=${v.width}×${v.height}`).join(' / ')}` };
  return { resolution: key, width, height, fps, orientation: orientationOf(width, height) };
}

const MODE = ['preset', 'llm', 'manual'];
const CONTENT_TYPE = ['headline', 'steps', 'alerts', 'chart', 'caption', 'media', 'blank'];
const MEDIA_KIND = ['video', 'image', 'audio'];
const MEDIA_SOURCE = ['auto', 'local', 'coverr', 'pexels', 'pixabay', 'none'];

export function validateStoryboard(s) {
  const E = [];
  const err = (m) => E.push(m);
  if (typeof s !== 'object' || s === null || Array.isArray(s)) return { ok: false, errors: ['不是 JSON 对象'] };
  if (typeof s.brief !== 'string' || !s.brief.trim()) err('brief: 必填非空字符串');
  if (!MODE.includes(s.mode)) err(`mode: 必须是 ${MODE.join('/')}`);
  if (s.mode === 'preset' && !s.preset) err('preset: mode=preset 时必填');
  // format 允许两种写法：对象 {width,height,fps} 或预设名字符串 "landscape"。
  // 字符串必须是 RESOLUTIONS 的成员；写错/写成别的类型一律报错，
  // 不能静悄悄退回 portrait（实测过："format":"landscape" 被当空对象，出片变竖版还 qc_passed）。
  const f = s.format === undefined ? {} : s.format;
  if (typeof f === 'string') {
    if (!RESOLUTIONS[f]) err(`format: 预设名 "${f}" 不在可用列表（${Object.keys(RESOLUTIONS).join(' / ')}）`);
  } else if (Array.isArray(f) || typeof f !== 'object' || f === null) {
    err('format: 对象 {width,height,fps} 或预设名字符串');
  } else {
    for (const k of ['width', 'height', 'fps']) {
      if (f[k] === undefined) continue;
      if (typeof f[k] !== 'number' || f[k] <= 0) err(`format.${k}: 正数`);
    }
  }
  // 形态必须落在 hyperframes 可映射的预设上（否则渲染层无从下手）
  const fmt = resolveFormat(f, null);
  if (fmt.error) err(`format: ${fmt.error}`);
  if (!Array.isArray(s.segments) || s.segments.length === 0) err('segments: 非空数组');
  const ids = new Set();
  let cursor = 0;
  (s.segments || []).forEach((seg, i) => {
    const p = `segments[${i}]`;
    if (typeof seg.id !== 'string' || !seg.id.trim()) err(`${p}.id: 必填`);
    if (ids.has(seg.id)) err(`${p}.id: 重复 "${seg.id}"`);
    ids.add(seg.id);
    if (typeof seg.start !== 'number' || seg.start < 0) err(`${p}.start: ≥0 数字`);
    if (typeof seg.duration !== 'number' || seg.duration <= 0) err(`${p}.duration: >0 数字`);
    if (seg.media) {
      if (typeof seg.media.src !== 'string') err(`${p}.media.src: 字符串`);
      if (!MEDIA_KIND.includes(seg.media.kind)) err(`${p}.media.kind: ${MEDIA_KIND.join('/')}`);
    }
    if (seg.content) {
      if (!CONTENT_TYPE.includes(seg.content.type)) err(`${p}.content.type: ${CONTENT_TYPE.join('/')}`);
      if (seg.content.type === 'media' && !seg.media) err(`${p}: content.type=media 必须带 media`);
      if (seg.media && seg.content.type !== 'media') err(`${p}: 带 media 时 content.type 应为 media`);
    }
    if (seg.captions !== undefined && (!Array.isArray(seg.captions) || seg.captions.some((c) => typeof c !== 'string')))
      err(`${p}.captions: 字符串数组`);
    if (typeof seg.start === 'number' && typeof seg.duration === 'number') {
      if (Math.abs(seg.start - cursor) > 1) err(`${p}: start=${seg.start} 与上一段终点 ${cursor} 间隙 >1s（允许小间隙，大间隙请检查）`);
      cursor = seg.start + seg.duration;
    }
  });
  const a = s.audio || {};
  if (a.tts !== undefined) {
    if (!Array.isArray(a.tts)) err('audio.tts: 数组');
    else (a.tts || []).forEach((t, i) => {
      if (!ids.has(t.segment)) err(`audio.tts[${i}].segment: "${t.segment}" 不存在于 segments`);
      if (typeof t.text !== 'string') err(`audio.tts[${i}].text: 字符串`);
    });
  }
  if (s.media_source !== undefined && !MEDIA_SOURCE.includes(s.media_source))
    err(`media_source: ${MEDIA_SOURCE.join('/')}`);
  if (s.variables !== undefined) {
    if (typeof s.variables !== 'object' || Array.isArray(s.variables) || s.variables === null)
      err('variables: 必须是 object（模板变量行）');
    else {
      const known = ['kicker', 'headline', 'sub', 'step1', 'step2', 'step3', 'cta', 'accent', 'duration'];
      for (const [k, v] of Object.entries(s.variables)) {
        if (!known.includes(k)) err(`variables.${k}: 未知键（模板声明: ${known.join('/')}）`);
        if (typeof v !== 'string' && typeof v !== 'number') err(`variables.${k}: string/number`);
      }
    }
  }
  const total = typeof cursor === 'number' ? cursor : 0;
  return { ok: E.length === 0, errors: E, total_duration: total };
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const fs = await import('node:fs');
  const raw = fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '');
  let s;
  try { s = JSON.parse(raw); } catch (e) { console.error('JSON 解析失败:', e.message); process.exit(1); }
  const r = validateStoryboard(s);
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}
