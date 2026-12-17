// materialize.mjs — 每行一次性项目物化（Task 5，spec §6.7）
// 为什么：render.mjs 以 cwd=模板目录渲染，模板 assets/ 是跨行共享物理目录，
// v0.2 曾为 vo.mp3 串台打备份/恢复硬补丁。实拍素材进来只会更糟。
// 解法：每行把模板 + 适配后素材复制到 tmp/gen/<run>/<row>/，渲染后整目录清理（CLAUDE.md tmp/ 铁律）。

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { ffprobeDims } from './render.mjs';
import { LAB_HF } from './storyboard.mjs';

export const TMP_ROOT = path.resolve(LAB_HF, '..', '..', '..', 'tmp', 'gen');

// 物化排除的目录：运行时状态 / 生成产物 / 第三方层（spec §6.2 生产族不含 WebGPU 层）
const SKIP_DIRS = new Set(['node_modules', '.hyperframes', 'renders', 'compositions']);

function copyDirTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src)) {
    const from = path.join(src, entry);
    const to = path.join(dst, entry);
    const st = fs.lstatSync(from);
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue;
      copyDirTree(from, to);
      continue;
    }
    // 大媒体硬链接省 36MB × N；跨卷自动降级复制
    if (/\.(ttc|mp3|mp4|jpg|png)$/i.test(entry)) {
      try {
        fs.linkSync(from, to);
      } catch (e) {
        fs.copyFileSync(from, to);
      }
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

/**
 * 画幅适配（spike S3：hyperframes 不代裁，素材画幅 ≠ 目标画幅必须预处理）。
 *  fit='crop' → 填充后居中裁；fit='pad' → 模糊放大背景补边 + 清晰居中。
 *  输出统一重编码为 h264（spike S2：源是 HEVC 时平台/ffmpeg 链更稳），
 *  音轨按需保留：keepAudio 保留源音（Task 7 keep_normalized/source_low_mix 用），否则 -an。
 */
export function adaptAspect(src, targetW, targetH, fit, outPath, keepAudio = false) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const srcDims = ffprobeDims(src);
  if (!srcDims.video) return { ok: false, reason: `素材无视频流：${src}` };
  const sw = srcDims.width;
  const sh = srcDims.height;

  const audioFlag = keepAudio ? '-c:a aac' : '-an';
  let filter;
  let label;
  if (sw === targetW && sh === targetH) {
    // 画幅一致：不裁切，只归一编码（HEVC → H264）
    execSync(
      `ffmpeg -y -v error -i ${JSON.stringify(src)} -c:v libx264 -preset veryfast -crf 20 ${audioFlag} ${JSON.stringify(outPath)}`,
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 5 * 60 * 1000 }
    );
    label = 'copy';
    return { ok: true, outPath, from: `${sw}x${sh}`, to: `${targetW}x${targetH}`, fit: label };
  }
  if (fit === 'pad') {
    filter = `[0:v]scale=${targetW}:${targetH}:force_original_aspect_ratio=increase,crop=${targetW}:${targetH},gblur=sigma=28,eq=brightness=-0.15[bg];[0:v]scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2`;
    label = 'pad';
  } else {
    filter = `scale=${targetW}:${targetH}:force_original_aspect_ratio=increase,crop=${targetW}:${targetH}`;
    label = 'crop';
  }
  execSync(
    `ffmpeg -y -v error -i ${JSON.stringify(src)} -filter_complex ${JSON.stringify(filter)} -c:v libx264 -preset veryfast -crf 20 ${audioFlag} ${JSON.stringify(outPath)}`,
    { stdio: ['ignore', 'pipe', 'pipe'], timeout: 5 * 60 * 1000 }
  );
  return { ok: true, outPath, from: `${sw}x${sh}`, to: `${targetW}x${targetH}`, fit: label };
}

/**
 * 物化一行。
 * @param {object} p
 *   p.row         批次行：row(序号) / width / height / fit?('crop'|'pad') / keepAudio?
 *   p.asset       ledger.validateAsset 通过的台账条目（含 resolvedPath），纯图形行传 null
 *   p.templateDir 'portrait-30' 等（Task 1 templateDirFor 产出）
 *   p.runDir      tmp/gen/<run>/（Task 10 提供）
 * @returns {ok:true, projectDir, mediaPlan, cleanup} | {ok:false, error}
 */
export function materializeRow({ row, asset, templateDir, runDir }) {
  const rowPad = String(row.row ?? 1).padStart(3, '0');
  const projectDir = path.join(runDir, `row${rowPad}`);
  if (fs.existsSync(projectDir)) fs.rmSync(projectDir, { recursive: true, force: true });

  const tplPath = path.join(LAB_HF, templateDir);
  if (!fs.existsSync(path.join(tplPath, 'index.html'))) {
    return { ok: false, error: `模板目录缺失：${tplPath}（Task 4 生成）` };
  }
  copyDirTree(tplPath, projectDir);

  const mediaPlan = [];
  const cleanup = () => fs.rmSync(projectDir, { recursive: true, force: true });

  if (asset) {
    if (!fs.existsSync(asset.resolvedPath)) {
      cleanup();
      return { ok: false, error: `素材盘上不存在：${asset.asset_id}（${asset.resolvedPath}）` }; // review focus 5
    }
    const outName = `fit-row${rowPad}-src.mp4`;
    const outPath = path.join(projectDir, 'assets', outName);
    const keepAudio = row.keepAudio === true;
    const r = adaptAspect(asset.resolvedPath, row.width, row.height, row.fit || 'crop', outPath, keepAudio);
    if (!r.ok) {
      cleanup();
      return { ok: false, error: `素材画幅适配失败：${r.reason}` };
    }
    mediaPlan.push({
      seg: 'footage',
      from: 0,
      to: row.dur ?? null,
      fitCmd: `${r.fit} ${r.from} → ${r.to}`,
      mediaSrc: outPath,
      keptAudio: keepAudio,
    });
  }

  return { ok: true, projectDir, mediaPlan, cleanup };
}
