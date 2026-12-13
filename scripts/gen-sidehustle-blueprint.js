/*
 * gen-sidehustle-blueprint.js
 * 生成「制造业质量数据副业 · 蓝图与实施方案」DOCX（紧凑排版，小字号，少页数）
 * 用法：node scripts/gen-sidehustle-blueprint.js [输出路径]
 * 依赖：docx（npm，仓库已装）
 * 设计：内容即数据（SECTIONS 数组），改内容不改渲染函数，便于后续低成本更新。
 */
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, ShadingType, HeadingLevel,
  PageNumber, Header, Footer, LineRuleType, TabStopType, convertInchesToTwip,
} = require('docx');

// ---------- 排版常量 ----------
const FONT = { ascii: '微软雅黑', eastAsia: '微软雅黑', hAnsi: '微软雅黑' };
const INK = '1F2430';        // 正文深墨蓝黑
const SUB = '5B6470';        // 次级灰
const TEAL = '0F6F63';       // 信号青绿（强调/表头）
const AMBER = 'A8620F';      // 警示琥珀
const PALE = 'F2F5F7';       // 表格隔行底色
const HEAD_BG = 'E8EEF0';    // 表头底色
const LINE = 'C9D2D6';       // 细线

const PAGE_W = 11906, PAGE_H = 16838;         // A4
const MARGIN = 1080, MARGIN_TOP = 1000, MARGIN_BOTTOM = 900;
const TABLE_W = PAGE_W - 2 * MARGIN;          // 9746 DXA

const SZ_BODY = 18;   // 9pt
const SZ_SMALL = 16;  // 8pt
const SZ_H1 = 26;     // 13pt
const SZ_H2 = 21;     // 10.5pt
const SZ_TITLE = 36;  // 18pt

// ---------- 基础段落 ----------
function run(text, o = {}) {
  return new TextRun({
    text,
    font: FONT,
    size: o.size || SZ_BODY,
    bold: !!o.bold,
    italics: !!o.italics,
    color: o.color || INK,
  });
}

function para(children, o = {}) {
  const kids = Array.isArray(children) ? children : [run(children, o)];
  return new Paragraph({
    children: kids,
    spacing: {
      before: o.before ?? 0,
      after: o.after ?? 70,
      line: o.line ?? 264,
      lineRule: LineRuleType.AUTO,
    },
    alignment: o.align,
    indent: o.indent,
    keepNext: o.keepNext,
    keepLines: o.keepLines,
    border: o.border,
    numbering: o.numbering,
  });
}

const h1 = (t) => new Paragraph({
  children: [run(t, { size: SZ_H1, bold: true, color: TEAL })],
  spacing: { before: 300, after: 90, line: 264 },
  keepNext: true,
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: TEAL, space: 3 } },
});

const h2 = (t) => new Paragraph({
  children: [run(t, { size: SZ_H2, bold: true, color: INK })],
  spacing: { before: 190, after: 60, line: 264 },
  keepNext: true,
});

const spacer = (h = 60) => new Paragraph({ children: [], spacing: { before: 0, after: h, line: 240 } });

function bullet(children, o = {}) {
  return para(children, {
    numbering: { reference: 'bp-bullet', level: 0 },
    indent: { left: 300, hanging: 160 },
    after: o.after ?? 40,
    line: 252,
  });
}

// ---------- 表格 ----------
function cell(content, o = {}) {
  const items = Array.isArray(content) ? content : [content];
  return new TableCell({
    width: { size: o.w, type: WidthType.DXA },
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    shading: o.bg ? { type: ShadingType.CLEAR, color: 'auto', fill: o.bg } : undefined,
    verticalAlign: 'center',
    children: items.map((t) => new Paragraph({
      children: [run(String(t), { size: o.size || SZ_SMALL, bold: !!o.bold, color: o.color || INK })],
      spacing: { before: 0, after: 20, line: 240 },
      alignment: o.align,
    })),
  });
}

function table(rows, widths, o = {}) {
  const headRow = new TableRow({
    tableHeader: true,
    children: rows[0].map((t, i) => cell(t, { w: widths[i], bold: true, bg: HEAD_BG, color: TEAL, size: o.headSize || SZ_SMALL })),
  });
  const bodyRows = rows.slice(1).map((r, ri) => new TableRow({
    children: r.map((t, i) => cell(t, {
      w: widths[i],
      bg: ri % 2 === 1 ? PALE : undefined,
      bold: o.boldFirstCol && i === 0,
      color: o.colColor && o.colColor[i] ? o.colColor[i] : INK,
    })),
  }));
  const b = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  return new Table({
    width: { size: TABLE_W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [headRow, ...bodyRows],
    borders: { top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b },
  });
}

// 代码/结构示意块（等宽 + 浅底）
function mono(lines) {
  return lines.map((l, i) => new Paragraph({
    children: [new TextRun({ text: l.length ? l : ' ', font: { ascii: 'Consolas', eastAsia: '微软雅黑', hAnsi: 'Consolas' }, size: 15, color: INK })],
    spacing: { before: 0, after: i === lines.length - 1 ? 90 : 0, line: 230 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F6F8F9' },
    indent: { left: 120 },
  }));
}

// ---------- 正文内容 ----------
const SECTIONS = [
  { type: 'title' },
  { type: 'callout' },

  { h1: '一、结论：一句话定位与三项修正', blocks: [
    { t: 'h2', v: '1.1 定位' },
    { t: 'p', v: '不卖模板，卖「有人能把你的数据做成能过审的东西」。模板与内容只做引流与信任凭证，利润来自以我方正方形（口径 + 现场经验）处理对方私有数据的定制交付。' },
    { t: 'p', v: '与上一版方案的差别：上一版把「产线 QC 统计分析表」当作主攻产品并给出 Gumroad 五星评级；本版将其降级为引流品，并把重心移到「口径内容 + 定制交付」。' },
    { t: 'h2', v: '1.2 本版撤回的三项旧结论（含理由，防后续误判）' },
    { t: 'table', head: ['旧结论', '撤回理由'], rows: [
      ['Gumroad 卖模板 ★★★★★，500 单/月 × $4.99 = $2000/月', '该单量与单价是我自建的推算模型，无任何市场证据。属自我说服，不是数据。'],
      ['「产线 QC 统计分析表」作为核心利润产品', '该模板最难的部分（自动 Pareto）已被 Excel 2016+ 内置功能免费取代；通用图表类模板已被 AI 与稻壳儿（表格类模板 ¥5.99）压到地板价。'],
      ['「半天内训」作为独立可卖产品（我上一轮给的 500–3000 元/单）', '价格锚点无证据；企业内训采购看资质证书与机构发票，不看内容好坏。该货架由持证机构占据（公开课 1,300–2,000 元/人/天，黑带 28,800 元）。内训降级为定制交付的附带环节，不单独成品。'],
    ] },
  ] },

  { h1: '二、为什么这条路还成立：买的是什么', blocks: [
    { t: 'p', v: '同一份内容同时免费与付费存在，这不是非理性：免费给的是「信息」，付费买的是下面四样，AI 一样都拿不到。' },
    { t: 'table', head: ['付费买的四样', '为什么 AI 拿不到', '我方能给的证据'], rows: [
      ['他看不见自己的数据', '良率/料号/客户名/供应商价不能贴进对话框；而「定制」的全部价值就发生在这张脏表上', '自研 query-mes.js / trace-mes.js，25 个 SQL 模板，长期处理客户现场脏表'],
      ['口径要跟人吵', '「报废算不算进良率、返工后合格算不算首件合格率、抽检不良怎么折算到批量」——答案在他们厂里，不在任何知识里', '数据口径验证方法.md（证伪式审计/结论带适用条件/GROUP BY 防 DISTINCT 漏算/JOIN 双侧时间过滤）'],
      ['组织统一', 'AI 只能帮到坐在电脑前的那一个人；报表真正的故障是班组长一套、QE 一套、月报一套，审厂被打回', '报工报表 7 节勾选清单、作业流程字典、worklog 契约（必填集/枚举真源/无兜底字段）'],
      ['出错有代价，需要有人负责', '审厂、客诉、8D 回复需要的不只是一个图，而是「口径被质疑时有人能辩护」；会提问 ≠ 会验证', '30 张排障卡、口径甄审复核记录（例：字段从 SQL 的 alias 读、不凭表名猜）'],
    ] },
    { t: 'p', v: '反证也留一条：我自己就是「上了 MES 仍需自建报表」的实例——鼎捷 sMES 标准报表不满足需求，才有那 25 个 SQL 模板。', }
    ,
    { t: 'h2', v: '2.1 判别式：哪类单子 AI 会吃掉，哪类吃不开' },
    { t: 'p', v: '接单前用这张表判，右列才是生意，左列一律不接（接了也只是免费劳动）。' },
    { t: 'table', head: ['AI 会吃掉（不接单）', 'AI 吃不开（这才是产品）'], rows: [
      ['问题能完整写进对话框', '答案依赖对方私有的表/数据'],
      ['错了代价低（自己看看就好）', '错了有代价（审厂 / 客诉 / KPI / 对账）'],
      ['一次性使用', '每月要跑、要复用、要别人也能跑'],
      ['口径无争议（良率 = 良品 / 总数）', '口径要协商（报废 / 返工 / 抽检折算 / 分层窗口）'],
      ['一个人用', '一个部门要统一'],
    ] },
  ] },

  { h1: '三、产品与定价：三层漏斗（不是三个产品）', blocks: [
    { t: 'table', head: ['层', '内容', '作用', '定价'], rows: [
      ['① 口径内容（主战场）', '「良率有 4 种算法，你们厂用的是哪种」「柏拉图里『其他』占 40% 等于白做」「报废数到底算不算进良率」「同一条产线两个班次直通率为什么差 6 个点」', '唯一真护城河：AI 写不出、零竞争、可积累；建立「能辩护」的信任', '免费'],
      ['② 参数化模板包', '带《字段映射表》的 QC 统计包（见 §4 规格）', '换私域联系方式，不指望赚钱', '0–30 元（引流为主）'],
      ['③ 定制交付（利润层）', '「把我们的良率月报做出来」「这批数据做加权柏拉图 + 分层，我要拿去审厂」', '真正的收入来源；顺带讲 30 分钟口径为什么这么定（交付的一部分，不是商品）', '见下表'],
    ] },
    { t: 'p', v: '③ 层定价依据（2026-12-04 检索到的公开行情，价格随平台与时期浮动，非保证）：', size: SZ_SMALL, color: SUB },
    { t: 'table', head: ['可比行情', '价格区间'], rows: [
      ['单个 Excel 公式编写（闲鱼）', '10–30 元/单'],
      ['整套模板（进销存/报表）', '100–300 元/单'],
      ['基础 Excel 制表 / 复杂透视与函数', '30–100 元 / 150–500 元 每单'],
      ['VBA / Python 自动化报表', '200–500 元 / 500–2,000 元'],
      ['月度包月（每周优化一次表）', '300–800 元/月'],
      ['稻壳儿表格类模板单价', '¥5.99（专业级机构文档 29.99–49.99）'],
      ['质量工具公开课（对比参照，说明企业内训货架已被占）', 'QC七大手法 1,600 元/人/天；8D 1,800；CQI-20 2,000；IATF 主任审核员 2,560'],
    ] },
    { t: 'p', v: '据此定的报价（我的判断，需第一轮成交校准）：', bold: true },
    { t: 'table', head: ['SKU', '内容', '报价', '我方实际耗时', '实际时薪底线'], rows: [
      ['诊断卡', '对方给脱敏样本表 → 我出 1 页口径判定 + 3 条整改建议（不做大表）', '199 元', '≤40 分钟', '≥300 元/h'],
      ['良率月报包', '对方给原始报工/不良数据 → 交付 3 表 1 图包（映射表 + 汇总 + Pareto + 月度趋势）+ 口径说明', '400–600 元', '2–3 小时', '≥150 元/h'],
      ['审厂数据包', '加权柏拉图（按损失金额）+ 层别（机台/班次/供应商）+ 管制图骨架 + 一页可辩护口径说明', '800–1,500 元', '4–6 小时', '≥200 元/h'],
      ['月度陪跑', '每月 1 次月报 + 群内答疑（限 20 条）', '600–800 元/月', '累计 3–4 小时/月', '≥170 元/h'],
    ] },
    { t: 'p', v: '铁律：低于 150 元/小时实际时薪的单子不接——陪聊式私信会把 399 元咨询的实际时薪压到几十元，这是这类副业最常见的自杀方式。', color: AMBER, bold: true },
  ] },

  { h1: '四、引流品规格：《参数化 QC 统计包》（唯一要做的模板）', blocks: [
    { t: 'p', v: '只做一个模板，不做四合一。它的价值不在图表（Excel 已内置），而在《字段映射表》+《口径说明书》两个「AI 给不了」的部件。' },
    { t: 'mono' },
    { t: 'p', v: '必须内置的 5 个部件（缺一就退回成通用模板）：' },
    { t: 'table', head: ['部件', '内容', '为什么 AI 给不了'], rows: [
      ['S1 字段映射表', '对方字段 → 我方标准列 的一对一登记（对方自己填 5 分钟）', '把「每家字段不一致」从缺陷转为产品特性，让一个模板能落多厂'],
      ['S2 口径卡（4 选 1）', '良率 / 直通率 FPY / 最终合格率 / 报废折算 四种算法并列，各自公式与适用场景，勾一个', '口径争议只能选、不能问出来'],
      ['S3 加权柏拉图', '不良数 × 单件损失金额 排序，而非按件数', '按金额排优先级是小厂真正需要的，通用模板几乎不做'],
      ['S4 层别开关', '按机台 / 班次 / 供应商 / 料号 任一层别透视', '长周期数据混入过程变更必须分层，否则结论错'],
      ['S5 「其他」类红线提示', '『其他』占比 >20% 时高亮警示并说明该图无决策价值', '这是审厂被打回的高频原因，属纯经验知识'],
    ] },
    { t: 'p', v: '明确不做：OEE 全套、排产、SIP 转换、管制图全套参数计算。前 30 天只做这一个包。' },
  ] },

  { h1: '五、30 天验证实验（先花 0 元，再谈投入）', blocks: [
    { t: 'p', v: '目的：验证唯一真正不确定的事——「口径有用」有没有人愿意为「处理他们的数据」付钱。答案不在推演里，在有没有人主动开口。' },
    { t: 'table', head: ['日程', '动作', '产出物'], rows: [
      ['第 1 周（周末 1 天）', '做完模板包 v1（S1–S5）；注册小红书 + 知乎；开一个只放引流品的免费获取入口', '1 个 .xlsx + 1 页口径卡'],
      ['第 1 周（工作日 2–3h × 4）', '发第 1 篇口径干货（知乎长文 + 小红书图文双发）：《良率有 4 种算法，你们厂用的是哪种》', '1 篇，含 1 张真实结构表（脱敏）'],
      ['第 2 周', '发第 2 篇：《柏拉图里「其他」占 40%，等于白做》；第 3 篇：《报废数到底算不算进良率》', '2 篇'],
      ['第 2–3 周', '模板包挂闲鱼（虚拟/服务类目，0–9.9 元）；小红书只走合规留资通道', '3 个入口就位'],
      ['第 3–4 周', '发第 4 篇：《同一条线两个班次直通率差 6 个点，先查这 3 件事》；对每个私信提问都免费答透，但一律先要对方脱敏样本表', '1 篇 + 私信对话记录'],
      ['第 4 周（周末）', '统计判据、写 1 页实验结论，决定继续/止损', '结论 1 页'],
    ] },
    { t: 'p', v: '判据（三条同时满足才算通过，任一不达标就止损）：', bold: true },
    { t: 'table', head: ['判据', '达标线', '不达标说明什么'], rows: [
      ['私域沉淀', '加到 ≥20 个制造业品质岗的人（品质岗 = QE/SQE/IPQC/OQC/品质主管）', '内容没打中职业身份，选题错'],
      ['主动开口', '≥3 人主动问「能不能帮我们厂做一套」', '只有下载、没有委托 → 市场只在左列'],
      ['愿意给数据', '其中 ≥1 人为「把我的数据做完」付 ≥200 元', '口径没有付费价值 → 整条线止损'],
    ] },
    { t: 'p', v: '止损处置：模板与口径资产并入既有 B 线（短视频剪辑）当素材，不单独投入；不追加第 2 个月成本。', color: AMBER },
  ] },

  { h1: '六、时间预算与执行节奏（按你的真实可用时间）', blocks: [
    { t: 'table', head: ['时段', '投入', '固定用途'], rows: [
      ['工作日 2–3h × 5', '10–15h/周', '1 篇口径内容（2h）+ 私信回复（1h）+ 1 次交付工时（1–2h）'],
      ['周末全天', '~8h/周末', '模板迭代 / 定制交付主工时 / 视频素材复用'],
      ['每周硬上限', '≤20h/周', '超线即降单量，不降质量：副业挤垮主业与身体是最差的结果'],
    ] },
    { t: 'p', v: '60–90 天展望（仅在 30 天验证通过后启动）：' },
    { t: 'table', head: ['阶段', '目标', '关键动作'], rows: [
      ['第 2 个月', '累计 4 单定制、客单价 ≥400 元，形成 1 个复购', '把交付过程沉成 SOP 与可复用模板（同一客户的第二单成本应降 40%）'],
      ['第 3 个月', '1 个月度陪跑客户', '从「单次做表」升到「按月口径负责人」，这是唯一能长出来的形态'],
      ['第 4–6 个月', '决策点：接不接驻厂/线下', 'B 端普遍要求驻厂陪跑与分段验收（3 个月基础改善 / 6–12 个月系统推进），与「周末副业」时间结构冲突，须先判再动'],
    ] },
  ] },

  { h1: '七、交付 SOP（每一单都走这 7 步）', blocks: [
    { t: 'table', head: ['#', '步骤', '硬性要求'], rows: [
      ['1', '需求问卷（先问卷后报价）', '固定 8 问：产线数/数据从哪个系统导出/现在的报表长什么样/给谁看（内部 or 客户审厂）/口径现状/期望周期/交付格式/截止时间。不填问卷不报价。'],
      ['2', '脱敏', '客户名、料号、供应商名、价格全部由对方替换；我方不留存原始身份信息'],
      ['3', '口径确认（书面）', '用 S2 口径卡让对方勾选并回复确认；未确认不开工。这一步就是产品本身。'],
      ['4', '本地跑通', '用样本数据先出图，再上真实数据；字段一律从 alias 读，不凭表名猜'],
      ['5', '双向复核', '任何「全库 0 条 / 从未发生」类结论必须双向抽样 + 换字段复核后才写进交付'],
      ['6', '交付 + 30 分钟口径讲解', '交付物 = 文件 + 1 页《口径说明书 + 被质疑时怎么辩护》。讲解算在交付内，不另收费'],
      ['7', '回流仓库', '脱敏后的口径规则、新遇到的陷阱沉进 knowledge/ 与排障卡体系；这一步让第 N 单比第 1 单便宜'],
    ] },
  ] },

  { h1: '八、风险与红线', blocks: [
    { t: 'table', head: ['风险', '具体形式', '处置'], rows: [
      ['平台合规', '小红书 2025-01-07 起私信通是私信唯一合规路径；私信/评论直接发微信号、手机号、二维码、外链均违规（首犯限流 7 天，三次可永久封号，矩阵连带）', '只用服务留资卡 / 企业微信名片 / 个人微信名片；模板挂虚拟或「服务·定制」类目；规则以平台当前官方公告为准'],
      ['知乎付费咨询限制', '需创作者等级 ≥4、注册 ≥3 个月、近 90 天活跃 ≥45 天；48 小时内应答否则退款；平台抽 10%', '当信任背书与单次诊断入口（199–499 元档），不用来承接高客单交付'],
      ['数据与职务边界', '客户数据、本公司数据混进副业交付物', '副业一律只用脱敏样本；华纬任何原始数据不得进入副业交付与内容素材；内容选题不写具体客户与厂区'],
      ['被封的出海渠道', 'Etsy 已于 2026-06-04 批量封号（中国大陆卖家）', '不做 Etsy；海外渠道不在本轮蓝图内，等国内线跑通再议'],
      ['骗局型成本', '任何先交钱/押金/学费/加盟的「副业机会」', '一律不碰'],
      ['能力错配', '被拉去做企业内训、体系认证、六西格玛项目', '不接（无证书、无机构身份，采购看资质不看内容）'],
      ['低估耗时', '私信陪聊、无休止改版', '问卷锁范围 + 全款锁档 + 改版次数写进报价（含 1 次，超出按 150 元/小时）'],
    ] },
  ] },

  { h1: '九、与主仓库的关系（这是别人没有的成本优势）', blocks: [
    { t: 'table', head: ['已有资产', '在副业里的用法'], rows: [
      ['数据口径验证方法.md', '直接拆成 6–8 篇口径干货选题，零边际成本'],
      ['25 个 SQL 模板 + query-mes.js / trace-mes.js', '证明「我能处理现场脏表」的能力凭证；交付时复用，不重新发明'],
      ['30 张排障卡（ops-knowledge/）', '排障类选题库 + 交付时的问题定位清单'],
      ['CP→SIP 转换工具 v4.5', '上一轮判为「零竞争」的窄能力；作为内容选题的第二条线，暂不做成品'],
      ['数采点位表结构 / 设备点检字段知识', '设备类口径选题（点检控管三模式、IsEnabled 语义等）'],
    ] },
    { t: 'p', v: '反向约束：副业内容不得包含客户可识别信息，不得把仓库内未脱敏的原始表结构、字段名、厂区名直接发布。发布前自查一次。' },
  ] },

  { h1: '附录：行情出处与证据强度', blocks: [
    { t: 'table', head: ['结论', '出处', '强度'], rows: [
      ['Excel 2016+ 内置帕累托图，一键生成', '卓越质量智库 zhiliangclub.com/articles/pareto-chart-guide.html', '强（可自己验证）'],
      ['柏拉图三条陷阱（取样窗口 / 过程变更需分层 / 「其他」过大）', '伙伴云 huoban.com/news/post/103719.html；六西格玛社区 zixiren.com/article/393.html', '强'],
      ['QE 日常工作 Excel 够用，Cpk/GR&R/DOE 才需 Minitab', '优思学院 ucourse.org/p/12145', '中（单一来源观点）'],
      ['质量工具公开课 1,300–2,000 元/人/天；黑带 28,800 元', '奥曼克 omnex.com.cn/quality-tools；质量俱乐部 qualityclub.cn/news/3023', '强（机构公开报价）'],
      ['稻壳儿表格类模板 ¥5.99；会员月 300 次免费下载', 'docer.com 定价页', '中（平台定价随活动浮动）'],
      ['闲鱼 Excel 代做价格带 10–2,000 元；包月 300–800 元', '什么值得买 post.smzdm.com/p/aww7849m；PPT百科 pptwiki.com/1551361.html', '中（自媒体行情贴，非平台官方）'],
      ['小红书 2025-01-07 私信通合规路径与处罚', 'sohu.com/a/847315726_121702548；zhuanlan.zhihu.com/p/17547769695（二手转载）', '弱—中，须以官方公告为准'],
      ['知乎付费咨询开通门槛与 10% 抽成', 'zhuanlan.zhihu.com/p/1978862408157061540；p/717134535', '中'],
      ['约六成中小企业未建全流程精益体系；B 端倾向驻厂与效果付费', '新浪财经、艾奇在线 27sem.com/article/30785', '弱—中（营销类站点）'],
      ['仅 37% 制造企业实现报工自动采集', 'FineReport 博客转引《智能工厂建设与管理实务》', '弱（厂商博客转引，只当量级参考）'],
    ] },
    { t: 'p', v: '本文件中所有价格类数字：来源为 2026-12-04 网络检索，随平台与时期浮动；未标来源的区间（③ 层报价）是我的判断估计，须由第一轮真实成交校准。', size: SZ_SMALL, color: SUB },
  ] },
];

// title / callout / mono 特殊块
function renderTitle() {
  return [
    new Paragraph({
      children: [run('制造业质量数据副业 · 蓝图与实施方案', { size: SZ_TITLE, bold: true, color: TEAL })],
      spacing: { before: 0, after: 60, line: 300 },
    }),
    new Paragraph({
      children: [
        run('副业方向修正 v2（第二版）', { size: 20, bold: true, color: INK }),
        run('   |   定稿日期 2026-12-04   |   生效周期：30 天验证实验结束后复核', { size: SZ_SMALL, color: SUB }),
      ],
      spacing: { before: 0, after: 40, line: 260 },
    }),
    new Paragraph({
      children: [],
      spacing: { before: 0, after: 120, line: 200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: AMBER, space: 2 } },
    }),
  ];
}

const CALLOUT = [
  new Paragraph({
    children: [
      run('本版与上一版的差别：', { size: SZ_SMALL, bold: true, color: AMBER }),
      run('上一版主张「做制造业 Excel 模板上传变现」；本版把它降级为引流品，主张「卖口径、卖处理数据的人」。三项旧结论已撤回并附理由（§1.2）。全文所有价格均标注出处与证据强度（附录）。', { size: SZ_SMALL, color: INK }),
    ],
    spacing: { before: 0, after: 160, line: 250 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F6F8F9' },
    indent: { left: 120, right: 120 },
  }),
];

const MONO_SPEC = mono([
  '《参数化 QC 统计包 v1》  3 张表 + 1 组图',
  '',
  'S0 原始记录表   日期 | 产线 | 班次 | 批号 | 投入数 | 合格数 | 返工数 | 报废数 | 不良代码 | 单件损失金额',
  'S1 字段映射表   你的字段 → 标准列（5 分钟填完，一个模板落多厂的关键）',
  'S2 口径卡       良率 / 直通率FPY / 最终合格率 / 报废折算   ← 四选一，勾了才算开工',
  '',
  '图1 加权柏拉图      按「不良数 × 单件损失金额」排序（不是按件数）+ 累计 80% 参考线',
  '图2 月度趋势        良率 / FPY / 报废成本 三线同图，按产线层别',
  '图3 层别透视        机台 / 班次 / 供应商 / 料号 任选一层',
  '',
  '附 《口径说明书 + 被质疑时怎么辩护》1 页   ← 交付物，不是赠品',
]);

function render(section) {
  const out = [];
  out.push(h1(section.h1));
  for (const b of section.blocks) {
    if (b.t === 'h2') out.push(h2(b.v));
    else if (b.t === 'p') out.push(para(b.v, { size: b.size || SZ_BODY, color: b.color, bold: b.bold }));
    else if (b.t === 'table') { out.push(spacer(20)); out.push(table([b.head, ...b.rows], colWidths(b.head.length, b.w), { boldFirstCol: b.boldFirstCol !== false })); out.push(spacer(90)); }
    else if (b.t === 'mono') out.push(...MONO_SPEC);
  }
  return out;
}

function colWidths(n, custom) {
  if (custom) return custom;
  const each = Math.floor(TABLE_W / n);
  const w = Array(n).fill(each);
  w[n - 1] = TABLE_W - each * (n - 1);
  return w;
}

// ---------- 组装 ----------
const children = [...renderTitle(), ...CALLOUT];
for (const s of SECTIONS) {
  if (s.type === 'title') continue;
  if (s.type === 'callout') continue;
  children.push(...render(s));
}

const doc = new Document({
  styles: {
    default: {
      document: { run: { font: FONT, size: SZ_BODY, color: INK }, paragraph: { spacing: { after: 70, line: 264 } } },
    },
  },
  numbering: {
    config: [{
      reference: 'bp-bullet',
      levels: [{ level: 0, format: 'bullet', text: '·', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 160 } } } }],
    }],
  },
  sections: [{
    children,
    properties: {
      page: {
        size: { width: PAGE_W, height: PAGE_H },
        margin: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM, left: MARGIN, right: MARGIN },
      },
    },
    headers: { default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: '副业蓝图 v2 · 制造业质量数据 · 2026-12-04', font: FONT, size: 14, color: SUB })], spacing: { after: 60 }, alignment: AlignmentType.RIGHT })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun({ text: '第 ', font: FONT, size: 14, color: SUB }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 14, color: SUB }), new TextRun({ text: ' 页 / 共 ', font: FONT, size: 14, color: SUB }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 14, color: SUB }), new TextRun({ text: ' 页', font: FONT, size: 14, color: SUB })], alignment: AlignmentType.RIGHT, spacing: { before: 40 } })] }) },
  }],
});

const outPath = process.argv[2] || 'delivery/projects/hw-spring-mes/output/reports/副业蓝图v2_制造业质量数据_2026-12-04.docx';
fs.mkdirSync(path.dirname(outPath), { recursive: true });
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(outPath, buf);
  console.log('WROTE ' + outPath + ' (' + buf.length + ' bytes)');
}).catch((e) => { console.error('FAIL', e); process.exit(1); });
