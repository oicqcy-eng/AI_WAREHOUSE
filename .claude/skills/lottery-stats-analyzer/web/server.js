#!/usr/bin/env node
/**
 * 本地 Web 服务器 —— 为彩票分析界面提供静态文件与数据 API
 * 用法：node web/server.js [端口]  （默认 8788）
 * 然后浏览器打开 http://localhost:8788
 *
 * 说明：概率分布/形态筛选/组合生成均在浏览器端计算（index.html 内置引擎），
 * 本服务器主要用于加载 data/*.json 做统计检验（file:// 协议下浏览器禁止读本地 JSON）。
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.argv[2]) || 8788;
const WEB_DIR = __dirname;
const SKILL_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(SKILL_DIR, 'data');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(body);
}

function listDataFiles() {
  try {
    return fs.readdirSync(DATA_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const stat = fs.statSync(path.join(DATA_DIR, f));
        return { name: f, size: stat.size, mtime: stat.mtime.toISOString() };
      });
  } catch { return []; }
}

function readDataFile(name) {
  // 防路径穿越：只允许 data/ 下的 .json 文件
  const base = path.basename(name);
  if (!base.endsWith('.json')) throw new Error('只允许读取 .json 文件');
  const full = path.join(DATA_DIR, base);
  if (!full.startsWith(DATA_DIR)) throw new Error('非法路径');
  return fs.readFileSync(full, 'utf8');
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost:' + PORT);
  const pathname = decodeURIComponent(url.pathname);

  try {
    // ===== 数据 API =====
    if (pathname === '/api/data-files') {
      return send(res, 200, JSON.stringify(listDataFiles()));
    }

    const dataMatch = pathname.match(/^\/api\/data\/(.+)$/);
    if (dataMatch) {
      return send(res, 200, readDataFile(dataMatch[1]));
    }

    // ===== 静态文件 =====
    const file = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const full = path.join(WEB_DIR, file);
    if (!full.startsWith(WEB_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      return send(res, 404, 'Not Found', 'text/plain; charset=utf-8');
    }
    return send(res, 200, fs.readFileSync(full), MIME[path.extname(full)] || 'application/octet-stream');
  } catch (e) {
    return send(res, 500, JSON.stringify({ error: e.message }));
  }
});

server.listen(PORT, () => {
  console.log('彩票分析界面已启动：http://localhost:' + PORT);
  console.log('按 Ctrl+C 停止');
});
