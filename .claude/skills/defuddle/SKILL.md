---
name: defuddle
description: >
  从网页中提取干净的正文内容，移除侧边栏、广告、注释和导航。
  触发条件：用户提供 URL 并要求"提取内容""清理页面""转 Markdown"。
  不要用于：图片识别、代码生成、数据分析。
version: 1.0.0
lastUpdated: 2026-10-11
---

# Defuddle — Web Page Content Extraction

Extract clean article content from web pages, removing clutter like sidebars, ads, comments, and navigation.

## What it does
- Cleans HTML pages to readable Markdown
- Extracts title, author, date, metadata
- Removes ads, sidebars, footers, navigation
- Better than Mozilla Readability for uncertain elements

## Usage

### In Claude Code
When you need to extract content from a URL:
```
/webfetch <url> | defuddle
```

### As a library (Node.js)
```javascript
import { parseHTML } from 'linkedom';
import { Defuddle } from 'defuddle/node';

const { document } = parseHTML(html);
const result = await Defuddle(document, 'https://example.com/article', {
  markdown: true
});
console.log(result.content);
console.log(result.title);
console.log(result.author);
```

### CLI
```bash
defuddle <url>
defuddle <file.html>
echo "<html>..." | defuddle --stdin
```

## When to use
- Client sends a URL instead of paste content
- Need to extract article from cluttered webpage
- Building RAG pipelines with web content
- Converting web articles to clean Markdown

## Use when
- Client sends a URL instead of pasting content
- Need to extract article from cluttered webpage (ads, navigation, sidebars)
- Building RAG pipelines with web content
- Converting web articles to clean Markdown for knowledge base

## Alternatives
- **Readability** (Mozilla): More aggressive cleanup, less forgiving
- **Turndown**: Converts HTML to Markdown but doesn't extract main content
- **Cheerio**: HTML parsing but no content extraction

## Installation
```bash
npm install defuddle
npm install -g defuddle  # for CLI
```
