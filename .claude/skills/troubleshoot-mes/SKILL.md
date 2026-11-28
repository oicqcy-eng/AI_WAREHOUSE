---
name: troubleshoot-mes
description: MES/U9C 报错诊断工作流——收到报错截图/信息后，提取证据、定位系统、只读排查、输出诊断结论。Use when: 用户发 MES/U9C 报错截图、说"排查""报错""异常""错误""为什么上不了料""为什么扫不了码""帮我查一下这个报错""帮我定位"等。需同时满足两个条件之一：(1) 消息含截图/图片 且 (2) 出现 MES/U9C/LIMS 相关报错语义。勿用于普通文档阅读、代码审查、数据报表（该用其他 skill）。
version: 1.1.0
lastUpdated: 2026-10-22
---

# troubleshoot-mes — MES/U9C 报错诊断工作流

**定位**：Claude 的 MES 报错诊断 Skill。负责"看懂→确认→定位→查证→解释→形成 Draft"。

**不负责的**：
- ❌ 知识管理（归档走 `archive-learning`）
- ❌ 数据库写入（只读查询）
- ❌ 完整故障管理系统
- ❌ 自动发布正式排障知识卡

---

## 触发条件

### 强触发（立即进入流程）

用户消息同时满足：
```
系统语义（MES/U9C/LIMS/sMES/U9/sMES_Home_Prod/重庆sMES/鼎捷/ESB）
+
问题语义（报错/异常/错误/失败/扫不了/上不了料/打不了/打印不了/权限/License）
```

示例：
- "这个报错帮我排查一下" + 截图
- "为什么这个工单扫不了码"
- "LIMS 报错了，帮我看看"
- "U9C 上不了料，截图如下"

### 图片触发（需先判断场景）

用户上传截图，但消息无明确系统/报错语义时：
1. 先 Vision 识别截图内容
2. 判断是否属于 MES/U9C 报错场景
3. 是 → 进入本 Skill
4. 否 → 普通视觉分析，不走本流程

### 不触发的场景

- 普通文档/照片/会议纪要截图
- Excel/PPT 内容询问
- 非 MES 系统报错（除非用户明确说是 MES 相关）
- "帮我看下这个图"但图内容是项目进度/人员安排等

---

## 工作流

### Step 1：提取证据

**输入**：截图 / 报错文字 / 用户描述

**执行**：
1. **Vision 识别**：读取截图语义（系统名、页面标题、错误提示、工单号、产品编码等）
2. **OCR 精确提取**：对关键字段（工单号、产品编码、错误码）用 OCR 精确识别
3. **交叉校验**：Vision + OCR 结果对比，发现歧义时标注

**输出字段**：
| 字段 | Evidence |
|------|----------|
| 系统（sMES/U9C/LIMS/玖坤） | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 厂区（三厂小簧/一厂大簧/二厂大簧/重庆） | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 工单号 | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 产品编码 | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 错误信息（原文） | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 错误码 | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |
| 时间 | CONFIRMED / INFERRED / NEEDS_CONFIRMATION |

**歧义处理**：
- 发现关键字段存在歧义（如 0/O、1/I、-/_ 无法确认）→ **停止继续排查**，展示歧义内容，让用户确认
- 不猜测、不脑补、不在歧义状态下执行 SQL

---

### Step 2：定位系统 + 只读排查

**路由**：
1. 读取 `.claude/skills/troubleshoot-mes/references/system-map.md`
2. 根据 Step 1 的证据匹配路由表
3. 确定：系统 → Profile → 排查路径

**查询闸门**：

允许只读查询的条件（**必须同时满足**）：
- 系统/厂区明确（CONFIRMED）
- 查询关键字段明确（CONFIRMED）

**U9C 发料/领料类查询的前置硬闸（2026-10-22 新增）**：

> 查 U9C 发料、领料、`Issue` 相关数据前，**必须先执行**：
> ```bash
> grep -r "领料\|Issue\|发料" delivery/projects/hw-spring-mes/ops-knowledge/ --include="*.md" -l
> ```
> 找到同类排障卡 → 直接复用已验证的表名和 SQL
> 找不到 → 再走 `INFORMATION_SCHEMA.TABLES` 确认表结构
>
> **违反此闸的规则，查询结果不得作为最终结论。**
>
> 参考：排障卡 015 `ops-knowledge/2026-10-22_U9C生产领料单表名纠正.md`
> （之前误查 `MO_IssueDoc`，正确表名是**生产领料单**）

示例：
```
✅ 系统=CONFIRMED + 工单号=CONFIRMED → 可以查库
❌ 系统=CONFIRMED + 工单号=INFERRED → 不能查，先确认工单号
❌ 系统=INFERRED → 不能直接查，先确认系统
```

**查询执行**：
- 使用 `agent/mes-implement-expert/tools/query-mes.js --profile <profile>`
- Profile 对应关系：
  - sMES_Home_Prod → `--profile home`
  - 重庆 sMES → `--profile cq`
  - U9C → `--profile u9c`
- **只读查询**：禁止任何写操作（INSERT/UPDATE/DELETE）

**U9C 发料/领料类查询的前置硬闸（2026-10-22 新增）**：

> 查 U9C 发料、领料、`Issue` 相关数据前，**必须先执行**：
> ```bash
> grep -r "领料\|Issue\|发料" delivery/projects/hw-spring-mes/ops-knowledge/ --include="*.md" -l
> ```
> 找到同类排障卡 → 直接复用已验证的表名和 SQL
> 找不到 → 再走 `INFORMATION_SCHEMA.TABLES` 确认表结构
>
> **违反此闸的规则，查询结果不得作为最终结论。**
>
> 参考：排障卡 015 `ops-knowledge/2026-10-22_U9C生产领料单表名纠正.md`
> （之前误查 `MO_IssueDoc`，正确表名是**生产领料单**）

**模糊匹配策略**：
- 工单号/批号：先模糊匹配（`LIKE '%<后6位>%'`），避免位错
- 产品编码：原样匹配，不做模糊
- 时间字段：用 `> '<日期>'` 过滤

**查询结果解读**：
- 0 行 → **不得直接结论"数据不存在"**。先确认：表正确？字段正确？条件正确？业务链路正确？确认路径无误后，才能判断数据确实不存在。
- 有数据 → 检查关键字段值（ISSUESTATE、LOTSTATE、ORGMATERIALQTY、MATERIALLOTNO 等）
- 结果与预期不符 → 不急于下结论，检查是否查错了表/字段

## 三、现有证据优先原则 ⭐ 新增（2026-10-12）

> **核心原则：截图/日志中的信息往往已包含答案，不必急着查库。**

### 诊断流程

1. **先看用户提供的证据**
   - 截图、报错信息、工单号、批次号、操作步骤
   - 提取所有可见信息：工单号、生产批、作业站、状态、错误码

2. **区分事实与推断**
   - **已确认事实**：截图、日志或查询结果直接支持的内容
   - **有依据的推断**：结合已验证的业务规则得出的结论
   - **待验证事项**：现有证据不足，不能直接下结论

3. **判断证据是否足够**
   - 足够 → 直接给出结论和操作建议
   - 不足 → 才考虑补充查询

4. **给出可操作的建议**
   - 说明操作位置、预期状态
   - 包含适用前提和失败后的排查方向

### 示例：MO1012610090050 报工失败

| 项目 | 证据 | 状态 |
|------|------|------|
| 工单号 | MO1012610090050 | ✅ 截图可见 |
| 生产批 | MO1012610090050-001 | ✅ 截图可见 |
| 作业站 | H03 | ✅ 截图可见 |
| 当前状态 | 0:待进站 | ✅ 截图可见 |
| **结论** | 该批次在H03处于待进站状态，需先完成进站 | ✅ 可直接得出 |

**注意**：截图中的系统状态 ≠ 现场实际状态。如果用户说已操作但状态未更新，需进一步排查操作是否成功、数据是否刷新。

### 何时需要查库？

以下情况才考虑数据库查询：
- 需要确认隐藏字段（如流程绑定、工序序列）
- 需要验证数据一致性（如工单与批次关联）
- 需要排查历史记录（如报工失败原因）
- 截图信息不足以解释问题

### 三个验收测试

每次诊断后自检：
1. ✅ 截图已有答案时：能否直接给出结论，而不是先查询数据库？
2. ✅ 截图只有部分答案时：能否准确指出已知事实和缺失信息？
3. ✅ 截图与数据库冲突时：能否保留冲突、核实时间与数据来源，而不是擅自选择一方？

**扫码上料报错专用决策树**（详见 `ops-knowledge/快速判定规则.md`）：
```
扫码上料报错
├─ ① TBLOEMOBASIS 无记录 → 工单未同步
├─ ② ORGMATERIALQTY = 0 → U9 未发料
├─ ③ ORGMATERIALQTY > 0，但 MATERIALLOTNO 异常 → 批次号绑定异常
├─ ④ MATERIALLOTNO 正常，但 TBLWIPEQPMATERIALSTATE = 0 → 车间未上料
└─ ⑤ 上述均正常仍报错 → 查 TBLSYSERPDOCUMENTLOG.RETURNSTATUS
```

**⚠️ 排查禁忌**：
- `TBLESBTRANSACTIONLOG` **不作为扫码上料的首要排查入口**。除非出现新的证据证明特定版本/场景实际读取该表，否则不得仅因"ESB"字样或"条码不存在ESB"报错而直接查询该表。
- `MATERIALLOTNO` 必须为 `U260xxxx` 类批次号。供应商名称类值（如"宝钢南通"）已验证会导致扫码校验异常。其他批次号格式是否允许，尚未完成充分验证。

**工具速查（鼎捷 SOP）**：

| 工具 | 网址/路径 |
|------|----------|
| 手机端产量报表 | `http://115.239.162.2:100/pda-output/` |
| ESB 服务监控 | 登录 - 鼎华智能 ESB → 监控中心 → 服务监控 |
| ESB 接口调用工具 | 一厂、二厂 MES 钉钉群文件中下载 |
| ESB 接口地址 | `http://192.168.200.17:80/sMES_Production_MESws_EAI/wsEAI.asmx?wsdl` |
| XML 压缩工具 | `https://www.sojson.com/xml.html` |

**子作业报工"出站数量不可大于0"的排查要点**：

> 该报错表示当前工序的在制品数量为 0。根本原因通常是**前置子作业未报工**。
> 排查时不要只看报错的子作业，要查 TBLWIPSUBOPCONT_PARTIALOUT 全量记录，
> 对比正常工单的报工序列，找到第一个缺失的 SUBOPORDER 最小的子作业。
> 
> 案例：MO1012609300087 报 C042（SUBOPORDER=3）失败，但实际 C02（SUBOPORDER=1）也无记录，
> 是首道工序 H01（淬火&回火热卷）未在系统上报工导致整条产线在制品为 0。
> C06/C13 能报是因为它们在流程上独立，不受此限制。

**流程卡无炉号的排查要点**：

> sMES 的 `TBLWIPLOTBASIS.HOTLOT` 只是布尔标志（0/1），**不是炉号值**。
> 炉号存储在 U9C 的 `MO_MO.DescFlexField_PrivateDescSeg1` 字段中。
> 流程卡打印时无炉号 = sMES 未同步 U9C 炉号。
> 
> 查询路径：
> 1. U9C 确认炉号：`SELECT DocNo, DescFlexField_PrivateDescSeg1 FROM MO_MO WHERE DocNo='<工单号>'`
> 2. sMES 确认未同步：`SELECT HOTLOT, EX_LOTBASIS1 FROM TBLWIPLOTBASIS WHERE MONO='<工单号>'`
> 3. 根因：流程卡打印工具未从 U9C 实时读取炉号，或 sMES 未新增炉号同步字段

---

### Step 3：输出诊断 + Draft

**输出结构**（严格区分事实/判断/结论）：

```
一、已确认事实
<来自数据库查询的可验证事实，标注表名和查询结果>

二、排查过程
<执行的 SQL + 关键结果>

三、判断
<基于事实的推断，明确标注"判断">

四、结论
<综合诊断结论>

五、建议处理
<可操作的后续步骤>

六、排障卡 Draft
<按 templates/troubleshooting-card.md 生成 Draft>
```

**排障卡 Draft**：
- 使用 `templates/troubleshooting-card.md` 模板
- 每个字段标注 Evidence 级别
- 明确区分【事实】【判断】【结论】
- 末尾附加「知识沉淀建议」区块

**知识沉淀流程**：
```
troubleshoot-mes 生成 Draft
         ↓
   用户确认
         ↓
    archive-learning
         ↓
  ops-knowledge/ 正式入库
```

---

## 核心原则（2026-10-04 新增）

### ① 空结果 ≠ 数据缺失

查询返回 0 行时，**不得直接结论**"系统没有数据 / 数据没同步"。

必须优先检查：
1. 表是否正确（是否查错了表？sMES 共库中有同名字段在不同表）
2. 字段是否正确（字段名拼写、大小写）
3. 查询条件是否正确（LIKE vs =，主键 vs 外键）
4. 业务链路是否正确（扫码上料不走 TBLESBTRANSACTIONLOG，走 TBLOEMOMATERIALINBASIS_ERP → TBLWIPEQPMATERIALSTATE）
5. **U9C 发料/领料类：是否先 grep ops-knowledge/ 找同类卡（参考排障卡 015）**
6. 是否存在其他实际使用的数据表

**确认查询路径正确后**，才能判断数据确实不存在。

> 案例：TBLESBTRANSACTIONLOG 全表 0 条，但不能因此断定"ESB 同步失败"——扫码上料根本不读该表。
> 案例：MO_IssueDoc 返回 0 行，不代表 U9C 无发料记录——正确表名是**生产领料单**（排障卡 015）。

### ② 已有 SQL 优先复用

开始编写新 SQL 前，**必须检查**：
1. 当前对话中已有的 SQL（可能已验证通过）
2. 项目已有 SQL 文件（`delivery/projects/*/sql/`）
3. ops-knowledge 中已有排障卡的 SQL 模板
4. `U9C表映射速查.md` 中的表映射
5. `快速判定规则.md` 中的连库验证路径

**优先复用已经验证过的**：表名、字段名、JOIN 关系、过滤条件。

只有现有 SQL 无法覆盖当前问题时，才编写新的只读 SQL。

### ③ 已有证据优先于重新推测

> **先找已有证据，再产生新判断；先验证已有路径，再建立新路径。**

遇到报错时：
- 先看排障卡索引是否有同类问题
- 再看已有 SQL 是否能快速定位
- 最后才新建查询路径

---

## 禁止事项

1. 不得根据截图之外的信息猜测工单号、产品编码、系统或厂区
2. 不得在关键字段存在歧义时继续数据库查询
3. 不得使用写操作修改任何 MES/U9 数据
4. 不得自动修改 ops-knowledge
5. 不得自动生成并发布正式排障知识卡
6. 不得为当前问题新建重复 SQL、重复知识卡
7. 不得把 INFERRED 当作 CONFIRMED 输出
8. 不得把数据库查询结果直接等同于根因，必须区分事实与判断

---

## 边界说明

### 不做的
- 不自动写 ops-knowledge（需用户确认后走 archive-learning）
- 不跨系统脑补排查路径（LIMS/老MES玖坤未配置时标 NEEDS_CONFIRMATION）
- 不生成正式排障卡（只生成 Draft）
- 不做复杂开发（只读查询 + 诊断建议）

### 做的
- 提取证据、交叉校验
- 定位系统、选择 profile
- 只读查询、解读结果
- 区分事实/判断/结论
- 输出排障卡 Draft + 沉淀建议

---

## 资产复用

| 资产 | 路径 | 用途 |
|------|------|------|
| OCR 脚本 | `.claude/skills/archive-learning/scripts/ocr.ps1` | 精确字符提取 |
| 连库工具 | `agent/mes-implement-expert/tools/query-mes.js` | 多 profile 只读查询 |
| 判定规则 | `delivery/projects/hw-spring-mes/ops-knowledge/快速判定规则.md` | 排查路径 + SQL 模板 |
| 表映射 | `delivery/projects/hw-spring-mes/ops-knowledge/U9C表映射速查.md` | 模块→表映射 |
| 历史排障卡 | `delivery/projects/hw-spring-mes/ops-knowledge/2026-09-24_*.md` | 参考案例 |
| 鼎捷 SOP | `delivery/projects/hw-spring-mes/ops-knowledge/2026-10-08_鼎捷MES报错处理SOP.pptx` | 完整排查手册（含 ESB 接口调用、手机端产量报表等） |
| 归档入口 | `.claude/skills/archive-learning/` | 知识沉淀正式流程 |