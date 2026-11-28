const fs = require('fs');
const path = require('path');
const slidesDir = path.join(__dirname, 'ppt', 'slides');
const files = fs.readdirSync(slidesDir).filter(f => f.startsWith('slide') && f.endsWith('.xml'));
files.sort((a, b) => parseInt(a.match(/(\d+)/)[1]) - parseInt(b.match(/(\d+)/)[1]));

for (const f of files) {
  const xml = fs.readFileSync(path.join(slidesDir, f), 'utf8');
  console.log(`\n===== ${f} =====`);
  const paraRe = /<a:p>[\s\S]*?<\/a:p>/g;
  let m;
  while ((m = paraRe.exec(xml)) !== null) {
    const para = m[0];
    const parts = [];
    const t = /<a:t>([\s\S]*?)<\/a:t>/g;
    let x;
    while ((x = t.exec(para)) !== null) parts.push(x[1]);
    const line = parts.join('').trim();
    if (line) console.log(line);
  }
}
