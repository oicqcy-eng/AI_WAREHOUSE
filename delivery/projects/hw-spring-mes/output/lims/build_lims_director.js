const pptxgen = require("pptxgenjs");

const C = {
  bg: "0A1A2B", card: "132A40", card2: "0E2136",
  line: "1E3A55", cyan: "25E2A0", amber: "F5B301", red: "FF6B5E",
  text: "EAF1F7", text2: "9FB2C4", text3: "5E7288"
};
const FONT = "Calibri";
const FOOT = "华纬 LIMS 项目 · 总监汇报 · 数据截至 2026-12-07";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "陈宇 · 华纬 MES 实施运维组";
pres.company = "华纬科技";
pres.title = "华纬 LIMS 项目情况汇报（总监版）";

const FRAME = pres.defineSlideMaster({
  name: "frame",
  title: "华纬 LIMS 项目",
  margin: [0.5, 0.4, 0.5, 0.5],
  objects: [
    { text: { text: FOOT, options: { x: 0.5, y: 7.1, w: 9, h: 0.3, fontSize: 9, color: C.text3, fontFace: FONT, align: "left" } } },
    { text: { text: "7.5″ × 4.69″", options: { x: 11.9, y: 7.1, w: 0.9, h: 0.3, fontSize: 9, color: C.text3, fontFace: FONT, align: "right" } } },
  ],
  slideNumber: { x: 12.75, y: 7.1, w: 0.5, h: 0.3, fontSize: 10, color: C.cyan, fontFace: FONT },
});

function newSlide() { return pres.addSlide({ masterName: "frame", sectionTitle: "LIMS 总监汇报" }); }
function addTitle(s, main, sub) {
  s.addText(main, { x: 0.5, y: 0.3, w: 11, h: 0.6, fontSize: 30, bold: true, color: C.text, fontFace: FONT, align: "left" });
  s.addText(sub, { x: 0.5, y: 0.95, w: 12.3, h: 0.4, fontSize: 14, color: C.cyan, fontFace: FONT, align: "left" });
  s.addShape(pres.ShapeType.rect, { x: 0.5, y: 1.42, w: 0.9, h: 0.06, fill: { color: C.cyan } });
}
function card(s, x, y, w, h, fill) {
  s.addShape(pres.ShapeType.rect, { x, y, w, h, fill: { color: fill || C.card }, line: { color: C.line, width: 0.75 } });
}

pres.addSection({ title: "LIMS 总监汇报" });

/* ---------- S1 封面 ---------- */
{
  const s = newSlide();
  s.addText([
    { text: "华纬实验室信息管理系统\n", options: { fontSize: 40, bold: true, color: C.text, breakLine: true } },
    { text: "项目情况汇报（总监版）", options: { fontSize: 40, bold: true, color: C.text } },
  ], { x: 0.5, y: 1.6, w: 12.3, h: 1.8, fontFace: FONT, align: "left" });
  s.addShape(pres.ShapeType.rect, { x: 0.55, y: 3.55, w: 1.4, h: 0.08, fill: { color: C.cyan } });
  s.addText("资料汇总 · 整体计划与关键任务 · 风险项与措施", { x: 0.5, y: 3.75, w: 9, h: 0.4, fontSize: 17, color: C.cyan, fontFace: FONT, align: "left" });
  s.addText([
    { text: "数据截至 2026-12-07 · 编制 2026-12-07\n", options: { fontSize: 13, color: C.text2, breakLine: true } },
    { text: "编制：陈宇 · 华纬 MES 实施运维组（经 IT 总监转呈）", options: { fontSize: 11, color: C.text3 } },
  ], { x: 0.5, y: 4.35, w: 9, h: 0.8, fontFace: FONT, align: "left" });
  s.addNotes("封面：定调，说明汇报覆盖三方面：资料汇总、计划与关键任务、风险与措施。");
}

/* ---------- S2 一页结论 ---------- */
{
  const s = newSlide();
  addTitle(s, "一页结论", "总体进展可控，闭环率已达 95%，核心是验收前收口");
  card(s, 0.5, 1.62, 12.3, 0.72, C.card2);
  s.addText([
    { text: "一句话结论  ", options: { bold: true, color: C.cyan, fontSize: 14 } },
    { text: "已走出停摆，进入验收前最后收口，整体可控；闭环率 95%（118/125），预计 2027 年 1 月完成正式验收。", options: { color: C.text, fontSize: 14 } },
  ], { x: 0.75, y: 1.7, w: 11.9, h: 0.56, fontFace: FONT, valign: "middle" });

  const kpis = [
    { n: "95%", l: "闭环率", d: "118/125，较 11-02 提升 21pp" },
    { n: "34 份", l: "原始记录模板", d: "提取方式已确认并实施" },
    { n: "13 份", l: "客户报告模板", d: "合同范围 13 份，已全部完成" },
    { n: "10 台", l: "设备数采", d: "主线 7 项已通，剩余 12 月进场调试" },
  ];
  const cw = 2.85, gap = 0.22, x0 = 0.5, y0 = 2.5, ch = 1.42;
  kpis.forEach((k, i) => {
    const x = x0 + i * (cw + gap);
    card(s, x, y0, cw, ch, C.card);
    s.addText(k.n, { x: x + 0.18, y: y0 + 0.12, w: cw - 0.36, h: 0.62, fontSize: 30, bold: true, color: C.cyan, fontFace: FONT, align: "left" });
    s.addText(k.l, { x: x + 0.18, y: y0 + 0.74, w: cw - 0.36, h: 0.3, fontSize: 12.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
    s.addText(k.d, { x: x + 0.18, y: y0 + 1.06, w: cw - 0.36, h: 0.28, fontSize: 10.5, color: C.text2, fontFace: FONT, align: "left" });
  });

  card(s, 0.5, 4.12, 12.3, 2.28, C.card2);
  s.addText("需总裁/甲方高层决策支持（详见「决策事项」）", { x: 0.75, y: 4.24, w: 10, h: 0.34, fontSize: 14, bold: true, color: C.amber, fontFace: FONT, align: "left" });
  const dcs = [
    { k: "①", t: "全页面录入方案最终拍板", d: "拍板前不动 34 模板重构，避免返工" },
    { k: "②", t: "甲方资料给定时限（CNAS 盖章 / 检测项目编码·试验类别）", d: "不到位则基础数据导入与报告合规无法收口，验收顺延" },
    { k: "③", t: "10 台设备数采完成排期 + 通讯协议确认", d: "避免开发完对接不上，支撑验收" },
  ];
  dcs.forEach((d, i) => {
    const y = 4.72 + i * 0.52;
    s.addText(d.k, { x: 0.75, y, w: 0.35, h: 0.44, fontSize: 14, bold: true, color: C.cyan, fontFace: FONT, align: "left" });
    s.addText(d.t, { x: 7.5, y, w: 3.6, h: 0.44, fontSize: 11.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
    s.addText(d.d, { x: 6.7, y, w: 6.0, h: 0.34, fontSize: 11, color: C.text2, fontFace: FONT, align: "left" });
  });
  s.addNotes("给总监的高层摘要：结论、4 个核心数字、3 个决策支持事项。");
}

/* ---------- S3 整体计划时间轴 ---------- */
{
  const s = newSlide();
  addTitle(s, "整体计划时间轴", "关键节点与收口目标");
  const ms = [
    { d: "2026-03-30", t: "正式服务器部署完成（11/57 模块）", c: "done" },
    { d: "2026-08", t: "录入方式定案（全页面单一入口）", c: "done" },
    { d: "2026-11-02", t: "问题复核，闭环 74%（82/111）", c: "done" },
    { d: "2026-11-11", t: "验证基准完成，16 客户模板归档", c: "done" },
    { d: "2026-11-27", t: "最新复核，闭环 95%，在办 7 条", c: "now" },
    { d: "2026-12-30", t: "完成 7 条在办支线处理，无甲方阻塞项", c: "doing" },
    { d: "2027-01", t: "模块分批正式上线 → 整体验收 + 资料交接", c: "todo" },
  ];
  const bw = 1.43, gap = 0.14, x0 = 0.5, by = 1.95, bh = 2.05;
  s.addShape(pres.ShapeType.rect, { x: x0 + 0.15, y: by + 0.45, w: 6 * (bw + gap) + bw - 0.3, h: 0.045, fill: { color: C.line } });
  ms.forEach((m, i) => {
    const x = x0 + i * (bw + gap);
    s.addShape(pres.ShapeType.rect, { x, y: by + 0.45, w: bw, h: 0.045, fill: { color: m.c === "doing" ? C.cyan : C.line } });
    const fill = m.c === "now" ? C.card2 : (m.c === "doing" ? C.card2 : C.card);
    card(s, x, by + 0.58, bw, bh - 0.58, fill);
    if (m.c === "now" || m.c === "doing") s.addShape(pres.ShapeType.rect, { x, y: by + 0.58, w: bw, h: 0.09, fill: { color: C.cyan } });
    s.addText(m.d, { x: x + 0.04, y: by + 0.7, w: bw - 0.08, h: 0.32, fontSize: 12, bold: true, color: m.c === "now" ? C.cyan : (m.c === "doing" ? C.cyan : C.text), fontFace: FONT, align: "center" });
    s.addText(m.t, { x: x + 0.05, y: by + 1.08, w: bw - 0.1, h: bh - 1.12, fontSize: 10.5, color: C.text2, fontFace: FONT, align: "center", valign: "top" });
  });
  card(s, 0.5, 4.65, 12.3, 0.9, C.card2);
  s.addText([
    { text: "收口标准  ", options: { bold: true, color: C.cyan, fontSize: 13 } },
    { text: "12-30 前完成 7 条在办支线（无甲方阻塞项）；2027-01 完成整体验收。", options: { color: C.text2, fontSize: 12.5 } },
  ], { x: 0.75, y: 4.75, w: 11.9, h: 0.7, fontFace: FONT, valign: "middle" });
  s.addNotes("时间轴聚焦关键节点，用高亮标注当前（11-27）与进行中（12-30）。");
}

/* ---------- S4 进行中的事 ---------- */
{
  const s = newSlide();
  addTitle(s, "目前进行中的事", "需要持续跟进的关键任务");
  const doing = [
    { t: "复杂模板提取", d: "16 份原始记录模板中，复杂结构（多子样/附页/非金属夹杂）列专项逐份过", owner: "李旭敏" },
    { t: "设备数采", d: "10 台设备，主线 7 项已通；剩余 12 月进场调试，需提前确认通讯协议/接口", owner: "李旭敏" },
    { t: "全页面录入方案", d: "取消外部 Excel、全部页面录入，待甲方高层拍板；拍板前不动 34 模板重构", owner: "陈恒暄" },
    { t: "基础数据导入", d: "检测编码/试验类别待甲方提供，模板导入待启动", owner: "李旭敏 / 王燕春" },
  ];
  const colw = 3.95, rowh = 0.92, x0 = 0.5, y0 = 1.7, gapx = 0.15, gapy = 0.18;
  doing.forEach((d, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = x0 + col * (colw + gapx), y = y0 + row * (rowh + gapy);
    card(s, x, y, colw, rowh, C.card);
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.08, h: rowh, fill: { color: C.cyan } });
    s.addText(d.t, { x: x + 0.3, y: y + 0.14, w: colw - 0.6, h: 0.34, fontSize: 13.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
    s.addText(d.d, { x: x + 0.3, y: y + 0.5, w: colw - 0.6, h: 0.36, fontSize: 10.5, color: C.text2, fontFace: FONT, align: "left", valign: "top" });
    s.addText("责任：" + d.owner, { x: x + 0.3, y: y + 0.5 + 0.18, w: colw - 0.6, h: 0.24, fontSize: 9.5, color: C.cyan, fontFace: FONT, align: "left" });
  });
  s.addNotes("明确“目前进行中的事”，每项带任务描述与责任人，供总监跟踪。");
}

/* ---------- S5 风险项与措施 ---------- */
{
  const s = newSlide();
  addTitle(s, "风险项与措施", "可控性 —— 风险点 + 应对方案");
  const risks = [
    { t: "全页面录入切换引用户抵触", sc: "34 模板重构 + 操作习惯改变，检测员不愿用", ac: "先挑 2-3 高频模板试点，用试点数据说话再全量推" },
    { t: "复杂模板提取做不完", sc: "16 份未完成多为复杂结构，赛印排期不可控", ac: "简单先做缩小分母；复杂列专项逐份过，做不完允许人工录入过渡" },
    { t: "验收排期被甲方输入拖住", sc: "2 项待提供资料迟迟不到位，赛印以此顺延", ac: "每项指定唯一责任人 + 时限，周会跟踪，到期未给升级汇报" },
  ];
  const colw = 6.0, rowh = 1.16, x0 = 0.5, y0 = 1.7, gapx = 0.3, gapy = 0.16;
  risks.forEach((r, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = x0 + col * (colw + gapx), y = y0 + row * (rowh + gapy);
    card(s, x, y, colw, rowh, C.card);
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.09, h: rowh, fill: { color: C.amber } });
    s.addText(r.t, { x: x + 0.35, y: y + 0.14, w: colw - 0.7, h: 0.36, fontSize: 13.5, bold: true, color: C.amber, fontFace: FONT, align: "left" });
    s.addText([
      { text: "风险：", options: { bold: true, color: C.text3, fontSize: 10 } },
      { text: r.sc, options: { color: C.text2, fontSize: 10.5 } },
    ], { x: x + 0.35, y: y + 0.54, w: colw - 0.7, h: 0.3, fontFace: FONT, align: "left" });
    s.addText([
      { text: "措施：", options: { bold: true, color: C.cyan, fontSize: 10 } },
      { text: r.ac, options: { color: C.text, fontSize: 10.5 } },
    ], { x: x + 0.35, y: y + 0.88, w: colw - 0.7, h: 0.24, fontFace: FONT, align: "left" });
  });
  s.addNotes("风险项与应对措施一一对应，让总监看到可控性。");
}

/* ---------- S6 决策事项 ---------- */
{
  const s = newSlide();
  addTitle(s, "决策事项（需总裁/甲方支持）", "核心诉求：拍板 + 资料给定时限");
  const decs = [
    { k: "1", t: "全页面录入方案最终拍板", who: "需：总裁 / 甲方高层确认", d: "「取消外部 Excel、全部页面录入」目标方案；拍板前不动 34 模板重构，避免返工；可先 2-3 个高频模板试点支撑决策。" },
    { k: "2", t: "甲方资料给定时限", who: "需：指定唯一责任人 + deadline", d: "CNAS 盖章报告模板、检测项目编码 / 试验类别。不到位则基础数据导入与报告合规无法收口，验收顺延。" },
    { k: "3", t: "设备数采排期 + 通讯协议确认", who: "需：赛印排期 + 甲方确认", d: "10 台设备数采：赛印排期开发，华纬提前确认每台通讯协议 / 接口；12 月进场调试前完成，避免开发完对接不上。" },
  ];
  const cw = 3.95, gapx = 0.15, x0 = 0.5, y0 = 1.7, ch = 4.0;
  decs.forEach((d, i) => {
    const x = x0 + i * (cw + gapx);
    card(s, x, y0, cw, ch, C.card);
    s.addShape(pres.ShapeType.rect, { x, y: y0, w: cw, h: 0.09, fill: { color: C.cyan } });
    s.addShape(pres.ShapeType.ellipse, { x: x + 0.3, y: y0 + 0.32, w: 0.62, h: 0.62, fill: { color: C.cyan } });
    s.addText(d.k, { x: x + 0.3, y: y0 + 0.32, w: 0.62, h: 0.62, fontSize: 22, bold: true, color: C.bg, fontFace: FONT, align: "center", valign: "middle" });
    s.addText(d.t, { x: x + 1.05, y: y0 + 0.34, w: cw - 1.25, h: 0.58, fontSize: 15, bold: true, color: C.text, fontFace: FONT, align: "left", valign: "middle" });
    s.addText(d.who, { x: x + 0.3, y: y0 + 1.2, w: cw - 0.6, h: 0.4, fontSize: 11.5, bold: true, color: C.amber, fontFace: FONT, align: "left" });
    s.addText(d.d, { x: x + 0.3, y: y0 + 1.72, w: cw - 0.6, h: 2.0, fontSize: 12, color: C.text2, fontFace: FONT, align: "left" });
  });
  s.addNotes("给总监汇报的决策请求，每件事明确谁来拍板、需要什么支持、影响什么。");
}

/* ---------- S7 下一步计划 ---------- */
{
  const s = newSlide();
  addTitle(s, "下一步计划与验收展望", "何时收口 + 下次汇报节奏");
  const plans = [
    { d: "11 月底", t: "质量管理 6 条收口 + 简单模板做完", c: "闭环率 ≥ 80%" },
    { d: "12 月", t: "数采支线进场 + 录入试点跑通", c: "试点报告可全页面产出" },
    { d: "12-30 前", t: "7 条在办支线处理完成", c: "无甲方阻塞项" },
    { d: "2027-01", t: "分批正式上线 → 整体验收", c: "签署验收报告 + 资料交接" },
  ];
  const pw = 2.85, pgap = 0.22, px0 = 0.5, py = 1.95, ph = 1.9;
  s.addShape(pres.ShapeType.rect, { x: px0 + 0.3, y: py + 0.4, w: 3 * (pw + pgap) + pw - 0.6, h: 0.04, fill: { color: C.line } });
  plans.forEach((p, i) => {
    const x = px0 + i * (pw + pgap);
    s.addShape(pres.ShapeType.ellipse, { x: x + pw / 2 - 0.12, y: py + 0.3, w: 0.24, h: 0.24, fill: { color: i === 3 ? C.cyan : C.amber } });
    card(s, x, py + 0.6, pw, ph - 0.6, C.card);
    s.addText(p.d, { x: x + 0.2, y: py + 0.74, w: pw - 0.4, h: 0.36, fontSize: 15, bold: true, color: i === 3 ? C.cyan : C.amber, fontFace: FONT, align: "left" });
    s.addText(p.t, { x: x + 0.2, y: py + 1.16, w: pw - 0.4, h: 0.55, fontSize: 12, color: C.text, fontFace: FONT, align: "left" });
    s.addText("目标：" + p.c, { x: x + 0.2, y: py + 1.76, w: pw - 0.4, h: 0.34, fontSize: 10.5, color: C.text2, fontFace: FONT, align: "left" });
  });
  card(s, 0.5, 4.5, 12.3, 0.95, C.card2);
  s.addText([
    { text: "整体展望  ", options: { bold: true, color: C.cyan, fontSize: 13 } },
    { text: "项目整体可控，风险均有应对。下次汇报建议 12 月（数采进场 + 录入试点结果），届时更新闭环率与验收排期。", options: { color: C.text2, fontSize: 12.5 } },
  ], { x: 0.75, y: 4.6, w: 11.9, h: 0.75, fontFace: FONT, valign: "middle" });
  s.addNotes("收尾：何时收口 + 下次汇报节奏，给总监一个明确的后续锚点。");
}

(async () => {
  const out = "d:/AI_WAREHOUSE/delivery/projects/hw-spring-mes/output/lims/华纬LIMS总监版汇报_2026-12-07.pptx";
  await pres.writeFile({ fileName: out });
  console.log("WROTE " + out);
})();
