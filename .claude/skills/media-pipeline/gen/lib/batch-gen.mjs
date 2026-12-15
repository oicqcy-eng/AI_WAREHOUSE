// batch-gen.mjs — 批量生成：rows.json 每行一条 storyboard → N 成片
//
// 逐行调用 lib/render.mjs 的 renderStoryboard（与单条同一管线：形态路由、素材瀑布、
// TTS、配音位挂载、出口 ffprobe QC、响度归一与实测），单行一个 manifest 行。
// 断点续跑：batch-manifest.json 里 status=qc_passed 的行号重跑时跳过（视频已在则不重渲）。
// batchFailFast：任一行失败（形态无模板 / 契约校验失败 / QC 未过）即停止启动后续行，
//                已产出的行与 manifest 保留（与 hyperframes 原生 --batch-fail-fast 同语义）。
//
// 形态：行内 storyboard.format 优先（对象 {width,height,fps} 或预设名字符串），CLI --resolution 覆盖；缺省 portrait。

import fs from 'node:fs';
import path from 'node:path';

import { clampWorkers } from './storyboard.mjs';
import { renderStoryboard } from './render.mjs';
import { validateStoryboard } from '../validate-storyboard.mjs';

/** 取一行里的 storyboard 本体：行本身就是 storyboard，或 { brief, storyboard } 包装 */
function lineStoryboard(row) {
  if (row && typeof row === 'object' && row.storyboard && typeof row.storyboard === 'object') return row.storyboard;
  return row;
}

/** 契约校验，返回 { ok, errors } */
function checkContract(storyboard) {
  const v = validateStoryboard(storyboard);
  return v.ok ? { ok: true, errors: [] } : { ok: false, errors: v.errors };
}

/**
 * 批量主入口。rows: storyboard[]；media: auto|local|none（auto 取料瀑布）；output: 输出目录；
 * workers: 并行上限（本机守卫 clampWorkers，仅打印，本实现串行渲染）；resolution: CLI 形态覆盖；
 * batchFailFast: 首行失败即停。
 */
export async function runBatch({ rows, media = 'auto', output = './output', workers = null, resolution = 'auto', batchFailFast = false, genConfig = {} }) {
  const outDir = path.resolve(output);
  fs.mkdirSync(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'batch-manifest.json');
  const workersN = workers || clampWorkers(13.8, 16);
  console.log(`批量：${rows.length} 行，workers 上限 ${workersN}（RAM 守卫）${batchFailFast ? '，--batch-fail-fast 已开' : ''}，输出 ${outDir}`);

  // 断点续跑：读已跑过的 batch-manifest.json，qc_passed 且视频还在的行跳过
  let prev = {};
  if (fs.existsSync(manifestPath)) {
    try {
      const old = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^﻿/, ''));
      (old.rows || []).forEach((r) => { if (r && r.video_path) prev[r.row] = r; });
    } catch (e) {
      console.warn(`旧 batch-manifest 解析失败，从头跑: ${e.message}`);
    }
  }

  const results = [];
  let stoppedEarly = false;
  for (let idx = 0; idx < rows.length; idx++) {
    const rowNo = idx + 1;
    const storyboard = lineStoryboard(rows[idx]);

    // 断点续跑：同行号已通过且视频存在则跳过
    const done = prev[rowNo];
    if (done && done.status === 'qc_passed' && done.video_path && fs.existsSync(done.video_path)) {
      console.log(`行 ${rowNo}: 已通过（${done.video_path}），跳过`);
      results.push(done);
      continue;
    }

    // 契约校验前置（与单条一致）；不过则整行 qc_failed
    const c = checkContract(storyboard);
    if (!c.ok) {
      const fail = {
        row: rowNo,
        status: 'qc_failed',
        video_path: null,
        qc_reason: `契约校验失败:\n- ${c.errors.join('\n- ')}`,
        render_time_sec: 0,
        generated_at: new Date().toISOString(),
      };
      console.error(`行 ${rowNo}: storyboard 校验失败:\n- ${c.errors.join('\n- ')}`);
      results.push(fail);
      fs.writeFileSync(manifestPath, JSON.stringify({ total: rows.length, rows: results }, null, 2), { encoding: 'utf8' });
      if (batchFailFast) { stoppedEarly = true; break; }
      continue;
    }

    // 走唯一管线：render.mjs（outName 缺省由 render 按 rowN_resolution.mp4 命名）
    let entry;
    let thrown = false;
    try {
      const r = await renderStoryboard({
        storyboard,
        outDir,
        row: rowNo,
        resolution,
        media,
        genConfig,
        log: console,
      });
      entry = r.entry;
    } catch (e) {
      thrown = true;
      entry = {
        row: rowNo,
        status: 'qc_failed',
        video_path: null,
        qc_reason: `渲染管线异常: ${String(e.message).slice(0, 300)}`,
        render_time_sec: 0,
        generated_at: new Date().toISOString(),
      };
      console.error(`行 ${rowNo}: ${entry.qc_reason}`);
    }

    console.log(`行 ${rowNo}: ${entry.status} ${entry.video_path || '(未产出)'}${entry.qc_reason ? ' — ' + entry.qc_reason : ''}`);
    results.push(entry);
    // 逐行落盘：中途杀进程也能断点续跑
    fs.writeFileSync(manifestPath, JSON.stringify({ total: rows.length, rows: results }, null, 2), { encoding: 'utf8' });
    if (batchFailFast && (entry.status === 'qc_failed' || thrown)) { stoppedEarly = true; break; }
  }

  const passed = results.filter((r) => r.status === 'qc_passed').length;
  const failed = results.length - passed;
  const skipped = stoppedEarly ? rows.length - results.length : 0;
  console.log(`批量完成：${results.length} 行（qc_passed ${passed} / qc_failed ${failed}${skipped ? `，fail-fast 跳过 ${skipped} 行` : ''}）。manifest: ${manifestPath}`);
  return { total: rows.length, processed: results.length, passed, failed, skipped, stoppedEarly, rows: results };
}
