'use strict';
/**
 * 日志解析：编码检测 → 事件归并 → 字段提取
 *
 * 事件边界：以 `^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{4}\|` 开头的行为新事件；
 * 其余行（SQL 续行、异常正文、调用栈）归属前一条事件，避免多行日志串记录。
 */

const EVENT_HEAD = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\.(\d{4})\|([A-Z]+)(?:\[(\d+)\])?\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*\|?([\s\S]*)$/;
const SQL_MARK = /SQL\s*[:：]\s*([\s\S]+)/i;
const EXC_RE = /(System\.[\w.]+Exception|OleDbException)(?:\s*\((0x[0-9A-Fa-f]+)\))?/;

const HEAD_TS = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\.(\d{4})\|/;

/**
 * 编码检测 + 解码。
 * 判定依据：UTF-8 解码后的 U+FFFD 替换符数量。0 个即判定 UTF-8 合法；
 * 否则回退 GBK，并再次统计替换符作为解码质量指标。
 * 无法确认（两种编码都有替换符）时返回 ok=false，由调用方记警告，不静默丢弃内容。
 */
function decodeBuffer(buf) {
  const { TextDecoder } = require('util');
  const count = (s) => {
    let n = 0;
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 0xfffd) n++;
    return n;
  };

  let utf8 = '';
  let utf8Bad = Infinity;
  try {
    utf8 = new TextDecoder('utf-8').decode(buf);
    utf8Bad = count(utf8);
  } catch (e) { /* 理论上 fatal=false 不抛，保险处理 */ }

  if (utf8Bad === 0) {
    return { text: utf8, encoding: 'utf-8', replacement_chars: 0, ok: true };
  }

  let gbk = '';
  let gbkBad = Infinity;
  try {
    gbk = new TextDecoder('gbk').decode(buf);
    gbkBad = count(gbk);
  } catch (e) { /* GBK 解码器不可用时保留 Infinity */ }

  if (gbkBad === 0) {
    return { text: gbk, encoding: 'gbk', replacement_chars: 0, ok: true };
  }
  if (gbkBad < utf8Bad) {
    return { text: gbk, encoding: 'gbk(uncertain)', replacement_chars: gbkBad, ok: false };
  }
  return { text: utf8, encoding: 'utf-8(uncertain)', replacement_chars: utf8Bad, ok: false };
}

/** 把整份文本按事件边界切成原始事件块 */
function splitEvents(text) {
  const lines = text.split(/\r?\n/);
  const events = [];
  let cur = null;
  let orphan = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (HEAD_TS.test(line)) {
      if (cur) events.push(cur);
      cur = { start_line: i + 1, lines: [line] };
    } else if (cur) {
      if (line.trim() !== '') cur.lines.push(line);
    } else if (line.trim() !== '') {
      orphan++; // 文件开头就出现续行：无归属，计入警告
    }
  }
  if (cur) events.push(cur);
  return { events, orphan_lines: orphan };
}

/** 从单个事件块提取结构化字段 */
function parseEvent(block, sourceFile) {
  const headLine = block.lines[0];
  const m = EVENT_HEAD.exec(headLine);

  const rec = {
    source_file: sourceFile,
    source_line: block.start_line,
    timestamp: null,
    hour: null,
    level: null,
    thread: null,
    module_method: null,
    version: null,
    exception_type: null,
    exception_code: null,
    exception_message: null,
    sql: null,
    stack_trace: [],
    message: null,
    parse_status: 'ok'
  };

  if (!m) {
    rec.parse_status = 'partial';
    rec.message = block.lines.join('\n');
    return rec;
  }

  rec.timestamp = `${m[1]} ${m[2]}.${m[3]}`;
  rec.hour = `${m[1]}T${m[2].slice(0, 2)}`;
  rec.major_date = m[1];
  rec.level = m[4];
  rec.thread = m[5] || null;
  rec.module_method = m[6] || null;
  rec.version = m[7] || null;

  const bodyLines = block.lines.slice(1);
  const tail = m[8] ? [m[8], ...bodyLines] : bodyLines;
  const msg = tail.join('\n');

  const sm = SQL_MARK.exec(msg);
  if (sm) rec.sql = sm[1].trim();

  const em = EXC_RE.exec(msg);
  if (em) {
    rec.exception_type = em[1];
    rec.exception_code = em[2] || null;
    rec.exception_message = msg.slice(em.index).split('\n').slice(0, 3).join(' ').trim();
  }

  rec.stack_trace = bodyLines
    .filter((l) => /^\s*(在|at\s)/.test(l))
    .map((l) => l.trim());

  // message 供规则匹配：去掉调用栈，保留业务文本与 SQL
  rec.message = msg
    .split('\n')
    .filter((l) => !/^\s*(在|at\s)/.test(l))
    .join('\n')
    .trim();

  if (!rec.module_method) rec.parse_status = 'partial';
  return rec;
}

/** 解析单个文件的字节内容，返回事件数组 + 解析元信息 */
function parseFileBuffer(buf, sourceFile) {
  const dec = decodeBuffer(buf);
  const { events, orphan_lines } = splitEvents(dec.text);
  const records = events.map((b) => parseEvent(b, sourceFile));
  return {
    records,
    meta: {
      source_file: sourceFile,
      encoding: dec.encoding,
      decode_ok: dec.ok,
      replacement_chars: dec.replacement_chars,
      raw_event_count: events.length,
      orphan_lines
    }
  };
}

module.exports = { decodeBuffer, splitEvents, parseEvent, parseFileBuffer, EVENT_HEAD };
