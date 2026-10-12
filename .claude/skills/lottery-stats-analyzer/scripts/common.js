const fs = require('node:fs');
const path = require('node:path');

const SPECS = {
  dlt: {
    label: '大乐透',
    pools: [
      { key: 'frontNumbers', label: '前区', min: 1, max: 35, count: 5 },
      { key: 'backNumbers', label: '后区', min: 1, max: 12, count: 2 }
    ]
  },
  ssq: {
    label: '双色球',
    pools: [
      { key: 'redNumbers', label: '红球', min: 1, max: 33, count: 6 },
      { key: 'blueNumber', label: '蓝球', min: 1, max: 16, count: 1, scalar: true }
    ]
  }
};

function specFor(type) {
  const spec = SPECS[String(type || '').toLowerCase()];
  if (!spec) throw new Error('彩票类型必须是 dlt 或 ssq');
  return spec;
}

// 允许读取数据的目录（防止路径穿越攻击）
const ALLOWED_DATA_DIR = path.resolve(__dirname, '..', 'data');

function readJson(file) {
  const resolved = path.resolve(file);
  // 路径穿越防护：确保文件在允许的目录内
  if (!resolved.startsWith(ALLOWED_DATA_DIR + path.sep) && resolved !== ALLOWED_DATA_DIR) {
    throw new Error(`拒绝访问：文件路径 ${resolved} 不在允许的数据目录 ${ALLOWED_DATA_DIR} 内`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function validateDraws(type, draws, { requireChronological = true } = {}) {
  const spec = specFor(type);
  const errors = [];
  if (!Array.isArray(draws)) return ['数据顶层必须是数组'];
  const seenIssues = new Set();
  let previousDate = '';
  draws.forEach((draw, idx) => {
    const where = `第 ${idx + 1} 条`;
    if (!draw || typeof draw !== 'object' || Array.isArray(draw)) {
      errors.push(`${where}必须是对象`); return;
    }
    if (draw.issue == null || String(draw.issue).trim() === '') errors.push(`${where}缺少 issue`);
    else {
      const issue = String(draw.issue);
      if (seenIssues.has(issue)) errors.push(`${where}期号重复：${issue}`);
      seenIssues.add(issue);
    }
    if (typeof draw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(draw.date) ||
        Number.isNaN(Date.parse(draw.date))) errors.push(`${where}date 必须为 YYYY-MM-DD`);
    else if (requireChronological && previousDate && draw.date < previousDate) errors.push(`${where}日期顺序不是从旧到新`);
    if (typeof draw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(draw.date)) previousDate = draw.date;

    for (const pool of spec.pools) {
      const raw = draw[pool.key];
      const values = pool.scalar ? [raw] : raw;
      if (!Array.isArray(values) || values.length !== pool.count) {
        errors.push(`${where}${pool.label}必须包含 ${pool.count} 个号码`); continue;
      }
      if (pool.scalar && (raw == null || !Number.isInteger(raw))) errors.push(`${where}${pool.label}必须是整数`);
      const normalized = values;
      if (normalized.some(n => !Number.isInteger(n) || n < pool.min || n > pool.max)) {
        errors.push(`${where}${pool.label}号码必须在 ${pool.min}–${pool.max} 范围内的整数`);
      }
      if (new Set(normalized).size !== normalized.length) errors.push(`${where}${pool.label}存在重复号码`);
      if (!pool.scalar && normalized.some((n, i) => i > 0 && normalized[i - 1] >= n)) {
        errors.push(`${where}${pool.label}必须按升序保存`);
      }
    }
  });
  return errors;
}

function makeRng(seed) {
  let state = (Number(seed) >>> 0) || 0x6d2b79f5;
  return function rng() {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleWithoutReplacement(min, max, count, rng = Math.random) {
  const pool = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).sort((a, b) => a - b);
}

function numberList(draw, pool) {
  return pool.scalar ? [draw[pool.key]] : draw[pool.key];
}

function statsForPool(draws, pool) {
  const frequency = Object.fromEntries(Array.from({length: pool.max-pool.min+1}, (_,i) => [pool.min+i, 0]));
  for (const draw of draws) for (const n of numberList(draw, pool)) frequency[n]++;
  const omission = {};
  for (let n = pool.min; n <= pool.max; n++) {
    let found = -1;
    for (let i = draws.length - 1; i >= 0; i--) {
      if (numberList(draws[i], pool).includes(n)) { found = i; break; }
    }
    omission[n] = found === -1 ? null : draws.length - 1 - found;
  }
  return { frequency, omission };
}

function combinationFromStrategy(type, draws, strategy, rng = Math.random) {
  const spec = specFor(type);
  return Object.fromEntries(spec.pools.map(pool => {
    if (strategy === 'random' || draws.length === 0) {
      const nums = sampleWithoutReplacement(pool.min, pool.max, pool.count, rng);
      return [pool.key, pool.scalar ? nums[0] : nums];
    }
    const stats = statsForPool(draws, pool);
    let ranked = Array.from({length: pool.max-pool.min+1}, (_,i) => pool.min+i);

    // 添加随机扰动，避免生成完全相同的组合
    const shuffle = () => {
      for (let i = ranked.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [ranked[i], ranked[j]] = [ranked[j], ranked[i]];
      }
    };

    if (strategy === 'hot') {
      // 先按频率排序，然后局部洗牌允许同频率号码随机排列
      ranked.sort((a,b) => stats.frequency[b]-stats.frequency[a] || a-b);
      // 对相同频率的号码进行洗牌
      let i = 0;
      while (i < ranked.length) {
        const freq = stats.frequency[ranked[i]];
        let j = i;
        while (j < ranked.length && stats.frequency[ranked[j]] === freq) j++;
        if (j - i > 1) {
          const segment = ranked.slice(i, j);
          segment.sort(() => rng() - 0.5);
          ranked.splice(i, j - i, ...segment);
        }
        i = j;
      }
    } else if (strategy === 'cold') {
      // 先按遗漏值排序，然后局部洗牌
      ranked.sort((a,b) => {
        const oa = stats.omission[a], ob = stats.omission[b];
        if (oa === null && ob !== null) return -1;
        if (ob === null && oa !== null) return 1;
        return (ob ?? -1) - (oa ?? -1) || a-b;
      });
      // 对相同遗漏值的号码进行洗牌
      let i = 0;
      while (i < ranked.length) {
        const omA = stats.omission[ranked[i]];
        let j = i;
        while (j < ranked.length && stats.omission[ranked[j]] === omA) j++;
        if (j - i > 1) {
          const segment = ranked.slice(i, j);
          segment.sort(() => rng() - 0.5);
          ranked.splice(i, j - i, ...segment);
        }
        i = j;
      }
    } else throw new Error(`未知策略：${strategy}`);

    const nums = ranked.slice(0, pool.count).sort((a,b) => a-b);
    return [pool.key, pool.scalar ? nums[0] : nums];
  }));
}

function intersectionCount(a, b) {
  const arrA = Array.isArray(a) ? a : [a];
  const arrB = Array.isArray(b) ? b : [b];
  return arrA.filter(n => arrB.includes(n)).length;
}

module.exports = { SPECS, specFor, readJson, validateDraws, makeRng, sampleWithoutReplacement, statsForPool, combinationFromStrategy, intersectionCount };
