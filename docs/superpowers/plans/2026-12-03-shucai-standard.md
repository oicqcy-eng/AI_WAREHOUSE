# 数采标准化方案文档包 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 产出两份指导性标准（平台中立主标准 + 鼎捷天枢/sMES 映射册）与 10 份可直接对外发出的附件，并把 6 份既有数采文档降级为厂区实例、指向新标准。

**Architecture:** 主标准与映射册各一份 MD；10 份附件各成独立 MD 文件放在 `docs/数采标准附件/`，保证"附件能单独发出"。招标条款与合同条款以编号 `C-1…C-9` / `D-1…D-6` 定义在附件中，主标准第 5 章只引用编号并说明意图，不复制全文——避免同一套条款两处漂移。所有结构要求由一个 Node 校验脚本 `scripts/check-shucai-standard.js` 机械判定，校验脚本本身用测试驱动。

**Tech Stack:** Markdown（UTF-8，无 BOM）；Node.js（`assert`、`fs`，无新依赖）；提交为 git。

**Spec:** `docs/superpowers/specs/2026-12-03-shucai-standard-design.md`（已批准 v3，含 §6.4.1 分级矩阵 A/B 两版）

## Global Constraints

来自设计文档，每个任务的隐含要求都包含本节：

- 输出以 MD 为主；DOCX / XLSX 按需由本地脚本生成，不在本计划范围内（设计 §3）。
- 存放位置 `docs/` 能力层，不放 `delivery/projects/`（设计 §3）。
- 字体比默认小两号：每份 MD 顶部放统一 `<style>` 块，正文 **13px**、表格 **12px**、行高 **1.65**（设计 §3，用户 2026-12-03 要求）。块内容逐字使用下方 `STYLE_BLOCK`。
- 主标准正文标题层级最多到二级（只用 `#` / `##`），小节用加粗短句领起，不用 `###`（设计 §3）。
- 单表不超过 4 列；叙述性内容一律用列表，不塞进表格（设计 §3）。
- 主标准与 10 份附件中不得出现厂区真实数采/点位/台数信息：禁止设备编号、厂区名称、`\d+台` 计数、指向 `delivery/.../input/` 的路径（设计 §1 证据基础约束，用户指定）。
- 主标准与附件保持平台中立：不得出现 `天枢` / `Digiwin` / `鼎捷` / `sMES`；这些只允许出现在映射册（设计 §4、§2.4 反目标）。
- 既有 6 份处置型文档不删除、不搬空，只加头部定位说明（设计 §3）。
- 示例一律用通用设备类别（回火炉、卷簧机、凸轮式电脑弹簧机、抛丸机、探伤机等），不用本厂真实设备编号（设计 §1）。

```markdown
<!-- STYLE_BLOCK：每份交付 MD 的第四行起原样插入 -->
<style>
  body { font-size: 13px; line-height: 1.65; }
  h1 { font-size: 19px; } h2 { font-size: 16px; }
  table { font-size: 12px; }
</style>
```

## Review Focus

设计文档隐含但各任务测试不直接覆盖、且最容易在使用时咬人的失效模式；每条在 owning 任务里有一条测试钉住。

1. **豁免通道被扩大解释**——执行层把"点位表随货"或"安全回路不变"也豁免掉，硬底线退成建议清单。→ 规则 `HARD-2`（Task 1 实现，Task 5 的文档必须通过）。
2. **无消费系统的层被写成"必须"**——给供应商加出不必要的钱，标准复刻它要治的病。→ 规则 `MTX-2`（B 版 L3/L4 必须为可选）。
3. **厂区真实数据渗入中立标准**——标准变成一次性文档、跨工厂不可复用。→ 规则 `LEAK-1`。
4. **条款编号漂移 / 附件无法单独发出**——第 5 章引用的 `C-x` 在附件里不存在，或附件缺一份。→ 规则 `CLAUSE-1`、`APX-1`。
5. **标准要求被价格机制瓦解**——数采费用打包进设备总价，低价标靠不配通讯取胜。→ 规则 `FEE-1`。
6. **平台术语渗入主标准正文**——主标准变成鼎捷专用，新工厂整份重写。→ 规则 `NEUTRAL-1`。

---

## File Structure

| 文件 | 职责 |
|---|---|
| `scripts/check-shucai-standard.js` | 全部结构要求的机械判定真源；只读，不改文档 |
| `scripts/check-shucai-standard.test.js` | 校验脚本自身的测试（内联 fixture，不依赖真实交付文件） |
| `docs/数采标准化方案_V1.md` | 主标准第 1–10 章：中立指导性标准 |
| `docs/数采标准附件/A_供应商协议与点位开放确认书_V1.md` | 对外发函真源（取代旧函模板 V1/V2） |
| `docs/数采标准附件/B_标准点位表模板_V1.md` | 点位表模板唯一真源 |
| `docs/数采标准附件/C_招标技术条款_V1.md` | 条款 `C-1…C-9`，可直接粘贴进招标文件 |
| `docs/数采标准附件/D_合同条款建议_设备采购_V1.md` | 条款 `D-1…D-6`，供采购部采用 |
| `docs/数采标准附件/E_到货数采验收单_V1.md` | 验收判据与判定规则表单 |
| `docs/数采标准附件/F1_新建项目数采可行性调查表_V1.md` | 绿地/新产线调查 |
| `docs/数采标准附件/F2_存量设备数采摸底表_V1.md` | 老厂区改造摸底 |
| `docs/数采标准附件/G_数采集成商与平台准入条款_V1.md` | 数采独立合同用条款 `G-1…G-6` |
| `docs/数采标准附件/H_设备侧与数采侧接口交接单_V1.md` | 甲方+设备厂商+集成商三方签字 |
| `docs/数采标准附件/I_可采性豁免申请表_V1.md` | Gate 2 内部表单 |
| `docs/数采对接实现映射_鼎捷天枢+sMES_V1.md` | 主标准条款 → 当前平台口径的映射册 |
| 既有 6 份文档头部 | 加定位说明与指针；两份点位库降级、两份函模板标历史 |
| `docs/README.md` | 加一条指向主标准的索引行 |

**与设计 §8 的偏离（需在设计文档补一行）**：附件不嵌进主标准，改为独立文件。理由：设计 §9 判据①要求主标准能出招标文本、且审阅问题 13 要求"附件必须能单独发出"；嵌入会使 10 份对外文书无法单独发送。主标准第 5 章以条款编号引用，不复制全文。

---

## Task 1: 校验脚本（测试驱动）

**Files:**
- Create: `scripts/check-shucai-standard.js`
- Test: `scripts/check-shucai-standard.test.js`

**Interfaces:**
- Consumes: 无
- Produces:
  - `checkStyleBlock(md) -> Issue[]`
  - `checkHeadingDepth(md, maxLevel) -> Issue[]`（主标准传 `2`）
  - `checkTableWidth(md, maxCols) -> Issue[]`
  - `checkHardlines(md) -> Issue[]`
  - `checkMatrix(md) -> Issue[]`
  - `checkNeutral(md) -> Issue[]`
  - `checkLeakage(md) -> Issue[]`
  - `checkClauseRefs(mainMd, appendixMd, prefix) -> Issue[]`
  - `checkFeeClause(appendixCMd) -> Issue[]`
  - `checkPointerLine(lines, token) -> Issue[]`
  - `checkAppendixRegistry(dir) -> Issue[]`
  - `runAll() -> { pass: boolean, issues: Issue[] }`
  - `Issue = { rule: string, file: string, line?: number, msg: string, level: 'error' | 'warn' }`
  - CLI：`node scripts/check-shucai-standard.js --all`、`--file <path> --doc-kind standard|appendix|mapping|existing`；退出码 0 = 无 error 级问题，1 = 有。

- [ ] **Step 1: 写测试**（`scripts/check-shucai-standard.test.js`，用 `node:assert`，逐条 fixture 断言，打印 `PASS`/`FAIL`，有 FAIL 则 `process.exit(1)`）

Fixture 与断言（fixture 用内联字符串，名字照抄）：

```js
// STYLE：缺 <style> 块 → 1 条 STYLE-1；含 13px 与 12px → 0 条
assert.strictEqual(checkStyleBlock(BAD_NO_STYLE).length, 1);
assert.strictEqual(checkStyleBlock(GOOD_STYLE).length, 0);

// TABLE：5 列表头 → 1 条 TABLE-1；4 列 → 0 条
assert.strictEqual(checkTableWidth(BAD_TABLE_5COL, 4).length, 1);
assert.strictEqual(checkTableWidth(GOOD_TABLE_4COL, 4).length, 0);

// HARD：底线1..4 齐 + 含「底线 2 与底线 4 不得豁免」 → 0 条
//        缺底线 4 → HARD-1；把底线 2 写成可豁免 → HARD-2
assert.strictEqual(checkHardlines(GOOD_HARD).length, 0);
assert.strictEqual(checkHardlines(BAD_HARD_MISSING4).length, 1);
assert.strictEqual(checkHardlines(BAD_HARD_EXEMPT_POINTTABLE).length, 1);

// MATRIX：须同时出现「配置 A」与「配置 B」，各含 L1..L5 五行
//        只有一版 → MTX-1；B 版 L3 或 L4 写成「必须」→ MTX-2
assert.strictEqual(checkMatrix(GOOD_MATRIX_AB).length, 0);
assert.strictEqual(checkMatrix(BAD_MATRIX_ONLY_A).length, 1);
assert.strictEqual(checkMatrix(BAD_MATRIX_B_MUST_L3).length, 1);

// NEUTRAL：主标准文本含「天枢」→ NEUTRAL-1；通用文本 → 0
assert.strictEqual(checkNeutral(GOOD_NEUTRAL).length, 0);
assert.strictEqual(checkNeutral(BAD_NEUTRAL_TIANSU).length, 1);

// LEAK：含设备编号 XH01 / 含「15台」 / 含 delivery 路径 → 各 1 条 LEAK-1
assert.strictEqual(checkLeakage(GOOD_LEAK).length, 0);
assert.strictEqual(checkLeakage(BAD_LEAK_DEVICE_ID).length, 1);
assert.strictEqual(checkLeakage(BAD_LEAK_COUNT).length, 1);

// CLAUSE：主标准引用 C-1..C-9 且附件 C 定义 C-1..C-9 → 0 条
//        主标准引用 C-10 而附件无 → CLAUSE-1；附件定义 C-9 主标准未引用 → CLAUSE-2
assert.strictEqual(checkClauseRefs(GOOD_MAIN, GOOD_APPC, 'C').length, 0);
assert.strictEqual(checkClauseRefs(BAD_MAIN_ORPHAN_REF, GOOD_APPC, 'C').length, 1);

// FEE：附件 C 须含「单独列项」与「缺项视为未响应」 → 各缺 1 条 FEE-1
assert.strictEqual(checkClauseRefs(GOOD_MAIN_C, GOOD_APPC_FEE, 'C').length, 0);
assert.strictEqual(checkFeeClause(BAD_APPC_NO_FEE).length, 1);

// POINTER：既有文档前 12 行含「数采标准化方案_V1」→ 0 条；否则 PTR-1
// HEADING：主标准出现 ### → HEAD-1
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node scripts/check-shucai-standard.test.js`
Expected: FAIL —— `Cannot find module './check-shucai-standard.js'`

- [ ] **Step 3: 实现校验脚本**

在 `scripts/check-shucai-standard.js` 实现上述签名。要点：
- 顶部 `TARGETS` 常量列出主标准路径、附件目录、映射册路径、既有 6 份路径（逐字用 File Structure 表里的路径）。
- `checkNeutral` 的禁用词：`天枢`、`鼎捷`、`Digiwin`、`sMES`；`checkLeakage` 的禁用模式：`/[A-Z]{1,4}[A-Z0-9]*-?\d{2,}/`（设备编号）、`/三厂小簧|一厂大簧|二厂大簧|金晟|泽根|重庆华纬/`、`/\d+\s*台/`、`/delivery\/projects\/[^)]*input\//`。
- `checkHardlines` 判定方式：`/底线\s*[1-4]/` 命中 4 个不同数字；再断言文本含"不得豁免"且该行同时提到 `底线 2` 与 `底线 4`。
- `checkMatrix` 判定方式：文本含 `配置 A` 与 `配置 B`；两版表格各自 `L1`…`L5` 行数齐；B 版 `L3`/`L4` 行不得含 `必须`。
- `checkClauseRefs` 用 `/(^|\s)(C|D|G)-\d{1,2}(?!\d)/` 收集引用集合与定义集合，做双向差集。
- 每个函数只接受字符串，不读文件；文件读取集中在 `runAll()` 与 CLI。

- [ ] **Step 4: 跑测试确认通过**

Run: `node scripts/check-shucai-standard.test.js`
Expected: 全 PASS，exit 0

- [ ] **Step 5: 提交**

```bash
git add scripts/check-shucai-standard.js scripts/check-shucai-standard.test.js
git commit -m "feat(scripts): 数采标准结构校验脚本（硬底线/矩阵/中立性/泄漏/条款引用）"
```

---

## Task 2: 主标准 第 1–2 章

**Files:**
- Create: `docs/数采标准化方案_V1.md`

**Interfaces:**
- Consumes: 无
- Produces: 主标准文件；第 1–2 章标题逐字为 `## 1. 目的与适用范围`、`## 2. 数采应用分层`（后续任务在其后追加 `## 3.` … `## 10.`）

- [ ] **Step 1: 建文件**——首行 `# 数采标准化方案（指导版）V1.0`，次行版本/日期/定位引言，第四行起插入 `STYLE_BLOCK`。
- [ ] **Step 2: 写第 1 章**——必须含：① 为什么需要指导型标准（设计 §1）；② 证据基础约束（不复用厂区既有数采/点位/台数，示例用通用设备类别）；③ 读者清单（采购为主读者与归口方、设备/工艺、IT/MES 为评估意见出具方、新工厂项目组、外部供应商与集成商）；④ 纳入/不适用两栏表（逐条按设计 §2.3，含过程/半连续设备纳入，机器人、独立公用工程与计量站、包装物流辅助设备排除）；⑤ 排除项的扩展接口一句话；⑥ 三条适用线（新采购 / 新工厂 / 老设备改造）与各线适用的准入模型不同。
- [ ] **Step 3: 写第 2 章**——L1…L5 逐层，每层四项：数据项、采集周期与精度、对设备与协议的要求强度、**消费方**。消费方必填；写一条通用规则："无明确消费方的层级不得写成必须"（设计 §6.8）。
- [ ] **Step 4: 校验**

Run: `node scripts/check-shucai-standard.js --file "docs/数采标准化方案_V1.md" --doc-kind standard`
Expected: 无 `STYLE-1`/`TABLE-1`/`HEAD-1`/`NEUTRAL-1`/`LEAK-1` 问题（`HARD-*`、`MTX-*` 尚未写入，允许缺）

- [ ] **Step 5: 提交** `git commit -m "docs(数采标准): 主标准第1-2章（适用范围、L1-L5分层含消费方）"`

---

## Task 3: 主标准 第 3 章 技术采数方式全景

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 3. 数采方式全景与选型`）

**Interfaces:**
- Consumes: Task 2 的第 1–2 章（选型须回指 L1…L5）
- Produces: `## 3. 数采方式全景与选型`

- [ ] **Step 1: 写 7 种方式**，逐种按设计 §5.2 表格给：适用场景 / 能采到什么 / 成本量级 / 前置条件 / 风险与失效模式 / 采购阶段该提什么要求。七种名称逐字：控制器协议直连、硬接线 IO 采集、外挂传感器 + 边缘网关、串口或私有协议转以太网、上位机数据库 API 文件导出、智能部件自带通讯、无线接入 + 边缘计算。
- [ ] **Step 2: 写第 8 种**——"设备厂商云平台取数"写入但明确**不作主路**，说明数据主权、数据出境与 OT 风险（设计 §5.2、§6.11：不引用标准编号，按工程风险写）。
- [ ] **Step 3: 写选型决策树**——从"厂家是否配合开放协议""有无以太网口""有无灯/继电器端子""是否需要工艺参数""是否布线困难"五个判据分叉，落到七种方式之一；每个叶子注明对应硬底线判定结果（可采 / 需补救 / 需豁免）。
- [ ] **Step 4: 校验并确认无 `###`、无超 4 列表格**（把 7 种方式拆成每方式一个加粗领起段 + 一个 ≤4 列小表）。
- [ ] **Step 5: 提交** `git commit -m "docs(数采标准): 主标准第3章 数采方式全景与选型决策树"`

---

## Task 4: 主标准 第 4 章 协议族对照

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 4. 协议族对照（按设备类别）`）

**Interfaces:**
- Consumes: Task 3 的七种方式（协议须挂到方式上）
- Produces: `## 4. 协议族对照（按设备类别）`

- [ ] **Step 1: 按六类写**（设计 §5.3 逐类）：通用中立（OPC UA、Modbus TCP、Modbus RTU、MQTT/Sparkplug B）；PLC 生态（西门子 S7comm、PROFINET 并注明监控取数受限、AB EtherNet/IP、三菱 MC/SLMP、欧姆龙 FINS 与 NC Node Unit、国产 PLC 以 Modbus 为主）；CNC 数控（FANUC Focas/Focas2、西门子数控 OPC UA、海德汉 HEIDS/OPNUG、MTConnect）；**过程控制与温控仪表（整节，不可省略）**；仪表与计量（DL/T 645-2007、IEC 61107，BACnet 仅作楼宇暖通场景备注）；检测与试验设备（无标准工业协议 → CSV/数据库/REST/MQTT，须定义字段契约与工件号绑定）。
- [ ] **Step 2: 过程控制与温控仪表整节必须写**：温控仪表群（Eurotherm、WTB、RKC、宇电 UDC、汇邦，常见总线 Modbus RTU）；炉控 PLC 取数与上位监控取数两条口径的差异；**炉温曲线 + 批次炉次绑定**的追溯要求；各温区"实测值 + 设定值"成对获取的要求。
- [ ] **Step 3: 每种协议给**：默认端口、只读能力、地址语义可读性（是否必须厂商提供地址含义）、常见坑、配合难度（高/中/低）。
- [ ] **Step 4: 写中立首选排序**，逐字：`OPC UA ＞ Modbus TCP ＞ 生态原生（S7 / EtherNet-IP / MC）＞ 串口 ＞ 文件/数据库`。
- [ ] **Step 5: 校验并提交** `git commit -m "docs(数采标准): 主标准第4章 协议族对照（含过程控制与温控仪表整节）"`

---

## Task 5: 主标准 第 5 章 采购准入标准（本方案重心）

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 5. 采购准入标准`）

**Interfaces:**
- Consumes: Task 2 的 L1…L5
- Produces: 条款引用编号 `C-1…C-9`、`D-1…D-6`（Task 11 在附件中定义全文）；小节领起句 `硬底线`、`豁免审批流`、`设备类别定义表`、`分级要求矩阵`

- [ ] **Step 1: 写硬底线四条**，逐字按设计 §6.1 的四条（底线 1 通讯 / 底线 2 点位表 / 底线 3 物理兜底 / 底线 4 安全），每条配一句"对应哪类真实失效模式"。
- [ ] **Step 2: 写豁免审批流**，必须含：可豁免范围仅底线 1 与底线 3；**逐字写入"底线 2（点位表）与底线 4（安全）不得豁免"**；申请须给的四件东西；豁免底线 3 的额外残余风险声明；审批人为采购岗位、IT/MES 评估意见为强制输入；豁免留档可复用。
- [ ] **Step 3: 写"至少支持某种协议"的等效认可表**（设计 §6.1 六行，按类别）。
- [ ] **Step 4: 写设备类别定义表**（矩阵前置，设计 §6.4）：八类逐条给定义 + 典型设备（通用类别）+ 工艺关键性。类别名逐字：卷簧/成型类、磨削类、热处理与半连续类、清洗电镀类、检测试验类、立定倒角类、机加工 CNC 类、其他辅助生产设备。
- [ ] **Step 5: 写分级要求矩阵两版**——照设计 §6.4.1 两版表逐字取值（矩阵为 3 列：应用层 / 配置 A / 配置 B，满足 ≤4 列约束）；随后写选版规则四条（立项先答消费系统并写入 Gate 0 与招标文件；选 B 须留一句"该层无消费系统故不作硬性要求"；系统建成则该厂升级为 A 且不追溯改造存量、走第 9 章；招标条款按所选版本取附件 C 对应条款）。
- [ ] **Step 6: 写随货交付物义务清单** + **评标"可采性"评分项**（权重留空并标"待采购定"，设计 §7）+ **费用单列要求**一句话并引用 `C-7`（全文在附件 C，本章不复制）。
- [ ] **Step 7: 校验**

Run: `node scripts/check-shucai-standard.js --file "docs/数采标准化方案_V1.md" --doc-kind standard`
Expected: `HARD-1`、`HARD-2`、`MTX-1`、`MTX-2` 均无问题；`CLAUSE-1` 可能报"附件 C 不存在"——该检查在 Task 11 消除，本步允许并记录。

- [ ] **Step 8: 提交** `git commit -m "docs(数采标准): 主标准第5章 硬底线+豁免流+类别定义+分级矩阵A/B两版"`

---

## Task 6: 主标准 第 6 章 新工厂数采基础架构（两套写法）

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 6. 新工厂数采基础架构`）

**Interfaces:**
- Consumes: Task 4 协议族（边缘网关协议归一）
- Produces: `## 6. 新工厂数采基础架构`，含两个加粗领起小节 `绿地整厂` 与 `老厂区扩线`

- [ ] **Step 1: 写绿地整厂版**：生产网独立分区与 IP 预留规则（给规则，具体 VLAN/网段留空标"各厂填"）；现场机柜条件；边缘网关部署原则（就近采集、协议归一、断网本地缓存续传）；点位命名与设备编号规则（给命名结构规则，不填前缀，设计 §6.9）；时间同步源；数据分层与保留期。
- [ ] **Step 2: 写老厂区扩线版**：先做现状调查（指向附件 F2）；改造边界；与既有网络共存的兼容与过渡要求。
- [ ] **Step 3: 写 OT/IT 安全条目**（按工程风险写，**不引用标准编号**，设计 §6.11）：生产网分区、只读白名单、远程访问管控；明确指出 Modbus/S7 等老协议无鉴权，须以网络隔离与白名单补偿，不得称"协议安全"。
- [ ] **Step 4: 写机械/功能安全边界**（硬底线 4 的架构侧延伸）：数采接入不得改动安全回路与急停功能；防爆区域接入要求；EMC 与供电；需停机窗口的须列入施工计划并要求厂商书面确认安全评估未受影响。
- [ ] **Step 5: 校验并提交** `git commit -m "docs(数采标准): 主标准第6章 基础架构（绿地/扩线两套 + OT安全 + 安全回路边界）"`

---

## Task 7: 主标准 第 7 章 到货与数采验收

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 7. 到货与数采验收`）

**Interfaces:**
- Consumes: Task 5 的硬底线（验收即验证硬底线）
- Produces: `## 7. 到货与数采验收`

- [ ] **Step 1: 写判据**（设计 §6.5）：连通实测；只读点位逐个实测；**产量对账须有独立基准**——写明基准须来自与采集链路无关的来源（包装称重记录 / 人工台账 / 独立人工抽检计数），并明确"若基准来自同一条采集链路，对账即自证，判据无效"；模拟量对表；在线率；断网续传实测。
- [ ] **Step 2: 写在线率定义**，逐字口径："设备运行状态点的有效上报时长 / 应上报时长"；阈值留空标"待采购定"。
- [ ] **Step 3: 写验收模式**——默认 **厂商见证演示 + 甲方抽验**，附最小测试工具与工装清单（协议测试工具、便携电流/温度校准参照、网络测试件）、测试时长与人力假设；说明理由：单个 MES 项目经理通常没有 OT 测试能力。
- [ ] **Step 4: 写点位表校验**（字段齐备性、版本、与实读值比对）与**安全影响书面确认**作为验收必过项；写验收不通过的处理（不进装机 / 采购按合同条款处置，挂钩条款引用 `D-4`，全文在附件 D）。
- [ ] **Step 5: 校验并提交** `git commit -m "docs(数采标准): 主标准第7章 到货验收判据（独立对账基准、见证演示+抽验）"`

---

## Task 8: 主标准 第 8 章 流程、角色与豁免

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 8. 流程、角色与豁免`）

**Interfaces:**
- Consumes: Task 5（豁免流）、Task 7（验收）
- Produces: `## 8. 流程、角色与豁免`；Gate 编号 `Gate 0`…`Gate 6` 逐字

- [ ] **Step 1: 写 Gate 0–6**（设计 §5.1）：Gate 0 需求定义（选矩阵 A/B、定消费方）、Gate 1 招标、Gate 2 选型确认、Gate 3 到货验收、Gate 4 安装调试、Gate 5 数据校验上线、Gate 6 运维变更。每道 Gate 给：参与方、放行条件、未过关后果。
- [ ] **Step 2: 写归口与"书面回应"机制**（设计 §6.2，逐字口径）：采购部归口维护并主持 Gate，签字人为采购岗位（只写岗位不写人名）；Gate 1 与 Gate 2 无 IT/MES 书面可采性评估意见不得放行；采购须对每条"不满足项"书面回应（接受 / 附理由拒绝 / 走豁免流程），未回应不得进入 Gate 3。
- [ ] **Step 3: 写三方责任边界表**（≤4 列：责任项 / 设备采购合同乙方 / 数采合同乙方 / 甲方）——协议开放、点位表、物理接入点归设备乙方；端到端数据可用性归数采乙方；接口界面指向附件 H。
- [ ] **Step 4: 写豁免审批操作**（指向附件 I 表单，含四件材料与留档复用规则）。
- [ ] **Step 5: 校验并提交** `git commit -m "docs(数采标准): 主标准第8章 Gate0-6流程、归口与书面回应机制"`

---

## Task 9: 主标准 第 9–10 章 存量降级与运维变更

**Files:**
- Modify: `docs/数采标准化方案_V1.md`（追加 `## 9. 存量设备可采性与降级路径`、`## 10. 运维与变更管理`）

**Interfaces:**
- Consumes: Task 5 硬底线（本章写明不追溯适用）
- Produces: 第 9、10 章

- [ ] **Step 1: 写第 9 章**——存量设备硬底线**不追溯适用**及理由；存量评估口径（指向附件 F2）；降级路径优先序（外挂传感器 → 硬接线 IO → 明确放弃并留档，放弃须记录放弃的数据范围与业务后果）；通用条款逐字含"**不得恶化既有采集能力**"，并要求改造前留点位表基线、改造后重新校验。
- [ ] **Step 2: 写第 10 章**——在线率指标（引用第 7 章定义）；点位表版本化与厂商变更书面通知义务；设备改造后重新校验触发条件；季度复核；文档即资产（交接要求：新工厂或换平台时须替换映射册）。
- [ ] **Step 3: 校验并提交** `git commit -m "docs(数采标准): 主标准第9-10章 存量降级路径与运维变更管理"`

---

## Task 10: 附件 A 与附件 B

**Files:**
- Create: `docs/数采标准附件/A_供应商协议与点位开放确认书_V1.md`
- Create: `docs/数采标准附件/B_标准点位表模板_V1.md`

**Interfaces:**
- Consumes: 主标准第 4、5 章
- Produces: 对外发函真源（附件 A）、点位表模板唯一真源（附件 B）

- [ ] **Step 1: 写附件 A**——抬头/正文/落款结构，含：只读声明；要求厂商填"支持哪几种协议、各协议端口、是否需额外授权或费用、控制程序版本、能否提供点位表、有无扫码或批次输入接口、安全影响书面确认（安全回路与急停未变更）、防爆/EMC/是否需停机窗口"；分级措辞（必需项 / 可选项），使厂商有选择余地；正文用客气措辞，不用"要求"。
- [ ] **Step 2: 写附件 B**——点位表列结构（≤4 列拆两张表：主表 + 说明表），字段须含 Tag、地址、数据类型、单位、换算系数、采集周期、读写属性、控制程序版本、备注；写填表规则与"变更须书面通知"义务；写明本附件为点位表模板**唯一真源**，厂区实例文档指向此处。
- [ ] **Step 3: 校验两份**（`--doc-kind appendix`：无 `STYLE-1`/`TABLE-1`/`NEUTRAL-1`/`LEAK-1`）。
- [ ] **Step 4: 提交** `git commit -m "docs(数采附件): A供应商协议与点位开放确认书 + B标准点位表模板（唯一真源）"`

---

## Task 11: 附件 C 与附件 D（条款编号真源）

**Files:**
- Create: `docs/数采标准附件/C_招标技术条款_V1.md`
- Create: `docs/数采标准附件/D_合同条款建议_设备采购_V1.md`

**Interfaces:**
- Consumes: 主标准第 5 章引用的编号 `C-1…C-9`、`D-1…D-6`
- Produces: `C-1…C-9` 与 `D-1…D-6` 的全文定义（主标准与映射册只引用编号）

- [ ] **Step 1: 写附件 C**——九条可粘贴条款，编号 `C-1`…`C-9`，分别对应：以太网口与只读协议；点位表随货与变更通知；控制柜物理兜底；安全回路与急停不得变更；等效认可口径（按设备类别）；必需采集项分级（按所选矩阵版本）；**数采相关费用须在报价中单独列项、不得整体打包进设备总价、缺项视为未响应**；配合联调与现场支持；响应文件须附协议与点位说明页。
- [ ] **Step 2: 写附件 D**——`D-1`…`D-6`：随货交付物与点位表义务；点位表变更通知义务；验收挂钩（`D-4`：到货数采验收未通过的处置，措辞为"建议采用，由采购部决定"）；安全影响书面确认入合同；代理商供货时义务传导至 OEM（点位表与程序版本只能由 OEM 提供，代理商不得代答）；质保期内通讯接口可用性。
- [ ] **Step 3: 校验条款双向一致**

Run: `node scripts/check-shucai-standard.js --all`
Expected: 无 `CLAUSE-1`（主标准引用的编号全部在附件中定义）、无 `CLAUSE-2`（附件定义的主标准均引用）、无 `FEE-1`。

- [ ] **Step 4: 提交** `git commit -m "docs(数采附件): C招标技术条款C-1..C-9 + D合同条款建议D-1..D-6（含费用单列）"`

---

## Task 12: 附件 E、F1、F2（表单）

**Files:**
- Create: `docs/数采标准附件/E_到货数采验收单_V1.md`
- Create: `docs/数采标准附件/F1_新建项目数采可行性调查表_V1.md`
- Create: `docs/数采标准附件/F2_存量设备数采摸底表_V1.md`

**Interfaces:**
- Consumes: 主标准第 6 章（绿地 vs 扩线）、第 7 章判据
- Produces: 三张表单

- [ ] **Step 1: 附件 E**——验收项逐条对应第 7 章判据（连通、只读点位实测、产量对账及**独立基准来源**、模拟量对表、在线率、断网续传、点位表版本、安全书面确认）；每项给"通过判据"与"不通过处理"；含见证方/抽验方签字栏。
- [ ] **Step 2: 附件 F1**——新建/新产线用：设备清单与类别、预选数采方式、网络与机柜条件、消费系统与矩阵版本选择、Gate 0 结论栏。
- [ ] **Step 3: 附件 F2**——存量用：设备现状（有无网口/灯端子/串口）、现有采集能力基线、降级路径判定（外挂传感器 / 硬接线 IO / 放弃）、改造是否恶化既有能力的记录栏。
- [ ] **Step 4: 校验并提交** `git commit -m "docs(数采附件): E到货验收单 + F1新建调查表 + F2存量摸底表"`

---

## Task 13: 附件 G、H、I（集成商侧与豁免）

**Files:**
- Create: `docs/数采标准附件/G_数采集成商与平台准入条款_V1.md`
- Create: `docs/数采标准附件/H_设备侧与数采侧接口交接单_V1.md`
- Create: `docs/数采标准附件/I_可采性豁免申请表_V1.md`

**Interfaces:**
- Consumes: 主标准第 8 章责任边界、Task 5 豁免流
- Produces: `G-1…G-6` 条款全文

- [ ] **Step 1: 附件 G**——数采独立合同用条款 `G-1`…`G-6`：端到端数据可用性责任；断网续传与本地缓存要求；点位表接收与版本管理责任；命名与上报契约须与主标准第 6 章规则一致；平台侧安全（只读、白名单、远程访问）；交付物含点位表基线与在线率报表。
- [ ] **Step 2: 附件 H**——交接单字段：设备编号与名称、协议与端口、IP 与网段、点位表版本、物理接入位置、责任方、三方签字（甲方 / 设备厂商 / 数采集成商）；写明"缺此单是到货读不到数的最常见成因"。
- [ ] **Step 3: 附件 I**——豁免申请表字段：设备与工艺必需性说明；无法满足的技术事实 + 厂商书面答复；替代采集路径；费用与承担方；放弃的数据范围与业务后果；底线 3 豁免时的残余风险声明行；审批栏（采购岗位 + IT/MES 意见）；留档编号栏（供同类复用）。
- [ ] **Step 4: 校验**

Run: `node scripts/check-shucai-standard.js --all`
Expected: 无 `APX-1`（10 份附件齐）、无 `CLAUSE-*`、无 `NEUTRAL-1`、无 `LEAK-1`

- [ ] **Step 5: 提交** `git commit -m "docs(数采附件): G集成商准入条款 + H接口交接单 + I豁免申请表"`

---

## Task 14: 映射册（鼎捷天枢 + sMES）

**Files:**
- Create: `docs/数采对接实现映射_鼎捷天枢+sMES_V1.md`

**Interfaces:**
- Consumes: 主标准全部章节（按章逐条映射）
- Produces: 映射册；`doc-kind = mapping`（允许出现平台名，不受 `NEUTRAL-1` 约束）

- [ ] **Step 1: 写性质声明**——本册为主标准的映射层，不是第二套标准；字段级口径**待鼎捷确认**，附不确定度声明与验证计划（逐条列出需确认项：上报契约、点位命名实际实现、sMES 落点表）；主标准为真源，两者不一致时以主标准为准并修订本册。
- [ ] **Step 2: 逐条映射**（3 列表：主标准要求 / 当前平台实现口径 / 确认状态）——覆盖：L1…L5 数据项、命名规则、硬底线在现平台的判定方式、验收判据在现平台的取数方式、Gate 节点在现项目里的实际责任方、附件 A/B/C/D 在本项目的既有对应物（旧函模板与两份点位库）。
- [ ] **Step 3: 写替换指引**——若新工厂不沿用当前平台，只需替换本册，主标准不动。
- [ ] **Step 4: 校验**（`--doc-kind mapping`：`STYLE-1`/`TABLE-1` 须无问题；不适用 `NEUTRAL-1`）
- [ ] **Step 5: 提交** `git commit -m "docs(数采标准): 映射册 鼎捷天枢+sMES（含待确认声明与验证计划）"`

---

## Task 15: 既有 6 份文档处置与索引

**Files:**
- Modify: `docs/数采设备配置模板库.md`、`docs/数采设备点位配置标准库.md`、`docs/数采设备类型字典.md`、`docs/数采设备类型字典_数据库版.md`、`docs/设备协议开放要求函模板.md`、`docs/设备协议开放要求函模板_V2.md`
- Modify: `docs/README.md`

**Interfaces:**
- Consumes: 主标准路径与附件 B / 附件 A 路径
- Produces: 每份既有文档头部指针行；`docs/README.md` 索引行

- [ ] **Step 1: 加指针行**——6 份文档在标题下方第二行各加一行，内容含 `数采标准化方案_V1` 与本份新定位：两份点位库 → "厂区实例：点位表模板真源见 `docs/数采标准附件/B_标准点位表模板_V1.md`"；两份函模板 → "历史版本：对外发函真源见 `docs/数采标准附件/A_供应商协议与点位开放确认书_V1.md`，本版停止对外使用"；两份类型字典 → "参考实例：设备类别定义见主标准第 5 章"。
- [ ] **Step 2: 不改正文、不搬空、不删除**任何既有内容。
- [ ] **Step 3: 写 `docs/README.md` 索引行**——新增一节列出主标准、附件目录、映射册三行路径与用途。
- [ ] **Step 4: 校验**

Run: `node scripts/check-shucai-standard.js --all`
Expected: 6 份既有文档 `PTR-1` 全部消除；整体 `pass: true`

- [ ] **Step 5: 提交** `git commit -m "docs(数采标准): 6份既有文档降级为厂区实例/历史版本并指向主标准"`

---

## Task 16: 全量门禁与合格判据自检

**Files:**
- Modify: `docs/superpowers/specs/2026-12-03-shucai-standard-design.md`（§8 文件清单补一行：附件改为 `docs/数采标准附件/` 下独立文件）

**Interfaces:**
- Consumes: 全部前序任务
- Produces: 门禁结果记录

- [ ] **Step 1: 跑全量门禁**

Run: `node scripts/check-shucai-standard.js --all && node scripts/check-shucai-standard.test.js`
Expected: 两条命令均 exit 0；校验脚本输出 `pass: true` 且 10 份附件齐

- [ ] **Step 2: 按设计 §9 六条合格判据逐条自检**，在会话里逐条回答，指出哪条做不到（例如"能否只读主标准写出招标文本"——主标准引用 `C-1…C-9` 而全文在附件 C，须判定是否满足判据①；不满足则把招标文本并入主标准第 5 章并重跑 `CLAUSE-*`）。
- [ ] **Step 3: 补设计 §8 偏离说明一行**
- [ ] **Step 4: 提交** `git commit -m "docs(数采标准): 全量门禁通过并修正设计文档附件布局说明"`

---

## Out of Scope（本计划不做）

- DOCX / XLSX / HTML 生成（设计 §3：按需由本地脚本补，不耗模型）。
- 与鼎捷确认映射册字段级口径（需线下沟通）。
- 各厂 VLAN/IP 规划与编号前缀填值（设计 §7）。
- 工作日志与任务登记：本计划为能力层文档产出，按 `knowledge-sedimentation-not-logged`，默认不写 worklog；若用户要求登记，另行执行。
