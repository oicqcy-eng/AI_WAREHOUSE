const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

function loadReport(filepath) {
  const wb = XLSX.readFile(filepath);
  const ws = wb.Sheets['设备进度汇报表'];
  const data = XLSX.utils.sheet_to_json(ws, {header:1, defval:''});
  const rows = data.slice(3).filter(r => String(r[2]||'').trim());
  const byCode = {};
  rows.forEach(r => {
    const code = String(r[2]||'').trim();
    byCode[code] = r;
  });
  return { rows, byCode };
}

function countByStage(rows) {
  const counts = {已完成:0, '通电未调试':0, '未安装控制器':0, '安装调试异常':0};
  rows.forEach(r => {
    const stage = String(r[5]||'').trim();
    if (stage in counts) counts[stage]++;
  });
  return counts;
}

function loadHistory(filepath) {
  if (!fs.existsSync(filepath)) return null;
  const wb = XLSX.readFile(filepath);
  const ws = wb.Sheets['累计轨迹'];
  if (!ws) return null;
  const data = XLSX.utils.sheet_to_json(ws, {header:1, defval:''});
  const headers = data[0];
  const dates = headers.slice(1);
  const rows = {};
  data.slice(1).forEach(r => {
    const name = r[0];
    rows[name] = {};
    dates.forEach((d, i) => { rows[name][d] = r[i+1]; });
  });
  return { headers, dates, rows };
}

function saveHistory(filepath, headers, dates, rows) {
  const data = [headers];
  Object.keys(rows).forEach(name => {
    const row = [name];
    dates.forEach(d => row.push(rows[name][d]));
    data.push(row);
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(data);
  wb.SheetNames.push('累计轨迹');
  wb.Sheets['累计轨迹'] = ws;
  XLSX.writeFile(wb, filepath);
}

function main() {
  const args = process.argv.slice(2);
  const opts = {};
  for (let i=0; i<args.length; i+=2) {
    opts[args[i].replace(/^--/,'')] = args[i+1];
  }

  const currentPath = opts.current || 'D:/AI_WAREHOUSE/delivery/projects/hw-spring-mes/output/三厂小簧数采推进汇报表_20260929.xlsx';
  const reportDate = opts.date || new Date().toISOString().slice(0,10).replace(/-/g,'');
  const historyPath = opts.history || 'D:/AI_WAREHOUSE/delivery/projects/hw-spring-mes/output/三厂小簧数采进度累计轨迹.xlsx';

  console.log('Loading current:', currentPath);
  const cur = loadReport(currentPath);
  const curCounts = countByStage(cur.rows);
  console.log('Current counts:', curCounts);

  // Load existing history
  const hist = loadHistory(historyPath);
  const dates = hist ? [...hist.dates] : [];
  const rows = hist ? {...hist.rows} : {};

  // Add today's data
  const metrics = ['已完成','通电未调试','未安装控制器','安装调试异常'];
  metrics.forEach(m => {
    if (!rows[m]) rows[m] = {};
    rows[m][reportDate] = `${curCounts[m]}台`;
  });

  // 前置任务合计
  const frontTotal = curCounts['通电未调试'] + curCounts['未安装控制器'] + curCounts['安装调试异常'];
  if (!rows['前置任务合计']) rows['前置任务合计'] = {};
  rows['前置任务合计'][reportDate] = `${frontTotal}台`;

  if (!dates.includes(reportDate)) dates.push(reportDate);

  // Build cumulative table
  const headers = ['指标', ...dates];
  const tableData = [headers];
  const metricOrder = ['已完成','通电未调试','未安装控制器','安装调试异常','前置任务合计'];
  metricOrder.forEach(m => {
    if (rows[m]) {
      const row = [m];
      dates.forEach(d => row.push(rows[m][d] || ''));
      tableData.push(row);
    }
  });

  // Write history
  saveHistory(historyPath, headers, dates, rows);
  console.log('✅ 累计轨迹已更新:', historyPath);

  // Find devices that changed since last snapshot
  let changed = [];
  if (hist && hist.rows) {
    const prevDate = dates[dates.length - 2];
    if (prevDate) {
      // We don't have the previous file path directly, but we can compare by code
      // Actually we need the previous report file - skip detailed diff if no previous file
    }
  }

  // Output today's comparison vs previous
  const prevDate = dates.length >= 2 ? dates[dates.length - 2] : null;
  let md = `# 三厂小簧数采进度累计轨迹 (${reportDate})\n\n`;
  md += '## 汇总对比（累积式）\n\n';
  md += '| 指标 | ' + dates.join(' | ') + ' |\n';
  md += '|------' + dates.map(() => '------').join('|') + '|\n';
  metricOrder.forEach(m => {
    if (rows[m]) {
      md += `| ${m} | ` + dates.map(d => rows[m][d] || '').join(' | ') + ' |\n';
    }
  });

  // Add change column if we have previous
  if (prevDate) {
    md += '\n## 本次变化\n\n';
    md += `| 指标 | ${prevDate} | ${reportDate} | 变化 |\n`;
    md += `|------|------|------|------|\n`;
    metricOrder.forEach(m => {
      if (rows[m] && rows[m][prevDate] && rows[m][reportDate]) {
        const prev = parseInt(rows[m][prevDate]);
        const cur = parseInt(rows[m][reportDate]);
        if (!isNaN(prev) && !isNaN(cur)) {
          const diff = cur - prev;
          md += `| ${m} | ${rows[m][prevDate]} | ${rows[m][reportDate]} | ${diff >= 0 ? '+' : ''}${diff}台 |\n`;
        }
      }
    });
  }

  const mdPath = path.join(path.dirname(historyPath), `三厂小簧数采进度累计轨迹_${reportDate}.md`);
  fs.writeFileSync(mdPath, md, 'utf8');
  console.log('✅ Markdown 版已生成:', mdPath);
  console.log('');
  console.log(md);
}

main();