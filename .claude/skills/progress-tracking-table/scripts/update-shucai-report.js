// 增量更新「华纬三厂小簧数采推进汇报表」美化版
// 用法：node update-shucai-report.js --base <基版.xlsx> --detail <新明细.xlsx|json> [--out <输出.xlsx>]
// - 保留基版的所有版式（合并、冻结、筛选、列宽、字体、落色、打印设置、页眉页脚）
// - 仅根据新明细重算「进度总览」的可推导字段
// - 保留历史快照列（09-24/09-29），只更新「最新数据」列
// - 百分比自动重算（N台/X% -> N/105），不一致才改并打印订正清单
const path = require("path");
const fs = require("fs");

function load(name) {
  const candidates = [name, path.join("d:/AI_WAREHOUSE/tmp/node_modules", name)];
  for (const p of candidates) { try { return require(p); } catch (e) {} }
  throw new Error("缺少依赖 " + name + "（请先 npm i " + name + "）");
}
const ExcelJS = load("exceljs");
const XLSX = load("xlsx");

function parseArgs() {
  const args = { base: "", detail: "", out: "" };
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === "--base") args.base = process.argv[++i];
    else if (a === "--detail") args.detail = process.argv[++i];
    else if (a === "--out") args.out = process.argv[++i];
  }
  if (!args.base) throw new Error("--base 必填（基版美化表路径）");
  if (!args.detail) throw new Error("--detail 必填（新明细 xlsx 或 json 路径）");
  if (!args.out) {
    const dir = path.dirname(args.base);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    args.out = path.join(dir, path.basename(args.base, ".xlsx") + "_更新_" + stamp + ".xlsx");
  }
  return args;
}

function readDetail(detailPath) {
  if (detailPath.endsWith(".json")) {
    return JSON.parse(fs.readFileSync(detailPath, "utf8"));
  }
  const wb = XLSX.readFile(detailPath);
  const ws = wb.Sheets["设备进度汇报表"] || wb.Sheets[wb.SheetNames.find(s => s.indexOf("设备") >= 0) || wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
}

function deriveFromDetail(dt) {
  // dt: [row][col] from detail sheet, header at dt[2] (0-based), data from dt[4]
  // 返回：total=在册总数(含已搬出)、managed=在管总数(汇报口径分母)、各阶段计数
  let total = 0, done = 0, powered = 0, uninstalled = 0, pending = 0, movedOut = 0;
  const preCount = {};
  const todoCount = {};
  const OVERDUE_BASE_SERIAL = 46244; // 2026-08-10 (源表计划完成日期)
  let overdueDays = 0; // 后续可从明细计算，暂保留原值

  for (let r = 4; r < dt.length; r++) {
    const row = dt[r];
    const code = String(row[2] || "").trim(); // 设备编号（分段标题行/合计行此列为空）
    if (!code) continue; // 跳过分段标题行、合计行
    total++;

    const stage = String(row[5] || "").trim();
    const pre = String(row[6] || "").trim();
    const todo = String(row[11] || "").trim();

    if (stage === "已完成" || stage.indexOf("已搬出") >= 0) {
      if (stage === "已完成") done++;
      else movedOut++;
      continue;
    }
    if (stage === "通电未调试") powered++;
    else if (stage === "未安装控制器") uninstalled++;
    else if (stage === "待调试&安装调试异常") pending++;

    // 前置任务计数（仅未完成设备）
    if (pre) preCount[pre] = (preCount[pre] || 0) + 1;
    else preCount["(空)"] = (preCount["(空)"] || 0) + 1;

    // 鼎捷待办计数
    todoCount[todo] = (todoCount[todo] || 0) + 1;
  }

  // 「待调试&安装调试异常」不是明细表里的阶段值，是推导子集：
  //   F列(综合阶段) ≠ 已完成  AND  G列(前置任务) = 空  （排除已搬出）
  if (pending === 0) {
    for (let r = 4; r < dt.length; r++) {
      const row = dt[r];
      const code = String(row[2] || "").trim();
      if (!code) continue;
      const stage = String(row[5] || "").trim();
      const pre = String(row[6] || "").trim();
      if (stage === "已完成" || stage.indexOf("已搬出") >= 0) continue;
      if (stage !== "已完成" && pre === "") pending++;
    }
  }

  // 待办表 R21/R22 的口径：按「阶段 + G列是否非空」分，不是按前置任务文本分
  //   R21 沟通厂商-通电设备 = 通电未调试 且 G列(前置任务) 非空
  //   R22 沟通厂商-未安装   = 未安装控制器 且 G列(前置任务) 非空
  //   R24 合计 = R21 + R22 = 前置未完成总数
  let poweredWithPre = 0, uninstalledWithPre = 0;
  for (let r = 4; r < dt.length; r++) {
    const row = dt[r];
    const code = String(row[2] || "").trim();
    if (!code) continue;
    const stage = String(row[5] || "").trim();
    const pre = String(row[6] || "").trim();
    if (stage === "已完成" || stage.indexOf("已搬出") >= 0) continue;
    if (pre) {
      if (stage === "通电未调试") poweredWithPre++;
      else if (stage === "未安装控制器") uninstalledWithPre++;
    }
  }

  const managed = total - movedOut; // 在管总数 = 在册 - 已搬出（汇报口径分母）

  return { total, managed, movedOut, done, powered, uninstalled, pending, preCount, todoCount, overdueDays, poweredWithPre, uninstalledWithPre };
}

function fmtPct(n, total) {
  return ((n / total) * 100).toFixed(1);
}

function pctCell(n, total, sep = "\n") {
  return n + "台" + sep + "(" + fmtPct(n, total) + "%)";
}

async function main() {
  const args = parseArgs();
  console.log("基版:", args.base);
  console.log("新明细:", args.detail);
  console.log("输出:", args.out);

  // 1. 读新明细 -> 推导聚合
  const dt = readDetail(args.detail);
  const agg = deriveFromDetail(dt);
  console.log("聚合:", JSON.stringify({
    total: agg.managed, done: agg.done, powered: agg.powered,
    uninstalled: agg.uninstalled, pending: agg.pending
  }));

  // 2. 读基版
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(args.base);
  const s1 = wb.getWorksheet("进度总览");
  const s2 = wb.getWorksheet("设备进度汇报表");

  // 3. 更新总览 —— 横幅五格（R4/R5）
  s1.getCell("A5").value = agg.managed + "台";
  s1.getCell("B5").value = pctCell(agg.done, agg.managed);
  s1.getCell("C5").value = pctCell(agg.powered, agg.managed);
  s1.getCell("D5").value = pctCell(agg.uninstalled, agg.managed);
  s1.getCell("E5").value = pctCell(agg.pending, agg.managed);

  // 4. 更新总览 —— 轨迹表「最新数据」列（D列，即第 4 列，1-based）
  // R10 已完成、R11 通电未调试、R12 未安装、R13 待调试异常、R14 前置未完成、R15 逾期天数
  s1.getCell("D10").value = agg.done + "台(" + fmtPct(agg.done, agg.managed) + "%)";
  s1.getCell("D11").value = agg.powered + "台(" + fmtPct(agg.powered, agg.managed) + "%)";
  s1.getCell("D12").value = agg.uninstalled + "台(" + fmtPct(agg.uninstalled, agg.managed) + "%)";
  s1.getCell("D13").value = pctCell(agg.pending, agg.managed, "");
  // 前置未完成 = 通电未调试且G非空 + 未安装且G非空（= R21 + R22）
  const preTotal = agg.poweredWithPre + agg.uninstalledWithPre;
  s1.getCell("D14").value = pctCell(preTotal, agg.managed, "");
  // R15 逾期天数保留原值（历史人工记录，不重算）
  // E14 变化量保留原值

  // 5. 更新总览 —— 待办表 B/C 列（R21/R22/R24）
  // 口径：按「阶段 + G列是否非空」分，不是按前置任务文本分
  s1.getCell("B21").value = agg.poweredWithPre + "台";
  s1.getCell("C21").value = +(agg.poweredWithPre / agg.managed).toFixed(4);
  s1.getCell("B22").value = agg.uninstalledWithPre + "台";
  s1.getCell("C22").value = +(agg.uninstalledWithPre / agg.managed).toFixed(4);
  s1.getCell("B24").value = preTotal + "台";
  s1.getCell("C24").value = +(preTotal / agg.managed).toFixed(4);

  // 6. 自动订正 —— 只扫「最新数据」D 列 + 横幅 + 风险描述
  //    历史快照列（B/C）只读不写，避免把 09-24/09-29 的人工记录重算掉
  const TOTAL = agg.managed;
  const PCT_RE = /^(\d+)台\s*\(([\d.]+)%\)$/;
  const fixes = [];
  const scanCell = (cell) => {
    const v = cell.value;
    if (typeof v !== "string") return;
    const m = v.replace(/\n/g, "").match(PCT_RE);
    if (!m) return;
    const n = +m[1];
    const oldP = +m[2];
    const newP = +((n / TOTAL) * 100).toFixed(1);
    if (Math.abs(newP - oldP) < 0.05) return;
    const sep = v.indexOf("\n") >= 0 ? "\n" : "";
    cell.value = n + "台" + sep + "(" + newP.toFixed(1) + "%)";
    fixes.push(cell.address + ": " + n + "台 " + oldP + "% → " + newP.toFixed(1) + "%");
  };
  // 横幅 A5:E5
  for (let c = 1; c <= 5; c++) scanCell(s1.getRow(5).getCell(c));
  // 轨迹表 D 列（最新数据）
  for (let r = 10; r <= 14; r++) scanCell(s1.getCell("D" + r));
  // 待办表 B/C 列（R21/R22/R24）
  for (const a of ["B21", "C21", "B22", "C22", "B24", "C24"]) scanCell(s1.getCell(a));
  // 风险描述里的 "N台设备(X%)"
  s1.eachRow((row) => {
    row.eachCell((cell) => {
      const v = cell.value;
      if (typeof v !== "string" || v.indexOf("台设备（") < 0) return;
      const m = v.match(/(\d+)台设备（([\d.]+)%）/);
      if (!m) return;
      const n = +m[1];
      const newP = ((n / TOTAL) * 100).toFixed(1);
      if (m[2] === newP) return;
      cell.value = v.replace(m[0], n + "台设备（" + newP + "%）");
      fixes.push(cell.address + ": " + n + "台 " + m[2] + "% → " + newP + "%");
    });
  });
  if (fixes.length) {
    console.log("百分比订正 " + fixes.length + " 处:");
    fixes.forEach(f => console.log("  " + f));
  }

  // 7. 更新明细表 —— 按阶段分组填入各段，保留分段标题行与合计行
  // 基版段结构（行号固定）：
  //   R4    通电未调试（需樊正毅沟通厂商配合调试）  <- 分段标题
  //   R5-?  通电未调试数据
  //   R?    未安装控制器（需樊正毅完成前置条件后鼎捷进场） <- 分段标题
  //   R?-?  未安装控制器数据
  //   R?    已完成（数据已校对）                       <- 分段标题
  //   R?-?  已完成数据
  //   R?    已搬出（不计入统计）                       <- 分段标题
  //   R?    已搬出数据
  //   R?    合计行
  // 策略：按段标题文本定位各段（合并后 B 列不再为空，不能再用「A有值B空」判据），
//       清空每段数据区后按新明细重新填入。段顺序与生成脚本一致：
//       待调试异常 / 通电未调试 / 未安装 / 已完成 / 已搬出 / 合计
  const SECTION_TITLES = [
    "待调试&安装调试异常（无前置任务，鼎捷可直接推进）",
    "通电未调试（需樊正毅沟通厂商配合调试）",
    "未安装控制器（需樊正毅完成前置条件后鼎捷进场）",
    "已完成（数据已校对）",
    "已搬出（不计入统计）",
  ];

  // 找分段标题行：A 列值等于段标题文本（合并后 A/B 列都等于标题）
  const sectionHeaderRows = [];
  for (let r = 4; r <= 200; r++) {
    const a = String(s2.getRow(r).getCell(1).value || "").trim();
    if (SECTION_TITLES.some(t => a === t)) sectionHeaderRows.push(r);
  }
  // 合计行 = A 列以「合计：」开头的行（不能用最后段标题+1：末段可能带数据行）
  let totalRow = 0;
  for (let r = 4; r <= 200; r++) {
    const a = String(s2.getRow(r).getCell(1).value || "").trim();
    if (a.indexOf("合计：") === 0) { totalRow = r; break; }
  }
  if (!totalRow) { console.error("未找到合计行，中止"); process.exit(1); }
  // 每段的数据区：从标题行+1 到 下一标题行-1（最后一段到合计行-1）
  const sections = [];
  for (let i = 0; i < sectionHeaderRows.length; i++) {
    const start = sectionHeaderRows[i] + 1;
    const end = (i + 1 < sectionHeaderRows.length) ? sectionHeaderRows[i + 1] - 1 : totalRow - 1;
    sections.push({ headerRow: sectionHeaderRows[i], start, end, title: SECTION_TITLES[i] });
  }

  // 按组分组新明细（与生成脚本同口径：F≠已完成 AND G=空 -> 待调试异常）
  const groups = { pending: [], powered: [], uninstalled: [], done: [], movedOut: [] };
  for (let r = 4; r < dt.length; r++) {
    const row = dt[r];
    const code = String(row[2] || "").trim();
    if (!code) continue;
    const stage = String(row[5] || "").trim();
    const pre = String(row[6] || "").trim();
    if (stage === "已完成" || stage.indexOf("已搬出") >= 0) {
      groups[stage === "已完成" ? "done" : "movedOut"].push(row);
    } else if (stage === "通电未调试") {
      if (pre === "") groups.pending.push(row);
      else groups.powered.push(row);
    } else if (stage === "未安装控制器") {
      groups.uninstalled.push(row);
    } else {
      groups.powered.push(row); // 兜底
    }
  }
  const groupOrder = ["pending", "powered", "uninstalled", "done", "movedOut"];

  // 逐段填入
  groupOrder.forEach((key, gi) => {
    const sec = sections[gi];
    if (!sec) return;
    // 清空该段数据区
    for (let r = sec.start; r <= sec.end; r++) {
      for (let c = 1; c <= 13; c++) s2.getRow(r).getCell(c).value = null;
    }
    // 填入新数据
    const rows = groups[key] || [];
    for (let i = 0; i < rows.length; i++) {
      const r = sec.start + i;
      if (r > sec.end) {
        // 超出旧段容量：在合计行前插入新行
        s2.insertRow(totalRow, 1, true);
        console.log("  注意：" + sec.title + " 段超出旧容量 " + (rows.length - (sec.end - sec.start + 1)) + " 行，已追加");
        totalRow++;
        sec.end = totalRow - 1;
      }
      const row = s2.getRow(r);
      const newRow = rows[i];
      for (let c = 0; c < 13; c++) {
        const cell = row.getCell(c + 1);
        const val = newRow[c];
        if (val === undefined || val === null || val === "") { cell.value = null; continue; }
        if ((c === 7 || c === 8) && typeof val === "number" && val > 40000) {
          cell.value = new Date(Date.UTC(1899, 11, 30) + val * 86400000);
          cell.numFmt = "yyyy-mm-dd";
        } else {
          cell.value = val;
        }
      }
    }
  });

  // 更新合计行
  s2.getRow(totalRow).getCell(1).value = "合计：" + agg.managed + "台设备（不含已搬出二厂1台）";

  // 8. 写出
  await wb.xlsx.writeFile(args.out);
  console.log("完成:", args.out);
}

main().catch(e => { console.error(e); process.exit(1); });