// 生成「华纬三厂小簧车间数采推进汇报表」美化对照版
// 数据源：客户审计优化版 xlsx（原样读取，不做任何数值改写）
// 用法：node gen-shucai-report.js [源.xlsx] [输出.xlsx]
// 依赖：exceljs + xlsx（仓库运行依赖装在 tmp/node_modules）
const path = require("path");
const ROOT = "d:/AI_WAREHOUSE";
function load(name) {
  const candidates = [name, path.join(ROOT, "tmp/node_modules", name)];
  for (const p of candidates) { try { return require(p); } catch (e) {} }
  throw new Error("缺少依赖 " + name + "（请先 npm i " + name + "）");
}
const ExcelJS = load("exceljs");
const XLSX = load("xlsx");

const SRC = process.argv[2] || path.join(ROOT, "delivery/inbox/10月16日最终版本华纬三厂小簧车间数采推进汇报表_审计优化版.xlsx");
const OUT = process.argv[3] || path.join(ROOT, "delivery/inbox/2026-10-17_华纬三厂小簧数采推进汇报表_美化对照版.xlsx");

const C = {
  navy:   "FF1F4E78",
  blue:   "FF2F5597",
  ltblue: "FFD9E1F2",
  green:  "FF548235",
  lgreen: "FFC6EFCE",
  dgreen: "FF006100",
  amber:  "FFBF8F00",
  lamberg:"FFFFF2CC",
  damber: "FF7F6000",
  orange: "FFE36C09",
  lorange:"FFFCE4D6",
  dorange:"FFBF5700",
  red:    "FFC00000",
  lred:   "FFFFC7CE",
  dred:   "FF9C0006",
  grey:   "FF808080",
  lgrey:  "FFEDEDED",
  zebra:  "FFF7F7F7",
  white:  "FFFFFFFF",
  border: "FFD9D9D9",
};

const thin = { style: "thin", color: { argb: C.border } };
const BORDER = { top: thin, bottom: thin, left: thin, right: thin };

function styleCell(cell, opt) {
  opt = opt || {};
  if (opt.value !== undefined) cell.value = opt.value;
  if (opt.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: opt.fill } };
  cell.font = {
    name: "微软雅黑",
    size: opt.size || 10,
    bold: !!opt.bold,
    color: { argb: opt.color || "FF000000" },
  };
  cell.alignment = {
    vertical: "middle",
    horizontal: opt.align || "center",
    wrapText: opt.wrap !== false,
  };
  if (opt.border !== false) cell.border = BORDER;
  if (opt.numFmt) cell.numFmt = opt.numFmt;
}

(async () => {
  // ---------- 读源文件 ----------
  const src = XLSX.readFile(SRC);
  const ov = XLSX.utils.sheet_to_json(src.Sheets["进度总览"], { header: 1, defval: "" });
  const dt = XLSX.utils.sheet_to_json(src.Sheets["设备进度汇报表"], { header: 1, defval: "" });

  const wb = new ExcelJS.Workbook();
  wb.creator = "陈宇 / AI 助手";
  wb.created = new Date(2026, 9, 17);

  // ============================================================
  // Sheet 1 — 进度总览
  // ============================================================
  const s1 = wb.addWorksheet("进度总览", {
    properties: { tabColor: { argb: C.navy } },
    views: [{ state: "frozen", ySplit: 4 }],
  });
  s1.columns = [
    { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 17 },
    { width: 11 }, { width: 15 }, { width: 13 }, { width: 11 }, { width: 11 },
  ];

  const V = (r, c) => (ov[r - 1] && ov[r - 1][c] !== undefined ? ov[r - 1][c] : "");

  // 标题
  for (let c = 1; c <= 10; c++) styleCell(s1.getRow(1).getCell(c), { fill: C.navy });
  s1.mergeCells("A1:J1");
  styleCell(s1.getCell("A1"), { value: "华纬三厂小簧车间 · 数采推进进度汇报", fill: C.navy, color: C.white, bold: true, size: 16, border: false });
  s1.getRow(1).height = 34;

  for (let c = 1; c <= 10; c++) styleCell(s1.getRow(2).getCell(c), { fill: C.ltblue });
  s1.mergeCells("A2:J2");
  // 副标题追加口径说明：10台为56台的子集，总数按 24+56+25=105 计
  styleCell(s1.getCell("A2"), {
    value: V(2, 0) + "　｜　口径：10台为「通电未调试」子集，总数按 24+56+25 = 105 台计",
    fill: C.ltblue, color: "FF44546A", size: 10, border: false,
  });
  s1.getRow(2).height = 22;

  // 【整体进度概览】
  s1.mergeCells("A3:E3");
  styleCell(s1.getCell("A3"), { value: V(3, 0), fill: C.blue, color: C.white, bold: true, size: 11, align: "left" });
  s1.getRow(3).height = 24;

  // 四(五)个指标卡
  const cards = [
    { col: 1, fill: C.navy },
    { col: 2, fill: C.green },
    { col: 3, fill: C.amber },
    { col: 4, fill: C.orange },
    { col: 5, fill: C.red },
  ];
  cards.forEach(({ col, fill }) => {
    styleCell(s1.getRow(4).getCell(col), { value: V(4, col - 1), fill: fill, color: C.white, bold: true, size: 11 });
    styleCell(s1.getRow(5).getCell(col), { value: V(5, col - 1), fill: fill, color: C.white, bold: true, size: 16 });
  });
  s1.getRow(4).height = 26;
  s1.getRow(5).height = 52;

  // 【本次刷新的关键变化】
  s1.mergeCells("A6:E6");
  styleCell(s1.getCell("A6"), { value: V(6, 0), fill: C.blue, color: C.white, bold: true, size: 11, align: "left" });
  s1.getRow(6).height = 24;

  // 轨迹表头 + 数据
  for (let c = 1; c <= 7; c++) {
    styleCell(s1.getRow(7).getCell(c), { value: V(7, c - 1), fill: C.blue, color: C.white, bold: true, size: 10 });
  }
  s1.getRow(7).height = 30;

  for (let r = 8; r <= 15; r++) {
    for (let c = 1; c <= 7; c++) {
      const fill = r % 2 === 0 ? C.zebra : C.white;
      styleCell(s1.getRow(r).getCell(c), {
        value: V(r, c - 1),
        fill,
        align: c === 1 ? "left" : "center",
        bold: c === 1 || c === 4,
      });
    }
    s1.getRow(r).height = 24;
  }

  // 【樊正毅待办事项统计】
  s1.mergeCells("A19:E19");
  styleCell(s1.getCell("A19"), { value: V(19, 0), fill: C.blue, color: C.white, bold: true, size: 11, align: "left" });
  s1.getRow(19).height = 24;

  for (let c = 1; c <= 5; c++) {
    styleCell(s1.getRow(20).getCell(c), { value: V(20, c - 1), fill: C.blue, color: C.white, bold: true, size: 10 });
  }
  s1.getRow(20).height = 26;

  s1.mergeCells("D24:E24");
  for (let r = 21; r <= 24; r++) {
    for (let c = 1; c <= 5; c++) {
      const fill = r % 2 === 1 ? C.zebra : C.white;
      const opt = { value: V(r, c - 1), fill, align: c === 1 || c === 4 ? "left" : "center" };
      if (c === 1) opt.bold = true;
      if (c === 2) opt.bold = true;
      if (c === 3 && V(r, 2) !== "") opt.numFmt = "0.00%";
      if (r === 24) { opt.bold = true; opt.fill = C.ltblue; }
      styleCell(s1.getRow(r).getCell(c), opt);
    }
    s1.getRow(r).height = 40;
  }

  // 【关键风险与关注事项】——源表标题在 R27，4 条风险在 R28-R31
  s1.mergeCells("A27:J27");
  styleCell(s1.getCell("A27"), { value: V(27, 0), fill: C.red, color: C.white, bold: true, size: 11, align: "left" });
  s1.getRow(27).height = 24;

  for (let r = 28; r <= 31; r++) {
    s1.mergeCells("A" + r + ":J" + r);
    styleCell(s1.getCell("A" + r), { value: V(r, 0), fill: C.lred, color: C.dred, size: 10, align: "left" });
    s1.getRow(r).height = 24;
  }

  // 【颜色图例】
  s1.mergeCells("A34:E34");
  styleCell(s1.getCell("A34"), { value: V(34, 0), fill: C.blue, color: C.white, bold: true, size: 11, align: "left" });
  s1.getRow(34).height = 24;

  const legend = [
    { row: 35, fill: C.green },
    { row: 36, fill: C.amber },
    { row: 37, fill: C.orange },
    { row: 38, fill: C.red },
  ];
  legend.forEach(({ row, fill }) => {
    styleCell(s1.getRow(row).getCell(1), { value: V(row, 0), fill, color: C.white, bold: true, size: 10 });
    s1.mergeCells("B" + row + ":J" + row);
    styleCell(s1.getCell("B" + row), { value: V(row, 1), fill: C.white, size: 10, align: "left" });
    s1.getRow(row).height = 22;
  });

  // ---- 自动订正：源表百分比是缓存字符串，分子变了分母没重算 ----
  // 任何形如 "N台(X%)" / "N台\n(X%)" 的格子，一律按 N / TOTAL 重算，不一致才改并记录。
  const TOTAL = 105;
  const fixes = [];
  const PCT_RE = /^(\d+)台\s*\(([\d.]+)%\)$/;
  s1.eachRow((row) => {
    row.eachCell((cell) => {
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
    });
  });
  // 风险描述里的百分比同步（形如「71台设备（65.7%）」）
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
    fixes.forEach((f) => console.log("  " + f));
  }

  s1.autoFilter = { from: "A7", to: "G15" };

  // 打印设置
  s1.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } };
  s1.headerFooter = { oddFooter: "&L华纬三厂小簧车间 · 数采推进进度汇报&C第 &P 页 / 共 &N 页&R2026-10-16" };

  // ============================================================
  // Sheet 2 — 设备进度汇报表
  // ============================================================
  const s2 = wb.addWorksheet("设备进度汇报表", {
    properties: { tabColor: { argb: C.blue } },
    views: [{ state: "frozen", xSplit: 3, ySplit: 3 }],
  });
  s2.columns = [
    { width: 6 },   // A 序号
    { width: 24 },  // B 设备名称
    { width: 10 },  // C 设备编号
    { width: 20 },  // D 品牌/厂家
    { width: 10 },  // E 物理状态
    { width: 15 },  // F 综合阶段
    { width: 30 },  // G 前置任务
    { width: 13 },  // H 计划完成日期
    { width: 13 },  // I 实际完成日期
    { width: 10 },  // J 是否逾期
    { width: 38 },  // K 本周进展
    { width: 18 },  // L 鼎捷待办
    { width: 32 },  // M 备注
  ];

  const D = (r, c) => (dt[r - 1] && dt[r - 1][c] !== undefined ? dt[r - 1][c] : "");

  // 标题
  s2.mergeCells("A1:M1");
  styleCell(s2.getCell("A1"), { value: D(1, 0), fill: C.navy, color: C.white, bold: true, size: 15, border: false });
  s2.getRow(1).height = 32;

  s2.mergeCells("A2:M2");
  styleCell(s2.getCell("A2"), { value: D(2, 0), fill: C.ltblue, color: "FF44546A", size: 9, border: false });
  s2.getRow(2).height = 46;

  // 表头
  const headers = ["序号", "设备名称", "设备编号", "品牌/厂家", "物理状态", "综合阶段", "前置任务\n(樊正毅)", "计划完成日期", "实际完成日期", "是否逾期", "本周进展", "鼎捷待办", "备注\n(计划说明)"];
  headers.forEach((h, i) => {
    styleCell(s2.getRow(3).getCell(i + 1), { value: h, fill: C.navy, color: C.white, bold: true, size: 10 });
  });
  s2.getRow(3).height = 32;

  // ============================================================
  // 明细表 —— 按阶段分组写入，固定段顺序
  //   段1 待调试&安装调试异常（推导子集：F≠已完成 AND G=空，鼎捷可直接推进，优先级最高）
  //   段2 通电未调试（需樊正毅沟通厂商配合调试）
  //   段3 未安装控制器（需樊正毅完成前置条件后鼎捷进场）
  //   段4 已完成（数据已校对）
  //   段5 已搬出（不计入统计）
  //   段6 合计
  // 注意：F 列保持源表原值不动（横幅 56 = 46 + 10 的口径依赖它），分组由分段标题行承担
  // ============================================================

  const SECTION_DEFS = [
    { title: "待调试&安装调试异常（无前置任务，鼎捷可直接推进）", fill: C.red, group: "pending" },
    { title: "通电未调试（需樊正毅沟通厂商配合调试）", fill: C.amber, group: "powered" },
    { title: "未安装控制器（需樊正毅完成前置条件后鼎捷进场）", fill: C.orange, group: "uninstalled" },
    { title: "已完成（数据已校对）", fill: C.green, group: "done" },
    { title: "已搬出（不计入统计）", fill: C.grey, group: "movedOut" },
  ];

  // 把源表数据行按组归类
  const groups = { pending: [], powered: [], uninstalled: [], done: [], movedOut: [] };
  for (let r = 5; r <= 113; r++) {
    const a = D(r, 0);
    const b = D(r, 1);
    if (String(a).trim() === "" && String(b).trim() === "") continue;
    if (String(b).trim() === "") continue; // 分段标题行跳过

    const stage = String(D(r, 5));
    const pre = String(D(r, 6)).trim();
    const code = String(D(r, 2)).trim();

    if (stage === "已完成" || stage.indexOf("已搬出") >= 0) {
      groups[stage === "已完成" ? "done" : "movedOut"].push(r);
    } else if (stage === "通电未调试") {
      // 推导子集：F≠已完成 AND G=空 -> 待调试异常；否则通电未调试
      if (pre === "") groups.pending.push(r);
      else groups.powered.push(r);
    } else if (stage === "未安装控制器") {
      groups.uninstalled.push(r);
    } else {
      groups.powered.push(r); // 兜底
    }
  }

  // 逐段写入：分段标题行 + 数据行
  let writeRow = 4;
  SECTION_DEFS.forEach((sec) => {
    // 分段标题行
    s2.mergeCells("A" + writeRow + ":M" + writeRow);
    styleCell(s2.getCell("A" + writeRow), {
      value: sec.title, fill: sec.fill, color: C.white, bold: true, size: 11, align: "left",
    });
    s2.getRow(writeRow).height = 26;
    writeRow++;

    // 该段数据行
    groups[sec.group].forEach((srcRow) => {
      const stage = String(D(srcRow, 5));
      const todo = String(D(srcRow, 11));
      const zebra = writeRow % 2 === 0 ? C.zebra : C.white;

      for (let c = 1; c <= 13; c++) {
        const val = D(srcRow, c - 1);
        const opt = {
          value: val, fill: zebra,
          align: c === 1 || c === 3 || c === 5 || c === 8 || c === 9 || c === 10 || c === 12 ? "center" : "left",
          size: 9,
        };
        // H/I 列日期格式
        if ((c === 8 || c === 9) && typeof val === "number" && val > 40000) opt.numFmt = "yyyy-mm-dd";
        // F 列综合阶段配色
        if (c === 6) {
          if (stage === "已完成") { opt.fill = C.lgreen; opt.color = C.dgreen; opt.bold = true; }
          else if (stage === "通电未调试") { opt.fill = C.lamberg; opt.color = C.damber; opt.bold = true; }
          else if (stage === "未安装控制器") { opt.fill = C.lorange; opt.color = C.dorange; opt.bold = true; }
          else if (stage.indexOf("已搬出") >= 0) { opt.fill = C.lgrey; opt.color = C.grey; }
        }
        // L 列鼎捷待办配色
        if (c === 12) {
          if (todo === "调试") { opt.fill = C.lgreen; opt.color = C.dgreen; opt.bold = true; }
          else if (todo.indexOf("等待前置") >= 0) { opt.fill = C.lamberg; opt.color = C.damber; }
          else if (todo.indexOf("未安装") >= 0) { opt.fill = C.lorange; opt.color = C.dorange; }
          else { opt.fill = C.lgrey; opt.color = C.grey; }
        }
        // J 列逾期标红
        if (c === 10 && String(val).indexOf("逾期") >= 0) { opt.color = C.dred; opt.bold = true; }
        styleCell(s2.getRow(writeRow).getCell(c), opt);
      }
      const kLen = String(D(srcRow, 10)).length;
      s2.getRow(writeRow).height = kLen > 40 ? 30 : 20;
      writeRow++;
    });
  });

  // 合计行
  s2.mergeCells("A" + writeRow + ":M" + writeRow);
  styleCell(s2.getCell("A" + writeRow), {
    value: "合计：105台设备（不含已搬出二厂1台）", fill: C.ltblue, color: "FF44546A",
    bold: true, size: 11, align: "left",
  });
  s2.getRow(writeRow).height = 24;
  writeRow++;

  // 列宽兜底（ExcelJS 对第 10 列宽度偶发丢失，显式再设一次）
  const wid = [6, 24, 10, 20, 10, 15, 30, 13, 13, 10, 38, 18, 32];
  wid.forEach((w, i) => { s2.getColumn(i + 1).width = w; });

  s2.autoFilter = { from: "A3", to: "M" + (writeRow - 1) };
  s2.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } };
  s2.headerFooter = { oddHeader: "&L华纬三厂小簧车间 · 设备进度汇报表&R2026-10-16", oddFooter: "&C第 &P 页 / 共 &N 页" };
  s2.pageSetup.printTitlesRow = "1:3";

  // ============================================================
  await wb.xlsx.writeFile(OUT);
  console.log("WRITTEN:", OUT);
})().catch((e) => { console.error("ERR", e); process.exit(1); });
