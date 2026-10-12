#!/usr/bin/env node
/**
 * 获取真实历史开奖数据
 *
 * 数据来源优先级：
 * 1. 官方API（如果存在且稳定）
 * 2. 可信第三方API
 * 3. 手动导入CSV/JSON
 *
 * ⚠️ 重要声明：
 * - 本脚本不会猜测或硬编码任何官方API地址
 * - 数据仅用于学习概率统计，不构成任何投资建议
 * - 请自行验证数据源的准确性和合法性
 */

const fs = require('node:fs');
const path = require('node:path');
const { specFor, validateDraws } = require('./common');

// 已知的可信数据源（仅供学习研究，不保证可用性）
const KNOWN_SOURCES = {
  // 示例：如果有公开的JSON API，可以在这里配置
  // dlt: 'https://example.com/api/dlt/history',
  // ssq: 'https://example.com/api/ssq/history'
};

function isSafeURL(urlStr) {
  try {
    const url = new URL(urlStr);
    const hostname = url.hostname.toLowerCase();

    // Block private/reserved IP ranges and localhost
    const unsafePatterns = [
      /^127\./,           // 127.0.0.0/8 - Loopback
      /^10\./,            // 10.0.0.0/8 - Private
      /^172\.(1[6-9]|2\d|3[01])\./,  // 172.16.0.0/12 - Private
      /^192\.168\./,      // 192.168.0.0/16 - Private
      /^169\.254\./,      // 169.254.0.0/16 - Link-local
      /^::1$/,            // IPv6 loopback
      /^fe80:/i,          // IPv6 link-local
      /^localhost$/,      // localhost
      /^unix:/i,          // Unix sockets
      /^file:/i,          // Local files
      /^data:/i           // Data URIs
    ];

    for (const pattern of unsafePatterns) {
      if (pattern.test(hostname)) {
        throw new Error(`拒绝访问不安全地址：${hostname}（可能是内网地址）`);
      }
    }

    // Only allow https:// and http:// protocols
    if (!/^https?:$/i.test(url.protocol)) {
      throw new Error(`不支持的协议：${url.protocol}（仅允许 https:// 或 http://）`);
    }

    return true;
  } catch (e) {
    if (e.message.includes('拒绝') || e.message.includes('不支持')) throw e;
    throw new Error(`URL 格式无效：${e.message}`);
  }
}

async function fetchFromURL(url, type) {
  // SSRF 防护：验证 URL 安全性
  isSafeURL(url);
  // 日志中只输出域名和路径，不输出完整 URL（避免泄露凭据）
  const safeUrl = new URL(url);
  console.log(`正在从 ${safeUrl.origin}${safeUrl.pathname} 获取数据...`);

  const response = await fetch(url, {
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const payload = await response.json();

  // 尝试自动适配常见格式
  let draws;
  if (Array.isArray(payload)) {
    draws = payload;
  } else if (payload.data && Array.isArray(payload.data)) {
    draws = payload.data;
  } else if (payload.list && Array.isArray(payload.list)) {
    draws = payload.list;
  } else if (payload.results && Array.isArray(payload.results)) {
    draws = payload.results;
  } else {
    throw new Error('无法识别的响应格式，请检查数据结构');
  }

  // 尝试自动映射字段
  const mappedDraws = draws.map(draw => {
    // 大乐透格式映射
    if (type === 'dlt') {
      return {
        issue: draw.issue || draw.period || draw.qihao,
        date: draw.date || draw.drawDate || draw.openDate,
        frontNumbers: draw.frontNumbers || draw.front || draw.qianqu || [
          draw.num1, draw.num2, draw.num3, draw.num4, draw.num5
        ],
        backNumbers: draw.backNumbers || draw.back || draw.houqu || [
          draw.num6, draw.num7
        ]
      };
    }

    // 双色球格式映射
    if (type === 'ssq') {
      return {
        issue: draw.issue || draw.period || draw.qihao,
        date: draw.date || draw.drawDate || draw.openDate,
        redNumbers: draw.redNumbers || draw.red || draw.hongqiu || [
          draw.num1, draw.num2, draw.num3, draw.num4, draw.num5, draw.num6
        ],
        blueNumber: draw.blueNumber || draw.blue || draw.lanqiu || draw.num7
      };
    }
  });

  return mappedDraws;
}

async function main() {
  const [type] = process.argv.slice(2);
  const source = process.argv[3];

  if (!type || !['dlt', 'ssq'].includes(type)) {
    console.error('用法：node fetch_real_data.js <dlt|ssq> [数据源URL]');
    console.error('');
    console.error('数据源优先级：');
    console.error('1. 命令行参数提供URL');
    console.error('2. 环境变量 LOTTERY_DATA_URL');
    console.error('3. 配置文件 ~/.lottery-config.json');
    console.error('4. 手动导入模式');
    process.exit(2);
  }

  const spec = specFor(type);
  const url = source || process.env.LOTTERY_DATA_URL;

  let draws = [];

  try {
    if (url) {
      draws = await fetchFromURL(url, type);
    } else {
      // 尝试使用已知源
      if (KNOWN_SOURCES[type]) {
        draws = await fetchFromURL(KNOWN_SOURCES[type], type);
      } else {
        console.log('未配置数据源，进入手动导入模式...');
        console.log('请将历史数据保存为JSON格式：');
        console.log('');
        console.log(type === 'dlt'
          ? '{"issue":"期号","date":"YYYY-MM-DD","frontNumbers":[1,2,3,4,5],"backNumbers":[1,2]}'
          : '{"issue":"期号","date":"YYYY-MM-DD","redNumbers":[1,2,3,4,5,6],"blueNumber":1}'
        );
        process.exit(0);
      }
    }

    // 校验数据
    const errors = validateDraws(type, draws);
    if (errors.length > 0) {
      console.error('数据校验失败：');
      errors.forEach(e => console.error(`  - ${e}`));
      console.log('\n请检查数据源格式是否符合规范');
      process.exit(1);
    }

    // 保存数据
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const outputFile = path.join(dataDir, `${type}.json`);
    fs.writeFileSync(outputFile, JSON.stringify(draws, null, 2) + '\n', 'utf8');

    console.log(`✅ 成功获取 ${draws.length} 期数据`);
    console.log(`📁 已保存至：${outputFile}`);

    if (draws.length > 0) {
      console.log(`📅 数据范围：${draws[0].date} 至 ${draws[draws.length-1].date}`);
      console.log(`🔢 期号范围：${draws[0].issue} 至 ${draws[draws.length-1].issue}`);
    }

    console.log('\n⚠️  重要提醒：');
    console.log('1. 以上数据来自第三方来源，请自行核实准确性');
    console.log('2. 本工具仅用于学习概率统计，不提供预测功能');
    console.log('3. 彩票是随机事件，历史数据不影响未来结果');

  } catch (error) {
    console.error(`❌ 获取数据失败：${error.message}`);
    console.log('\n建议：');
    console.log('1. 检查网络连接');
    console.log('2. 验证数据源URL是否正确');
    console.log('3. 尝试手动导入数据（从官网或其他可信来源）');
    process.exit(1);
  }
}

main().catch(err => {
  console.error(`致命错误：${err.message}`);
  process.exit(1);
});
