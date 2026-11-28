#!/usr/bin/env node
/** extract-pdf-img.js — 抽出 PDF 内嵌图片（无 poppler 时的扫描件兜底）
 *
 * 用法: node extract-pdf-img.js <file.pdf> <输出目录>
 *
 * 适用：手机扫描/拍照直接生成的「图片 PDF」——每页就是一张 JPEG/PNG，
 *       没有文字层。抽出图像后可直接丢给 Read（vision 直读）或 ocr.ps1。
 * 不适用：文字型 PDF。先判断——若流里有 /Filter /FlateDecode 且解压后含 BT/Tj，
 *         那是文字层，本脚本只列出不抽取。
 *
 * 判据（脚本会自动打印）：
 *   /Subtype /Image + /Filter /DCTDecode → JPEG，直接抽
 *   /Subtype /Image + /Filter /FlateDecode → 位图，抽出为 .bin（需另转码）
 */
'use strict';
const fs = require('fs');
const path = require('path');

const file = process.argv[2];
const outDir = process.argv[3] || '.';
if (!file) { console.error('用法: node extract-pdf-img.js <file.pdf> <输出目录>'); process.exit(1); }
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const raw = fs.readFileSync(file).toString('latin1');
const streams = [];
let i = 0;
while (true) {
  const s = raw.indexOf('stream', i);
  if (s === -1) break;
  const dictStart = raw.lastIndexOf('<<', s);
  const dictEnd = raw.indexOf('>>', s);
  if (dictStart === -1 || dictEnd < dictStart) { i = s + 6; continue; }
  const dict = raw.slice(dictStart, dictEnd + 2);
  let ds = s + 6;
  if (raw[ds] === '\r') ds++;
  if (raw[ds] === '\n') ds++;
  const end = raw.indexOf('endstream', ds);
  if (end === -1) { i = s + 6; continue; }
  streams.push({ dict, data: raw.slice(ds, end).replace(/[\r\n]+$/, '') });
  i = end + 9;
}

let n = 0;
for (const st of streams) {
  if (!/\/Subtype\s*\/Image/.test(st.dict)) continue;
  const w = (st.dict.match(/\/Width\s+(\d+)/) || [])[1];
  const h = (st.dict.match(/\/Height\s+(\d+)/) || [])[1];
  const base = path.basename(file).replace(/\.pdf$/i, '');
  if (/\/Filter\s*\/DCTDecode/.test(st.dict)) {
    const out = path.join(outDir, `${base}_img${++n}_${w}x${h}.jpg`);
    fs.writeFileSync(out, Buffer.from(st.data, 'latin1'));
    console.log(`✅ ${out}  (${st.data.length} bytes, ${w}x${h})`);
  } else if (/\/Filter\s*\/FlateDecode/.test(st.dict)) {
    console.log(`⚠️ 第 ${n + 1} 张图为 Flate 位图 ${w}x${h}，未抽取（需转码，建议改用 Read 直读整页）`);
  }
}
console.log(`\n[extract-pdf-img] ${path.basename(file)}：${streams.length} 个流，抽出 ${n} 张 JPEG`);
