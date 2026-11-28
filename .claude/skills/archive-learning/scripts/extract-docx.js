#!/usr/bin/env node
/** extract-docx.js — 无依赖抽取 .docx 正文（无需 mammoth/pandoc）
 *
 * 用法: node extract-docx.js <file.docx> [--outline]
 *   默认输出逐段文本；--outline 只输出看起来像标题的短行（适合先看目录结构）
 *
 * 原理：docx 是 zip，正文在 word/document.xml；按 <w:p> 切段、取 <w:t>，
 *       <w:tab/> 转制表符、<w:br/> 转换行。表格内容会按单元格顺序摊平成行。
 * 注意：图片/图表不进正文（17MB 的 docx 往往 99% 是图，正文可能只有几十行，属正常）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const Module = require('module');
Module.globalPaths.push(path.join(__dirname, '..', '..', '..', '..', 'tmp', 'node_modules'));
const JSZip = require('jszip');

const file = process.argv[2];
const outline = process.argv.includes('--outline');
if (!file) { console.error('用法: node extract-docx.js <file.docx> [--outline]'); process.exit(1); }

function decode(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d))
          .replace(/&amp;/g, '&');
}

(async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const part = zip.file('word/document.xml');
  if (!part) { console.error('❌ 非标准 docx（缺 word/document.xml）'); process.exit(1); }
  const xml = await part.async('string');

  const lines = [];
  const pRe = /<w:p[ >][\s\S]*?<\/w:p>/g;
  let pm;
  while ((pm = pRe.exec(xml)) !== null) {
    const p = pm[0];
    let line = '';
    const tRe = /<w:t[^>]*>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g;
    let tm;
    while ((tm = tRe.exec(p)) !== null) {
      if (tm[1] !== undefined) line += tm[1];
      else if (tm[0] === '<w:tab/>') line += '\t';
      else line += '\n';
    }
    line = decode(line).trim();
    if (line) lines.push(line);
  }

  if (outline) {
    lines.filter(l => l.length <= 60).forEach(l => console.log(l));
  } else {
    console.log(lines.join('\n'));
  }
  console.error(`\n[extract-docx] ${path.basename(file)}：${lines.length} 段`);
})();
