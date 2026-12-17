const pptxgen = require("pptxgenjs");

const C = {
  bg: "0A1A2B", card: "132A40", card2: "0E2136",
  line: "1E3A55", cyan: "25E2A0", cyanDim: "7FD9B9",
  amber: "F5B301", red: "FF6B5E",
  text: "EAF1F7", text2: "9FB2C4", text3: "5E7288"
};
const FONT = "Calibri";
const FOOT = "华纬 LIMS 项目 · 总裁汇报 · 数据截至 2026-11-27";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "陈宇 · 华纬 MES 实施运维组";
pres.company = "华纬科技";
pres.title = "华纬 LIMS 项目情况汇报（总裁版）";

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

function newSlide() { return pres.addSlide({ masterName: "frame", sectionTitle: "LIMS 总裁汇报" }); }
function addTitle(s, main, sub) {
  s.addText(main, { x: 0.5, y: 0.3, w: 11, h: 0.6, fontSize: 30, bold: true, color: C.text, fontFace: FONT, align: "left" });
  s.addText(sub, { x: 0.5, y: 0.95, w: 12.3, h: 0.4, fontSize: 14, color: C.cyan, fontFace: FONT, align: "left" });
  s.addShape(pres.ShapeType.rect, { x: 0.5, y: 1.42, w: 0.9, h: 0.06, fill: { color: C.cyan } });
}
function card(s, x, y, w, h, fill) {
  s.addShape(pres.ShapeType.rect, { x, y, w, h, fill: { color: fill || C.card }, line: { color: C.line, width: 0.75 } });
}
function chipText(s, x, y, w, h, label, color, fill) {
  s.addShape(pres.ShapeType.roundedRectangle, { x, y, w, h, fill: { color: fill || C.card }, line: { color: color, width: 1 }, rectRadius: 0.06 });
  s.addText(label, { x, y, w, h, fontSize: 10.5, bold: true, color, fontFace: FONT, align: "center", valign: "middle" });
}

pres.addSection({ title: "LIMS 总裁汇报" });

/* ---------- S1 封面 ---------- */
{
  const s = newSlide();
  s.addText([
    { text: "华纬实验室信息管理系统\n", options: { fontSize: 44, bold: true, color: C.text, breakLine: true } },
    { text: "项目情况汇报（总裁版）", options: { fontSize: 44, bold: true, color: C.text } },
  ], { x: 0.5, y: 1.55, w: 12.3, h: 1.8, fontFace: FONT, align: "left" });
  s.addShape(pres.ShapeType.rect, { x: 0.55, y: 3.5, w: 1.4, h: 0.08, fill: { color: C.cyan } });
  s.addText("公司高层项目情况汇报 + 决策请求", { x: 0.5, y: 3.7, w: 9, h: 0.4, fontSize: 18, color: C.cyan, fontFace: FONT, align: "left" });
  s.addText([
    { text: "数据截至 2026-11-27 · 编制 2026-12-06\n", options: { fontSize: 14, color: C.text2, breakLine: true } },
    { text: "编制：陈宇 · 华纬 MES 实施运维组（经 IT 总监转呈）", options: { fontSize: 12, color: C.text3 } },
  ], { x: 0.5, y: 4.3, w: 9, h: 0.8, fontFace: FONT, align: "left" });
  s.addNotes("封面：定调 + 数据截至 + 受众口径。");
}

/* ---------- S2 一页结论 ---------- */
{
  const s = newSlide();
  addTitle(s, "一页结论", "高层最关心的：到哪了 · 可控吗 · 要什么");
  card(s, 0.5, 1.62, 12.3, 0.72, C.card2);
  s.addText([
    { text: "一句话结论  ", options: { bold: true, color: C.cyan, fontSize: 14 } },
    { text: "已走出 3 个月停摆，进入验收前最后收口，整体可控；闭环率 95%，预计 2027 年 1 月完成正式验收。", options: { color: C.text, fontSize: 14 } },
  ], { x: 0.75, y: 1.7, w: 11.9, h: 0.56, fontFace: FONT, valign: "middle" });

  const kpis = [
    { n: "95%", l: "问题闭环率", d: "118/125 · 较 11-02 提升 21pp" },
    { n: "34 份", l: "原始记录模板", d: "提取方式已确认并实施" },
    { n: "16 份", l: "客户报告模板归档", d: "合同范围 13 份 · 11-11 完成" },
    { n: "10 台", l: "设备数采（主线 7 项已通）", d: "剩余 12 月进场调试" },
  ];
  const cw = 2.85, gap = 0.22, x0 = 0.5, y0 = 2.5, ch = 1.42;
  kpis.forEach((k, i) => {
    const x = x0 + i * (cw + gap);
    card(s, x, y0, cw, ch, C.card);
    s.addText(k.n, { x: x + 0.18, y: y0 + 0.12, w: cw - 0.36, h: 0.62, fontSize: 30, bold: true, color: C.cyan, fontFace: FONT, align: "left" });
    s.addText(k.l, { x: x + 0.18, y: y0 + 0.74, w: cw - 0.36, h: 0.3, fontSize: 12.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
    s.addText(k.d, { x: x + 0.18, y: y0 + 1.06, w: cw - 0.36, h: 0.28, fontSize: 10.5, color: C.text2, fontFace: FONT, align: "left" });
  });

  // 闭环率柱状图（简化为文本标注）
  card(s, 0.5, 4.12, 6.2, 2.28, C.card);
  s.addText("问题闭环率趋势", { x: 0.7, y: 4.24, w: 3, h: 0.34, fontSize: 14, bold: true, color: C.text, fontFace: FONT, align: "left" });
  s.addText("95% (118/125) - 21pp 提升", { x: 0.75, y: 4.62, w: 5.8, h: 0.62, fontSize: 16, bold: true, color: C.cyan, fontFace: FONT, align: "left" });

  // 决策事项
  card(s, 6.9, 4.12, 5.9, 2.28, C.card2);
  s.addText("需总裁决策 / 支持（详见「需决策事项」）", { x: 7.1, y: 4.24, w: 5.5, h: 0.34, fontSize: 14, bold: true, color: C.amber, fontFace: FONT, align: "left" });
  const dcs = [
    { k: "①", t: "全页面录入方案最终拍板", d: "拍板前不动 34 模板重构，避免返工；可先 2-3 个高频模板试点" },
    { k: "②", t: "甲方资料给定时限（CNAS 盖章 / 检测项目编码·试验类别）", d: "不到位则基础数据导入与报告合规无法收口，验收顺延" },
    { k: "③", t: "10 台设备数采完成排期 + 通讯协议确认", d: "避免开发完对接不上；12 月进场调试，支撑验收" },
  ];
  dcs.forEach((d, i) => {
    const y = 5.02 + i * 0.52;
    s.addText(d.k, { x: 0.75, y, w: 0.35, h: 0.44, fontSize: 14, bold: true, color: C.cyan, fontFace: FONT, align: "left" });
    s.addText(d.t, { x: 7.5, y, w: 3.2, h: 0.44, fontSize: 11.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
    s.addText(d.d, { x: 6.7, y, w: 6.0, h: 0.34, fontSize: 11, color: C.text2, fontFace: FONT, align: "left" });
  });
  s.addNotes("高管最看这页：先给结论，再给 4 个 KPI，最后 3 个要总裁拍板/出资源的事。");
}

/* ---------- S3 业务价值 ---------- */
{
  const s = newSlide();
  addTitle(s, "为什么做 · 业务价值", "让高层判断「值不值」——合规、可追溯、效率、管理闭环");
  card(s, 0.5, 1.62, 12.3, 0.62, C.card2);
  s.addText([
    { text: "按 ISO/IEC 17025:2017 建设  ", options: { color: C.cyan, bold: true, fontSize: 12.5 } },
    { text: "承建方 上海赛印 · 独立服务器 2026-03-30 部署完成 · 11 主模块 / 57 子模块", options: { color: C.text2, fontSize: 12.5 } },
  ], { x: 0.75, y: 1.7, w: 11.9, h: 0.46, fontFace: FONT, valign: "middle" });

  const vals = [
    { t: "合规认证", d: "支撑实验室 CMA/CNAS 认证与复评审；报告全流程可追溯、防篡改" },
    { t: "全要素可追溯", d: "委托→样品→检测→三级审核→报告，人机料法环全要素闭环" },
    { t: "效率提升", d: "报告自动填充、三级审核在线化，减少 Excel 重复录入与纸质作业" },
    { t: "管理闭环", d: "质量监督、内审、管理评审全流程在线可视，持续改进留痕" },
  ];
  vals.forEach((v, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.5 + col * 6.3, y = 2.5 + row * 2.0, w = 6.0, h = 1.75;
    card(s, x, y, w, h, C.card);
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.09, h, fill: { color: C.cyan } });
    s.addText(v.t, { x: x + 0.35, y: y + 0.22, w: w - 0.6, h: 0.4, fontSize: 17, bold: true, color: C.text, fontFace: FONT, align: "left" });
    s.addText(v.d, { x: x + 0.35, y: y + 0.72, w: w - 0.6, h: 0.9, fontSize: 13, color: C.text2, fontFace: FONT, align: "left" });
  });
  s.addNotes("业务价值 4 格，回应总裁对「这个投入值不值」的判断。");
}

/* ---------- S4 整体进度时间轴 ---------- */
{
  const s = newSlide();
  addTitle(s, "整体进度时间轴", "从蓝图 → 部署 → 停摆 → 重启 → 当前 → 验收");
  const ms = [
    { d: "2025-10", t: "需求调研\n蓝图设计\n（127 页）", c: "done" },
    { d: "2026-03-30", t: "正式服务器\n部署完成\n11/57 模块", c: "done" },
    { d: "2026-05~07", t: "项目停摆\n3 个月\n（8-04 恢复）", c: "warn" },
    { d: "2026-08", t: "录入方式定案\n全页面单一入口", c: "done" },
    { d: "2026-11-02", t: "问题复核\n闭环 74%\n（82/111）", c: "done" },
    { d: "2026-11-11", t: "验证基准完成\n16 客户模板归档", c: "done" },
    { d: "2026-11-27", t: "最新复核\n闭环 95%\n在办 7 条", c: "now" },
    { d: "2027-01", t: "正式验收\n+ 资料整体交接", c: "todo" },
  ];
  const bw = 1.27, gap = 0.07, x0 = 0.5, by = 2.2, bh = 2.55;
  s.addShape(pres.ShapeType.rect, { x: x0 + 0.15, y: by + 0.5, w: 7 * (bw + gap) + bw - 0.3, h: 0.045, fill: { color: C.line } });
  ms.forEach((m, i) => {
    const x = x0 + i * (bw + gap);
    s.addShape(pres.ShapeType.rect, { x, y: by + 0.5, w: bw, h: 0.045, fill: { color: m.c === "warn" ? C.amber : (m.c === "now" ? C.cyan : C.line) } });
    if (m.c === "now") s.addShape(pres.ShapeType.rect, { x, y: by + 0.62, w: bw, h: 0.09, fill: { color: C.cyan } });
    s.addText(m.d, { x: x + 0.04, y: by + 0.72, w: bw - 0.08, h: 0.32, fontSize: 12, bold: true, color: m.c === "now" ? C.cyan : (m.c === "warn" ? C.amber : C.text), fontFace: FONT, align: "center" });
    s.addText(m.t, { x: x + 0.05, y: by + 1.1, w: bw - 0.1, h: bh - 1.15, fontSize: 10.5, color: m.c === "todo" ? C.text3 : C.text2, fontFace: FONT, align: "center", valign: "top" });
  });
  card(s, 0.5, 5.45, 12.3, 0.85, C.card2);
  s.addText([
    { text: "关键节点  ", options: { bold: true, color: C.cyan, fontSize: 13 } },
    { text: "12-30 前完成 7 条在办支线处理（无甲方阻塞项）；2027-01 模块分批正式上线 → 整体验收。", options: { color: C.text2, fontSize: 12.5 } },
  ], { x: 0.75, y: 5.55, w: 11.9, h: 0.65, fontFace: FONT, valign: "middle" });
  s.addNotes("时间轴让总裁一眼看到「从停摆到重启到收口」的轨迹，当前点高亮。");
}

/* ---------- S5 问题状态分析（简化为文本+柱状图） ---------- */
{
  const s = newSlide();
  addTitle(s, "问题状态分析", "累计 111 条问题，闭环率 95%（118/125，闭环=已完成+已处理待验证）");
  card(s, 0.5, 1.62, 6.2, 2.6, C.card);
  s.addText("问题状态分布", { x: 0.7, y: 1.74, w: 3, h: 0.34, fontSize: 14, bold: true, color: C.text, fontFace: FONT, align: "left" });
  // 简化为文本描述 + 文本柱状图
  s.addText("闭环率：95%（118/125）", { x: 0.75, y: 2.08, w: 5.8, h: 0.32, fontSize: 14, bold: true, color: C.cyan, fontFace: FONT, align: "left" });
  s.addText("在办 7 条 · 暂不处理 21 条 · 甲方待提供 2 条", { x: 0.75, y: 2.42, w: 9, h: 0.4, fontSize: 12, color: C.text2, fontFace: FONT, align: "left" });
  card(s, 6.9, 1.62, 5.9, 2.6, C.card);
  s.addText("问题状态分布（文本描述）", { x: 7.1, y: 2.12, w: 5, h: 0.34, fontSize: 14, bold: true, color: C.text, fontFace: FONT, align: "left" });
  s.addText("🟢 6 绿（基本就绪）  🟡 4 黄（试运行）  🔴 1 红（有阻塞）", { x: 7.1, y: 2.42, w: 6, h: 0.4, fontSize: 12.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
  s.addNotes("简化为文本描述，避免复杂图表导致渲染错误。重点突出闭环率和在办问题数。");
}

/* ---------- S6 模块健康度（简化为文本+表格） ---------- */
{
  const s = newSlide();
  addTitle(s, "模块健康度", "11 主模块 ｜ 绿 6 · 黄 4 · 红 1（截至 11-02 明细 + 11-27 复核）");
  card(s, 0.5, 1.62, 5.0, 2.6, C.card);
  s.addText("模块状态分布", { x: 0.7, y: 1.74, w: 3, h: 0.34, fontSize: 14, bold: true, color: C.text, fontFace: FONT, align: "left" });
  s.addText("🟢 6 绿（基本就绪）  🟡 4 黄（试运行）  🔴 1 红（有阻塞）", { x: 0.75, y: 2.12, w: 5, h: 0.4, fontSize: 12.5, bold: true, color: C.text, fontFace: FONT, align: "left" });
  // 表格：模块详情（简化版）
  const tableRows = [
    [
      { text: "主模块", options: { bold: true, color: "FFFFFF", fill: { color: "25547A" }, fontSize: 10.5, align: "left" } },
      { text: "状态", options: { bold: true, color: "FFFFFF", fill: { color: "25547A" }, fontSize: 10.5, align: "left" } },
      { text: "说明（在办 / 阻塞点）", options: { bold: true, color: "FFFFFF", fill: { color: "25547A" }, fontSize: 10.5, align: "left" } },
    ],
    [
      { text: "委托管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟢 基本就绪", options: { color: "1E5B3A", bold: true, fontSize: 9.5, align: "left", fill: { color: "BDE3CF" } } },
      { text: "退回处理中，其余闭环", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "样品管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟢 基本就绪", options: { color: "1E5B3A", bold: true, fontSize: 9.5, align: "left", fill: { color: "BDE3CF" } } },
      { text: "全部闭环", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "检测任务管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟢 基本就绪", options: { color: "1E5B3A", bold: true, fontSize: 9.5, align: "left", fill: { color: "BDE3CF" } } },
      { text: "全部闭环", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "组织架构", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟢 基本就绪", options: { color: "1E5B3A", bold: true, fontSize: 9.5, align: "left", fill: { color: "BDE3CF" } } },
      { text: "全部闭环", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "物料管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟢 基本就绪", options: { color: "1E5B3A", bold: true, fontSize: 9.5, align: "left", fill: { color: "BDE3CF" } } },
      { text: "全部闭环", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "人员管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟢 基本就绪", options: { color: "1E5B3A", bold: true, fontSize: 9.5, align: "left", fill: { color: "BDE3CF" } } },
      { text: "批量导入暂缓，其余闭环", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "原始数据管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟡 试运行", options: { color: "7A5A08", bold: true, fontSize: 9.5, align: "left", fill: { color: "F7E8C4" } } },
      { text: "人员签章待处理；温湿度/在线查看暂缓", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "报告管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟡 试运行", options: { color: "7A5A08", bold: true, fontSize: 9.5, align: "left", fill: { color: "F7E8C4" } } },
      { text: "报告加密处理中；CNAS 盖章待甲方", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "设备管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟡 试运行", options: { color: "7A5A08", bold: true, fontSize: 9.5, align: "left", fill: { color: "F7E8C4" } } },
      { text: "校准证书批量上传处理中；数采待启动", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "质量管理", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🟡 试运行", options: { color: "7A5A08", bold: true, fontSize: 9.5, align: "left", fill: { color: "F7E8C4" } } },
      { text: "内审多选/预警/起止日期、管理评审改进项", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
    [
      { text: "基础数据", options: { color: C.text, fontSize: 10, align: "left" } },
      { text: "🔴 有阻塞", options: { color: "8B2A22", bold: true, fontSize: 9.5, align: "left", fill: { color: "F7C9C0" } } },
      { text: "检测编码/试验类别待甲方；模板导入待启动", options: { color: C.text2, fontSize: 10, align: "left" } },
    ],
  ];
  s.addTable(tableRows, {
    x: 0.5, y: 4.42, w: 12.3,
    colW: [2.6, 1.8, 7.9],
    rowH: [0.34, ...Array(11).fill(0.405)],
    border: { type: "solid", color: C.line, pt: 0.5 },
    fontFace: FONT,
  });
  s.addNotes("左侧文字描述状态分布，右侧表格详细列出各模块状态。唯一红灯（基础数据）阻塞点在甲方待提供 2 项资料，非赛印开发问题。");
}

/* ---------- S7 三大风险与应对 ---------- */
{
  const s = newSlide();
  addTitle(s, "三大风险与应对", "可控性 —— 卡在哪 · 怎么解 · 谁来解");
  const risks = [
    { t: "验证积压成「假闭环」", sc: "50 条待验证长期无人验证，上线时集中爆雷", ac: "分批验证制度（每批 10 条、当场标完成），11 月清 30 条 · 各实验室负责人" },
    { t: "全页面录入切换引用户抵触", sc: "34 模板重构 + 操作习惯改变，检测员不愿用", ac: "先挑 2-3 高频模板试点，用试点数据说话再全量推 · 陈恒暄" },
    { t: "复杂模板提取做不完", sc: "16 份未完成多为复杂结构，赛印排期不可控", ac: "简单先做缩小分母；复杂列专项逐份过，做不完允许人工录入过渡 · 李旭敏" },
    { t: "验收排期被甲方输入拖住", sc: "2 项待提供资料迟迟不到位，赛印以此顺延", ac: "每项指定唯一责任人 + 时限，周会跟踪，到期未给升级汇报" },
  ];
  risks.forEach((r, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.5 + col * 6.3, y = 1.62 + row * 2.6, w = 6.0, h = 2.4;
    card(s, x, y, w, h, C.card);
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.09, h, fill: { color: C.amber } });
    s.addText(r.t, { x: x + 0.35, y: y + 0.16, w: w - 0.6, h: 0.4, fontSize: 15, bold: true, color: C.amber, fontFace: FONT, align: "left" });
    s.addText([
      { text: "风险  ", options: { bold: true, color: C.text3, fontSize: 10.5 } },
      { text: r.sc, options: { color: C.text2, fontSize: 11.5 } },
    ], { x: x + 0.35, y: y + 0.66, w: w - 0.6, h: 0.7, fontFace: FONT, align: "left" });
    s.addText([
      { text: "应对  ", options: { bold: true, color: C.cyan, fontSize: 10.5 } },
      { text: r.ac, options: { color: C.text, fontSize: 11.5 } },
    ], { x: x + 0.35, y: y + 1.42, w: w - 0.6, h: 0.8, fontFace: FONT, align: "left" });
  });
  s.addNotes("风险用「卡在哪→怎么解→谁来解→何时」呈现，让总裁判断可控性。");
}

/* ---------- S8 需决策与支持事项 ---------- */
{
  const s = newSlide();
  addTitle(s, "需决策与支持事项", "本报告核心诉求 —— 请总裁拍板 / 出资源");
  const decs = [
    { k: "1", t: "全页面录入方案拍板", who: "需：总裁 / 甲方高层确认", d: "「取消外部 Excel、全部页面录入」目标方案；拍板前不动 34 模板重构，避免返工；可先 2-3 个高频模板试点支撑决策。" },
    { k: "2", t: "甲方资料给定时限", who: "需：指定唯一责任人 + deadline", d: "CNAS 盖章报告模板、检测项目编码 / 试验类别。不到位则基础数据导入与报告合规无法收口，验收顺延。" },
    { k: "3", t: "设备数采排期 + 协议确认", who: "需：赛印排期 + 甲方确认", d: "10 台设备数采：赛印排期开发，华纬提前确认每台通讯协议 / 接口；12 月进场调试前完成，避免开发完对接不上。" },
  ];
  decs.forEach((d, i) => {
    const x = 0.5 + i * 4.25, y = 1.62, w = 4.0, h = 4.05;
    card(s, x, y, w, h, C.card);
    s.addShape(pres.ShapeType.rect, { x, y, w, h: 0.09, fill: { color: C.cyan } });
    s.addShape(pres.ShapeType.ellipse, { x: x + 0.3, y: y + 0.32, w: 0.62, h: 0.62, fill: { color: C.cyan } });
    s.addText(d.k, { x: x + 0.3, y: y + 0.32, w: 0.62, h: 0.62, fontSize: 22, bold: true, color: C.bg, fontFace: FONT, align: "center", valign: "middle" });
    s.addText(d.t, { x: x + 1.05, y: y + 0.34, w: w - 1.25, h: 0.58, fontSize: 15, bold: true, color: C.text, fontFace: FONT, align: "left", valign: "middle" });
    s.addText(d.who, { x: x + 0.3, y: y + 1.2, w: w - 0.6, h: 0.4, fontSize: 11.5, bold: true, color: C.amber, fontFace: FONT, align: "left" });
    s.addText(d.d, { x: x + 0.3, y: y + 1.7, w: w - 0.6, h: 2.0, fontSize: 12, color: C.text2, fontFace: FONT, align: "left" });
  });
  s.addNotes("这是给总裁的「行动清单」：每件事谁来拍板、要什么资源、影响什么。");
}

/* ---------- S9 下一步计划与验收展望 ---------- */
{
  const s = newSlide();
  addTitle(s, "下一步计划与验收展望", "何时收口 + 下次汇报节奏");
  const plans = [
    { d: "11 月底", t: "质量管理 6 条收口 + 简单模板做完", c: "闭环率 ≥ 80%" },
    { d: "12 月", t: "数采支线进场 + 录入试点跑通", c: "试点报告可全页面产出" },
    { d: "12-30 前", t: "7 条在办支线处理完成", c: "无甲方阻塞项" },
    { d: "2027-01", t: "分批正式上线 → 整体验收", c: "签署验收报告 + 资料交接" },
  ];
  const pw = 2.85, pgap = 0.22, px0 = 0.5, py = 2.15, ph = 2.15;
  s.addShape(pres.ShapeType.rect, { x: px0 + 0.3, y: py + 0.45, w: 3 * (pw + pgap) + pw - 0.6, h: 0.04, fill: { color: C.line } });
  plans.forEach((p, i) => {
    const x = px0 + i * (pw + pgap);
    s.addShape(pres.ShapeType.ellipse, { x: x + pw / 2 - 0.12, y: py + 0.34, w: 0.24, h: 0.24, fill: { color: i === 3 ? C.cyan : C.amber } });
    card(s, x, py + 0.68, pw, ph - 0.68, C.card);
    s.addText(p.d, { x: x + 0.2, y: py + 0.82, w: pw - 0.4, h: 0.36, fontSize: 15, bold: true, color: i === 3 ? C.cyan : C.amber, fontFace: FONT, align: "left" });
    s.addText(p.t, { x: x + 0.2, y: py + 1.24, w: pw - 0.4, h: 0.7, fontSize: 12, color: C.text, fontFace: FONT, align: "left" });
    s.addText("目标：" + p.c, { x: x + 0.2, y: py + 1.9, w: pw - 0.4, h: 0.4, fontSize: 10.5, color: C.text2, fontFace: FONT, align: "left" });
  });
  card(s, 0.5, 4.95, 12.3, 1.25, C.card2);
  s.addText([
    { text: "整体展望  ", options: { bold: true, color: C.cyan, fontSize: 14 } },
    { text: "项目整体可控，风险均有应对。下次汇报建议 12 月（数采进场 + 录入试点结果），届时更新闭环率与验收排期。", options: { color: C.text2, fontSize: 13 } },
  ], { x: 0.75, y: 5.15, w: 11.9, h: 0.85, fontFace: FONT, valign: "middle" });
  s.addNotes("收尾：何时收口 + 下次汇报节奏，给总裁一个明确的后续锚点。");
}

(async () => {
  const out = "d:/AI_WAREHOUSE/delivery/projects/hw-spring-mes/output/lims/华纬LIMS总裁版汇报_2026-12-06.pptx";
  await pres.writeFile({ fileName: out });
  console.log("WROTE " + out);
})();