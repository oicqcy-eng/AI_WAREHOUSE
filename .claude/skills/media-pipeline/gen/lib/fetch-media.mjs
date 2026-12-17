#!/usr/bin/env node
// fetch-media.mjs — 素材瀑布实现（Coverr → Pexels → Pixabay → none，缺上游自动降级，绝不硬失败）
// 用法：
//   node fetch-media.mjs --keyword cleaning --kind image --out gen/media
//     → stdout 打印 JSON {ok, source, path, url, fallbacks}；退出码 0=成功 2=全瀑布失败（非崩溃）
// 作为模块：import { resolveMedia } from './lib/fetch-media.mjs'
// Key 读取：优先 gen/config.json（{pixabay_api_key, pexels_api_key}），config 没有时用环境变量 PIXABAY_API_KEY / PEXELS_API_KEY。
// 限流：Pixabay 默认 100 次/60s（按 key+IP 计）；下载不计入 API 限流。per_page 越界会 400，保持默认（20）最稳。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 本文件在 gen/lib/fetch-media.mjs；'..' → gen/；config.json 在 gen/ 下。
// 用 fileURLToPath 而非 pathname：Windows 上 pathname 形如 /D:/...，path.resolve 会解出 \D:\ 怪路径（读不到 config）。
const GEN_DIR = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));

function loadKeys() {
  const env = { pixabay: process.env.PIXABAY_API_KEY || '', pexels: process.env.PEXELS_API_KEY || '' };
  const cfgPath = path.join(GEN_DIR, 'config.json');
  if (fs.existsSync(cfgPath)) {
    try {
      const c = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (c.pixabay_api_key) env.pixabay = c.pixabay_api_key;
      if (c.pexels_api_key) env.pexels = c.pexels_api_key;
    } catch (e) {
      console.error(`[fetch-media] config.json 解析失败，仅用环境变量: ${e.message}`);
    }
  }
  return env;
}

function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }

function slug(s) {
  return String(s).trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-').slice(0, 40) || 'media';
}

async function download(url, outPath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下载失败 HTTP ${res.status}: ${url}`);
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  return outPath;
}

// ---------- Pixabay ----------
async function pixabayImage(keyword, outDir, key) {
  const q = encodeURIComponent(keyword);
  const res = await fetch(`https://pixabay.com/api/?key=${key}&q=${q}&orientation=vertical&image_type=photo`);
  if (!res.ok) throw new Error(`Pixabay 图片搜索 HTTP ${res.status}: ${await res.text().catch(() => '')}`);
  const data = await res.json();
  if (data.error) throw new Error(`Pixabay 报错: ${data.error}`);
  // 只要大图（API 字段是 imageWidth/imageHeight，不是 width/height；webformat 只有 640/1280 小尺寸）
  // 取 largeImageURL 原图（通常 >1920px），filter 用 imageWidth 判定
  const hits = (data.hits || []).filter((h) => h.imageWidth >= 1080 || h.imageHeight >= 1920).sort((a, b) => b.imageWidth - a.imageWidth);
  if (!hits.length) throw new Error(`Pixabay 无大尺寸竖版图（keyword="${keyword}"）`);
  const hit = hits[0];
  const out = path.join(outDir, `pixabay-img-${slug(keyword)}-${hit.id}.jpg`);
  if (fs.existsSync(out)) return { path: out, url: hit.largeImageURL, id: hit.id };
  await download(hit.largeImageURL, out);
  return { path: out, url: hit.largeImageURL, id: hit.id };
}

async function pixabayVideo(keyword, outDir, key) {
  const q = encodeURIComponent(keyword);
  // 视频必须走 /api/videos/。/api/?image_type=video 实际仍是图片端点：实测返回 photo/illustration、
  // 无 videos 字段、无 mp4 直链（2026-12-14 实测 total 1135 全为图片），用它取视频必然失败。
  // orientation 参数在本端点被忽略（实测 vertical 与 horizontal 的 total/命中完全相同），
  // 竖版只能在客户端按 height>width 自行筛，故下面 pick 返回 vertical 标记供下游判断是否需裁切。
  const res = await fetch(`https://pixabay.com/api/videos/?key=${key}&q=${q}&per_page=20`);
  if (!res.ok) throw new Error(`Pixabay 视频搜索 HTTP ${res.status}: ${await res.text().catch(() => '')}`);
  const data = await res.json();
  if (data.error) throw new Error(`Pixabay 报错: ${data.error}`);
  // 本端点的 rendition 只有 large/medium/small/tiny（无 tall/hq、tall/sd —— 旧代码取的那两个字段从来不存在）。
  const renditions = (v) => ['large', 'medium', 'small', 'tiny'].map((s) => v?.[s]).filter((r) => r && r.url);
  const pick = (v) => renditions(v).find((r) => r.height > r.width) || renditions(v)[0] || null;
  // 竖版命中在前（端点不会筛，只能客户端排），同为竖版时取大的；无竖版则退回横版并标 vertical:false
  const cands = (data.hits || [])
    .map((h) => ({ h, r: pick(h.videos) }))
    .filter((x) => x.r)
    .sort((a, b) => (b.r.height > b.r.width) - (a.r.height > a.r.width) || b.r.width - a.r.width);
  if (!cands.length) throw new Error(`Pixabay 无可用视频（keyword="${keyword}"）`);
  const { h, r } = cands[0];
  const { url, width, height } = r;
  const vertical = height > width;
  const out = path.join(outDir, `pixabay-vid-${slug(keyword)}-${h.id}.mp4`);
  const info = { path: out, url, id: h.id, width, height, vertical };
  if (fs.existsSync(out)) return info;
  await download(url, out);
  return info;
}

// ---------- Coverr（免 Key，首选；搜索端点无鉴权，失败自动降级）----------
async function coverrVideo(keyword, outDir) {
  const q = encodeURIComponent(keyword);
  const res = await fetch(`https://api.coverr.co/videos/search?query=${q}&limit=10`);
  if (!res.ok) throw new Error(`Coverr 搜索 HTTP ${res.status}（自动降级下一环）`);
  const data = await res.json();
  const clips = data.clips || data.results || [];
  const clip = clips.find((c) => c.is_vertical) || clips[0];
  if (!clip) throw new Error(`Coverr 无结果（keyword="${keyword}"）`);
  const url = (clip.files && (clip.files.find((f) => /1080/.test(f.link) || /vertical/.test(f.label || '')) || clip.files[0])?.link)
    || clip.url;
  const out = path.join(outDir, `coverr-${slug(keyword)}-${clip.id}.mp4`);
  if (fs.existsSync(out)) return { path: out, url, id: clip.id };
  await download(url, out);
  return { path: out, url, id: clip.id };
}

// ---------- Pexels（仅存量 Key；新发已暂停，留空即跳过）----------
async function pexelsMedia(kind, keyword, outDir, key) {
  const api = kind === 'video' ? 'videos' : 'photos';
  const q = encodeURIComponent(keyword);
  const res = await fetch(`https://api.pexels.com/v1/search/${api}?query=${q}&orientation=portrait&per_page=10`, {
    headers: { Authorization: key },
  });
  if (!res.ok) throw new Error(`Pexels HTTP ${res.status}（存量 Key 无效或已过期，自动降级）`);
  const data = await res.json();
  if (!data.results.length) throw new Error(`Pexels 无结果（keyword="${keyword}"）`);
  const item = data.results[0];
  const url = kind === 'video'
    ? (item.video_files || []).find((f) => /1080/.test(f.height ? String(f.height) : ''))?.link || item.video_files[0]?.link
    : (item.src || {}).hd;
  if (!url) throw new Error('Pexels 结果缺少可下载地址');
  const ext = kind === 'video' ? '.mp4' : '.jpg';
  const out = path.join(outDir, `pexels-${kind}-${slug(keyword)}-${item.id}${ext}`);
  if (fs.existsSync(out)) return { path: out, url, id: item.id };
  await download(url, out);
  return { path: out, url, id: item.id };
}

// ---------- 瀑布入口 ----------
// order: 可传 ['coverr','pexels','pixabay'] 子集；缺省全量。
// 任一环失败记入 fallbacks[] 继续下一环；全部失败返回 {ok:false, source:'none'}，绝不抛。
export async function resolveMedia(keyword, kind, outDir, order = ['coverr', 'pexels', 'pixabay']) {
  ensureDir(outDir);
  const keys = loadKeys();
  const fallbacks = [];
  for (const src of order) {
    try {
      let r;
      if (src === 'coverr' && kind === 'video') {
        r = await coverrVideo(keyword, outDir);
      } else if (src === 'coverr') {
        r = null; // Coverr 仅提供竖版视频；图片需求直接跳下一环
      } else if (src === 'pexels') {
        if (!keys.pexels) { fallbacks.push({ src, reason: '无 Pexels key（新发已暂停），跳过' }); continue; }
        r = await pexelsMedia(kind, keyword, outDir, keys.pexels);
      } else if (src === 'pixabay') {
        if (!keys.pixabay) { fallbacks.push({ src, reason: '无 Pixabay key（写 gen/config.json 或设 PIXABAY_API_KEY），跳过' }); continue; }
        r = kind === 'video' ? await pixabayVideo(keyword, outDir, keys.pixabay) : await pixabayImage(keyword, outDir, keys.pixabay);
      } else {
        fallbacks.push({ src, reason: `未知素材源 ${src}` });
        continue;
      }
      if (!r) continue;
      return { ok: true, source: src, ...r, fallbacks };
    } catch (e) {
      fallbacks.push({ src, reason: e.message });
    }
  }
  return { ok: false, source: 'none', fallbacks, note: '全部素材源失败，请改走纯图形合成（--media none）' };
}

// ---------- CLI ----------
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  let keyword = '', kind = 'video', outDir = path.join(GEN_DIR, 'media');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--keyword') keyword = args[++i] || '';
    else if (args[i] === '--kind') kind = args[++i] || kind;
    else if (args[i] === '--out') outDir = path.resolve(args[++i] || outDir);
    else if (args[i] === '--source') { /* 预留：--source pixabay,coverr 限定子集 */ }
  }
  if (!keyword) { console.error('--keyword 必填'); process.exit(1); }
  const r = await resolveMedia(keyword, kind, outDir);
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 2); // 退出码 2 = 全瀑布失败（非崩溃），调用方按「纯图形合成」降级
}
