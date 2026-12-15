// platform.mjs — 平台画幅矩阵（v0.3 画幅真源，spec §6.1）
// 画幅由 row.platform → platforms.json 表驱动，不写死。加平台只改表。
// 与 validate-storyboard.mjs 的 RESOLUTIONS 解耦：platform 表是「内容侧」真值源，
// RESOLUTIONS 是「hyperframes 可渲染」预设；两者经 aspect/resolution 映射衔接。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GEN_DIR = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));

// 可用档位（A1 手写模板，hyperframes 根 data-duration 只能取其一，spec §6.2）
export const GRADES = [30, 60];

export function loadPlatforms() {
  const p = path.join(GEN_DIR, 'platforms.json');
  if (!fs.existsSync(p)) throw new Error(`platforms.json 缺失：${p}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

/** row.platform → {platform, aspect, resolution, width, height, fps, lufs, durTarget} | {ok:false, error}
 *  未知 platform 硬报错并列出可用 key，不静默降级（v0.2 教训：format 写错被当空对象出竖版还 qc_passed）。 */
export function resolveRow(row = {}, platforms) {
  const platform = row.platform || 'tiktok';
  const cfg = platforms[platform];
  if (!cfg) {
    return { ok: false, error: `platform "${platform}" 不在 platforms.json。可用：${Object.keys(platforms).join(' / ')}` };
  }
  const width = cfg.aspect === 'landscape' ? 1920 : 1080;
  const height = cfg.aspect === 'portrait' ? 1920 : 1080;
  return {
    ok: true,
    platform,
    aspect: cfg.aspect,
    resolution: cfg.res,           // hyperframes 预设名（RESOLUTIONS 成员）
    width,
    height,
    fps: cfg.fps,
    lufs: cfg.lufs,
    durTarget: cfg.dur_target,
  };
}

/** 档位选择：成片长度只能是 30 或 60（A1），hyperframes 不能改根时长（spike S2）。
 *  eff = durTarget>0 ? min(durTarget, footageDur) : footageDur（durTarget=0 即素材全长）
 *  footageDur 缺省（纯图形行）= 目标时长。
 *  三个独立事实必须分开记（见 ledger Task 1 Ruling），否则「静默裁掉」藏得住：
 *    hold        素材比成片短 → 尾部 hold 末帧秒数（0=无）
 *    dropped     素材比成片长 → 被裁秒数（0=无）—— >0 必须进 manifest，不许静默丢
 *                直接由 footageDur 与 out_dur 之差得出，不能用 eff（eff 已被 durTarget 夹住，会漏报）
 *    snap_diff   out_dur - durTarget（A2 触发信号：成片长度 ≠ 平台目标）
 *    capped      durTarget=0 且素材 >60s（youtube 长视频被 A1 封顶，A2 触发）
 *    footage_holds 素材比成片短、需 hold 末帧 */
export function pickGrade(durTarget, footageDur) {
  const hasFootage = footageDur != null && footageDur > 0;
  const eff = !hasFootage
    ? (durTarget > 0 ? durTarget : 60)
    : (durTarget > 0 ? Math.min(durTarget, footageDur) : footageDur);
  const grade = eff > 45 ? 60 : 30;
  const out_dur = grade;
  // hold / dropped 由素材长度与成片长度直接比较，互斥；秒数取 0.01 精度（避免浮点尾数进 manifest）
  const r2 = (n) => Math.round(n * 100) / 100;
  const hold = !hasFootage ? 0 : r2(Math.max(0, out_dur - footageDur));
  const dropped = !hasFootage ? 0 : r2(Math.max(0, footageDur - out_dur));
  const footage_holds = hasFootage && hold > 0;
  const capped = hasFootage && durTarget === 0 && footageDur > 60;
  const snap_diff = durTarget > 0 ? r2(out_dur - durTarget) : 0;
  return { ok: true, grade, out_dur, hold, dropped, snap_diff, footage_holds, capped };
}

/** 画幅 + 档位 → 模板目录名（对应 labs/hyperframes/<dir>/，Task 4 建） */
export function templateDirFor(aspect, grade) {
  return `${aspect}-${grade}`;
}
