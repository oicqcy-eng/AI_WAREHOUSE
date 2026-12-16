// captions.mjs — composition 内字幕注入（Task 6，spec §6.6）
// 字幕烧进 #caption-lane，不做渲染后 ffmpeg 二次烧录（QC 结论必须与交付文件同一份，
// 且 hyperframes check 能审到字幕的重叠/对比度）。
//
// 三种模式（模式名回答「时序从哪来」，Task 2 定契约，spike S1 证伪了词级）：
//   tts      句级时序来自 edge-tts SentenceBoundary（synthesizeTTSWithSentences 产出）
//   segment  整段时序来自 storyboard.segments 的 start/duration，文案来自 segments[].captions
//   none     清掉字幕槽（幂等）
//
// 中文按标点分片、单条 ≤ MAX_CAP_CHARS 字（逐单字过碎，spec §6.6 明确判过）。

import fs from 'node:fs';
import path from 'node:path';

const MAX_CAP_CHARS = 24;
// 分片优先在这些标点断
const SPLIT_AT = /[，。；！？,;!?]/g;

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 把一句 {text} 切成 ≤MAX_CAP_CHARS 的字幕条。
 *  - 短于 MAX 的整句原样保留（不拆，避免同一句内闪跳）；
 *  - 超长句按标点断成原子，再贪心打包到 ≤MAX 的桶（无标点的超长段按 12 字硬切）。 */
export function chunkText(text) {
  const t = String(text).trim();
  if (!t) return [];
  if (t.length <= MAX_CAP_CHARS) return [t];

  const atoms = t.split(SPLIT_AT).map((p) => p.trim()).filter(Boolean);
  const buckets = [];
  let cur = '';
  for (const a of atoms) {
    if (!cur) cur = a;
    else if (cur.length + a.length <= MAX_CAP_CHARS) cur = cur + a;
    else {
      buckets.push(cur);
      cur = a;
    }
  }
  if (cur) buckets.push(cur);
  // 仍有单个原子超 MAX（一整段无标点）→ 按 12 字硬切
  const out = [];
  for (const c of buckets) {
    if (c.length <= MAX_CAP_CHARS) out.push(c);
    else for (let i = 0; i < c.length; i += 12) out.push(c.slice(i, i + 12));
  }
  return out;
}

/** 把一句 {start,dur,text} 均匀切成 N 段的时间轴。 */
function splitTiming(start, dur, n) {
  const out = [];
  const per = n ? dur / n : dur;
  for (let i = 0; i < n; i++) {
    out.push({ start: Math.round((start + per * i) * 100) / 100, dur: Math.round(per * 100) / 100, text: '' });
  }
  return out;
}

function capDiv(c, trackIndex) {
  return `        <div class="cap" data-start="${c.start}" data-duration="${c.dur}" data-track-index="${trackIndex}">${esc(c.text)}</div>`;
}

/**
 * 往 projectDir/index.html 的字幕槽注入字幕。
 * @returns {ok, count, reason?}
 */
export function injectCaptions({ projectDir, mode, sentences, storyboard }) {
  const htmlPath = path.join(projectDir, 'index.html');
  if (!fs.existsSync(htmlPath)) return { ok: false, count: 0, reason: `index.html 缺失: ${htmlPath}` };
  let html = fs.readFileSync(htmlPath, 'utf8');
  // 只换槽内内容，保留原开场标签（含模板写死的 data-duration=档位），
  // 否则把时长改成 9999 会越根时长、触发 lint clip_ends_past_root_duration。
  const laneRe = /(<div id="caption-lane"[^>]*>)[\s\S]*?<\/div>/;
  if (!laneRe.test(html)) return { ok: false, count: 0, reason: '模板缺 #caption-lane 字幕槽（Task 4 契约）' };

  let caps = [];
  if (mode === 'tts') {
    if (!Array.isArray(sentences) || sentences.length === 0) {
      return { ok: false, count: 0, reason: 'captions.mode=tts 无句时序（TTS 未产出 SentenceBoundary，review focus 3：拒绝静默）' };
    }
    const all = [];
    for (const s of sentences) {
      const chunks = chunkText(s.text);
      if (!chunks.length) continue;
      const timing = splitTiming(s.start, s.dur, chunks.length);
      timing.forEach((t, i) => all.push({ ...t, text: chunks[i] }));
    }
    if (!all.length) return { ok: false, count: 0, reason: 'captions.mode=tts 句时序全为空文本' };
    caps = all;
  } else if (mode === 'segment') {
    const segs = (storyboard && storyboard.segments) || [];
    const texts = [];
    for (const seg of segs) {
      const arr = Array.isArray(seg.captions) ? seg.captions.filter((c) => typeof c === 'string' && c.trim()) : [];
      const ctext = seg.content && typeof seg.content.text === 'string' && seg.content.text.trim() ? [seg.content.text] : [];
      const body = [...arr, ...ctext].filter(Boolean);
      if (!body.length) continue;
      // 整段：一条 cap 覆盖该段；多句则均分该段时长
      const start = Number(seg.start) || 0;
      const dur = Number(seg.duration) || 0;
      const timing = splitTiming(start, dur, body.length);
      timing.forEach((t, i) => texts.push({ ...t, text: body[i] }));
    }
    if (!texts.length) return { ok: false, count: 0, reason: 'captions.mode=segment 但无文案（Task 2 已挡，此处防绕过）' };
    caps = texts;
  } else if (mode === 'none') {
    caps = [];
  } else {
    return { ok: false, count: 0, reason: `未知 captions.mode "${mode}"（tts/segment/none）` };
  }

  const trackIndex = 8; // 字幕独立 lane，高于场景
  const laneInner = caps.map((c) => capDiv(c, trackIndex)).join('\n');
  const laneBody = caps.length ? `\n${laneInner}\n      ` : '';
  html = html.replace(laneRe, (_m, open) => `${open}${laneBody}</div>`);
  fs.writeFileSync(htmlPath, html);
  return { ok: true, count: caps.length };
}
