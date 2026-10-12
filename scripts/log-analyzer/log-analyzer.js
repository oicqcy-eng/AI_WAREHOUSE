'use strict';
/**
 * 日志分析 V1 主程序
 *
 * 用法: node log-analyzer.js --dir delivery/inbox/Logs/
 * 输出:
 *   analysis.json   结构化事件 + 聚类结果 + 统计
 *   summary.md      人工可读报告（错误模式、趋势、模块分布、待核查）
 *   warnings.json   解码/解析/归类不确定记录
 *
 * 设计原则:
 *   - 只做证据提取、模式识别、统计聚合
 *   - 不做根因诊断、不给出 P0/P1、不修改原始日志
 *   - 规则可配置扩展（见 rules.js）
 *   - 同一事件聚类标注可信程度，避免把时间接近直接当成同一故障
 *   - 防止路径遍历攻击：仅允许访问 delivery/inbox/Logs/ 及其子目录
 */

const fs = require('fs');
const path = require('path');
const { RULES } = require('./rules.js');
const { parseFileBuffer } = require('./lib/parser.js');
const { cluster } = require('./lib/cluster.js');

/**
 * 验证提供的路径是否在安全基础目录内（解决路径遍历和符号链接风险）
 * @param {string} pathToCheck - 要检查的文件或目录路径
 * @param {string} baseDir - 安全基础目录
 * @returns {boolean} - 如果在安全范围内返回true
 */
function isSafeDir(pathToCheck, baseDir) {
  let resolvedPath;
  let resolvedBase;

  try {
    // 使用 realpathSync 解析符号链接并获取实际路径
    resolvedPath = fs.realpathSync(path.resolve(pathToCheck));
    resolvedBase = fs.realpathSync(path.resolve(baseDir));
  } catch {
    // 如果路径不存在或无法访问，则视为不安全
    return false;
  }

  // 确保解析后的路径以基础目录开头（并在末尾添加路径分隔符以避免前缀匹配问题）
  // 允许路径正是基础目录本身，或是其子路径
  return resolvedPath === resolvedBase ||
         resolvedPath.startsWith(resolvedBase + path.sep);
}

/** 解析目录下所有 *.log 文件（不递归；可按前缀过滤，如 ERROR） */
function parseDir(dirPath, filterPrefix) {
  let allFiles = fs.readdirSync(dirPath).filter((f) => f.endsWith('.log'));
  if (filterPrefix) {
    allFiles = allFiles.filter((f) => f.startsWith(filterPrefix + '_') || f.startsWith(filterPrefix));
  }
  const files = allFiles.map((f) => path.join(dirPath, f));

  if (files.length === 0) {
    throw new Error(`No *.log files found in ${dirPath}${filterPrefix ? ` with prefix ${filterPrefix}` : ''}`);
  }
  console.log(`  待处理文件: ${files.length} 个${filterPrefix ? `（前缀 ${filterPrefix}）` : ''}`);

  const allRecords = [];
  const warnings = {
    decode_fail: [],
    parse_fail: [],
    orphan_lines: []
  };

  for (const file of files) {
    // 安全检查：确保文件在允许的目录范围内
    if (!isSafeDir(file, path.join(process.cwd(), 'delivery', 'inbox', 'Logs'))) {
      continue; // 跳过不在安全范围内的文件
    }

    const buf = fs.readFileSync(file);
    const parsed = parseFileBuffer(buf, path.relative(process.cwd(), file));

    // 记录解码警告
    if (!parsed.meta.decode_ok) {
      warnings.decode_fail.push({
        file: parsed.meta.source_file,
        encoding: parsed.meta.encoding,
        replacement_chars: parsed.meta.replacement_chars
      });
    }

    // 记录孤行（无事件头的续行）
    if (parsed.meta.orphan_lines > 0) {
      warnings.orphan_lines.push({
        file: parsed.meta.source_file,
        count: parsed.meta.orphan_lines
      });
    }

    // 逐条记录做规则匹配 & 解析不完整警告
    for (const rec of parsed.records) {
      // 规则匹配
      let matched = false;
      for (const rule of RULES) {
        if (rule.regex.test(rec.message || '')) {
          rec.rule_id = rule.id;
          rec.category = rule.category;
          rec.suspicion_level = rule.suspicion_level;
          matched = true;
          break;
        }
      }
      if (!matched) {
        rec.rule_id = 'UNCLASSIFIED';
        rec.category = '其它';
        rec.suspicion_level = '待判定';
      }

      // 解析不完整警告
      if (rec.parse_status === 'partial') {
        warnings.parse_fail.push({
          file: rec.source_file,
          line: rec.source_line,
          reason: rec.parse_status,
          preview: (rec.message || '').slice(0, 200)
        });
      }

      allRecords.push(rec);
    }
  }

  return { records: allRecords, warnings };
}

/** 生成时间趋势（按小时） */
function hourlyTrend(records) {
  const map = new Map();
  for (const r of records) {
    if (!r.hour) continue;
    const cnt = map.get(r.hour) || 0;
    map.set(r.hour, cnt + 1);
  }
  // 转成有序数组
  const trend = Array.from(map.entries())
    .map(([hour, count]) => ({ hour, count }))
    .sort((a, b) => a.hour.localeCompare(b.hour));
  return trend;
}

/** 按日汇总趋势（报告用：213918 条按 minute 展开无意义） */
function dailyTrend(records) {
  const map = new Map();
  for (const r of records) {
    if (!r.major_date) continue;
    const o = map.get(r.major_date) || { count: 0, by_pattern: new Map() };
    o.count++;
    const p = r.rule_id || 'UNKNOWN';
    o.by_pattern.set(p, (o.by_pattern.get(p) || 0) + 1);
    map.set(r.major_date, o);
  }
  return Array.from(map.entries())
    .map(([date, o]) => ({
      date,
      count: o.count,
      by_pattern: Object.fromEntries(o.by_pattern)
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 按错误模式统计 */
function byPattern(records) {
  const ruleMap = new Map(RULES.map((r) => [r.id, r]));
  const map = new Map();
  for (const r of records) {
    const key = r.rule_id || 'UNKNOWN';
    const obj = map.get(key) || { count: 0, days: new Set(), first_seen: null, last_seen: null, examples: [] };
    obj.count++;
    if (r.major_date) obj.days.add(r.major_date);
    if (r.timestamp) {
      if (!obj.first_seen || r.timestamp < obj.first_seen) obj.first_seen = r.timestamp;
      if (!obj.last_seen || r.timestamp > obj.last_seen) obj.last_seen = r.timestamp;
      if (obj.examples.length < 3) {
        obj.examples.push({
          file: r.source_file,
          line: r.source_line,
          timestamp: r.timestamp,
          preview: (r.message || '').slice(0, 120)
        });
      }
    }
    map.set(key, obj);
  }
  return Array.from(map.entries())
    .map(([pid, data]) => {
      const rule = ruleMap.get(pid);
      return {
        pattern_id: pid,
        name: rule ? rule.name : (pid === 'UNCLASSIFIED' ? '未归类' : pid),
        category: rule ? rule.category : '其它',
        suspicion_level: rule ? rule.suspicion_level : '待判定',
        occurrence_count: data.count,
        active_days: data.days.size,
        day_coverage: null, // 在外部补：总天数
        first_seen: pid === 'UNCLASSIFIED' ? null : data.first_seen,
        last_seen: pid === 'UNCLASSIFIED' ? null : data.last_seen,
        examples: data.examples
      };
    })
    .sort((a, b) => b.occurrence_count - a.occurrence_count);
}

/** 按模块/方法统计 */
function byModule(records) {
  const map = new Map();
  for (const r of records) {
    if (!r.module_method) continue;
    const cnt = map.get(r.module_method) || 0;
    map.set(r.module_method, cnt + 1);
  }
  return Array.from(map.entries())
    .map(([method, count]) => ({ module_method: method, count }))
    .sort((a, b) => b.count - a.count);
}

/** 统计可识别的独立业务对象（MO 号 / SID），供"影响范围"口径使用 */
function businessObjects(records) {
  const mo = new Set();
  const sid = new Set();
  for (const r of records) {
    const s = r.message || '';
    const mos = s.match(/\bMO\d{10,}(?:-\d+)?\b/g);
    if (mos) mos.forEach((m) => mo.add(m));
    const sidm = /'(\d{16,20})'/.exec(s);
    if (sidm) sid.add(sidm[1]);
  }
  return { MO: mo.size, SID: sid.size };
}

/** 生成结构化分析结果 */
function buildAnalysis(records, warnings, sourceDir) {
  const trend = hourlyTrend(records);
  const daily = dailyTrend(records);
  const byPat = byPattern(records);
  const byMod = byModule(records);
  const clustered = cluster(records, { rules: RULES });
  const biz = businessObjects(records);

  // 给每个模式补上"活跃天数 / 总天数"覆盖率
  const totalDays = daily.length || 1;
  for (const p of byPat) p.day_coverage = `${p.active_days}/${totalDays}`;

  const confirmed_impact = 0; // 未经连库/业务验证，不得声称已确认受影响
  const pending_verification = clustered.filter((c) => c.followup_required).length;

  return {
    generated_at: new Date().toISOString(),
    source_log_dir: path.relative(process.cwd(), sourceDir),
    total_log_files: fs.readdirSync(sourceDir).filter(f => f.endsWith('.log')).length,
    total_event_count: records.length,
    classified_count: records.filter(r => r.rule_id !== 'UNCLASSIFIED').length,
    unclassified_count: records.filter(r => r.rule_id === 'UNCLASSIFIED').length,
    coverage: {
      date_range: daily.length ? [daily[0].date, daily[daily.length - 1].date] : null,
      active_days: totalDays
    },
    statistics: {
      raw_log_count: records.length,
      pattern_count: byPat.length,
      event_cluster_count: clustered.length,
      distinct_business_objects: biz,
      confirmed_business_impact: confirmed_impact,
      pending_verification
    },
    daily_trend: daily,
    hourly_trend: trend,
    by_pattern: byPat,
    by_module: byMod.slice(0, 20),
    clusters: clustered,
    warnings: warnings
  };
}

/** 生成人工可读摘要 */
function generateSummary(analysis) {
  let md = `# 日志分析摘要 V1\n\n`;
  md += `- 生成时间: ${analysis.generated_at}\n`;
  md += `- 日志目录: ${analysis.source_log_dir}\n`;
  md += `- 日志文件数: ${analysis.total_log_files}\n`;
  md += `- 事件总条数: ${analysis.total_event_count}\n`;
  md += `  - 已归类: ${analysis.classified_count}\n`;
  md += `  - 未归类: ${analysis.unclassified_count}\n\n`;

  // 覆盖范围
  const cov = analysis.coverage;
  if (cov && cov.date_range) {
    md += `## 时间覆盖范围\n\n`;
    md += `- 起始日期: ${cov.date_range[0]}\n`;
    md += `- 结束日期: ${cov.date_range[1]}\n`;
    md += `- 有记录天数: ${cov.active_days}\n\n`;
  }

  // 统计口径
  const stat = analysis.statistics;
  md += `## 统计口径\n\n`;
  md += `| 指标 | 值 |\n|------|------|\n`;
  md += `| 原始日志条数 | ${stat.raw_log_count} |\n`;
  md += `| 已识别错误模式数 | ${stat.pattern_count} |\n`;
  md += `| 事件簇数（聚类） | ${stat.event_cluster_count} |\n`;
  md += `| 独立业务对象（MO 号） | ${stat.distinct_business_objects.MO} |\n`;
  md += `| 独立业务对象（SID） | ${stat.distinct_business_objects.SID} |\n`;
  md += `| 已确认受影响业务对象数 | ${stat.confirmed_business_impact} (需连库/业务验证) |\n`;
  md += `| 待验证的事件簇数 | ${stat.pending_verification} |\n\n`;

  // 按日趋势（取最近7天示例）
  md += `## 按日趋势（最近 7 天）\n\n`;
  md += `| 日期 | 错误条数 |\n|------|----------|\n`;
  const recent = analysis.daily_trend.slice(-7);
  for (const d of recent) {
    md += `| ${d.date} | ${d.count} |\n`;
  }
  md += `\n`;

  // 按错误模式统计（Top 10）
  md += `## 按错误模式统计（Top 10）\n\n`;
  md += `| 模式ID | 名称 | 类别 | 可疑程度 | 出现次数 | 活跃天数 | 天覆盖率 | 首次出现 | 末次出现 |\n`;
  md += `|--------|------|------|----------|----------|----------|----------|----------|----------|\n`;
  for (const item of analysis.by_pattern.slice(0, 10)) {
    md += `| ${item.pattern_id} | ${item.name} | ${item.category} | ${item.suspicion_level} | ${item.occurrence_count} | ${item.active_days} | ${item.day_coverage} | ${item.first_seen || '-'} | ${item.last_seen || '-'} |\n`;
  }
  md += '\n';

  // 按模块/方法统计（Top 10）
  md += `## 按模块/方法统计（Top 10）\n\n`;
  md += `| 模块.方法 | 出现次数 |\n|-----------|----------|\n`;
  for (const item of analysis.by_module.slice(0, 10)) {
    md += `| ${item.module_method} | ${item.count} |\n`;
  }
  md += '\n';

  // 事件聚类（可疑程度标注）
  md += `## 事件聚类（可疑程度标注）\n\n`;
  md += `| 聚类ID | 规则 | 聚类大小 | 可信度 | 聚类类型 | 独立事件数 | 观测次数 | 观测时长(h) | 首次出现 | 末次出现 | 依据 | 根因状态 |\n|--------|------|----------|--------|----------|------------|----------|-------------|----------|----------|------|----------|\n`;
  for (const c of analysis.clusters.slice(0, 20)) {
    const obsHrs = c.observation_span_ms !== null ? (c.observation_span_ms / 3600000).toFixed(2) : '?';
    md += `| ${c.cluster_key} | ${c.rule_id} | ${c.cluster_size} | ${c.cluster_confidence} | ${c.cluster_type} | ${c.distinct_event_count === null ? '?' : c.distinct_event_count} | ${c.observation_count} | ${obsHrs} | ${c.first_seen} | ${c.last_seen} | ${c.cluster_confidence_reason} | ${c.root_cause_status} |\n`;
  }
  md += '\n  > 说明：可信度 HIGH 表示有共享业务标识（如 SID、MO 号）；MEDIUM 表示特征一致且时间接近但无业务标识；LOW 表示仅部分特征相似或时间跨过大。\n';
  md += '  > 聚类类型：point=离散事件（可数）、interval=持续观测区间（同一异常状态被反复观测）、unknown=无法确定。\n\n';

  // 警告信息
  md += `## 警告信息\n\n`;
  const w = analysis.warnings;
  if (w.decode_fail.length) {
    md += `### 编码不确定文件（${w.decode_fail.length}）\n`;
    for (const f of w.decode_fail) {
      md += `- ${f.file}（检测为 ${f.encoding}，替换符 ${f.replacement_chars}）\n`;
    }
    md += '\n';
  }
  if (w.parse_fail.length) {
    md += `### 解析不完整记录（${w.parse_fail.length}）\n`;
    for (const f of w.parse_fail.slice(0, 10)) {
      md += `- ${f.file}:L${f.line} ${f.reason} 预览: ${f.preview}\n`;
    }
    if (w.parse_fail.length > 10) md += `  ... 及 ${w.parse_fail.length - 10} 条更多\n`;
    md += '\n';
  }
  if (w.orphan_lines.length) {
    md += `### 孤行续行（无事件头）\n`;
    for (const f of w.orphan_lines) {
      md += `- ${f.file}: ${f.count} 行\n`;
    }
    md += '\n';
  }

  return md;
}

/** 主入口 */
function main() {
  const args = process.argv.slice(2);
  let dir = 'delivery/inbox/Logs';
  let i = 0;
  while (i < args.length) {
    if (args[i] === '--dir' && i + 1 < args.length) {
      dir = args[i + 1];
      i += 2;
    } else {
      console.error(`未知参数: ${args[i]}`);
      process.exit(1);
    }
  }

  // 只处理 ERROR 日志，避免把巨大的 DEBUG/TRACE 读进内存
  // 安全检查：确保目录在允许的范围内
  const baseDir = path.join(process.cwd(), 'delivery', 'inbox', 'Logs');
  if (!isSafeDir(dir, baseDir)) {
    console.error(`错误：指定目录超出允许范围（仅限 ${baseDir} 及其子目录）`);
    process.exit(1);
  }
  const { records, warnings } = parseDir(dir, 'ERROR');
  const analysis = buildAnalysis(records, warnings, dir);

  // 写 analysis.json
  fs.writeFileSync('analysis.json', JSON.stringify(analysis, null, 2), 'utf-8');
  // 写 summary.md
  fs.writeFileSync('summary.md', generateSummary(analysis), 'utf-8');
  // 写 warnings.json
  fs.writeFileSync('warnings.json', JSON.stringify(warnings, null, 2), 'utf-8');

  console.log(`✓ 分析完成`);
  console.log(`  事件总数: ${analysis.total_event_count}`);
  console.log(`  已归类: ${analysis.classified_count}`);
  console.log(`  未归类: ${analysis.unclassified_count}`);
  console.log(`  聚类数: ${analysis.clusters.length}`);
  console.log(`  输出: analysis.json, summary.md, warnings.json`);
}

main();
