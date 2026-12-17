/**
 * docx-validate.js —— 《AI 生成 DOCX 专业排版规范》自动校验脚本
 * 用法：node scripts/docx-validate.js <文件.docx> [--strict]
 *
 * 校验项（对应规范“二、硬约束”）：
 *  1. docx ZIP 结构完整、可正常打开
 *  2. 标题使用真正的 Word Heading 样式（w:pStyle val="Heading1|2|3"），不得用普通段落+加粗伪装
 *  2. 每张表格首行设置 tblHeader（续页重复表头）
 *  3. 每张表格数据行设置 cantSplit（禁止跨页拆分）
 *  4. 页码使用动态域 PAGE / NUMPAGES（在 footer XML 中）
 *  5. 无 Markdown 残留（井号、星号、竖线、反引号等）
 *  2. 无 emoji 进入正文
 *
 * 输出：每项 PASS/FAIL/WARN，带证据位置；--strict 下 FAIL 即退出码非零。
 */

const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");

const DOCX_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function loadDocx(filePath) {
  const buf = fs.readFileSync(filePath);
  return JSZip.loadAsync(buf);
}

function xmlText(zip, entryName) {
  if (!zip.file(entryName)) return null;
  return zip.file(entryName).async("text");
}

function findAll(text, regex) {
  const matches = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    matches.push({ index: m.index, text: m[0] });
  }
  return matches;
}

// --- Check 1: ZIP integrity -------------------------------------------------
async function checkZip(zip) {
  const bad = [];
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    try {
      await entry.async("arraybuffer");
    } catch (e) {
      bad.push(name);
    }
  }
  return {
    name: "docx ZIP 结构完整",
    pass: bad.length === 0,
    detail: bad.length === 0 ? "所有条目可读取" : `损坏条目: ${bad.join(", ")}`,
  };
}

// --- Check 2: Heading styles ------------------------------------------------
async function checkHeadings(zip) {
  const docXml = await xmlText(zip, "word/document.xml");
  if (!docXml) {
    return { name: "标题使用真 Heading 样式", pass: false, detail: "缺少 word/document.xml" };
  }

  const pStyleRegex = /<w:pStyle[^>]*w:val="([^"]+)"/g;
  const stylesUsed = [];
  let m;
  while ((m = pStyleRegex.exec(docXml)) !== null) {
    stylesUsed.push(m[1]);
  }

  const headingStyles = stylesUsed.filter((s) => /^Heading[123]$/.test(s));
  const pseudoHeadings = stylesUsed.filter(
    (s) => !s.startsWith("Heading") && (s === "Normal" || !s)
  );

  const boldParaRegex = /<w:p>[\s\S]{0,2000}<w:rPr>[\s\S]{0,200}<w:b\/>[\s\S]{0,200}<\/w:rPr>[\s\S]{0,200}<\/w:p>/g;
  const boldParas = (docXml.match(boldParaRegex) || []).length;

  return {
    name: "标题使用真 Heading 样式",
    pass: headingStyles.length > 0,
    detail: headingStyles.length
      ? `使用了真标题样式：${[...new Set(headingStyles)].join(", ")}`
      : `未检测到 Heading1/2/3 样式，检测到加粗段落约 ${boldParas} 处，可能是伪装标题`,
    warn: headingStyles.length === 0 && boldParas > 0,
  };
}

// --- Check 3 & 4: Tables ----------------------------------------------------
async function checkTables(zip) {
  const docXml = await xmlText(zip, "word/document.xml");
  if (!docXml) {
    return { name: "表格结构规范", pass: false, detail: "缺少 word/document.xml" };
  }

  const tableBlocks = [];
  const tableRegex = /<w:tbl>[\s\S]*?<\/w:tbl>/g;
  let tMatch;
  while ((tMatch = tableRegex.exec(docXml)) !== null) {
    tableBlocks.push(tMatch[0]);
  }

  if (tableBlocks.length === 0) {
    return {
      name: "表格结构规范（cantSplit / tblHeader）",
      pass: true,
      detail: "文档无表格，跳过",
    };
  }

  let cantSplitMissing = 0;
  let tblHeaderMissing = 0;
  const evidence = [];

  tableBlocks.forEach((tbl, i) => {
    const firstTrMatch = tbl.match(/<w:tr[\s\S]*?<\/w:tr>/);
    const firstTr = firstTrMatch ? firstTrMatch[0] : "";
    if (firstTr && !/w:tblHeader/.test(firstTr)) {
      tblHeaderMissing++;
      evidence.push(`表格 ${i + 1} 首行缺少 tblHeader`);
    }

    const rowRegex = /<w:tr[\s\S]*?<\/w:tr>/g;
    let rMatch;
    while ((rMatch = rowRegex.exec(tbl)) !== null) {
      const row = rMatch[0];
      if (!/w:cantSplit/.test(row)) {
        cantSplitMissing++;
        if (evidence.length < 10) evidence.push(`表格 ${i + 1} 某行缺少 cantSplit`);
      }
    }
  });

  return {
    name: "表格结构规范（cantSplit / tblHeader）",
    pass: cantSplitMissing === 0 && tblHeaderMissing === 0,
    detail: tableBlocks.length
      ? `共 ${tableBlocks.length} 张表格；缺 cantSplit 行 ${cantSplitMissing} 处；首行缺 tblHeader ${tblHeaderMissing} 张`
      : "无表格",
    evidence,
  };
}

// --- Check 5: Page number fields --------------------------------------------
async function checkPageNumbers(zip) {
  const footerFiles = Object.keys(zip.files).filter((f) => /^word\/footer\d*\.xml$/i.test(f));
  if (footerFiles.length === 0) {
    return {
      name: "页码使用动态域 PAGE / NUMPAGES",
      pass: false,
      detail: "未找到 footer XML，多页文档必须带页码",
    };
  }

  let hasPageField = false;
  let footerDetail = [];
  for (const f of footerFiles) {
    const xml = await xmlText(zip, f);
    const hasPAGE = /PAGE/i.test(xml);
    const hasNUMPAGES = /NUMPAGES/i.test(xml);
    if (hasPAGE || hasNUMPAGES) hasPageField = true;
    footerDetail.push(`${f}: PAGE=${hasPAGE}, NUMPAGES=${hasNUMPAGES}`);
  }

  return {
    name: "页码使用动态域 PAGE / NUMPAGES",
    pass: hasPageField,
    detail: hasPageField ? footerDetail.join("; ") : "未在任何 footer 中发现 PAGE/NUMPAGES 字段",
  };
}

// --- Check 6: Markdown remnants ---------------------------------------------
async function checkMarkdown(zip) {
  const docXml = await xmlText(zip, "word/document.xml");
  if (!docXml) {
    return { name: "无 Markdown 残留", pass: false, detail: "缺少 word/document.xml" };
  }

  const textRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
  let m;
  const allText = [];
  while ((m = textRegex.exec(docXml)) !== null) {
    allText.push(m[1]);
  }
  const joined = allText.join("");

  const mdPatterns = [
    { name: "井号标题 (# )", re: /^#\s+/gm },
    { name: "加粗星号 (**)", re: /\*\*/g },
    { name: "单星号斜体 (*)", re: /(?<!\w)\*(?!\s)/g },
    { name: "反引号 (`)", re: /`/g },
    { name: "竖线表格符 (|)", re: /\|/g },
  ];

  const hits = [];
  for (const p of mdPatterns) {
    const matches = joined.match(p.re);
    if (matches) hits.push(`${p.name} ×${matches.length}`);
  }

  return {
    name: "无 Markdown 残留",
    pass: hits.length === 0,
    detail: hits.length ? hits.join(", ") : "无 Markdown 残留",
  };
}

// --- Check 7: emoji ---------------------------------------------------------
async function checkEmoji(zip) {
  const docXml = await xmlText(zip, "word/document.xml");
  if (!docXml) {
    return { name: "无 emoji 进入正文", pass: false, detail: "缺少 word/document.xml" };
  }

  const textRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
  let m;
  const allText = [];
  while ((m = textRegex.exec(docXml)) !== null) {
    allText.push(m[1]);
  }
  const joined = allText.join("");

  const emojiRe = /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
  const matches = joined.match(emojiRe);

  return {
    name: "无 emoji 进入正文",
    pass: !matches,
    detail: matches ? `发现 emoji：${matches.join("")}` : "无 emoji",
  };
}

async function main() {
  const args = process.argv.slice(2);
  const filePath = args[0];
  const strict = args.includes("--strict");

  if (!filePath) {
    console.error("用法：node scripts/docx-validate.js <文件.docx> [--strict]");
    process.exit(2);
  }

  if (!fs.existsSync(filePath)) {
    console.error(`文件不存在：${filePath}`);
    process.exit(2);
  }

  let zip;
  try {
    zip = await loadDocx(filePath);
  } catch (e) {
    console.error(`打开 docx 失败：${e.message}`);
    process.exit(2);
  }

  const results = [];
  results.push(await checkZip(zip));
  results.push(await checkHeadings(zip));
  results.push(await checkTables(zip));
  results.push(await checkPageNumbers(zip));
  results.push(await checkMarkdown(zip));
  results.push(await checkEmoji(zip));

  console.log(`=== DOCX 规范校验：${path.basename(filePath)} ===\n`);
  let failCount = 0;
  let warnCount = 0;
  for (const r of results) {
    const mark = r.pass ? "PASS" : "FAIL";
    const warn = r.warn ? " (WARN)" : "";
    console.log(`[${mark}] ${r.name}${warn}`);
    console.log(`    ${r.detail}`);
    if (r.evidence && r.evidence.length) {
      for (const e of r.evidence) console.log(`      - ${e}`);
    }
    console.log();
    if (!r.pass) failCount++;
    if (r.warn) warnCount++;
  }

  console.log(`结果：${results.length - failCount}/${results.length} 通过，失败 ${failCount}，告警 ${warnCount}`);
  if (strict && (failCount > 0 || warnCount > 0)) {
    process.exit(1);
  }
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("校验脚本异常：", e);
  process.exit(2);
});