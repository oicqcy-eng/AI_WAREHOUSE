// audio.mjs — 配音与响度（单条与批量共用，唯一实现）
//
// 为什么要有这个文件：此前 TTS 文本抽取、配音挂载、响度处理散在 gen-video.mjs 里，
// batch-gen.mjs 完全没接 —— 结果批量出片带的是模板静音占位（实测 -70 LUFS）却仍标 qc_passed。
// 响度门禁在设计文档/ SKILL.md 写了「-16 LUFS ±1」，但代码里既不归一也不测量，属于文档有、实现无。
//
// 三件事：
//   1) synthesizeTTS  — storyboard → 配音 mp3（文本从 segments[].content 与 variables 两处都取）
//   2) normalizeAudio — 出口音轨两遍 loudnorm 归一到目标 LUFS（视频流 -c:v copy，不重编码画面）
//   3) measureLoudness— ebur128 实测 Integrated LUFS，供 QC 门禁判定
//
// 归一放在「渲染之后、出口之前」而不是喂给模板之前：模板 audio 元素带 data-volume=0.95，
// 且 composition 的音频时长与视频时长不一定相等（尾部静音会拉低整体响度）。
// 只有在最终容器上归一+实测，门禁数字才对得上投放平台的要求。

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const DEFAULT_LUFS = -16;
export const LUFS_TOLERANCE = 1; // 设计文档口径：-16 LUFS ± 1 LU

/**
 * 跑命令并拿到 stdout/stderr。
 * ⚠️ 坑：execSync 返回的是 stdout，而 ffmpeg 把 loudnorm/ebur128 的报告写在 **stderr**。
 * 用 execSync(...).toString() 读响度会永远读到空串——这不是「静音」，是读错了流。
 * 这里统一走 spawnSync，显式取 result.stderr。shell:true 以支持管道与引号。
 */
function runCapture(cmd, { timeoutMs = 5 * 60 * 1000 } = {}) {
  const r = spawnSync(cmd, { shell: true, encoding: 'utf8', timeout: timeoutMs, windowsHide: true });
  return {
    code: r.status,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
    spawnError: r.error ? String(r.error.message) : '',
  };
}

/** edge-tts 可执行文件：优先 config 指定，其次已知安装路径，最后退回 PATH 上的 edge-tts */
function edgeTtsBin(cfgBinPath) {
  const candidates = [
    cfgBinPath,
    'C:/Users/Administrator/AppData/Local/Programs/Python/Python311/Scripts/edge-tts.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return `"${c}"`;
  }
  return 'edge-tts'; // 退回 PATH
}

/**
 * 抽取需要配音的文本。两处都要读：
 *  - segments[].content 的 kicker/title/text（逐段配音口径）
 *  - variables 的 kicker/headline/sub/step1..3/cta（模板变量口径）
 * 只读 segments 会让「文字全在 variables 里」的 storyboard 静默出静音片。
 */
export function collectTtsText(storyboard) {
  const parts = [];
  (storyboard.segments || []).forEach((seg) => {
    const c = seg.content || {};
    if (seg.kicker) parts.push(seg.kicker);
    if (c.kicker) parts.push(c.kicker);
    if (c.title) parts.push(c.title);
    if (c.text) parts.push(c.text);
    if (Array.isArray(c.items)) {
      c.items.forEach((it) => {
        if (it && typeof it.name === 'string') parts.push(it.name);
        if (it && typeof it.note === 'string') parts.push(it.note);
      });
    }
  });
  const v = storyboard.variables || {};
  for (const k of ['kicker', 'headline', 'sub', 'step1', 'step2', 'step3', 'cta']) {
    if (typeof v[k] === 'string' && v[k].trim()) parts.push(v[k].trim());
  }
  // 去重且保持顺序：variables 与 segments 常写同一句话，重复会念两遍
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    const t = String(p).trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out.join('，');
}

/**
 * 生成配音。返回 { ok, path, text, reason }
 * audio声明但取不到任何文本 → ok:false 带 reason，让调用方标 qc_failed，而不是静默出静音。
 */
export function synthesizeTTS(storyboard, outFile, { voice, binPath } = {}) {
  const text = collectTtsText(storyboard);
  if (!text) return { ok: false, path: null, text: '', reason: 'storyboard 声明了 audio 但没有任何可配音文本（segments.content 与 variables 均为空）' };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const voiceName = voice || 'zh-CN-YunxiNeural';
  const bin = edgeTtsBin(binPath);
  const cmd = `${bin} --voice ${voiceName} --text ${JSON.stringify(text)} --write-media ${JSON.stringify(outFile)}`;
  const r = runCapture(cmd, { timeoutMs: 3 * 60 * 1000 });
  if (r.code !== 0 || !fs.existsSync(outFile) || fs.statSync(outFile).size === 0) {
    const detail = (r.spawnError || r.stderr || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '';
    return { ok: false, path: null, text, reason: `edge-tts 失败(code=${r.code}): ${detail.slice(0, 240)}` };
  }
  return { ok: true, path: outFile, text, reason: '' };
}

/**
 * 生成配音 + 句级时序（Task 6 字幕用）。
 * 为什么不用 CLI 的 edge-tts.exe：CLI 只写 mp3、拿不到边界事件；
 * edge-tts 的 Python API 才发 SentenceBoundary（spike S1 实测 7.4.2 只有句级，无词级）。
 *
 * 文本走 UTF-8 JSON 文件传，不进命令行 —— 中文进 argv 会被 Windows GBK 控制台截胡
 * （repo 里多处踩过这个坑）。py 脚本体本身全 ASCII，读文件时用 encoding='utf-8'。
 *
 * 返回 { ok, outPath, sentences:[{start,dur,text}], reason }
 *  失败（py 不存在 / 无网络 / 无边界事件）→ ok:false + reason，**不给时序**（review focus 3）。
 */
export function synthesizeTTSWithSentences(storyboard, outFile, { voice, pyBin = 'py' } = {}) {
  const text = collectTtsText(storyboard);
  if (!text) return { ok: false, outPath: null, reason: 'storyboard 声明了 audio 但没有任何可配音文本', sentences: null };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const voiceName = voice || 'zh-CN-YunxiNeural';

  // 文本落 UTF-8 文件（无 BOM，Python 按 utf-8 读），避免中文进 argv
  const textFile = `${outFile}.text-${process.pid}.json`;
  fs.writeFileSync(textFile, JSON.stringify({ text }), 'utf8');

  // py 脚本体全 ASCII；从 textFile 读中文
  const pyFile = `${outFile}.edge-${process.pid}.py`;
  const script = `
import asyncio, json, sys
with open(${JSON.stringify(textFile)}, encoding="utf-8") as f:
    text = json.load(f)["text"]
voice = ${JSON.stringify(voiceName)}
out = ${JSON.stringify(outFile)}
import edge_tts
async def main():
    comm = edge_tts.Communicate(text, voice)
    sentences = []
    async for chunk in comm.stream():
        if chunk.get("type") == "audio":
            with open(out, "ab") as f: f.write(chunk["data"])
        elif chunk.get("type") == "SentenceBoundary":
            sentences.append({"start": round(chunk["offset"]/10_000_000, 3), "dur": round(chunk["duration"]/10_000_000, 3), "text": chunk.get("text","")})
    sys.stdout.write(json.dumps(sentences))
asyncio.run(main())
`;
  fs.writeFileSync(pyFile, script, 'utf8');

  // 清旧 mp3（edge-tts 追加写）
  try { if (fs.existsSync(outFile)) fs.rmSync(outFile); } catch (_) {}

  // 非 shell 起 py（避免 backslash 路径被 shell 转义）；py 启动器缺则退 python
  const pyExe = pyBin || 'py';
  let r = spawnSync(pyExe, [pyFile], { encoding: 'utf8', timeout: 3 * 60 * 1000, windowsHide: true });
  let usedPy = pyExe;
  if (r.error || r.status !== 0) {
    // py 启动器缺省 → 退 python
    r = spawnSync('python', [pyFile], { encoding: 'utf8', timeout: 3 * 60 * 1000, windowsHide: true });
    usedPy = 'python';
  }
  try { fs.unlinkSync(pyFile); } catch (_) {}
  try { fs.unlinkSync(textFile); } catch (_) {}

  if (r.status !== 0 || !fs.existsSync(outFile) || fs.statSync(outFile).size === 0) {
    const detail = (r.error ? String(r.error.message) : (r.stderr || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '');
    return { ok: false, outPath: null, reason: `edge-tts(${usedPy}) 合成失败(status=${r.status}): ${String(detail).slice(0, 240)}`, sentences: null };
  }
  const lastLine = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || '[]';
  let sentences;
  try {
    sentences = JSON.parse(lastLine);
  } catch (_) {
    sentences = null;
  }
  if (!Array.isArray(sentences) || sentences.length === 0) {
    return { ok: false, outPath: outFile, reason: 'edge-tts 未返回 SentenceBoundary（版本/网络异常），无句级时序', sentences: null };
  }
  return { ok: true, outPath: outFile, sentences, reason: '' };
}

function loudnormPass(file, targetLufs, measured) {
  let filter = `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:print_format=json`;
  if (measured) {
    filter =
      `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11` +
      `:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}` +
      `:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}` +
      `:offset=${measured.target_offset}:linear=true:print_format=json`;
  }
  const cmd = `ffmpeg -hide_banner -nostats -i ${JSON.stringify(file)} -af "${filter}" -f null -`;
  const r = runCapture(cmd, { timeoutMs: 5 * 60 * 1000 });
  // loudnorm 的 JSON 在 stderr；取最后一个 {...} 块
  const blocks = (r.stdout + '\n' + r.stderr).match(/\{[\s\S]*?\}/g);
  if (!blocks) return { json: null, code: r.code, stderr: r.stderr };
  try {
    return { json: JSON.parse(blocks[blocks.length - 1]), code: r.code, stderr: r.stderr };
  } catch (_) {
    return { json: null, code: r.code, stderr: r.stderr };
  }
}

/**
 * 把 file 的音轨归一到 targetLufs（两遍法：第一遍实测，第二遍 linear 套用实测值）。
 * 视频流 -c:v copy：不动画面、不重编码，只重编音频。原地替换（写临时文件再换回）。
 * 返回 { ok, reason, measured }
 */
export function normalizeAudio(file, targetLufs = DEFAULT_LUFS) {
  if (!fs.existsSync(file)) return { ok: false, reason: `待归一的产物不存在: ${file}`, measured: null };

  const pass1 = loudnormPass(file, targetLufs, null);
  if (!pass1.json || !pass1.json.input_i) {
    const tail = (pass1.stderr || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '';
    return { ok: false, reason: `loudnorm 第一遍无测量值（音轨可能不存在）: ${tail.slice(0, 160)}`, measured: null };
  }

  const tmp = `${file}.norm-${process.pid}.tmp.mp4`;
  // 第二遍：套用第一遍实测值 + linear=true，写回同容器；画面 copy、音频重编 aac。
  const filter =
    `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11` +
    `:measured_I=${pass1.json.input_i}:measured_TP=${pass1.json.input_tp}` +
    `:measured_LRA=${pass1.json.input_lra}:measured_thresh=${pass1.json.input_thresh}` +
    `:offset=${pass1.json.target_offset}:linear=true:print_format=json`;
  const cmd =
    `ffmpeg -hide_banner -nostats -y -i ${JSON.stringify(file)} -af "${filter}" ` +
    `-c:v copy -c:a aac -b:a 192k ${JSON.stringify(tmp)}`;
  const run2 = runCapture(cmd, { timeoutMs: 10 * 60 * 1000 });
  if (run2.code !== 0 || !fs.existsSync(tmp) || fs.statSync(tmp).size === 0) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (_) {}
    const tail = (run2.stderr || run2.spawnError || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '';
    return { ok: false, reason: `loudnorm 第二遍失败(code=${run2.code}): ${tail.slice(0, 200)}`, measured: pass1.json };
  }
  fs.rmSync(file);
  fs.renameSync(tmp, file);
  return { ok: true, reason: '', measured: pass1.json };
}

/**
 * ebur128 实测 Integrated LUFS 与 True Peak。QC 门禁的数据源，不信任渲染方自报。
 * 无音轨返回 { ok:false, reason }。
 */
export function measureLoudness(file) {
  if (!fs.existsSync(file)) return { ok: false, integrated: null, peak: null, reason: '文件不存在' };
  const cmd = `ffmpeg -hide_banner -nostats -i ${JSON.stringify(file)} -filter:a ebur128=peak=true -f null -`;
  const r = runCapture(cmd, { timeoutMs: 5 * 60 * 1000 });
  const all = r.stdout + '\n' + r.stderr;
  if (/does not contain any stream|Stream map|matches no streams|Output file #0 does not contain/i.test(all) && !/I:\s*-?\d/.test(all)) {
    return { ok: false, integrated: null, peak: null, reason: '无音轨可测响度' };
  }
  // 汇总段（非逐帧行）：取缩进的 "  I:         -16.4 LUFS" 与 "    Peak:      -1.0 dBFS"
  const iMatch = all.match(/^\s+I:\s+(-?\d+(?:\.\d+)?|inf|nan)\s+LUFS$/m);
  const pMatch = all.match(/^\s+Peak:\s+(-?\d+(?:\.\d+)?|inf|nan)\s+dBFS$/m);
  if (!iMatch) return { ok: false, integrated: null, peak: pMatch ? parseFloat(pMatch[1]) : null, reason: 'ebur128 未给出 Integrated 响度' };
  const integrated = parseFloat(iMatch[1]);
  const peak = pMatch ? parseFloat(pMatch[1]) : null;
  // -70 / -inf 是 FFmpeg 表示「无信号/静音」的哨兵值
  if (!isFinite(integrated) || integrated <= -69) return { ok: true, integrated, peak, silent: true, reason: '音轨为静音' };
  return { ok: true, integrated, peak, silent: false, reason: '' };
}
