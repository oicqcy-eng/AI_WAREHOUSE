import { validateStoryboard } from '../validate-storyboard.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

// 必须用 fileURLToPath：URL.pathname 在 Windows 上形如 /D:/...，path.resolve 会解出 D:\D:\... 双盘符怪路径
// （实测 existsSync=false），导致 PRESETS_DIR / LAB_HF 全部失效。fetch-media.mjs 已按此写法，此处曾漏改。
export const GEN_DIR = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
export const PRESETS_DIR = path.join(GEN_DIR, '..', 'presets');
export const LAB_HF = path.join(GEN_DIR, '..', 'labs', 'hyperframes');

/**
 * 读 JSON，吃掉 BOM。本机 PowerShell 5.1 的 Out-File/Set-Content 默认写出 UTF-8 with BOM，
 * JSON.parse 遇 BOM 直接 "Unexpected token '﻿'" —— 手工写的 storyboard/preset/rows 都会中招。
 * 用 /uFEFF/ 显式转义，不要把不可见字符写死进源码。
 */
export function readJson(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} 不是合法 JSON: ${e.message}`);
  }
}

/**
 * 故事板来源瀑布：T0 preset → T1 LLM（config 驱动，缺省未配则拒绝并给出指引）→ T2 manual。
 * 返回校验通过的 storyboard 对象 + 元信息。
 * async：llm 分支要 fetch 外部端点。旧版是同步签名却内含 await，导致整个模块 SyntaxError 载入失败
 * （连带 gen-video.mjs 起不来）。调用方须 await。
 */
export async function resolveStoryboard({ mode, preset, llmEndpoint, llmModel, manualPath }) {
  if (mode === 'manual') {
    if (!manualPath) throw new Error('mode=manual 需要 -Storyboard <path.json>');
    const raw = readJson(manualPath);
    const r = validateStoryboard(raw);
    if (!r.ok) throw new Error(`storyboard 校验失败:\n- ${r.errors.join('\n- ')}`);
    return { storyboard: raw, source: `manual:${manualPath}` };
  }
  if (mode === 'preset') {
    if (!preset) throw new Error('mode=preset 需要 -Preset <name>');
    const p = path.join(PRESETS_DIR, `${preset}.json`);
    if (!fs.existsSync(p)) {
      const avail = fs.readdirSync(PRESETS_DIR).filter((f) => f.endsWith('.json'));
      throw new Error(`preset "${preset}" 不存在。可用: ${avail.join(', ')}`);
    }
    const raw = readJson(p);
    const r = validateStoryboard(raw);
    if (!r.ok) throw new Error(`preset "${preset}" 不符合契约:\n- ${r.errors.join('\n- ')}`);
    return { storyboard: raw, source: `preset:${preset}` };
  }
  // mode === 'llm'
  const cfgPath = path.join(GEN_DIR, 'llm.config.json');
  let endpoint = llmEndpoint, model = llmModel;
  if (fs.existsSync(cfgPath)) {
    const c = readJson(cfgPath);
    endpoint = endpoint || c.endpoint;
    model = model || c.model;
  }
  if (!endpoint) {
    throw new Error(
      'mode=llm 未配置外部 LLM。两条免费路径：\n' +
      '  1) 在对话里让 Claude 直接按 gen/validate-storyboard.mjs 的契约写 storyboard.json，再以 -Mode manual -Storyboard <file> 跑；\n' +
      '  2) 写 gen/llm.config.json {"endpoint":"http://localhost:11434/v1/chat/completions","model":"qwen2.5:7b"} (OpenAI 兼容)。'
    );
  }
  const brief = preset ? fs.readFileSync(path.join(PRESETS_DIR, `${preset}.json`), 'utf8').match(/"brief"\s*:\s*"([^"]*)"/)?.[1] : '';
  const body = JSON.stringify({
    model,
    messages: [
      { role: 'system', content: '你按 schema 生成 storyboard.json。只输出 JSON。' },
      { role: 'user', content: brief || '见上下文' },
    ],
  });
  const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  if (!res.ok) throw new Error(`LLM 请求失败: ${res.status} ${await res.text().catch(() => '')}`);
  const out = (await res.json()).choices?.[0]?.message?.content || '{}';
  const raw = JSON.parse(out.startsWith('{') ? out : out.match(/\{[\s\S]*\}/)[0]);
  const r = validateStoryboard(raw);
  if (!r.ok) throw new Error(`LLM 产出的 storyboard 校验失败:\n- ${r.errors.join('\n- ')}`);
  return { storyboard: raw, source: `llm:${model || 'config'}` };
}

/** 生成 TTS 音频（edge-tts CLI，pin ≥7.4.2），返回 {file, duration} */
export function synthVoice(text, outPath, voice = 'zh-CN-YunxiNeural') {
  const edgeTts = 'C:/Users/Administrator/AppData/Local/Programs/Python/Python311/Scripts/edge-tts.exe';
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  execSync(`"${edgeTts}" --voice ${voice} --text "${text.replace(/"/g, '\\\"')}" --write-media "${outPath}"`, { stdio: 'pipe' });
  const dur = ffprobeDuration(outPath);
  return { file: outPath, duration: dur };
}

export function ffprobeDuration(file) {
  const out = execSync(
    `ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "${file}"`,
    { stdio: 'pipe' }
  ).toString().trim();
  const d = parseFloat(out);
  if (!isFinite(d) || d <= 0) throw new Error(`无法读取音频时长: ${file}`);
  return d;
}

export function clampWorkers(ramGb, cores) {
  // 设计文档 §7.2：每个 worker 一个 Chrome 进程 ~256MB，预留系统 3.5GB，封顶 8。
  // Task 10：无参时读 node:os 实探（不写死 13.8/16）；有参时兼容旧调用（可覆盖）。
  const effectiveRam = typeof ramGb === 'number' && ramGb > 0 ? ramGb : os.totalmem() / 2 ** 30;
  const effectiveCores = typeof cores === 'number' && cores > 0 ? cores : os.cpus().length;
  return Math.max(1, Math.min(effectiveCores - 2, Math.floor((effectiveRam - 3.5) / 0.3), 8));
}

export function ensureHyperframesPinned() {
  if (!fs.existsSync(path.join(LAB_HF, 'node_modules', 'hyperframes', 'package.json'))) {
    throw new Error('labs/hyperframes 未安装 node_modules（Runtime Deps）。见 skill-ecosystem-video-toolchain-202612 记忆卡。');
  }
  const v = JSON.parse(fs.readFileSync(path.join(LAB_HF, 'node_modules', 'hyperframes', 'package.json'), 'utf8')).version;
  if (v !== '0.10.36') {
    throw new Error(`hyperframes 版本 ${v} ≠ pin 0.10.36（Runtime Deps 锁定，不可擅升）`);
  }
  return v;
}
