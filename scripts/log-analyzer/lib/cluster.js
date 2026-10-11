'use strict';
/**
 * 事件聚类：保留关联，不制造确定性。
 *
 * 三层可信度（互不等同）：
 *   匹配可信度  日志是否符合某条错误规则        → rule_id ≠ UNCLASSIFIED
 *   聚类可信度  多条日志是否属于同一业务事件    → cluster_confidence: HIGH/MEDIUM/LOW
 *   根因可信度  是否有足够证据确认故障原因      → root_cause_status: UNVERIFIED / CONFIRMED / REFUTED
 *
 * 聚类类型：
 *   point   离散事件（可数、可确认独立个数）
 *   interval 持续观测区间（同一异常状态被反复观测，无法计数为独立故障）
 *   unknown 无法确定
 *
 * 计数口径（严禁混用）：
 *   raw_count            匹配到的日志条数（含重复记录）
 *   cluster_size         当前聚类内的日志条数
 *   distinct_event_count 可确认的独立事件数（interval 类型为 null）
 */

const GAP_MS_DEFAULT = 5 * 60 * 1000;

function ts(record) {
  if (!record.timestamp) return null;
  const [d, t] = record.timestamp.split(' ');
  const [y, mo, da] = d.split('-').map(Number);
  const [h, mi, rest] = t.split(':');
  const s = Number(rest.split('.')[0]);
  const ms = Number((rest.split('.')[1] || '0').slice(0, 3));
  return new Date(y, mo - 1, da, h, mi, s, ms).getTime();
}

/** 提取聚类签名：掩掉易变的时间/日期字面量，保留业务特征 */
function signature(record) {
  let s = (record.sql || record.exception_message || record.message || '');
  s = s
    .replace(/'\d{4}[\/-]\d{2}[\/-]\d{2}[ T][^']*'/g, "'<TS>'")
    .replace(/\b20\d{2}[\/-]\d{2}[\/-]\d{2}\b/g, '<DATE>')
    .replace(/\b\d{16,20}\b/g, '<LONGID>')
    .replace(/\s+/g, ' ')
    .trim();

  // 主键冲突：保留冲突键值元组，不同键值不视为同一事件
  const dup = /重复键值为?\s*\(([^)]*)\)|Duplicate key.*?\(([^)]*)\)/i.exec(s);
  if (dup) return `${record.rule_id}#dup(${(dup[1] || dup[2] || '').replace(/\s+/g, '')})`;

  // ESB RESTful URL：按 URL 编号拆分
  const url = /RESTful URL (\d+)/.exec(s);
  if (url) return `${record.rule_id}#url${url[1]}`;

  return `${record.rule_id}#${s.slice(0, 240)}`;
}

/** 提取可作为"同一事件"铁证的业务标识 */
function sharedIds(record) {
  const s = record.message || '';
  const ids = new Set();
  const sid = /'(\d{16,20})'/.exec(s);
  if (sid) ids.add('SID:' + sid[1]);
  const mo = /\b(MO\d{10,})\b/.exec(s);
  if (mo) ids.add(mo[1]);
  return ids;
}

/** 判定 cluster_type 与观测计数逻辑 */
function classifyCluster(firstMember, members, span, hasSharedId) {
  // 持续型：同一配置状态被反复读取（ESB URL、SESSION 校验等）
  const persistentPatterns = ['ESB_RESTFUL_EMPTY', 'SESSION_INVALID', 'LOAD_LOT_INFO_FAIL'];
  if (persistentPatterns.includes(firstMember.rule_id)) {
    return {
      type: 'interval',
      distinct_event_count: null,
      observation_count: members.length,
      observation_span_ms: span
    };
  }

  // 离散型：可确认独立业务对象
  if (hasSharedId) {
    return {
      type: 'point',
      distinct_event_count: 1,
      observation_count: members.length,
      observation_span_ms: span
    };
  }

  // 时间紧凑但无业务标识
  if (span != null && span <= GAP_MS_DEFAULT) {
    return {
      type: 'point',
      distinct_event_count: null, // 无法确认
      observation_count: members.length,
      observation_span_ms: span
    };
  }

  // 无法确定
  return {
    type: 'unknown',
    distinct_event_count: null,
    observation_count: members.length,
    observation_span_ms: span
  };
}

function cluster(records, opts = {}) {
  const gap = opts.gap_ms || GAP_MS_DEFAULT;
  const groups = new Map();

  for (const r of records) {
    if (!r.rule_id) continue;
    const key = signature(r);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }

  const clusters = [];
  for (const [key, members] of groups) {
    members.sort((a, b) => (ts(a) || 0) - (ts(b) || 0));

    // 交叠的业务标识：全体共有才算关联铁证
    let common = null;
    for (const r of members) {
      const ids = sharedIds(r);
      common = common === null ? ids : new Set([...common].filter((x) => ids.has(x)));
    }
    const has_shared_id = !!(common && common.size > 0);

    const times = members.map(ts).filter((t) => t != null);
    let minT = null, maxT = null;
    for (const t of times) { if (minT === null || t < minT) minT = t; if (maxT === null || t > maxT) maxT = t; }
    const span = times.length ? (maxT - minT) : null;
    const tight = span != null && span <= gap;

    // 找规则对象
    const rule = opts.rules && opts.rules.find(r => r.id === members[0].rule_id);

    const cls = classifyCluster(members[0], members, span, has_shared_id);

    let confidence;
    if (has_shared_id) confidence = 'HIGH';
    else if (tight) confidence = 'MEDIUM';
    else confidence = 'LOW';

    // 根因状态：默认 UNVERIFIED，需人工/连库确认后才能改
    const root_cause_status = 'UNVERIFIED';

    // 给出需要的验证动作
    const verification_needed = rule?.verify
      ? rule.verify
      : (has_shared_id
        ? '需连库/业务核实：共享业务标识 ' + [...common].join(', ')
        : tight
          ? '需核实：特征一致且时间接近但无业务标识，是否同一事件'
          : '需核实：特征一致但时间跨度大，是否为持续/反复异常');

    clusters.push({
      cluster_key: key,
      rule_id: members[0].rule_id,
      cluster_type: cls.type,
      cluster_confidence: confidence,
      cluster_confidence_reason: has_shared_id
        ? `共享业务标识: ${[...common].join(', ')}`
        : tight
          ? `特征一致且时间跨度 ${span}ms ≤ ${gap}ms，但无共享业务标识`
          : span == null
            ? '时间戳缺失，无法判定时间邻近性'
            : `特征一致但时间跨度 ${Math.round(span / 1000)}s，超出邻近窗口 (${gap}ms)`,
      cluster_size: members.length,
      distinct_event_count: cls.distinct_event_count,
      observation_count: cls.observation_count,
      observation_span_ms: cls.observation_span_ms,
      root_cause_status,
      verification_needed,
      followup_required: root_cause_status === 'UNVERIFIED',
      first_seen: members[0].timestamp,
      last_seen: members[members.length - 1].timestamp,
      key_evidence: (members[0].message || '').slice(0, 300),
      members: members.map((m) => ({
        source_file: m.source_file,
        source_line: m.source_line,
        timestamp: m.timestamp,
        thread: m.thread,
        module_method: m.module_method
      }))
    });
  }

  clusters.sort((a, b) => b.cluster_size - a.cluster_size);
  return clusters;
}

module.exports = { cluster, signature, sharedIds, ts, GAP_MS_DEFAULT, classifyCluster };