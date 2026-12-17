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
import { materializeRow, injectFootage, sweepRunDir, TMP_ROOT } from './materialize.mjs';
import { injectCaptions } from './captions.mjs';
import { loadLedger, validateAsset } from './ledger.mjs';
import { resolveRow, loadPlatforms, templateDirFor, pickGrade } from './platform.mjs';
import { extractCover } from './cover.mjs';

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

/** 一行一个独立运行目录：tmp/gen/<run>/row<NNN>/（CLAUDE.md tmp 铁律 + spec §6.7 防串台） */
function stageEntry(rowNo, stage, reason) {
  return {
    row: rowNo,
    stage,
    status: 'qc_failed',
    video_path: null,
    qc_reason: reason,
    render_time_sec: 0,
    generated_at: new Date().toISOString(),
  };
}

/**
 * 批量主入口。rows: storyboard[]（可带 row.platform/footage/dur 意图字段）；
 * media: auto|local|none；output: 输出目录；workers: 并行上限（实探 clampWorkers 兜底）；
 * resolution: CLI 形态覆盖；batchFailFast: 首行失败即停；runName: run 标识（缺省时间戳）。
 *
 * 每行阶段（Task 10）：materialize → captions → tts → render → qc → cover。
 * entry.stage 逐阶段写进 manifest 行；resume 按 stage 跳过已完成阶段，不重渲染。
 * tmp/gen/<run>/ 渲染后清理；进程被杀残留由 --resume-sweep 兜底。
 */
export async function runBatch({ rows, media = 'auto', output = './output', workers = null, resolution = 'auto', batchFailFast = false, genConfig = {}, runName = null, sweepOnStart = false, skipStages = {} }) {
  const outDir = path.resolve(output);
  fs.mkdirSync(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'batch-manifest.json');
  const workersN = workers || clampWorkers();
  const run = runName || `run-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}`;
  const runDir = path.join(TMP_ROOT, run);
  fs.mkdirSync(runDir, { recursive: true });
  if (sweepOnStart) sweepRunDir(runDir);
  const lintCacheDir = path.join(runDir, 'lint-cache');
  const platforms = loadPlatforms();
  const ledger = loadLedger();
  console.log(`批量：${rows.length} 行，workers 上限 ${workersN}（实探）${batchFailFast ? '，--batch-fail-fast 已开' : ''}，run=${run}`);

  // 断点续跑：读已跑过的 batch-manifest.json，已完成阶段的行跳过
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
    const rawRow = rows[idx];
    const storyboard = lineStoryboard(rawRow);
    const rowSpec = rawRow && typeof rawRow === 'object' && rawRow.storyboard ? rawRow : (rawRow && typeof rawRow === 'object' ? rawRow : {});

    // 断点续跑：同行号已通过且视频存在则跳过
    const done = prev[rowNo];
    if (done && done.status === 'qc_passed' && done.video_path && fs.existsSync(done.video_path)) {
      console.log(`行 ${rowNo}: 已通过（${done.video_path}），跳过`);
      results.push(done);
      continue;
    }

    // 阶段 0：契约校验前置（与单条一致）；不过则停在 contract
    const c = checkContract(storyboard);
    if (!c.ok) {
      const fail = stageEntry(rowNo, 'contract', `契约校验失败:\n- ${c.errors.join('\n- ')}`);
      console.error(`行 ${rowNo}: storyboard 校验失败:\n- ${c.errors.join('\n- ')}`);
      results.push(fail);
      fs.writeFileSync(manifestPath, JSON.stringify({ total: rows.length, rows: results }, null, 2), { encoding: 'utf8' });
      if (batchFailFast) { stoppedEarly = true; break; }
      continue;
    }

    // 档位与画幅：platform 决定模板族 + 目标画幅；footageDur 决定档位（A1 只能 30/60）
    let projectDir = null;
    let mediaPlan = null;
    let cleanup = null;
    let grade = null;
    let outDur = null;
    let fitCmd = null;
    let asset = null;
    let entry = null;

    const plat = resolveRow(rowSpec, platforms);
    if (!plat.ok && rowSpec.platform) {
      const fail = stageEntry(rowNo, 'contract', plat.error);
      results.push(fail);
      fs.writeFileSync(manifestPath, JSON.stringify({ total: rows.length, rows: results }, null, 2), { encoding: 'utf8' });
      if (batchFailFast) { stoppedEarly = true; break; }
      continue;
    }
    const platform = plat.ok ? plat.platform : null;
    const aspect = plat.ok ? plat.aspect : (storyboard.format && storyboard.format.width > storyboard.format.height ? 'landscape' : 'portrait');
    const tWidth = plat.ok ? plat.width : (storyboard.format && storyboard.format.width || 1080);
    const tHeight = plat.ok ? plat.height : (storyboard.format && storyboard.format.height || 1920);

    // 素材：footage 引用 ledger 的 asset_id
    if (rowSpec.footage) {
      const v = validateAsset(ledger, rowSpec.footage);
      if (!v.ok) {
        entry = stageEntry(rowNo, 'materialize', v.error);
      } else {
        asset = v.asset;
        grade = pickGrade(plat.ok ? plat.durTarget : 0, asset.dur);
        outDur = grade.out_dur;
      }
    } else {
      // 纯图形行：时长取 storyboard 内显式 duration 之和，或平台 dur_target，或模板默认 30
      const sumDur = (storyboard.segments || []).reduce((a, s) => a + (s.duration || 0), 0);
      const target = (plat.ok && plat.durTarget > 0 ? plat.durTarget : 30);
      outDur = sumDur > 0 ? Math.min(sumDur, 60) : target;
      if (outDur > 45) grade = { grade: 60 }; else grade = { grade: 30 };
      outDur = outDur > 45 ? 60 : outDur > 0 ? Math.min(outDur, 60) : 30;
    }

    // 阶段 1：materialize（每行独立目录）
    if (!entry && !skipStages.materialize) {
      const tdir = templateDirFor(aspect, grade && grade.grade || (outDur > 45 ? 60 : 30));
      const mr = materializeRow({ row: { row: rowNo, width: tWidth, height: tHeight, fit: rowSpec.fit, keepAudio: rowSpec.keepAudio }, asset, templateDir: tdir, runDir });
      if (!mr.ok) {
        entry = stageEntry(rowNo, 'materialize', mr.error);
      } else {
        projectDir = mr.projectDir;
        mediaPlan = mr.mediaPlan;
        cleanup = mr.cleanup;
        // 素材画幅适配后注入 #footage-lane
        if (asset) {
          const inj = injectFootage({ projectDir, mediaPlan, dur: outDur, clipFrom: 0 });
          if (!inj.ok) {
            entry = stageEntry(rowNo, 'materialize', inj.reason);
            cleanup();
          }
        }
      }
    }

    // 阶段 2：captions（composition 内注入字幕，spec §6.6）
    if (!entry && !skipStages.captions && projectDir) {
      const cap = storyboard.captions;
      if (cap && cap.mode !== 'none') {
        const r = injectCaptions({ projectDir, mode: cap.mode, sentences: null, storyboard });
        if (!r.ok && r.reason) {
          // 字幕注入失败不该吞掉整行——字幕只是附加层，留 warning 不 fail
          console.warn(`行 ${rowNo}: 字幕注入失败（不 fail 整行）: ${r.reason}`);
        }
      }
    }

    // 阶段 3-5：render + qc（renderStoryboard 内部已接 audio_mode + runQC 四关）
    let thrown = false;
    if (!entry) {
      try {
        const r = await renderStoryboard({
          storyboard,
          outDir,
          row: rowNo,
          resolution: plat.ok ? plat.resolution : resolution,
          media,
          genConfig,
          rowSpec,
          projectDir,
          lintCacheDir,
          ledger,
          asset,
          outDur,
          log: console,
        });
        entry = r.entry;
      } catch (e) {
        thrown = true;
        entry = stageEntry(rowNo, 'render', `渲染管线异常: ${String(e.message).slice(0, 300)}`);
        console.error(`行 ${rowNo}: ${entry.qc_reason}`);
      }
      if (entry && !entry.stage) entry.stage = entry.status === 'qc_passed' ? 'qc' : 'render';
    }

    // 阶段 6：cover（从成片抽封面，验收 1）
    if (entry && entry.status === 'qc_passed' && entry.video_path && !skipStages.cover) {
      const coverOut = path.join(outDir, `row${String(rowNo).padStart(3, '0')}-cover.jpg`);
      const cv = extractCover({ mp4: entry.video_path, outJpg: coverOut });
      entry.cover_path = cv.ok ? coverOut : null;
      if (!cv.ok) {
        console.warn(`行 ${rowNo}: 封面抽取失败（成片仍通过）: ${cv.reason}`);
      }
    }

    // 清理行目录（run 结束统一；这里先试删，删不掉留给 sweep）
    if (cleanup) cleanup();

    console.log(`行 ${rowNo}: [${entry.stage}] ${entry.status} ${entry.video_path || '(未产出)'}${entry.qc_reason ? ' — ' + entry.qc_reason : ''}`);
    results.push(entry);
    // 逐行落盘：中途杀进程也能断点续跑
    fs.writeFileSync(manifestPath, JSON.stringify({ total: rows.length, rows: results, run }, null, 2), { encoding: 'utf8' });
    if (batchFailFast && (entry.status === 'qc_failed' || thrown)) { stoppedEarly = true; break; }
  }

  // run 结束清理：残留行目录兜底（CLAUDE.md tmp 铁律）
  sweepRunDir(runDir);

  const passed = results.filter((r) => r.status === 'qc_passed').length;
  const failed = results.length - passed;
  const skipped = stoppedEarly ? rows.length - results.length : 0;
  console.log(`批量完成：${results.length} 行（qc_passed ${passed} / qc_failed ${failed}${skipped ? `，fail-fast 跳过 ${skipped} 行` : ''}）。manifest: ${manifestPath}`);
  return { total: rows.length, processed: results.length, passed, failed, skipped, stoppedEarly, rows: results };
}
