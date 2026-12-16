// ledger.mjs — 外来素材授权登记台账（spec §6.4，搬运场景合规底座）
// 每份进管道的素材必须先登记；未登记不渲染（结构卡控，不靠文字提醒）。

import fs from 'node:fs';
import path from 'node:path';
import { GEN_DIR } from './platform.mjs';

export const LEDGER_PATH = path.join(GEN_DIR, 'assets', 'ledger.json');

/** 台账条目字段：asset_id, path, source, license, obtained, aspect, dur, has_speech?, speech_lang?
 *  license 已知取值：CC0 / Pixabay / Pexels / 自有 / 授权 / 待确认 */
export function loadLedger(p = LEDGER_PATH) {
  if (typeof p === 'object') return normalize(p); // 测试可直接传台账对象
  if (!fs.existsSync(p)) return { assets: [] };
  return normalize(JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')));
}

function normalize(raw) {
  if (!Array.isArray(raw.assets)) throw new Error('ledger 缺 assets 数组');
  return raw;
}

/** 取一条素材并核对盘上存在。
 *  不存在必须报错点名文件（review focus 5）——否则失败会推迟到渲染阶段，reason 说不清缺什么。 */
export function validateAsset(ledger, assetId) {
  if (typeof assetId !== 'string' || !assetId.trim()) return { ok: false, error: 'footage: 必须给出 asset_id' };
  const asset = (ledger.assets || []).find((a) => a.asset_id === assetId);
  if (!asset) {
    const known = (ledger.assets || []).map((a) => a.asset_id).join(' / ') || '（台账为空）';
    return { ok: false, error: `asset_id "${assetId}" 未在 ledger.json 登记。已登记：${known}` };
  }
  const resolved = path.isAbsolute(asset.path) ? asset.path : path.join(GEN_DIR, asset.path);
  if (!fs.existsSync(resolved)) {
    return { ok: false, error: `素材盘上不存在：${assetId}（${resolved}）——素材被移动/删除，请重新登记或换素材` };
  }
  return { ok: true, asset: { ...asset, resolvedPath: resolved } };
}

/** license 未确认 → 可以渲染，但 manifest 必须记 rights_unverified（发布前人工清） */
export function rightsUnverified(asset) {
  return !asset || !asset.license || asset.license === '待确认';
}

/** 同 id 覆盖（不产生重复条目） */
export function upsertAsset(ledger, asset) {
  if (!asset || typeof asset.asset_id !== 'string') throw new Error('asset 需含 asset_id');
  const assets = (ledger.assets || []).filter((a) => a.asset_id !== asset.asset_id);
  assets.push(asset);
  return { assets };
}
