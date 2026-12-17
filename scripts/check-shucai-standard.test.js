// check-shucai-standard.test.js — tests for the 数采标准 structure gate
'use strict';
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const {
  checkStyleBlock,
  checkHeadingDepth,
  checkTableWidth,
  checkHardlines,
  checkMatrix,
  checkNeutral,
  checkLeakage,
  checkClauseRefs,
  checkFeeClause,
  checkPointerLine,
  checkAppendixRegistry,
  runAll
} = require('./check-shucai-standard.js');

let failed = 0;
function t(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}

// ---------- fixtures ----------
const GOOD_STYLE = [
  '# 标题',
  '> 版本',
  '',
  '<style>',
  '  body { font-size: 13px; line-height: 1.65; }',
  '  h1 { font-size: 19px; } h2 { font-size: 16px; }',
  '  table { font-size: 12px; }',
  '</style>',
  '',
  '正文。'
].join('\n');

const BAD_NO_STYLE = '# 标题\n> 版本\n\n正文。\n';

const GOOD_TABLE_4COL = [
  '| 应用层 | 配置 A | 配置 B | 备注 |',
  '|---|---|---|---|',
  '| L1 | 必须 | 必须 | - |'
].join('\n');

const BAD_TABLE_5COL = [
  '| 方式 | 场景 | 成本 | 前置 | 风险 |',
  '|---|---|---|---|---|',
  '| 直连 | 新设备 | 低 | 协议 | 不开放 |'
].join('\n');

const GOOD_HARD = [
  '## 硬底线',
  '- 底线 1 通讯：须有工业以太网口与只读开放协议。',
  '- 底线 2 点位表：随货交付点位表。',
  '- 底线 3 物理兜底：柜内留可接入端子。',
  '- 底线 4 安全：不得改动安全回路与急停功能。',
  '',
  '可豁免范围仅底线 1 与底线 3；**底线 2（点位表）与底线 4（安全）不得豁免**。'
].join('\n');

const BAD_HARD_MISSING4 = [
  '- 底线 1 通讯：须有工业以太网口。',
  '- 底线 2 点位表：随货交付点位表。',
  '- 底线 3 物理兜底：柜内留可接入端子。',
  '可豁免范围仅底线 1 与底线 3；底线 2 不得豁免。'
].join('\n');

const BAD_HARD_EXEMPT_POINTTABLE = [
  '- 底线 1 通讯：须有工业以太网口。',
  '- 底线 2 点位表：随货交付点位表。',
  '- 底线 3 物理兜底：柜内留可接入端子。',
  '- 底线 4 安全：不得改动安全回路。',
  '可豁免范围：底线 1、底线 2 与底线 3 均可按需豁免。'
].join('\n');

const GOOD_MATRIX_AB = [
  '## 分级要求矩阵',
  '',
  '| 应用层 | 配置 A（有 SPC/能源/模具） | 配置 B（仅报工） |',
  '|---|---|---|',
  '| L1 状态/产量/节拍 | 必须 | 必须 |',
  '| L2 工艺参数 | 必须 | 必须 |',
  '| L3 设备健康 | 必须 | 应当 |',
  '| L4 能耗与介质 | 必须 | 可选 |',
  '| L5 工单/批次绑定 | 必须 | 必须 |'
].join('\n');

const BAD_MATRIX_ONLY_A = [
  '| 应用层 | 取值 |',
  '|---|---|',
  '| L1 状态/产量/节拍 | 必须 |',
  '| L2 工艺参数 | 必须 |',
  '| L3 设备健康 | 应当 |',
  '| L4 能耗与介质 | 应当 |',
  '| L5 工单/批次绑定 | 必须 |'
].join('\n');

const BAD_MATRIX_B_MUST_L3 = GOOD_MATRIX_AB.replace(
  '| L3 设备健康 | 必须 | 应当 |',
  '| L3 设备健康 | 必须 | 必须 |'
);

const GOOD_NEUTRAL = '本标准要求设备支持 OPC UA 或 Modbus TCP，并经采集网关上报 MES 报工。';
const BAD_NEUTRAL_TIANSU = '本标准要求设备接入天枢平台，由鼎捷实施 sMES 对接。';

const GOOD_LEAK = '示例设备：回火炉、卷簧机、抛丸机、探伤机。设备类别见第 5 章。\n常见 PLC：西门子 S7-1200、欧姆龙 3G2PT01CPCP。条款编号 C-1、D-4、G-6。\n点位后缀 TG12-TG22、地址 DB1.DBD4、IEC 61107、DL/T 645-2007。';
const BAD_LEAK_DEVICE_ID = '示例设备：XH01 回火炉已完成采集。';
const BAD_LEAK_COUNT = '该产线共 15台 设备已完成数采。';

const APPENDIX_C_FULL = [
  '# 附件 C 招标技术条款',
  '',
  '## C-1 通讯接口',
  '设备须配备工业以太网口。',
  '## C-2 点位表随货',
  '随货交付点位表。',
  '## C-3 物理兜底',
  '控制柜内预留可接入端子。',
  '## C-4 安全回路',
  '不得改动安全回路与急停功能。',
  '## C-5 等效认可',
  '按设备类别等效认可。',
  '## C-6 必需采集项分级',
  '按所选矩阵版本给出必需采集项。',
  '## C-7 费用单列',
  '数采相关费用须在报价中单独列项，不得整体打包进设备总价，缺项视为未响应。',
  '## C-8 现场配合',
  '配合联调与现场支持。',
  '## C-9 响应文件',
  '响应文件须附协议与点位说明页。'
].join('\n');

const BAD_APPC_NO_FEE = APPENDIX_C_FULL.replace(
  '数采相关费用须在报价中单独列项，不得整体打包进设备总价，缺项视为未响应。',
  '数采相关费用须在报价中单独列项。'
);

const MAIN_REFS_ALL = [
  '第 5 章准入条款见：C-1、C-2、C-3、C-4、C-5、C-6、C-7、C-8、C-9。',
  '合同条款建议见：D-1、D-2、D-3、D-4、D-5、D-6。',
  '集成商条款见：G-1、G-2、G-3、G-4、G-5、G-6。'
].join('\n');

const BAD_MAIN_ORPHAN_REF = MAIN_REFS_ALL + '\n另见 C-10 条款。';

const APPENDIX_D_FULL = [
  '# 附件 D 合同条款建议',
  '## D-1 随货交付物', '内容。',
  '## D-2 点位表变更通知', '内容。',
  '## D-3 质保期通讯可用性', '内容。',
  '## D-4 验收未通过处置', '内容。',
  '## D-5 代理商义务传导', '内容。',
  '## D-6 安全书面确认', '内容。'
].join('\n');

const APPENDIX_G_FULL = [
  '# 附件 G 数采集成商与平台准入条款',
  '## G-1 端到端数据可用性', '内容。',
  '## G-2 断网续传', '内容。',
  '## G-3 点位表版本管理', '内容。',
  '## G-4 命名与上报契约', '内容。',
  '## G-5 平台侧安全', '内容。',
  '## G-6 交付物', '内容。'
].join('\n');

// ---------- STYLE ----------
t('STYLE: 缺 <style> 块报 STYLE-1', () => {
  const issues = checkStyleBlock(BAD_NO_STYLE);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'STYLE-1');
});
t('STYLE: 含 13px 与 12px 无问题', () => {
  assert.strictEqual(checkStyleBlock(GOOD_STYLE).length, 0);
});

// ---------- TABLE ----------
t('TABLE: 5 列表格报 TABLE-1', () => {
  const issues = checkTableWidth(BAD_TABLE_5COL, 4);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'TABLE-1');
});
t('TABLE: 4 列表格无问题', () => {
  assert.strictEqual(checkTableWidth(GOOD_TABLE_4COL, 4).length, 0);
});

// ---------- HEADING ----------
t('HEAD: 出现三级标题报 HEAD-1', () => {
  const issues = checkHeadingDepth('# A\n## B\n### C\n', 2);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'HEAD-1');
});
t('HEAD: 仅两级标题无问题', () => {
  assert.strictEqual(checkHeadingDepth('# A\n## B\n**领起**\n正文\n', 2).length, 0);
});

// ---------- HARD ----------
t('HARD: 四条齐 + 底线2/4不得豁免 无问题', () => {
  assert.strictEqual(checkHardlines(GOOD_HARD).length, 0);
});
t('HARD: 缺底线 4 报 HARD-1', () => {
  const issues = checkHardlines(BAD_HARD_MISSING4);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'HARD-1');
});
t('HARD: 把点位表写成可豁免报 HARD-2', () => {
  const issues = checkHardlines(BAD_HARD_EXEMPT_POINTTABLE);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'HARD-2');
});

// ---------- MATRIX ----------
t('MATRIX: A/B 两版齐且 B 版 L3/L4 非必须 无问题', () => {
  assert.strictEqual(checkMatrix(GOOD_MATRIX_AB).length, 0);
});
t('MATRIX: 只有一版报 MTX-1', () => {
  const issues = checkMatrix(BAD_MATRIX_ONLY_A);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'MTX-1');
});
t('MATRIX: B 版 L3 写成必须报 MTX-2', () => {
  const issues = checkMatrix(BAD_MATRIX_B_MUST_L3);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'MTX-2');
});

// ---------- NEUTRAL ----------
t('NEUTRAL: 平台中立文本无问题', () => {
  assert.strictEqual(checkNeutral(GOOD_NEUTRAL).length, 0);
});
t('NEUTRAL: 出现天枢报 NEUTRAL-1', () => {
  const issues = checkNeutral(BAD_NEUTRAL_TIANSU);
  assert.ok(issues.length >= 1);
  assert.strictEqual(issues[0].rule, 'NEUTRAL-1');
});

// ---------- LEAK ----------
t('LEAK: 通用设备类别无问题', () => {
  assert.strictEqual(checkLeakage(GOOD_LEAK).length, 0);
});
t('LEAK: 出现厂区设备编号报 LEAK-1', () => {
  const issues = checkLeakage(BAD_LEAK_DEVICE_ID);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'LEAK-1');
});
t('LEAK: 出现台数计数报 LEAK-1', () => {
  const issues = checkLeakage(BAD_LEAK_COUNT);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'LEAK-1');
});
t('LEAK: PLC 系列名不误判为设备编号（S7-1200 在白名单）', () => {
  assert.strictEqual(checkLeakage('常见 PLC：西门子 S7-1200、三菱 FX3U 系列。').length, 0);
});
t('LEAK: 两位数条款编号（C-10、G-16）不得被误判为设备编号', () => {
  assert.strictEqual(checkLeakage('见条款 C-10、G-16、D-20 与 F1 表。').length, 0);
});
t('LEAK: 复选框与填空下划线不被误判为设备编号', () => {
  assert.strictEqual(checkLeakage('□否 □有，数量___ | □已被厂商诊断占用 | □RS232 □RS485').length, 0);
});

// ---------- CLAUSE ----------
t('CLAUSE: 主标准引用的编号在附件中全部有定义', () => {
  assert.strictEqual(checkClauseRefs(MAIN_REFS_ALL, APPENDIX_C_FULL, 'C').length, 0);
  assert.strictEqual(checkClauseRefs(MAIN_REFS_ALL, APPENDIX_D_FULL, 'D').length, 0);
  assert.strictEqual(checkClauseRefs(MAIN_REFS_ALL, APPENDIX_G_FULL, 'G').length, 0);
});
t('CLAUSE: 主标准引用未定义编号报 CLAUSE-1', () => {
  const issues = checkClauseRefs(BAD_MAIN_ORPHAN_REF, APPENDIX_C_FULL, 'C');
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'CLAUSE-1');
});
t('CLAUSE: 附件定义而主标准未引用报 CLAUSE-2', () => {
  const issues = checkClauseRefs('只引用 C-1。', APPENDIX_C_FULL, 'C');
  assert.ok(issues.length >= 1);
  assert.strictEqual(issues[0].rule, 'CLAUSE-2');
});

// ---------- FEE ----------
t('FEE: 附件 C 含费用单列两句无问题', () => {
  assert.strictEqual(checkFeeClause(APPENDIX_C_FULL).length, 0);
});
t('FEE: 缺「缺项视为未响应」报 FEE-1', () => {
  const issues = checkFeeClause(BAD_APPC_NO_FEE);
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'FEE-1');
});

// ---------- POINTER ----------
t('POINTER: 头部含指向行无问题', () => {
  const lines = ['# 标题', '', '> 定位说明：见 数采标准化方案_V1.md', '正文'];
  assert.strictEqual(checkPointerLine(lines, '数采标准化方案_V1').length, 0);
});
t('POINTER: 头部缺指向行报 PTR-1', () => {
  const lines = ['# 标题', '> 版本 V1.0', '', '正文'];
  const issues = checkPointerLine(lines, '数采标准化方案_V1');
  assert.strictEqual(issues.length, 1);
  assert.strictEqual(issues[0].rule, 'PTR-1');
});

// ---------- APPENDIX REGISTRY ----------
t('APX: 9 份附件齐无问题', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apx-'));
  const nine = [
    'A_供应商协议与点位开放确认书_V1.md',
    'B_标准点位表模板_V1.md',
    'C_招标技术条款_V1.md',
    'D_合同条款建议_设备采购_V1.md',
    'E_到货数采验收单_V1.md',
    'F1_新建项目数采可行性调查表_V1.md',
    'F2_存量设备数采摸底表_V1.md',
    'G_数采集成商与平台准入条款_V1.md',
    'H_设备侧与数采侧接口交接单_V1.md',
    'I_可采性豁免申请表_V1.md'
  ];
  nine.forEach(f => fs.writeFileSync(path.join(dir, f), '# x\n'));
  assert.strictEqual(checkAppendixRegistry(dir).length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});
t('APX: 缺附件 I 报 APX-1', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apx-'));
  fs.writeFileSync(path.join(dir, 'A_供应商协议与点位开放确认书_V1.md'), '# x\n');
  const issues = checkAppendixRegistry(dir);
  assert.ok(issues.length >= 1);
  assert.ok(issues.every(i => i.rule === 'APX-1'));
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- runAll on an incomplete repo must not crash ----------
t('RUNALL: 交付物尚未写完时返回结构而非抛错', () => {
  const result = runAll();
  assert.ok(result && typeof result === 'object');
  assert.strictEqual(typeof result.pass, 'boolean');
  assert.ok(Array.isArray(result.issues));
});

// ---------- CLI exit code ----------
const { execFileSync } = require('node:child_process');
function runCli(args) {
  try {
    const out = execFileSync(process.execPath, ['scripts/check-shucai-standard.js'].concat(args), {
      cwd: path.join(__dirname, '..'), encoding: 'utf8'
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: (e.stdout || '') + (e.stderr || '') };
  }
}

t('CLI: --file 有 error 级问题时退出码为 1', () => {
  const tmp = path.join(os.tmpdir(), 'cli-bad-standard.md');
  fs.writeFileSync(tmp, '# 标题\n\n正文，没有 style 块。\n');
  const r = runCli(['--file', tmp, '--doc-kind', 'standard']);
  assert.strictEqual(r.code, 1, `期望 1，实际 ${r.code}：${r.out}`);
  assert.ok(r.out.includes('STYLE-1'));
  fs.rmSync(tmp, { force: true });
});

t('CLI: --file 合规文件退出码为 0', () => {
  const tmp = path.join(os.tmpdir(), 'cli-good-standard.md');
  fs.writeFileSync(tmp, GOOD_STYLE);
  const r = runCli(['--file', tmp, '--doc-kind', 'standard']);
  assert.strictEqual(r.code, 0, `期望 0，实际 ${r.code}：${r.out}`);
  fs.rmSync(tmp, { force: true });
});

console.log(`\n${failed === 0 ? 'ALL PASS' : failed + ' FAILED'}`);
process.exit(failed === 0 ? 0 : 1);
