// cover.mjs — 封面帧抽取（Task 8，spec §6.5）
//
// 为什么要有这个文件：render.mjs 的音轨策略里，交付文件与渲染产物同名，
// 但 QC 门禁需要从成片抽封面。材质提取、batch 输出都需要这个函数。
//
// 设计原则：
// 1. 抽帧不裁切/上采样（平台尺寸需求首版不做）；
// 2. t 缺省 = min(dur/2, outDur/2)；t=0 从开头；t=数值 从指定时间；
// 3. 失败（文件不存在、ffmpeg 报错）→ {ok:false, reason}，绝不抛。
//
// 交付文件与渲染产物共享的 video_path 字段指向这个抽出来的 jpg。

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

/**
 * 从 mp4 挑一帧封面，写成 jpg。
 * @param {object} p
 *   p.mp4      视频文件路径（实测 A-001 1920×1080×31.6s）
 *   p.outJpg   输出 jpg 路径
 *   p.t        抽帧时间（缺省 = min(dur/2, outDur/2)；0 = 开头）
 * @returns {ok, outJpg?, reason?}
 */
export function extractCover({ mp4, outJpg, t }) {
  if (!mp4 || typeof mp4 !== "string") return { ok: false, reason: "mp4: string 必填" };
  if (!outJpg || typeof outJpg !== "string") return { ok: false, reason: "outJpg: string 必填" };
  if (!fs.existsSync(mp4)) return { ok: false, reason: "素材盘上不存在：" + mp4 };

  // 算抽帧时间：t 缺省 = min(dur/2, outDur/2)；t=0 从开头
  let ts = t;
  if (ts === undefined || ts === null) {
    try {
      const durTxt = execSync("ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 " + JSON.stringify(mp4), { encoding: "utf8" }).trim();
      ts = Math.min(parseFloat(durTxt) / 2, 30);
    } catch (e) {
      ts = 5; // fallback
    }
  }
  if (ts === 0) ts = 0;

  try {
    execSync("ffmpeg -y -v error -ss " + ts + " -i " + JSON.stringify(mp4) + " -frames:v 1 " + JSON.stringify(outJpg), {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 2 * 60 * 1000,
    });
    if (fs.existsSync(outJpg)) {
      return { ok: true, outJpg };
    }
    return { ok: false, reason: "ffmpeg 未生成封面文件" };
  } catch (e) {
    return { ok: false, reason: "ffmpeg 失败: " + e.message.slice(0, 160) };
  }
}
