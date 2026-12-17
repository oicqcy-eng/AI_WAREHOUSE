const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const xlsxPath = process.argv[2];
const outDir = process.argv[3] || path.join(__dirname, 'xlsx_tmp_' + Date.now());
fs.mkdirSync(outDir, { recursive: true });
const zipCopy = path.join(__dirname, '_probe_tmp_copy.zip');
fs.copyFileSync(xlsxPath, zipCopy);
execSync(`powershell -NoProfile -Command "Expand-Archive -Force -LiteralPath '${zipCopy}' -DestinationPath '${outDir}'"`);
fs.unlinkSync(zipCopy);

function readXml(p) { return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; }
function unescape(s) {
  return (s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'");
}

let sharedStrings = [];
const ssXml = readXml(path.join(outDir, 'xl', 'sharedStrings.xml'));
if (ssXml) {
  const siRe = /<si>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(ssXml)) !== null) {
    let text = '';
    const tRe = /<t(?:[^>]*?)>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(m[1])) !== null) text += tm[1];
    sharedStrings.push(unescape(text));
  }
}

const sheetFiles = [];
for (let i = 1; i <= 10; i++) {
  const f = path.join(outDir, 'xl', 'worksheets', `sheet${i}.xml`);
  if (fs.existsSync(f)) sheetFiles.push(f);
}

function colLetter(idx) { // 1-based
  let s = '';
  while (idx > 0) { const r = (idx - 1) % 26; s = String.fromCharCode(65 + r) + s; idx = Math.floor((idx - 1) / 26); }
  return s;
}

function parseColRef(ref) { // "A9" -> col index 1
  const m = ref.match(/^([A-Z]+)/);
  if (!m) return 0;
  let idx = 0;
  for (const ch of m[1]) idx = idx * 26 + (ch.charCodeAt(0) - 64);
  return idx;
}

sheetFiles.forEach((f, si) => {
  const xml = readXml(f);
  if (!xml) return;
  console.log(`\n===== SHEETFILE ${si + 1}: ${path.basename(f)} =====`);
  const rows = xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
  rows.forEach((rowXml, rIdx) => {
    const rNumM = rowXml.match(/<row[^>]*r="(\d+)"/);
    const rowNum = rNumM ? rNumM[1] : String(rIdx + 1);
    const cells = rowXml.match(/<c[^>]*>[\s\S]*?<\/c>|<c[^>]*\/>/g) || [];
    const colVals = {};
    cells.forEach(cXml => {
      const cm = cXml.match(/<c([^>]*)>([\s\S]*?)<\/c>/) || cXml.match(/<c([^>]*)\/>/);
      if (!cm) return;
      const attrs = cm[1] || '';
      const body = cm[2] || '';
      const refM = attrs.match(/r="([A-Z]+\d+)"/);
      const cIdx = refM ? parseColRef(refM[1]) : 0;
      let t = '';
      if (/t="s"/.test(attrs)) {
        const vm = body.match(/<v>(\d+)<\/v>/);
        t = vm ? (sharedStrings[parseInt(vm[1], 10)] || '') : '';
      } else if (/t="inlineStr"/.test(attrs)) {
        const tm = body.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        t = tm ? unescape(tm[1]) : '';
      } else if (/t="str"/.test(attrs)) {
        const vm = body.match(/<v>([\s\S]*?)<\/v>/);
        t = vm ? unescape(vm[1]) : '';
      } else if (/t="b"/.test(attrs)) {
        const vm = body.match(/<v>([\s\S]*?)<\/v>/);
        t = vm ? vm[1] === '1' ? 'TRUE' : 'FALSE' : '';
      } else {
        const vm = body.match(/<v>([\s\S]*?)<\/v>/);
        t = vm ? unescape(vm[1]) : '';
      }
      colVals[cIdx] = t.replace(/\n/g, '⏎').replace(/\t/g, ' ');
    });
    const maxC = Math.max(0, ...Object.keys(colVals).map(Number));
    if (maxC === 0 || !Object.values(colVals).some(v => v && v.trim())) return;
    const parts = [];
    for (let c = 1; c <= maxC; c++) {
      const v = colVals[c] || '';
      parts.push(`${colLetter(c)}[${v}]`);
    }
    console.log(`Row ${rowNum}: ${parts.join(' ')}`);
  });
});
