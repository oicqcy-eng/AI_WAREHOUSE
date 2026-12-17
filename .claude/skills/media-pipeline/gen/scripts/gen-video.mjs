#!/usr/bin/env node
// gen-video.mjs — short-video-gen 单一入口脚本（Node / mjs，v0.2）
// PowerShell 5.1 语法坑已全避开：无 -split / && / || / 三元 / ??。
// 全部通过 process.argv / 手动 if/else 解析；CLI 参数调度参见下文。

import fs from 'node:fs';
import path from 'node:path';

import { GEN_DIR, PRESETS_DIR, clampWorkers, readJson } from '../lib/storyboard.mjs';
// 形态解析与出口 QC 已下沉到 lib/render.mjs（单条与批量共用）；入口只留契约校验。
import { validateStoryboard } from '../validate-storyboard.mjs';

// ---------- 1. CLI 参数解析（全手动 if/else，不依赖 minimist 等库）----------
let args = process.argv.slice(2); // 去掉 node 和脚本路径

let mode = 'auto';       // preset | llm | manual | batch
let theme = '';
let preset = '';
let output = './output';
let media = 'auto';     // auto | local | none
let workers = null;     // 若 null → 自动计算
let batch = false;
let rowsFile = '';
let batchFailFast = false;
let resumeSweep = false; // --resume-sweep：续跑前先清 tmp/gen/<run>/ 残留行目录（验收 9）
let idea = ''; // --idea：一句话主题，Claude 现场写 storyboard.json 再跑
// 输出形态。auto = 读 storyboard.format（缺省 portrait）；也可直接指定 hyperframes 预设名。
// 真值表见 validate-storyboard.mjs 的 RESOLUTIONS。
let resolution = 'auto';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '-m' || args[i] === '--mode') {
    i++; mode = args[i] || mode;
  } else if (args[i] === '-t' || args[i] === '--theme') {
    i++; theme = args[i] || theme;
  } else if (args[i] === '-p' || args[i] === '--preset') {
    i++; preset = args[i] || preset;
  } else if (args[i] === '-o' || args[i] === '--output') {
    i++; output = args[i] || output;
  } else if (args[i] === '--media') {
    i++; media = args[i] || media;
  } else if (args[i] === '--resolution') {
    i++; resolution = args[i] || 'auto';
  } else if (args[i] === '--workers') {
    i++; workers = parseInt(args[i]) || workers;
  } else if (args[i] === '-b' || args[i] === '--batch') {
    batch = true;
    mode = 'batch'; // --batch 是 mode 的同义开关：不切 mode 的话永远走不到 batch 分支
  } else if (args[i] === '--rows-file') {
    i++; rowsFile = args[i] || rowsFile;
  } else if (args[i] === '--batch-fail-fast') {
    // 与 hyperframes 原生 --batch-fail-fast 同语义：首行失败后不再启动后续行。
    // 这里是自研循环（未走原生 --batch），必须自己实现，否则文档写了等于没写。
    batchFailFast = true;
  } else if (args[i] === '--resume-sweep') {
    // 续跑前先清 tmp/gen/<run>/ 残留行目录（验收 9：进程被强杀后无残留）
    resumeSweep = true;
  } else if (args[i] === '--idea') {
    // 用户一句话 → Claude 现场写 storyboard.json 再跑 manual
    i++; idea = args[i] || idea;
  } else if (args[i] === '--resume-sweep') {
    // 续跑前先清 tmp/gen/<run>/ 残留行目录（验收 9：进程被强杀后无残留）
    resumeSweep = true;
  }
}

// 自动计算 worker 数（node:os 实探 RAM/核，可被 --workers 覆盖）
if (workers === null) {
  workers = clampWorkers(); // 无参实探：读 os.cpus().length / os.totalmem()
}

// 运行配置（gen/config.json，可选）：edge_tts_path 等。Pixabay/Pexels key 走 fetch-media 各自读。
let genConfig = {};
try {
  const cfgPath = path.join(GEN_DIR, 'config.json');
  if (fs.existsSync(cfgPath)) genConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^﻿/, ''));
} catch (_) {}

// ─── 模式分支 ───
async function run() {
  // ---- A. preset 模式：零配置，直接从 presets/ 读取 ---
  if (mode === 'preset') {
    if (!preset) {
      console.error('-Preset 必须在 mode=preset 时指定，如 -Preset cleanup-satisfaction');
      process.exit(1);
    }
    const p = path.join(PRESETS_DIR, `${preset}.json`);
    if (!fs.existsSync(p)) {
      const avail = fs.readdirSync(PRESETS_DIR).filter(f => f.endsWith('.json')).join(', ');
      console.error(`预设文件不存在：${p}。可用: ${avail}`);
      process.exit(1);
    }
    const raw = readJson(p);
    // 验证契约
    const r = validateStoryboard(raw);
    if (!r.ok) {
      console.error(`预设 "${preset}" 校验失败:\n- ${r.errors.join('\n- ')}`);
      process.exit(1);
    }
    const storyboard = raw;
    await WriteStoryboardAndRender(storyboard, 'preset', media);
    return;
  }

  // ---- B. llm 模式：Claude 直接撰写 storyboard（在对话里按契约手写后用 -Mode manual 跑）---
  if (mode === 'llm') {
    if (!theme) {
      console.error('-Theme 在 mode=llm 时必填');
      process.exit(1);
    }
    // 在本实现里，llm 模式直接退化为 manual：用户在对话里让 Claude 按 validate-storyboard 契约写 storyboard.json，
    // 再以 -Mode manual -Storyboard <path> 跑。脚本这里不实现 Claude API 调用（避免 Key 等敏感信息硬编码）。
    console.log(`ℹ️ mode=llm: 建议在对话里让 Claude 按 schema 生成 storyboard.json，再以 -Mode manual -Storyboard <file> 跑`);
    // 暂不实现真正的 LLM 调用，交给手动路径
    mode = 'manual'; // 降级，下面的 manual 分支会接着跑
  }

  // ---- B2. idea 模式：一句话主题 → 用户让 Claude 现场按 preset 写 storyboard 再跑 ---
  if (mode === 'auto' && idea) {
    console.log('ℹ️ --idea 模式：请在对话里让 Claude 按以下步骤生成 storyboard.json，再以 -Mode manual -Storyboard <file> 跑');
    console.log('  1) 选定赛道 preset（cleaning / craft / asmr）');
    console.log('  2) 用该 preset 的 brief/hook/CTA/keywords 骨架，结合你的主题 "' + idea + '" 生成完整 storyboard.json');
    console.log('  3) 保存为文件，如 idea-storyboard.json');
    console.log('  4) 运行: node gen/scripts/gen-video.mjs -Mode manual -Theme idea-storyboard.json');
    console.log('');
    console.log('可用 preset（在 presets/ 目录）：cleaning（解压清洁）、craft（手工手作）、asmr（沉浸式）');
    process.exit(0);
  }

  // ---- C. manual 模式：读取用户准备好的 storyboard.json ---
  if (mode === 'manual') {
    if (!theme) {
      // theme 在 manual 模式下作 storyboard.json 的路径使用
      console.error('-Theme 在 mode=manual 时应为 storyboard.json 的路径');
      process.exit(1);
    }
    if (!fs.existsSync(theme)) {
      console.error(`storyboard.json 路径不存在：${theme}`);
      process.exit(1);
    }
    // 去 BOM（readJson 用 /uFEFF/ 显式转义，勿写死不可见字符）
    const raw = readJson(theme);
    // 校验器在 gen/ 根，本脚本在 gen/scripts/，相对路径须 ../；旧代码 './lib/...' 三处都不对
    //（顶层第 11 行已正确 import，这里复用即可，勿再动态 import 不存在的路径）
    const r = validateStoryboard(raw);
    if (!r.ok) {
      console.error(`storyboard 校验失败:\n- ${r.errors.join('\n- ')}`);
      process.exit(1);
    }
    await WriteStoryboardAndRender(raw, 'manual', media);
    return;
  }

  // ---- D. batch 模式：rows.json 每行一条 brief → N 成片 ---
  if (mode === 'batch') {
    if (!rowsFile || !fs.existsSync(rowsFile)) {
      console.error('-RowsFile 必须在 mode=batch 时指定有效的 rows.json 路径');
      process.exit(1);
    }
    const rows = readJson(rowsFile);
    if (!rows.rows || !Array.isArray(rows.rows)) {
      console.error('rows.json 格式错误：期望 { rows: [ ... ] }');
      process.exit(1);
    }
    // 调用 batch-gen.mjs，传入 batchFailFast + sweepOnStart（--resume-sweep 续跑前清残留）
    const { runBatch } = await import('../lib/batch-gen.mjs');
    await runBatch({ rows: rows.rows, media, output, workers, resolution, batchFailFast, genConfig, sweepOnStart: resumeSweep });
    return;
  }

  console.error(`未知的模式: ${mode}`);
  console.error('可用模式: preset | llm | manual | batch');
  process.exit(1);
}

// ---------- 2. 共享：将 storyboard 渲染为 MP4 + manifest ----------
// 单条与批量共用 lib/render.mjs 的 renderStoryboard —— 只此一份，杜绝两份管线分叉。
// （此前单条写在 gen-video.mjs、批量抄在 batch-gen.mjs，批量那份缺 TTS/响度，静默出静音片还标过。）
async function WriteStoryboardAndRender(storyboard, srcMode, media) {
  const outDir = path.resolve(output);
  const { renderStoryboard } = await import('../lib/render.mjs');
  const { ok, entry } = await renderStoryboard({
    storyboard,
    outDir,
    row: 1,
    outName: `output_${srcMode}_${fmtHint(storyboard)}.mp4`,
    resolution,
    media,
    genConfig,
    log: console,
  });
  const manifestPath = path.join(outDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(entry, null, 2), { encoding: 'utf8' });
  console.log(`✓ ${entry.status}：${entry.video_path || '(未产出)'}`);
  if (entry.qc_reason) console.warn(`QC 未过：${entry.qc_reason}`);
  console.log(`manifest: ${manifestPath}`);
  return ok;
}

/** 文件名里的形态提示：storyboard.format 预设名或对象解析出的分辨率；便于区分同名产物 */
function fmtHint(storyboard) {
  const f = storyboard.format;
  if (typeof f === 'string') return f;
  if (f && typeof f === 'object' && typeof f.width === 'number') {
    return `${f.width}x${f.height}`.replace('x', 'x');
  }
  return 'auto';
}

/** ffprobe 复核已下沉到 lib/render.mjs（单条与批量共用），此处不再自带一份。 */

// ---------- 3. 启动 ---
run().catch(err => {
  console.error('未处理的错误:', err);
  process.exit(1);
});
